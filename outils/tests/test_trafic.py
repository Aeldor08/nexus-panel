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


# ---- Débit par appli (etw_reseau.py) : lecture des événements de Windows
import os
import struct
import threading

import etw_reseau


def ev4(pid, n, dst):
    return struct.pack("<II", pid, n) + bytes(dst) + bytes([192, 168, 1, 99]) + b"\0" * 8


ok(etw_reseau.lire_evenement(11, ev4(1234, 1500, [142, 250, 1, 1])) == (1234, 1500, True), "IPv4 TCP reçu : pid et octets")
ok(etw_reseau.lire_evenement(42, ev4(1234, 80, [8, 8, 8, 8])) == (1234, 80, False), "IPv4 UDP envoyé")
ok(etw_reseau.lire_evenement(11, ev4(1234, 1500, [127, 0, 0, 1])) is None, "trafic interne au PC (127.0.0.1) ignoré")
ok(etw_reseau.lire_evenement(12, ev4(1234, 1500, [8, 8, 8, 8])) is None, "événement sans octets (connexion) ignoré")
ok(etw_reseau.lire_evenement(11, b"\1\2") is None, "événement tronqué ignoré")
v6 = struct.pack("<II", 77, 9000) + bytes(15) + b"\1" + bytes(16)
ok(etw_reseau.lire_evenement(59, v6) is None, "trafic interne au PC (::1) ignoré")
v6 = struct.pack("<II", 77, 9000) + bytes.fromhex("2a001450400700000000000000000001") + bytes(16)
ok(etw_reseau.lire_evenement(59, v6) == (77, 9000, True), "IPv6 UDP reçu (QUIC)")

ok(etw_reseau.version_dans("<Description>Lancé par NEXUS [v2]</Description>") == 2, "version de la tâche lue dans sa description")
ok(etw_reseau.version_dans("<Description>Lancé par NEXUS</Description>") == 1, "tâche sans version : la toute première")
script = etw_reseau._script_demarrer() + etw_reseau._script_activer("PC\\moi") + etw_reseau._script_desactiver()
ok("Add-Type" not in script, "aucun code compilé dans le dossier temporaire (pas d'Add-Type)")
ok("$env:PSModulePath = [IO.Path]::Combine($PSHOME, 'Modules')" in etw_reseau._script_demarrer(), "modules PowerShell cherchés dans Windows seulement")
ok(f"[v{etw_reseau.TACHE_VERSION}]" in etw_reseau._script_activer("PC\\moi"), "la tâche créée porte sa version")
activer = etw_reseau._script_activer("PC\\moi")
ok("EncodedCommand" not in activer and "-File" in activer, "la tâche lance un script en clair (pas de script encodé, bloqué par Defender)")
ok(
    etw_reseau.fichier_script().lower().startswith(os.environ.get("ProgramW6432", os.environ.get("ProgramFiles", "")).lower()),
    "script de la tâche dans Program Files (protégé)",
)
lancees = []
for version, attendu in ((None, "inactif"), (1, "a_mettre_a_jour")):
    e = etw_reseau.Ecoute(tache_version=lambda cache_s=15, v=version: v, lancer_tache=lambda: lancees.append(1))
    e.demarrer()
    ok(e.etat() == attendu and e._thread is None and not lancees, f"tâche {version} : {attendu}, rien n'est lancé")


class FausseEcoute:
    def __init__(self):
        self.compte, self.statut, self.demarre, self.arrete = {}, "ok", 0, 0

    def demarrer(self):
        self.demarre += 1

    def arreter(self):
        self.arrete += 1

    def etat(self):
        return self.statut

    def releve(self):
        c, self.compte = self.compte, {}
        return c


ec = FausseEcoute()
noms = {100: "chrome.exe", 101: "chrome.exe", 200: "steam.exe", 300: "discord.exe"}
m = trafic.TraficMonitor(lambda: None, lambda: pc, chercher=sans.chercher, lire=sans.lire, apps=ec, noms=lambda: dict(noms))
m._thread = threading.current_thread()  # state() ne lance pas les relevés automatiques : le test les fait lui-même
m.tick(reprise=True)
ok(m.apps_liste == [] and ec.demarre == 1, "applis : premier relevé = point de départ, lecture démarrée")
ec.compte = {100: [3_000_000, 10_000], 101: [1_000_000, 0], 200: [9_000_000, 50_000], 300: [100, 0], 4: [600_000, 0], 999: [700_000, 0]}
m._apps_t -= 1.0
m.tick()
noms_liste = [a["nom"] for a in m.state()["apps"]["liste"]]
ok(noms_liste[:2] == ["steam.exe", "chrome.exe"], f"applis classées par débit, chrome.exe regroupé ({noms_liste})")
ok(len(noms_liste) == trafic.APPS_MAX and "discord.exe" in noms_liste, f"toujours 5 applis, même presque muettes ({noms_liste})")
ok("Système (Windows)" in noms_liste and "Processus fermé" in noms_liste, "pid 4 = Système, pid inconnu = processus fermé")
chrome = next(a for a in m.apps_liste if a["nom"] == "chrome.exe")
ok(3_900_000 < chrome["rx"] < 4_100_000, f"débit chrome.exe : environ 4 Mo/s ({chrome['rx']})")
ok(m.state()["apps"]["statut"] == "ok" and len(m.state()["apps"]["liste"]) == trafic.APPS_MAX, "réponse de l'API : statut et 5 applis")
par_envoi = [a["nom"] for a in m.state("tx")["apps"]["liste"]]
ok(par_envoi[:2] == ["steam.exe", "chrome.exe"] and m.state("tx")["apps"]["tri"] == "tx", f"tri par envoi ({par_envoi})")
ok(m.state("n'importe")["apps"]["tri"] == "rx", "tri inconnu : par réception")
ec.compte = {m._moi: [5_000, 5_000]}
m._apps_t -= 1.0
m.tick()
noms_liste = [a["nom"] for a in m.apps_liste]
ok("NEXUS" in noms_liste, "NEXUS lui-même s'appelle « NEXUS », pas python.exe")
ok("steam.exe" in noms_liste and len(m.state()["apps"]["liste"]) == trafic.APPS_MAX, "appli devenue muette : toujours listée (10 min)")
for _ in range(trafic.LISSAGE):
    m._apps_t -= 1.0
    m.tick()
ok(next(a for a in m.apps_liste if a["nom"] == "steam.exe")["rx"] == 0, "appli muette depuis 3 s : 0 o/s")
m._apps_vus["steam.exe"] -= trafic.APPS_MEMOIRE_S + 1
m._apps_t -= 1.0
m.tick()
ok("steam.exe" not in [a["nom"] for a in m.apps_liste], "appli muette depuis plus de 10 min : retirée")
ec.statut = "inactif"
m.tick()
ok(m.apps_liste == [] and m.state()["apps"]["statut"] == "inactif", "débit par appli pas activé : liste vide, statut inactif")
m.arreter_apps()
ok(ec.arrete == 1, "désactivation : lecture arrêtée")
ok(trafic.TraficMonitor(lambda: None, lambda: pc).state()["apps"]["statut"] == "indisponible", "sans lecteur : indisponible")

print(f"\n{passed} réussi(s), {failed} échec(s)")
sys.exit(1 if failed else 0)
