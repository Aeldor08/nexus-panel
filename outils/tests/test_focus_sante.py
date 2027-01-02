"""Tests sans navigateur : minuteur Pomodoro (phases, pause, passage, arrêt), temps de focus compté en « travail »
dans les statistiques, journal d'activité (écriture, lecture, filtre, anti-répétition, rotation), capture des
erreurs (fenêtre Santé), classement des processus et fermeture (processus vitaux refusés, NEXUS refusé,
vrai processus de test fermé). Dossier de données temporaire : rien de personnel n'est touché.
Usage : python outils/tests/test_focus_sante.py"""

import io
import json
import subprocess
import sys
import tempfile
import time
from pathlib import Path

BASE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BASE))
import store

store.DATA_DIR = Path(tempfile.mkdtemp(prefix="nexus-test-focus-"))
import activite
import focus as focus_mod
import sante
import statistiques as S
import stats

activite.FICHIER = store.DATA_DIR / "activite.jsonl"
focus_mod.FICHIER = store.DATA_DIR / "focus.json"
passed = failed = 0


def ok(c, m):
    global passed, failed
    print(("OK    " if c else "ÉCHEC ") + m, flush=True)
    passed += bool(c)
    failed += not c


# ---- Pomodoro ------------------------------------------------------------------
horloge = [1_000_000.0]
focus_mod.time.time = lambda: horloge[0]
notes = []
f = focus_mod.Focus(journal=lambda *a, **k: notes.append(a))
e = f.demarrer({"travail_min": 25, "pause_min": 5, "longue_min": 15, "cycles": 2})
ok(e["actif"] and e["phase"] == "travail" and e["reste_s"] == 1500, f"session démarrée : 25 min de travail ({e['reste_s']} s)")
ok(f.en_travail(), "en travail : compté par les statistiques")
horloge[0] += 1500
e = f.etat()
ok(e["phase"] == "pause" and e["seances"] == 1 and abs(e["reste_s"] - 300) < 1, f"après 25 min : pause courte ({e['phase']}, {e['reste_s']} s)")
ok(not f.en_travail(), "pendant la pause : pas compté en travail")
horloge[0] += 300
e = f.etat()
ok(e["phase"] == "travail", "après la pause : retour au travail")
horloge[0] += 100
f.suspendre()
horloge[0] += 10_000  # la suspension fige le temps
e = f.etat()
ok(e["suspendu"] and abs(e["reste_s"] - 1400) < 1 and not f.en_travail(), f"suspendu : temps figé ({e['reste_s']} s)")
f.reprendre()
horloge[0] += 1400
e = f.etat()
ok(e["phase"] == "longue" and e["seances"] == 2, f"2e séance terminée : pause longue ({e['phase']})")
f.passer()
e = f.etat()
ok(e["phase"] == "travail", "« passer » : pause sautée")
horloge[0] += 600
f.passer()  # séance écourtée à 10 min
e = f.etat()
ok(e["phase"] == "pause" and abs(e["travail_s"] - (1500 * 2 + 600)) < 2, f"séance écourtée : seul le temps fait compte ({e['travail_s']} s)")
g = focus_mod.Focus()
ok(g.etat()["actif"] and g.etat()["phase"] == "pause", "état gardé sur le disque (redémarrage du panel)")
f.arreter()
ok(not f.etat()["actif"] and any("terminée" in n[1] for n in notes), "arrêt : noté dans le journal")
r = f.regler({"travail_min": 999, "pause_min": 0, "profil_sobre": False})["reglages"]
ok(r["travail_min"] == 180 and r["pause_min"] == 1 and r["profil_sobre"] is False, f"réglages bornés ({r})")

# passer pendant une suspension : seul le temps fait compte (la séance entière était comptée)
f.demarrer({"travail_min": 25, "pause_min": 5, "longue_min": 15, "cycles": 4})
horloge[0] += 300
f.suspendre()
horloge[0] += 7200
e = f.passer()
ok(e["phase"] == "pause" and abs(e["travail_s"] - 300) < 2 and not e["suspendu"], f"passer pendant une suspension : 5 min comptées ({e['travail_s']} s)")

# session oubliée : arrêtée toute seule, le temps sans personne n'est pas compté
absent = [0.0]
f = focus_mod.Focus(journal=lambda *a, **k: notes.append(a), inactif=lambda: absent[0])


def passe(minutes, present):
    for _ in range(minutes * 2):
        horloge[0] += 30
        absent[0] = 0.0 if present else absent[0] + 30
        f.veiller()


f.demarrer()
passe(40, True)  # 25 min de travail, 5 de pause, 10 de travail
passe(100, False)
ok(f.etat()["actif"], "100 min sans toucher au PC (lecture) : la session continue")
passe(1, True)
avant = f.etat()["travail_s"]
passe(119, False)
ok(f.etat()["actif"], "moins de 2 h sans personne : la session continue")
passe(5, False)
e = f.etat()
ok(not e["actif"] and abs(e["arret"]["travail_s"] - avant) < 180, f"2 h sans personne : arrêtée, compté jusqu'au départ ({avant} s puis {e['arret']})")
ok("arrêtée toute seule" in notes[-1][1], "arrêt automatique noté dans le journal")
f.demarrer({"travail_min": 180, "longue_min": 30})
absent[0] = 0.0
passe(200, False)
ok(f.etat()["actif"], "séances de 3 h : pas coupée au bout de 2 h")
f.demarrer({"travail_min": 25, "longue_min": 15})
passe(10, True)
f = focus_mod.Focus()  # NEXUS redémarre tout de suite…
horloge[0] += 60
ok(f.etat()["actif"], "redémarrage de NEXUS : la session continue")
f.veiller()
f = focus_mod.Focus()
horloge[0] += 10 * 3600  # …ou le PC reste éteint toute la nuit
e = f.etat()
ok(not e["actif"] and abs(e["arret"]["travail_s"] - 660) < 2, f"PC éteint la nuit : session arrêtée, rien compté en plus ({e['arret']})")
f.demarrer()
f.suspendre()
horloge[0] += 86400
f.veiller()
ok(f.etat()["suspendu"], "session suspendue : jamais arrêtée")
f.arreter()

# ---- statistiques : le focus compte en « travail », sans double compte --------------
vrai_iter = S.psutil.process_iter
S.psutil.process_iter = lambda attrs=None: []
S.foreground_process = lambda: "code.exe"
S.idle_seconds = lambda: 9999.0  # personne au clavier (lecture sur papier)
t = S.Tracker(en_focus=lambda: True)
t.mapping = lambda: {"code.exe": {"nom": "VS Code", "categorie": "travail", "ouverte": False}}
s = t.sample()
ok(s["actif"] and s["applis"] == [{"nom": S.FOCUS_NOM, "categorie": "travail"}], f"focus : présent et compté en travail une seule fois ({s['applis']})")
t.en_focus = lambda: False
s = t.sample()
ok(not s["actif"] and s["applis"] == [], "sans focus et inactif : rien de compté")
S.psutil.process_iter = vrai_iter  # (même module psutil que stats.py)

# ---- journal d'activité ------------------------------------------------------------------
activite.noter("deck", "Verrouiller", "ok", "", "127.0.0.1", "web")
activite.noter("appareil", "appareil non appairé", "refusé", "/api/stats", "192.168.1.50", unique_s=600)
activite.noter("appareil", "appareil non appairé", "refusé", "/api/stats", "192.168.1.50", unique_s=600)
activite.noter("maj", "installation validée", "ok", "1.0.1 → 1.0.2")
lu = activite.lire(10)
ok(len(lu) == 3 and lu[0]["action"] == "installation validée", f"journal : 3 évènements, le plus récent d'abord ({[x['action'] for x in lu]})")
ok(len(activite.lire(10, "appareil")) == 1, "journal : filtre par type, répétitions ignorées")
activite.MAX_LIGNES, activite.GARDER = 50, 30
for i in range(60):
    activite.noter("deck", f"bouton {i}")
n = len(activite.FICHIER.read_text(encoding="utf-8").splitlines())
ok(n <= 50, f"journal : taille bornée ({n} lignes)")
ok(not any("password" in json.dumps(x) or "jeton" in json.dumps(x).lower() for x in activite.lire(200) if x["cat"] == "deck"), "journal : aucun secret")

# ---- capture des erreurs ---------------------------------------------------------------
flux = io.StringIO()
d = sante._Double(flux, "console")
d.write("[Config] AVERTISSEMENT : seuil invalide\nligne normale\n")
d.write('Traceback (most recent call last):\n  File "x.py", line 1, in <module>\n    boum()\nRuntimeError: ça casse\nsuite\n')
d.write('INFO:     127.0.0.1:5 - "GET /api/x HTTP/1.1" 500 Internal Server Error\n')
lst = sante.liste()
ok(flux.getvalue().count("\n") == 8, "console : tout est encore affiché")
ok(any(x["niveau"] == "avertissement" and "seuil" in x["message"] for x in lst), "avertissement capté")
ok(any("RuntimeError: ça casse" in x["message"] for x in lst), "trace Python captée en un seul évènement")
ok(any(" 500 " in x["message"] for x in lst) and not any("ligne normale" in x["message"] for x in lst), "erreur 500 captée, lignes normales ignorées")

# ---- LibreHardwareMonitor : message pendant le démarrage, puis en clair ------------------
import socket
import urllib.request

_s = socket.socket()
_s.bind(("127.0.0.1", 0))
_ferme = _s.getsockname()[1]
_s.close()
for delai in (0.3, 4):  # trop court : « timed out » ; assez long : connexion refusée. Les deux = pas lancé
    try:
        urllib.request.urlopen(f"http://127.0.0.1:{_ferme}/", timeout=delai)
        ok(False, "port fermé : une erreur est attendue")
    except Exception as exc:
        ok(stats._erreur_lhm(exc) == "n'est pas lancé", f"LibreHardwareMonitor absent, délai {delai} s : « n'est pas lancé »")
_s = socket.create_server(("127.0.0.1", 0))  # accepte la connexion, ne répond jamais
try:
    urllib.request.urlopen(f"http://127.0.0.1:{_s.getsockname()[1]}/", timeout=0.5)
    ok(False, "serveur muet : une erreur est attendue")
except Exception as exc:
    ok("trop de temps" in stats._erreur_lhm(exc), "LibreHardwareMonitor muet : « met trop de temps à répondre »")
_s.close()
_url, _delai, _pause = stats.LHM_URL, stats.LHM_DELAI_DEMARRAGE, stats.LHM_POLL_INTERVAL
stats.LHM_URL, stats.LHM_DELAI_DEMARRAGE, stats.LHM_POLL_INTERVAL = f"http://127.0.0.1:{_ferme}/data.json", 5.0, 0.1
sonde = stats.LhmPoller()
_vus, _fin = [], time.time() + 15
while time.time() < _fin and not (_vus and _vus[-1] is False):
    r = sonde.get()
    if r["error"] != "pas encore interrogé" and (not _vus or _vus[-1] != r["demarre"]):
        _vus.append(r["demarre"])
    time.sleep(0.05)
ok(_vus == [True, False], f"NEXUS vient d'ouvrir : « démarrage », puis signalé absent passé le délai ({_vus})")
stats.LHM_URL, stats.LHM_DELAI_DEMARRAGE, stats.LHM_POLL_INTERVAL = _url, _delai, _pause

# ---- carte graphique : « Bridé : limite de puissance » seulement quand elle travaille -------
ok(stats._throttle_text(0x4, 1) is None and stats._throttle_text(0x4, 49) is None, "carte peu utilisée : pas de « limite de puissance »")
ok(stats._throttle_text(0x4, 50) == "limite de puissance" == stats._throttle_text(0x4, 99), "carte chargée (50 % et plus) : « limite de puissance » affichée")
ok(stats._throttle_text(0x4 | 0x40, 1) == "bridage thermique matériel", "carte peu utilisée : un bridage par la température reste signalé")
ok(stats._throttle_text(0x4) == "limite de puissance" and stats._throttle_text(None, 1) is None, "charge inconnue : message gardé ; aucune raison : rien")

# ---- processus ---------------------------------------------------------------------------
pm = stats.ProcessMonitor.__new__(stats.ProcessMonitor)  # sans le fil d'échantillonnage
pm._lock = __import__("threading").Lock()
pm._procs, pm._tous, pm.paused, pm._ncpu = {}, [], False, 1
pm._result = {"top_cpu": [], "top_ram": [], "count": 0}
pm._cpu_prec, pm._t_prec = {}, 0.0
pm._sample()
c = pm.classement("ram")
ok(c["total"] > 10 and c["processus"][0]["ram"] >= c["processus"][-1]["ram"], f"classement par mémoire ({c['total']} programmes)")
ok(any(p["protege"] for p in c["processus"] if p["name"].lower() in ("svchost.exe", "csrss.exe", "explorer.exe")), "processus vitaux marqués « protégé »")
for nom in ("svchost.exe", "csrss.exe", "explorer.exe"):
    try:
        pm.fermer(nom)
        ok(False, f"{nom} ne doit pas pouvoir être fermé")
    except ValueError:
        ok(True, f"{nom} : fermeture refusée")
# NEXUS lui-même : vérifié SANS appeler fermer() sur python.exe (le vrai NEXUS du PC en est un aussi)
import os

moi = stats._pids_nexus()
ok(os.getpid() in moi, "NEXUS (ce processus et ses parents) repéré")
mon_nom = __import__("psutil").Process().name()
ok(any(p["protege"] for p in pm.classement("cpu", 500)["processus"] if p["name"] == mon_nom), f"le groupe de NEXUS ({mon_nom}) est marqué « protégé »")
cible = subprocess.Popen(["ping", "-n", "120", "127.0.0.1"], stdout=subprocess.DEVNULL, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
time.sleep(0.5)
r = pm.fermer("PING.EXE")
time.sleep(0.3)
ok(cible.poll() is not None and r["fermes"] >= 1, f"vrai processus de test fermé ({r})")
try:
    pm.fermer("PING.EXE")
    ok(False, "plus rien à fermer")
except ValueError:
    ok(True, "plus aucun processus de ce nom : message clair")

# programme protégé par Windows (jeu avec anti-triche) : « refusé », pas une erreur
import psutil as _ps


class Protege:
    pid, info = 999_999, {"name": "jeu-protege.exe"}

    def terminate(self):
        raise _ps.AccessDenied(self.pid)

    kill = wait = is_running = terminate


_iter = _ps.process_iter
_ps.process_iter = lambda attrs=None: [Protege()]
r = pm.fermer("jeu-protege.exe", delai=0.2)
_ps.process_iter = _iter
ok((r["trouves"], r["fermes"], r["forces"], r["refuses"]) == (1, 0, 0, 1), f"programme protégé : refusé par Windows, sans erreur ({r})")

# ---- statistiques : un jeu peu lancé reste dans la liste des jeux ------------------------------
import datetime as _dt

import db

_jour = _dt.date.today().isoformat()
for i in range(16):
    db.conn().execute("INSERT INTO temps_appli VALUES (?,?,?,?)", (_jour, f"Appli {i}", "autre", 9000 - i))
db.conn().execute("INSERT INTO temps_appli VALUES (?,?,?,?)", (_jour, "Petit jeu", "jeu", 60))
r = S.report("7j")
ok([j["nom"] for j in r["jeux"]] == ["Petit jeu"] and len(r["applis"]) == 15, f"jeu hors des 15 applis les plus utilisées : listé ({r['jeux']})")

# ---- lecture rapide des processus (un seul appel système) ----------------------------------
import psutil

import winproc

t0 = time.perf_counter()
liste = winproc.processus()
duree = (time.perf_counter() - t0) * 1000
ok(liste is not None and len(liste) > 20, f"winproc : {len(liste or [])} processus lus en {duree:.1f} ms")
moi = {x[0]: x for x in liste or []}.get(os.getpid())
ok(
    moi is not None and moi[2].lower().startswith("python") and moi[4] > 5 * 2**20,
    f"winproc : ce processus retrouvé avec son nom et sa mémoire ({moi and (moi[2], moi[4] // 2**20)})",
)
noms_psutil = {p.pid: p.info["name"] for p in psutil.process_iter(["name"])}
communs = [x for x in liste or [] if x[0] in noms_psutil]
pareils = sum(1 for x in communs if x[2] == noms_psutil[x[0]])
ok(pareils >= len(communs) - 3, f"winproc : mêmes noms que psutil ({pareils}/{len(communs)})")

# ---- rétention de l'espace disque ------------------------------------------------------------
import maj
import version as version_mod

tmp = Path(tempfile.mkdtemp(prefix="nexus-test-retention-"))
version_mod.VERSIONS_DIR = tmp / "versions"
version_mod.VERSIONS_DIR.mkdir()
for i in range(12):
    f = version_mod.VERSIONS_DIR / f"panel-v0.0.{i}.zip"
    f.write_bytes(b"x")
    os.utime(f, (1_000_000 + i, 1_000_000 + i))
(version_mod.VERSIONS_DIR / "autre-fichier.txt").write_text("à garder", encoding="utf-8")
retires = version_mod.nettoyer(8)
restants = sorted(f.name for f in version_mod.VERSIONS_DIR.glob("panel-v*.zip"))
ok(
    len(retires) == 4 and len(restants) == 8 and "panel-v0.0.11.zip" in restants and "panel-v0.0.0.zip" not in restants,
    f"versions : les 8 plus récentes gardées ({len(restants)} restantes, {len(retires)} retirées)",
)
ok((version_mod.VERSIONS_DIR / "autre-fichier.txt").exists(), "versions : les autres fichiers ne sont jamais touchés")
maj.SAUV_DIR = tmp / "sauvegardes-maj"
for i in range(5):
    d = maj.SAUV_DIR / f"2026111{i}-120000-v1.0.{i}-avant-v1.0.{i + 1}"
    (d / "data").mkdir(parents=True)
    (d / "manifeste.json").write_text("{}", encoding="utf-8")
(maj.SAUV_DIR / "dossier-perso").mkdir()
retires = maj.nettoyer_sauvegardes(3)
restants = sorted(d.name for d in maj.SAUV_DIR.iterdir())
ok(
    len(retires) == 2 and "dossier-perso" in restants and any("v1.0.4" in r for r in restants) and not any("v1.0.0-" in r for r in restants),
    f"sauvegardes de mise à jour : les 3 plus récentes gardées, le reste du dossier intact ({restants})",
)

print(f"\n{passed} OK, {failed} échec(s)")
sys.exit(1 if failed else 0)
