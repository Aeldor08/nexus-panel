"""Tests du réseau local (lan.py) sans réseau : note de qualité de la connexion, statistiques de ping (moyenne, gigue,
pertes), lecture de la passerelle (route print) et de la table ARP (arp -a), choix du réseau local, scan des appareils
(en ligne / hors ligne, nom, MAC aléatoire, tri), renommer / oublier un appareil.
Faux ping, faux sous-processus, faux psutil, faux stockage : aucun paquet envoyé, aucune donnée touchée.
Usage : python outils/tests/test_lan.py"""

import ipaddress
import socket
import sys
import threading
from pathlib import Path
from types import SimpleNamespace as NS

BASE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BASE))
import lan

vrai_ping = lan.ping  # gardé avant de le remplacer par un faux ping pour le scan
passed = failed = 0


def ok(c, m):
    global passed, failed
    print(("OK   " if c else "ÉCHEC ") + m)
    passed += bool(c)
    failed += not c


def M(octets, sep="-"):
    """Adresse MAC fictive écrite avec des espaces (le scan des données personnelles ne la prend pas pour une vraie)."""
    return sep.join(octets.split())


# ---- Note de qualité --------------------------------------------------------------------------
q = lan._quality(12, 1, 0, False)
ok(q == {"grade": "excellente", "label": "Excellente", "score": 100}, f"fibre (12 ms, sans gigue ni perte) : excellente ({q})")
q = lan._quality(45, 4, 0, False)
ok(q["grade"] == "bonne" and q["score"] == 81, f"ADSL correcte (45 ms) : bonne ({q})")
q = lan._quality(30, 2, 5, False)
ok(q["grade"] == "moyenne" and q["score"] == 62, f"5 % de pertes : moyenne ({q})")
q = lan._quality(400, 80, 50, False)
ok(q["grade"] == "mauvaise" and q["score"] == 0, f"ligne catastrophique : mauvaise, score jamais négatif ({q})")
ok(lan._quality(None, None, None, False)["grade"] == "inconnu", "aucune mesure : « mesure en cours »")
ok(lan._quality(10, 0, 0, True)["grade"] == "coupure", "Internet coupé : prioritaire sur le reste")
ok(lan._quality(15, None, None, False)["score"] == 100, "gigue / pertes inconnues : non pénalisées")

# ---- Statistiques de ping ----------------------------------------------------------------------
st = lan.PingMonitor._stats([10.0, 14.0, None, 12.0])
ok(st["last"] == 12.0 and st["avg"] == 12.0 and st["min"] == 10.0 and st["max"] == 14.0, f"ping : dernier, moyenne, min, max ({st})")
ok(st["jitter"] == 3.0, f"ping : gigue = écart moyen entre réponses successives ({st['jitter']})")
ok(st["loss"] == 25.0, f"ping : 1 perte sur 4 = 25 % ({st['loss']})")
st = lan.PingMonitor._stats([None, None])
ok(st["avg"] is None and st["jitter"] is None and st["loss"] == 100.0 and st["last"] is None, "ping : rien ne répond -> 100 % de pertes")
st = lan.PingMonitor._stats([])
ok(st["loss"] is None and st["last"] is None, "ping : pas encore de mesure -> tout à None")
ok(lan.PingMonitor._stats([20.0])["jitter"] is None, "ping : une seule réponse -> gigue inconnue")

# ---- État : la qualité vient d'Internet, pas de la box -------------------------------------------
m = lan.PingMonitor(demarrer=False, joignable=lambda: True)
t = 1000.0
for i in range(70):
    m.noter(t + i, {"gateway": 1.0 if i % 2 else 30.0, "cloudflare": 12.0, "google": 40.0 if i % 2 else 20.0}, maintenant=lambda i=i: t + i)
e = m.state()
cibles = {x["key"]: x for x in e["targets"]}
ok(len(cibles["cloudflare"]["history"]) == 70, "historique complet gardé (5 min)")
ok(cibles["google"]["avg"] == 30.0 and cibles["google"]["jitter"] == 20.0, "statistiques sur la dernière minute")
ok(e["quality"]["grade"] == "excellente", f"qualité : meilleure cible Internet retenue, box ignorée ({e['quality']})")
ok(not e["internet_down"] and not e["ligne_saturee"], "pas de coupure ni de saturation")
ok(cibles["gateway"]["ip"] is None and cibles["cloudflare"]["ip"] == "1.1.1.1", "cibles : Cloudflare et Google par IP")

# ---- Passerelle par défaut (route print) ---------------------------------------------------------
ROUTE = """===========================================================================
IPv4 Table de routage
===========================================================================
Itinéraires actifs :
Destination réseau    Masque réseau  Adr. passerelle   Adr. interface Métrique
          0.0.0.0          0.0.0.0     On-link        198.51.100.2     5
          0.0.0.0          0.0.0.0      192.0.2.254    192.0.2.20     25
===========================================================================
"""
lan.subprocess.run = lambda *a, **k: NS(stdout=ROUTE, returncode=0)
ok(lan.default_gateway() == "192.0.2.254", "passerelle : ligne 0.0.0.0, « On-link » (VPN) ignoré")
lan.subprocess.run = lambda *a, **k: NS(stdout="Aucune route\n", returncode=0)
ok(lan.default_gateway() is None, "passerelle : aucune route -> None")


def plante(*a, **k):
    raise FileNotFoundError("route")


lan.subprocess.run = plante
ok(lan.default_gateway() is None, "passerelle : commande absente -> None, pas de plantage")

# ---- Table ARP (arp -a) --------------------------------------------------------------------------
ARP = f"""
Interface : 192.0.2.20 --- 0x7
  Adresse Internet      Adresse physique      Type
  192.0.2.254         {M("a4 3e 51 00 11 22")}     dynamique
  192.0.2.30          {M("3A 10 5B 00 AA BB", ":")}     dynamique
  192.0.2.255         {M("ff ff ff ff ff ff")}     statique
  224.0.0.22            {M("01 00 5e 00 00 16")}     statique
  239.255.255.250       {M("01 00 5e 7f ff fa")}     statique
  192.0.2.40          {M("ff ff ff ff ff ff")}     statique
"""
lan.subprocess.run = lambda *a, **k: NS(stdout=ARP, returncode=0)
arp = lan._arp_table()
ok(arp == {"192.0.2.254": M("a4 3e 51 00 11 22"), "192.0.2.30": M("3a 10 5b 00 aa bb")}, f"ARP : diffusion et multicast ignorés, MAC normalisées ({arp})")
lan.subprocess.run = plante
ok(lan._arp_table() == {}, "ARP : commande absente -> table vide")

# ---- Réseau local ---------------------------------------------------------------------------------
lan.default_gateway = lambda: "192.0.2.254"
lan.psutil.net_if_addrs = lambda: {
    "Loopback": [NS(family=socket.AF_INET, address="127.0.0.1", netmask="255.0.0.0")],
    "vEthernet (WSL)": [NS(family=socket.AF_INET, address="198.18.0.1", netmask="255.255.240.0")],
    "Ethernet": [
        NS(family=lan.psutil.AF_LINK, address=M("AA BB CC 00 00 01", ":"), netmask=None),
        NS(family=socket.AF_INET, address="192.0.2.20", netmask="255.255.255.0"),
    ],
}
r = lan._local_network()
ok(r == ("192.0.2.20", M("aa bb cc 00 00 01"), ipaddress.IPv4Network("192.0.2.0/24")), f"réseau local : celui de la passerelle, pas WSL ({r})")
lan.default_gateway = lambda: "203.0.113.1"
ok(lan._local_network() is None, "réseau local : passerelle sur aucune interface -> None")

# ---- Nom des appareils ----------------------------------------------------------------------------
noms = {"192.0.2.30": "telephone.home", "192.0.2.31": "nas.lan", "192.0.2.32": "192.0.2.32"}


def resolution(ip):
    if ip not in noms:
        raise socket.herror("inconnu")
    return noms[ip], [], [ip]


lan.socket.gethostbyaddr = resolution
ok(lan._hostname("192.0.2.30") == "telephone" and lan._hostname("192.0.2.31") == "nas", "nom : suffixes .home / .lan retirés")
ok(lan._hostname("192.0.2.32") is None and lan._hostname("192.0.2.99") is None, "nom : IP renvoyée telle quelle ou inconnue -> None")

# ---- Scan des appareils ---------------------------------------------------------------------------
enregistre = {}
lan.store = NS(load=lambda k, d=None: d, save=lambda k, v: enregistre.__setitem__(k, {m: dict(x) for m, x in v.items()}))


def scanner(connus=None):
    sc = lan.LanScanner.__new__(lan.LanScanner)  # sans le fil de scan automatique
    sc._lock, sc._gateway, sc._paused, sc._manual, sc._scanning = threading.Lock(), lambda: "192.0.2.254", lambda: False, False, False
    sc.last_scan, sc.error, sc.devices, sc.known = None, None, {}, connus or {}
    return sc


reseau = ("192.0.2.20", M("aa bb cc 00 00 01"), ipaddress.IPv4Network("192.0.2.0/24"))
lan._local_network = lambda: reseau
pings = {"192.0.2.254": 1.2, "192.0.2.30": 8.0, "192.0.2.50": 3.0}
interroges = []


def faux_ping(ip, timeout_ms=1000):
    interroges.append(ip)
    return pings.get(ip)


lan.ping = faux_ping
lan._arp_table = lambda: {"192.0.2.254": M("a4 3e 51 00 11 22"), "192.0.2.30": M("3a 10 5b 00 aa bb"), "203.0.113.5": M("00 11 22 33 44 55")}
lan._hostname = lambda ip: {"192.0.2.30": "telephone", "192.0.2.254": "box"}.get(ip)
lan.time.time = lambda: 5000.0
vieux = {M("00 de ad be ef 00"): {"first_seen": 100.0, "last_seen": 200.0, "last_ip": "192.0.2.77", "label": "Imprimante"}}
sc = scanner(vieux)
sc._scan()
ok(len(interroges) == 254, f"scan : les 254 adresses du /24 interrogées ({len(interroges)})")
ok(
    set(sc.devices) == {M("a4 3e 51 00 11 22"), M("3a 10 5b 00 aa bb"), M("aa bb cc 00 00 01"), "ip:192.0.2.50"},
    f"scan : appareils en ligne ({sorted(sc.devices)})",
)
ok(M("00 11 22 33 44 55") not in sc.known, "scan : entrée ARP d'un autre réseau ignorée")
ok(sc.devices["ip:192.0.2.50"]["rtt"] == 3.0, "scan : répond au ping sans être dans l'ARP -> gardé par son IP")
ok(sc.devices[M("aa bb cc 00 00 01")]["is_self"] and sc.devices[M("a4 3e 51 00 11 22")]["is_gateway"], "scan : ce PC et la box reconnus")
ok(
    sc.known[M("3a 10 5b 00 aa bb")]["first_seen"] == 5000.0 and sc.known[M("3a 10 5b 00 aa bb")]["hostname"] == "telephone",
    "scan : nouvel appareil daté et nommé",
)
ok(sc.network == "192.0.2.0/24" and sc.last_scan == 5000.0 and not sc._scanning, "scan : réseau et heure notés, scan terminé")
ok(M("00 de ad be ef 00") in enregistre["devices"] and len(enregistre["devices"]) == 5, "scan : appareils connus enregistrés (anciens compris)")

e = sc.state()
ordre = [d["mac"] for d in e["devices"]]
ok(ordre[:2] == [M("a4 3e 51 00 11 22"), M("aa bb cc 00 00 01")], f"liste : box d'abord, puis ce PC ({ordre})")
ok(ordre[-1] == M("00 de ad be ef 00"), "liste : appareils hors ligne à la fin")
ok(ordre[2:4] == [M("3a 10 5b 00 aa bb"), "ip:192.0.2.50"], "liste : autres appareils en ligne triés par IP")
par_mac = {d["mac"]: d for d in e["devices"]}
imprimante = par_mac[M("00 de ad be ef 00")]
ok(not imprimante["online"] and imprimante["ip"] == "192.0.2.77" and imprimante["label"] == "Imprimante", "hors ligne : dernière IP et nom gardés")
ok(par_mac[M("3a 10 5b 00 aa bb")]["private_mac"], "MAC aléatoire (téléphone) repérée")
ok(not par_mac[M("a4 3e 51 00 11 22")]["private_mac"] and not par_mac["ip:192.0.2.50"]["private_mac"], "MAC du constructeur / sans MAC : pas aléatoire")

ok(sc.rename(M("3a 10 5b 00 aa bb"), "Téléphone d'Alex") and sc.state()["devices"][2]["label"] == "Téléphone d'Alex", "renommer un appareil")
ok(sc.rename(M("3a 10 5b 00 aa bb"), "") and "label" not in sc.known[M("3a 10 5b 00 aa bb")], "nom vide : nom retiré")
ok(not sc.rename(M("ff 00 00 00 00 00"), "x"), "renommer un appareil inconnu : refusé")
ok(not sc.forget(M("3a 10 5b 00 aa bb")), "oublier un appareil en ligne : refusé")
ok(sc.forget(M("00 de ad be ef 00")) and M("00 de ad be ef 00") not in enregistre["devices"], "oublier un appareil hors ligne : retiré et enregistré")
ok(not sc.forget(M("00 de ad be ef 00")), "oublier deux fois : refusé")

# Rescan : l'appareil parti passe hors ligne, sa date de 1re apparition ne bouge pas
pings.pop("192.0.2.30")
lan._arp_table = lambda: {"192.0.2.254": M("a4 3e 51 00 11 22")}
lan.time.time = lambda: 6000.0
sc._scan()
tel = next(d for d in sc.state()["devices"] if d["mac"] == M("3a 10 5b 00 aa bb"))
ok(not tel["online"] and tel["first_seen"] == 5000.0 and tel["last_seen"] == 5000.0, "rescan : appareil parti hors ligne, dates conservées")

# Erreurs
lan._local_network = lambda: None
try:
    scanner()._scan()
    ok(False, "sans réseau local : une erreur claire")
except RuntimeError as exc:
    ok("aucun réseau local" in str(exc), "sans réseau local : erreur claire")
lan._local_network = lambda: ("198.18.0.2", M("aa bb cc 00 00 02"), ipaddress.IPv4Network("198.18.0.0/16"))
interroges.clear()
try:
    scanner()._scan()
    ok(False, "réseau /16 : refusé")
except RuntimeError as exc:
    ok("trop grand" in str(exc) and not interroges, "réseau /16 (65 000 adresses) : refusé sans rien pinguer")

# ---- Ping : adresse invalide ----------------------------------------------------------------------
ok(vrai_ping("pas une ip") is None and vrai_ping("999.1.1.1") is None, "ping : adresse invalide -> None, aucun envoi")

print(f"{passed} tests réussis, {failed} échec(s)")
sys.exit(1 if failed else 0)
