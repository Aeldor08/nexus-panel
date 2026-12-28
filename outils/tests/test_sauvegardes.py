"""Test : sauvegardes quotidiennes et restauration (sauvegardes.py), réglages des alertes (alertes.py), historique des
températures (temperatures.py). Dossier temporaire, aucune donnée touchée.
Usage : python outils/tests/test_sauvegardes.py"""

import datetime as dt
import json
import os
import sqlite3
import sys
import tempfile
import threading
import time
from pathlib import Path

BASE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BASE))
TMP = tempfile.TemporaryDirectory(prefix="nexus-sauv-", ignore_cleanup_errors=True)
RACINE = Path(TMP.name).resolve()  # nom long (TEMP en 8.3 sur la CI)
os.environ["NEXUS_DATA_DIR"] = str(RACINE)
import alertes
import bot
import config
import db
import sauvegardes as V
import statistiques
import stats
import store
import temperatures as T

assert str(db.DB_FILE).startswith(str(RACINE)) and str(V.DOSSIER).startswith(str(RACINE)), db.DB_FILE
passed = failed = 0


def ok(c, m):
    global passed, failed
    print(("OK   " if c else "ÉCHEC ") + m)
    passed += bool(c)
    failed += not c


def refuse(m, f, *a):
    try:
        f(*a)
        ok(False, m)
    except ValueError as exc:
        ok(True, f"{m} ({exc})")


def journal(texte):
    db.conn().execute("INSERT INTO journal(jour, texte, modifie) VALUES('2026-03-01', ?, 0) ON CONFLICT(jour) DO UPDATE SET texte = excluded.texte", (texte,))


def lire():
    r = db.conn().execute("SELECT texte FROM journal WHERE jour = '2026-03-01'").fetchone()
    return r and r["texte"]


# --------------------------------------------------------------- sauvegardes
db.migrate()
journal("premier")
store.save("agenda", {"format": 2, "events": [{"id": "a", "title": "Dentiste"}], "todos": [], "notes": []})
(V.PHOTOS / "mini").mkdir(parents=True)
(V.PHOTOS / "p1.jpg").write_bytes(b"photo 1")
(V.PHOTOS / "mini" / "p1.webp").write_bytes(b"mini 1")
(RACINE / "config.json").write_text("{}", encoding="utf-8")

ok(V.a_faire(), "rien aujourd'hui : une sauvegarde est à faire")
n1 = V.verifier_jour()
d1 = V.DOSSIER / n1
ok(bool(n1) and not V.a_faire() and V.verifier_jour() is None, "sauvegarde du jour faite, une seule fois")
ok(V.a_faire(dt.datetime.now() + dt.timedelta(days=1)), "le lendemain : une nouvelle est à faire")
ok((d1 / "souvenirs" / "p1.jpg").read_bytes() == b"photo 1" and (d1 / "souvenirs" / "mini" / "p1.webp").exists(), "photos et miniatures gardées")
ok(os.path.samefile(d1 / "souvenirs" / "p1.jpg", V.PHOTOS / "p1.jpg"), "photos : lien physique, pas de place en plus")
ok(not (d1 / "config.json").exists() and not (d1 / "remote.json").exists(), "ni configuration ni appareils appairés dans la copie")
ok(not list(d1.glob("nexus.db-*")), "base en un seul fichier")
ok(V.liste()[0]["photos"] == 1, "nombre de photos noté")

# --- on change tout, puis on restaure pendant que d'autres fils écrivent dans la base
journal("deuxième")
store.save("agenda", {"format": 2, "events": [], "todos": [], "notes": []})
(V.PHOTOS / "p1.jpg").unlink()
(V.PHOTOS / "p2.jpg").write_bytes(b"photo 2")
stop, erreurs, tours = threading.Event(), [], [0]


def ecrire():
    while not stop.is_set():
        try:
            db.set_setting("essai", time.time())
            tours[0] += 1
        except Exception as exc:
            erreurs.append(repr(exc))
        time.sleep(0.002)


fils = [threading.Thread(target=ecrire) for _ in range(3)]
[f.start() for f in fils]
r = V.restaurer(n1)
time.sleep(0.2)
stop.set()
[f.join() for f in fils]
ok(lire() == "premier", "journal remis comme avant (connexion restée ouverte)")
ok(not erreurs and tours[0] > 10, f"écritures en cours pendant la restauration : aucune erreur ({tours[0]} écritures, {erreurs[:1]})")
ok(store.load("agenda")["events"][0]["title"] == "Dentiste", "agenda remis")
ok((V.PHOTOS / "p1.jpg").read_bytes() == b"photo 1" and (V.PHOTOS / "p2.jpg").exists(), "photo supprimée revenue, photo récente gardée")
ok(db.conn().execute("PRAGMA integrity_check").fetchone()[0] == "ok", "base intègre après restauration")
ok(db.conn().execute("PRAGMA journal_mode").fetchone()[0] == "wal", "base toujours en mode WAL")
ok(V.liste()[0]["genre"] == "avant", "l'état d'avant est sauvegardé")
V.restaurer(r["avant"])
ok(lire() == "deuxième" and store.load("agenda")["events"] == [], "retour en arrière possible")

# --- services qui gardent leurs données en mémoire
vus = []
V.RECHARGER["launcher.json"] = vus.append
store.save("launcher", {"apps": [], "hidden": ["x"]})
n2 = V.creer()
V.restaurer(n2)
ok(len(vus) == 1 and json.loads(vus[0])["hidden"] == ["x"], "service prévenu avec le contenu restauré")
V.RECHARGER.clear()

# --- ancien schéma : les migrations sont rejouées
con = sqlite3.connect(V.DOSSIER / n2 / "nexus.db")
con.executescript("DROP TABLE temp_heure; DROP TABLE temp_appli; DROP TABLE temp_minute; PRAGMA user_version = 5;")
con.close()
V.restaurer(n2)
ok(db.conn().execute("PRAGMA user_version").fetchone()[0] == db.VERSION, "sauvegarde d'un ancien schéma : mise à niveau")
ok(db.conn().execute("SELECT COUNT(*) FROM temp_heure").fetchone()[0] == 0, "tables manquantes recréées")

# --- refus, sans rien toucher
journal("intact")
refuse("chemin piégé refusé", V.restaurer, "..\\..\\data")
refuse("sauvegarde absente refusée", V.restaurer, "2020-01-01_00-00-00")
con = sqlite3.connect(V.DOSSIER / n2 / "nexus.db")
con.execute(f"PRAGMA user_version = {db.VERSION + 1}")
con.close()
refuse("version plus récente refusée", V.restaurer, n2)
(V.DOSSIER / n2 / "agenda.json").write_text("{cassé", encoding="utf-8")
con = sqlite3.connect(V.DOSSIER / n2 / "nexus.db")
con.execute(f"PRAGMA user_version = {db.VERSION}")
con.close()
refuse("agenda illisible refusé", V.restaurer, n2)
(V.DOSSIER / n2 / "nexus.db").write_bytes(b"pas une base" * 500)
refuse("base abîmée refusée", V.restaurer, n2)
ok(lire() == "intact", "données intactes après les refus")

# --- nombre gardé
for i in range(9):
    d = V.DOSSIER / f"2026-01-{i + 1:02d}_10-00-00"
    d.mkdir()
    (d / "infos.json").write_text(json.dumps({"cree": 1e9 + i * 86400, "genre": "auto"}), encoding="utf-8")
(V.DOSSIER / "2026-01-01_11-00-00.encours").mkdir()
V.nettoyer()
autos = [s["nom"] for s in V.liste() if s["genre"] == "auto"]
ok(len(autos) == 7 and n1 in autos and "2026-01-01_10-00-00" not in autos, "les 7 dernières copies automatiques gardées")
ok(not list(V.DOSSIER.glob("*.encours")), "reste d'une copie interrompue effacé")

# --- base abîmée : jamais de copie du jour, les bonnes restent, et « avant » la garde telle quelle
vrai = db.DB_FILE
db.DB_FILE = RACINE / "data" / "abimee.db"
db.DB_FILE.write_bytes(b"SQLite format 3\0" + b"\xff" * 9000)
avant = {s["nom"] for s in V.liste()}
refuse("base abîmée : copie refusée", V.creer, "auto")
ok({s["nom"] for s in V.liste()} == avant, "les bonnes copies restent")
n3 = V.creer("avant")
ok(next(s for s in V.liste() if s["nom"] == n3)["abimee"], "copie « avant » d'une base abîmée : gardée et signalée")
refuse("copie abîmée jamais restaurée", V.restaurer, n3)
db.DB_FILE = vrai

# ------------------------------------------------------------------ alertes
s = alertes.seuils()
ok((s["cpu_temp"], s["gpu_temp"], s["ram_percent"], s["disk_percent"]) == (85, 83, 92, 95), f"seuils par défaut ({s})")
go = 1024**3
disque = [{"mountpoint": "C:\\", "percent": 96, "free": 50 * go}]
gpu = [{"index": 0, "name": "GPU", "temperature": 70}]


def bandeau(cpu, ram=50, d=()):
    return [(a["id"], a["level"]) for a in stats.compute_alerts(cpu, gpu, ram, list(d), [])]


ok(bandeau(84) == [] and bandeau(86) == [("cpu_temp", "warn")] and bandeau(90) == [("cpu_temp", "crit")], "bandeau : mêmes seuils, critique 5 °C plus haut")
alertes.regler({"cpu_temp": 70, "ram_percent": None, "cooldown_minutes": 60})
ok(bandeau(71) == [("cpu_temp", "warn")] and bandeau(50, ram=99) == [], "seuil changé et alerte désactivée, pris en compte tout de suite")
ok(json.loads((RACINE / "config.json").read_text(encoding="utf-8"))["alerts"]["ram_percent"] is None, "enregistré dans config.json")
instant = {"cpu": {"temperature": 71}, "gpu": {"devices": gpu}, "ram": {"percent": 99}, "disks": disque}
suivi = bot.AlertTracker()
ok(sorted(e["key"] for e in suivi.evaluate(instant, alertes.seuils(), 1000)) == ["cpu_temp", "disk_C:\\"], "Discord et Windows : mêmes réglages")
ok(suivi.evaluate(instant, alertes.seuils(), 1000 + 59 * 60) == [], "rappel : pas avant 60 min")
ok("RAM" not in bot.help_fields([], [], alertes.seuils())[-1][1], "/command ne cite que les alertes actives")
alertes.regler({"disk_percent": None})
ok(bandeau(50, d=disque) == [], "alerte disque désactivée")
for m, v in (("trop haut", {"cpu_temp": 200}), ("texte", {"gpu_temp": "chaud"}), ("booléen", {"cpu_temp": True}), ("inconnu", {"autre": 1})):
    refuse(f"valeur refusée : {m}", alertes.regler, v)
ok(alertes.seuils()["cpu_temp"] == 70, "valeur refusée : rien n'est changé")
config.modifier_section("alerts", {"cpu_temp": "n'importe quoi", "check_seconds": None})
ok(alertes.seuils()["cpu_temp"] == 85 and alertes.seuils()["check_seconds"] == 30, "config.json mal rempli à la main : valeur par défaut")

# -------------------------------------------------------------- températures
c = db.conn()
now = dt.datetime(2026, 3, 10, 1, 30)
ok(T.report("24h", now)["cpu_max"] is None, "aucune mesure : pas de zéro inventé")
for t in (60, 80):
    T.noter(c, "2026-03-09", 22, 10, t, t - 10, ("Mon Jeu", "jeu"))
T.noter(c, "2026-03-10", 1, 20, 40, None, ("PC inactif", "autre"))
T.noter(c, "2026-03-10", 1, 10, 0, 999, ("PC inactif", "autre"))
T.noter(c, "2026-03-05", 12, 10, 95, 85, ("Vieux Jeu", "jeu"))
r = T.report("24h", now)
p22 = next(p for p in r["points"] if p["heure"] == 22)
ok(len(r["points"]) == 24 and (p22["cpu_moy"], p22["cpu_max"], p22["gpu_max"]) == (70, 80, 70), f"moyenne et maximum par heure ({p22})")
p1 = r["points"][-1]
ok(p1["cpu_max"] == 40 and p1["gpu_max"] is None, "capteur muet ou valeur impossible : un trou, pas un zéro")
ok(r["cpu_moy"] == 55 and r["cpu_max"] == 80, "moyenne pondérée par le temps mesuré")
ok([j["nom"] for j in r["jeux"]] == ["Mon Jeu"] and r["jeux"][0]["cpu_max"] == 80 and r["repos"]["cpu_max"] == 40, "maximum par jeu, et PC au repos")
r7 = T.report("7j", now)
ok(len(r7["points"]) == 7 and [j["nom"] for j in r7["jeux"]] == ["Vieux Jeu", "Mon Jeu"], "7 jours : le jeu qui chauffe le plus d'abord")
ok(T.jour("2026-03-09")["gpu_max"] == 70, "bilan d'un jour")
trk = statistiques.Tracker(degres=lambda: (66, 55))
trk.tick(now=dt.datetime(2026, 3, 11, 9).timestamp(), sample={"actif": True, "applis": [], "conso": ("Mon Jeu", "jeu")})
ok(T.jour("2026-03-11") == {"cpu_moy": 66, "cpu_max": 66, "gpu_moy": 55, "gpu_max": 55}, "relevé par le service de statistiques")
r = T.report("1h", dt.datetime(2026, 3, 11, 9, 0, 40))
ok(len(r["points"]) == 60 and r["points"][-1]["cpu_max"] == 66 and r["jeux"][0]["nom"] == "Mon Jeu", "1 heure : relevé à la minute par le service")

# --- vues courtes : 1, 5 et 12 heures
base = dt.datetime(2026, 3, 12, 0, 2)  # juste après minuit : la fenêtre passe par la veille


def mesure(il_y_a_min: int, cpu, gpu, appli=("Mon Jeu", "jeu")) -> None:
    q = base - dt.timedelta(minutes=il_y_a_min)
    T.noter(c, q.date().isoformat(), q.hour, 10, cpu, gpu, appli, int(q.timestamp() // 60))


mesure(0, 50, 45)
mesure(0, 70, None, ("PC inactif", "autre"))
mesure(59, 61, 51)
mesure(60, 90, 80)
mesure(290, 91, 81)
mesure(700, 99, 89, ("Vieux Jeu", "jeu"))
r = T.report("1h", base)
ok(len(r["points"]) == 60 and r["points"][0]["cpu_max"] == 61 and r["cpu_max"] == 70, "1 heure : 60 points d'une minute, rien de plus ancien")
ok((r["points"][-1]["cpu_moy"], r["points"][-1]["cpu_max"], r["points"][-1]["gpu_max"]) == (60, 70, 45), "même minute, deux applis : un seul point")
ok(r["points"][30]["cpu_max"] is None and r["repos"]["cpu_max"] == 70, "minute sans mesure : un trou")
r = T.report("5h", base)
ok(len(r["points"]) == 60 and r["points"][1]["t"] - r["points"][0]["t"] == 300 and r["cpu_max"] == 91, "5 heures : un point toutes les 5 minutes")
r = T.report("12h", base)
ok(len(r["points"]) == 72 and r["cpu_max"] == 99 and [j["nom"] for j in r["jeux"]] == ["Vieux Jeu", "Mon Jeu"], "12 heures : un point toutes les 10 minutes")
T.purger(c, int(base.timestamp() // 60) + 24 * 60 - 100)
ok(T.report("12h", base)["cpu_max"] == 90, "détail à la minute : effacé après 24 heures")
ok(T.report("24h", base)["cpu_max"] == 99, "le résumé par heure reste")
statistiques.clear_all()
ok(T.report("12h", base)["cpu_max"] is None, "« Tout effacer » efface aussi le détail à la minute")
ok(T.report("30j", now)["cpu_max"] is None, "« Tout effacer » efface aussi les températures")

print(f"\n{passed} OK, {failed} en échec")
sys.exit(1 if failed else 0)
