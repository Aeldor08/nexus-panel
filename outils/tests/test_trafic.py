"""Test : débits en direct du PC et de la box (trafic.py), sur des réponses UPnP simulées.
Compteurs 32 bits qui font le tour, box redémarrée, box sans UPnP (« non disponible »), réponses d'un autre appareil
ignorées. Aucun vrai réseau touché.
Usage : python outils/tests/test_trafic.py"""

import sys
from pathlib import Path

BASE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BASE))
import trafic

passed = failed = 0


def ok(c, m):
    global passed, failed
    print(("OK   " if c else "ÉCHEC ") + m)
    passed += bool(c)
    failed += not c


# ---- Réponse SSDP
rep = b"HTTP/1.1 200 OK\r\nCACHE-CONTROL: max-age=120\r\nLOCATION: http://192.168.1.1:1900/rootDesc.xml\r\nST: x\r\n\r\n"
ok(trafic.parse_ssdp(rep).get("location") == "http://192.168.1.1:1900/rootDesc.xml", "SSDP : LOCATION lue")
ok(trafic.parse_ssdp(b"NOTIFY * HTTP/1.1\r\nLOCATION: http://x/\r\n\r\n") == {}, "SSDP : une annonce NOTIFY n'est pas une réponse")
ok(trafic._meme_hote("http://192.168.1.1:1900/rootDesc.xml", "192.168.1.1"), "même hôte : la passerelle")
ok(not trafic._meme_hote("http://192.168.1.50:1900/rootDesc.xml", "192.168.1.1"), "même hôte : un autre appareil refusé")
ok(not trafic._meme_hote("http://[fe80::1]:1900/rootDesc.xml", "192.168.1.1"), "même hôte : adresse IPv6 refusée")

# ---- Description UPnP
DESC = """<?xml version="1.0"?><root><device><friendlyName>Gateway Router</friendlyName><manufacturer>Fab</manufacturer>
<modelName>Box 9</modelName><serviceList>
<service><serviceType>urn:schemas-upnp-org:service:Layer3Forwarding:1</serviceType><controlURL>/ctl/L3F</controlURL></service>
</serviceList><deviceList><device><serviceList>
<service><serviceType>urn:schemas-upnp-org:service:WANCommonInterfaceConfig:1</serviceType>
<controlURL>/ctl/CmnIfCfg</controlURL></service></serviceList></device></deviceList></device></root>"""
info = trafic.parse_description(DESC, "http://192.168.1.1:1900/rootDesc.xml")
ok(info == {"control": "http://192.168.1.1:1900/ctl/CmnIfCfg", "modele": "Fab Box 9"}, f"description : service et modèle trouvés ({info})")
ok(trafic.parse_description(DESC.replace("WANCommonInterfaceConfig", "Autre"), "http://192.168.1.1/") is None, "description sans compteurs : None")
ok(trafic.compteur("<x><NewTotalBytesSent>1234</NewTotalBytesSent></x>", "NewTotalBytesSent") == 1234, "compteur lu")
ok(trafic.compteur("<x><NewTotalBytesSent>abc</NewTotalBytesSent></x>", "NewTotalBytesSent") is None, "compteur illisible : None")

# ---- Compteurs 32 bits
ok(trafic.ecart(100, 600) == 500, "écart simple")
ok(trafic.ecart(2**32 - 100, 400) == 500, "compteur qui fait le tour des 4 Go")
ok(trafic.ecart(50_000_000, 1_000) is None, "box redémarrée (compteur bas qui baisse) : relevé ignoré")
ok(trafic.ecart(3_900_000_000, 3_899_000_000) is None, "compteur haut qui recule un peu : pas un tour complet")


# ---- Moniteur, avec une fausse box
class FausseBox:
    def __init__(self):
        self.rx, self.tx, self.repond, self.recherches = 0, 0, True, 0

    def chercher(self, gw):
        self.recherches += 1
        return {"control": f"http://{gw}:1900/ctl/CmnIfCfg", "modele": "Fab Box 9"} if self.repond else None

    def lire(self, control):
        return (self.rx, self.tx) if self.repond else None


box = FausseBox()
pc = {"rx_rate": 1000.0, "tx_rate": 50.0}
m = trafic.TraficMonitor(lambda: "192.168.1.1", lambda: pc, chercher=box.chercher, lire=box.lire)
m.tick(reprise=True)
ok(m.box_statut == "ok" and m.box_info["modele"] == "Fab Box 9", "box trouvée")
ok(not m.pc.rx and not m.box.rx, "premier relevé : point de départ seulement")
box.rx, box.tx = 2_000_000, 100_000
m._box_prec = (0, 0, m._box_prec[2] - 1.0)  # une seconde plus tôt
m.tick()
r = m.box.etat()
ok(r["rx"] is not None and 1_900_000 < r["rx"] < 2_100_000, f"débit box reçu : environ 2 Mo/s ({r['rx']})")
ok(m.pc.etat()["rx"] == 1000.0 and m.pc.etat()["tx"] == 50.0, "débit PC repris de NetMonitor")

n_avant = len(m.box.rx)
box.rx += 5 * 10**9
m._box_prec = (m._box_prec[0], m._box_prec[1], m._box_prec[2] - 1.0)
m.tick()
ok(len(m.box.rx) == n_avant, "débit impossible (plus de 10 Gb/s) : relevé ignoré")

box.repond = False
for _ in range(trafic.ECHECS_MAX):
    m.tick()
ok(m.box_statut == "indisponible" and m.box_info is None and not m.box.rx, "box muette 3 fois : non disponible, courbe vidée")

sans = FausseBox()
sans.repond = False
m2 = trafic.TraficMonitor(lambda: "192.168.1.1", lambda: pc, chercher=sans.chercher, lire=sans.lire)
m2.tick(reprise=True)
m2.tick()
ok(m2.box_statut == "indisponible" and sans.recherches == 1, "box sans UPnP : non disponible, pas de recherche à chaque seconde")
m3 = trafic.TraficMonitor(lambda: None, lambda: pc, chercher=sans.chercher, lire=sans.lire)
m3.tick(reprise=True)
ok(m3.box_statut == "indisponible" and sans.recherches == 1, "passerelle inconnue : non disponible sans recherche")

etat = trafic.TraficMonitor(lambda: None, lambda: pc, chercher=sans.chercher, lire=sans.lire)
etat._vu = 0
ok(set(etat.state()["box"]) == {"rx", "tx", "hist_rx", "hist_tx", "statut", "modele"}, "réponse de l'API complète")

print(f"\n{passed} réussi(s), {failed} échec(s)")
sys.exit(1 if failed else 0)
