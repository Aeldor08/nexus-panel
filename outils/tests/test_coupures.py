"""Test : détection des coupures Internet (lan.PingMonitor), sur des mesures simulées.
Une coupure = Internet muet au moins 5 s ET la connexion HTTPS échoue aussi. Une ligne lente (saturée), des pings
bloqués par la box ou une sortie de veille ne sont pas des coupures. Aucun vrai ping, aucun réseau touché.
Usage : python outils/tests/test_coupures.py"""

import sys
from pathlib import Path

BASE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BASE))
import lan

passed = failed = 0


def ok(c, m):
    global passed, failed
    print(("OK   " if c else "ÉCHEC ") + m)
    passed += bool(c)
    failed += not c


BON = {"gateway": 1.0, "cloudflare": 13.0, "google": 14.0}
LENT = {"gateway": 1.0, "cloudflare": 1500.0, "google": None}
MUET = {"gateway": 1.0, "cloudflare": None, "google": None}
TOUT_MUET = {"gateway": None, "cloudflare": None, "google": None}


def moniteur(https_ok=False):
    appels = []

    def joignable():
        appels.append(1)
        return https_ok

    return lan.PingMonitor(demarrer=False, joignable=joignable), appels


def jouer(m, mesures, t=1000.0, pas=1.0):
    """Une mesure par seconde : [(res, nombre de secondes), …] ; renvoie l'heure de fin."""
    for res, n in mesures:
        for _ in range(n):
            m.noter(t, res, maintenant=lambda t=t: t)
            t += pas
    return t


# 1. Ligne saturée (réponses lentes) : pas une coupure, notée à part
m, appels = moniteur()
jouer(m, [(BON, 3), (LENT, 12), (BON, 3)])
ok(not m.outages, "ligne lente (1,5 s) : aucune coupure")
ok(len(m.saturations) == 1 and m.saturations[0]["end"] is not None, "ligne lente : une saturation notée, puis close")
ok(not appels, "ligne lente : pas de vérification HTTPS")

# 2. Micro-trou de 4 s : ignoré (seuil 5 s)
m, appels = moniteur()
jouer(m, [(BON, 3), (MUET, 4), (BON, 3)])
ok(not m.outages and not appels, "4 s sans réponse : rien")

# 3. Vraie coupure : muet 10 s, HTTPS en échec aussi
m, appels = moniteur(https_ok=False)
t = jouer(m, [(BON, 2), (MUET, 10)])
ok(len(m.outages) == 1 and m.outages[0]["end"] is None, "coupure de 10 s : notée (en cours)")
ok(m.state()["internet_down"], "état : Internet coupé")
ok(m.outages[0]["start"] == 1002.0 and m.outages[0]["box_ok"], "coupure : début au premier silence, box joignable")
ok(len(appels) == 1, "une seule vérification HTTPS par coupure")
jouer(m, [(BON, 2)], t=t)
ok(m.outages[0]["end"] == t and not m.state()["internet_down"], "retour d'Internet : coupure close")

# 4. Pings bloqués par la box mais HTTPS passe : pas une coupure (revérifié toutes les 5 s)
m, appels = moniteur(https_ok=True)
jouer(m, [(MUET, 16)])
ok(not m.outages, "pings bloqués, Internet joignable en HTTPS : aucune coupure")
ok(len(appels) == 3, f"pings bloqués : revérification toutes les 5 s ({len(appels)} vérifications en 16 s)")

# 5. Sortie de veille : trou de 8 h entre deux mesures, puis 10 s sans réseau le temps du réveil
m, appels = moniteur()
t = jouer(m, [(BON, 3)])
t = jouer(m, [(TOUT_MUET, 10), (BON, 3)], t=t + 8 * 3600)
ok(not m.outages and not appels, "sortie de veille : les secondes de reconnexion ne comptent pas")
# … mais une vraie coupure après le délai de grâce est bien vue
t = jouer(m, [(TOUT_MUET, lan.GRACE_REVEIL_S + 10)], t=t)
ok(len(m.outages) == 1 and not m.outages[0]["box_ok"], "après le réveil : vraie coupure notée (box muette aussi)")

# 6. Coupure en cours quand le PC s'endort : close à la dernière mesure avant la veille
m, appels = moniteur()
t = jouer(m, [(MUET, 8)])
fin_avant_veille = t - 1
jouer(m, [(BON, 2)], t=t + 3600)
ok(m.outages and m.outages[0]["end"] == fin_avant_veille, "veille pendant une coupure : close avant la veille")

# 7. L'état exposé au panel
st = m.state()
ok("saturations" in st and "ligne_saturee" in st and "outages" in st, "état : coupures et saturations exposées")

# Box introuvable au lancement (réseau pas encore prêt) : recherchée à nouveau toutes les 10 s, pas 5 min plus tard
import threading
import time

recherches, trouvee = [], threading.Event()
_gw, _ping, _absente = lan.default_gateway, lan.ping, lan.BOX_ABSENTE_S
ok(lan.BOX_ABSENTE_S <= 15 < lan.BOX_RELIRE_S and lan.SCAN_ERREUR <= 60, "réseau absent : nouveaux essais rapprochés (box et appareils)")


def passerelle():
    recherches.append(1)
    if len(recherches) >= 3:
        trouvee.set()
        return "192.0.2.1"
    return None


lan.default_gateway, lan.ping, lan.BOX_ABSENTE_S = passerelle, lambda ip, t=0: 1.0, 0.1
m = lan.PingMonitor(joignable=lambda: True)
trouvee.wait(10)
time.sleep(1.5)
ok(m.gateway == "192.0.2.1" and m.targets[0][2] == "192.0.2.1", f"box trouvée dès que le réseau est prêt ({len(recherches)} recherches)")
ok(len(recherches) == 3, "box trouvée : plus relue toutes les 10 s")
lan.default_gateway, lan.ping, lan.BOX_ABSENTE_S = _gw, _ping, _absente

print(f"{passed} tests réussis, {failed} échec(s)")
sys.exit(1 if failed else 0)
