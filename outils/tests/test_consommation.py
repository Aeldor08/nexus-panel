"""Test : consommation électrique estimée (consommation.py) : wattheures par heure et par appli, forfait, capteurs
muets, coût en euros désactivé par défaut. Base temporaire, aucune donnée touchée.
Usage : python outils/tests/test_consommation.py"""

import datetime as dt
import os
import sys
import tempfile
from pathlib import Path

BASE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BASE))
TMP = tempfile.TemporaryDirectory(prefix="nexus-conso-", ignore_cleanup_errors=True)
RACINE = Path(TMP.name).resolve()  # nom long (TEMP en 8.3 sur la CI)
os.environ["NEXUS_DATA_DIR"] = str(RACINE)
import consommation as C
import db
import statistiques as S

assert str(db.DB_FILE).startswith(str(RACINE)), db.DB_FILE
passed = failed = 0


def ok(c, m):
    global passed, failed
    print(("OK   " if c else "ÉCHEC ") + m)
    passed += bool(c)
    failed += not c


def pres(a, b):
    return abs(a - b) < 0.01


def refuse(m, **k):
    try:
        C.regler(**k)
        ok(False, m)
    except ValueError:
        ok(True, m)


r = C.reglages()
ok(r == {"cout": False, "prix_kwh": 0.20, "reste_w": 50}, f"coût en euros désactivé par défaut ({r})")
now = dt.datetime(2026, 3, 10, 1, 30)
ok(C.report("24h", now)["total_wh"] == 0, "base vide : zéro, sans erreur")

# --- une heure de jeu à 100 W + 200 W hier à 22 h, puis 30 min inactives cette nuit, processeur muet
c = db.conn()
for _ in range(360):
    C.noter(c, "2026-03-09", 22, 10, 100, 200, ("Mon Jeu", "jeu"))
for _ in range(180):
    C.noter(c, "2026-03-10", 1, 10, None, 20, C.INACTIF)
rep = C.report("24h", now)
ok(
    len(rep["points"]) == 24 and (rep["points"][-1]["jour"], rep["points"][-1]["heure"]) == ("2026-03-10", 1),
    "24 h : 24 points, le dernier est l'heure en cours",
)
p22 = next(p for p in rep["points"] if p["heure"] == 22)
ok(pres(p22["cpu_wh"], 100) and pres(p22["gpu_wh"], 200) and pres(p22["reste_wh"], 50), f"1 h à 100 W + 200 W + forfait 50 W ({p22})")
ok(pres(rep["total_wh"], 350 + 10 + 25), f"total des 24 h, à cheval sur deux jours ({rep['total_wh']:.1f} Wh)")
ok(pres(sum(a["wh"] for a in rep["applis"]), rep["total_wh"]) and rep["applis"][0]["nom"] == "Mon Jeu", "la somme des applis fait le total")
ok(pres(rep["cpu_manque"], 1 / 3) and rep["gpu_manque"] == 0, f"processeur muet signalé, pas compté comme mesuré ({rep['cpu_manque']:.2f})")
ok("prix_kwh" not in rep, "aucun prix envoyé tant que l'option est désactivée")
ok(C.report("24h", now + dt.timedelta(hours=21))["total_wh"] < 40, "21 h plus tard, l'heure de jeu est sortie des 24 h")
r7 = C.report("7j", now)
ok(len(r7["points"]) == 7 and pres(r7["points"][-2]["total_wh"], 350) and pres(r7["points"][-1]["total_wh"], 35), "7 jours : un point par jour")
ok(len(C.report("30j", now)["points"]) == 30 and C.report("n'importe quoi", now)["periode"] == "24h", "30 jours ; période inconnue : 24 h")

# --- réglages
C.regler(cout=True, prix_kwh="0,25", reste_w=100)
rep = C.report("7j", now)
ok(rep["prix_kwh"] == 0.25 and pres(rep["reste_wh"], 150), "option activée : prix envoyé (virgule acceptée) ; forfait appliqué au passé")
refuse("prix négatif refusé", prix_kwh=-1)
refuse("prix illisible refusé", prix_kwh="abc")
refuse("prix « nan » refusé", prix_kwh="nan")
refuse("forfait démesuré refusé, rien d'enregistré", cout=False, reste_w=9999)
ok(C.reglages()["cout"] is True, "un réglage refusé ne change pas les autres")
C.noter(c, "2026-03-10", 1, 10, 99999, -5, C.AUTRES)
ok(pres(C.jour("2026-03-10")["cpu_wh"], 0), "watts impossibles ignorés")

# --- service de statistiques : watts reçus, appli attribuée, pause, effacement
S.clear_all()
t = S.Tracker(puissance=lambda: (90.0, 180.0))
jour = dt.date.today()
t0 = dt.datetime.combine(jour, dt.time(10, 0)).timestamp()
mesure = {"actif": True, "conso": ("Mon Jeu", "jeu"), "applis": [{"nom": "Mon Jeu", "categorie": "jeu"}, {"nom": "Spotify", "categorie": "musique"}]}
t.tick(now=t0, sample=mesure)
t.tick(now=t0 + 10, sample=mesure)
d = S.day_detail(jour.isoformat())["conso"]
ok(pres(d["cpu_wh"], 90 * 20 / 3600) and [a["nom"] for a in d["applis"]] == ["Mon Jeu"], "une seule appli porte la consommation du moment")
db.set_setting("stats_pause", True)
t.tick(now=t0 + 20, sample=mesure)
ok(pres(C.jour(jour.isoformat())["duree_s"], 20), "en pause : rien n'est compté")
db.set_setting("stats_pause", False)

mp = {"jeu.exe": {"nom": "Mon Jeu", "categorie": "jeu"}, "chrome.exe": {"nom": "Chrome", "categorie": "navigation"}}
q = t._appli_conso
ok(q("chrome.exe", mp, set(), None, {}, True) == ("Chrome", "navigation"), "appli connue au premier plan")
ok(q("banque-privee.exe", mp, set(), None, {}, True) == C.AUTRES, "appli inconnue : « Autres applis », son nom n'est pas enregistré")
ok(q("chrome.exe", mp, set(), None, {}, False) == C.INACTIF, "PC inactif")
ok(q("javaw.exe", mp, {"Wakfu"}, None, {}, True) == ("Wakfu", "jeu"), "jeu Java reconnu")
ok(q("redm.exe", mp, set(), "RedM.exe", {("RedM", "jeu"): True}, True) == ("RedM", "jeu"), "jeu reconnu par le mode jeu")
S.clear_all()
ok(C.jour(jour.isoformat())["duree_s"] == 0, "« Tout effacer » efface aussi la consommation")

print(f"\n{passed} OK, {failed} échec(s)")
sys.exit(1 if failed else 0)
