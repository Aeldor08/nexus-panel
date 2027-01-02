"""NEXUS — serveur web (FastAPI).

Écoute sur 127.0.0.1 par défaut (sur le réseau local seulement si l'accès téléphone est activé).
Les capteurs sont dans stats.py, le bot Discord dans bot.py, le stream deck dans deck.py,
la configuration dans config.py (fichier config.json).
Les routes sont rangées par fonctionnalité dans le dossier routes/ (une APIRouter par module, branchée
plus bas dans le même ordre qu'avant) ; ce fichier garde l'application, les services partagés, la garde
réseau, les outils communs aux routes et le démarrage.
"""

from __future__ import annotations

import datetime as dt
import hmac
import os
import socket
import sys
import threading
import time

import psutil
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, PlainTextResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.gzip import GZipMiddleware

# Lancé par « python app.py » (lancer.bat, maj_demarrage.py), ce module s'appelle __main__ : les modules de
# routes/ font « import app », qui chargerait sinon une SECONDE copie de ce fichier (services en double).
if __name__ == "__main__":
    sys.modules.setdefault("app", sys.modules[__name__])

import paths

# Avant d'importer les modules qui instancient Deck/Launcher au chargement : prépare le
# dossier de données et migre une ancienne installation portable (mode gelé).
paths.prepare()

import activite
import agenda as agenda_mod
import agenda_google as google_mod
import alertes
import audio as audio_mod
import bot as bot_mod
import config
import db as db_mod
import deck as deck_mod
import focus as focus_mod
import gamemode as gamemode_mod
import lan
import launcher as launcher_mod
import logs
import maj as maj_mod
import media as media_mod
import philibert as philibert_mod
import profiles as profiles_mod
import reminders as reminders_mod
import remote as remote_mod
import sante as sante_mod
import sauvegardes as sauvegardes_mod
import statistiques as statistiques_mod
import stats
import trafic as trafic_mod
import version as version_mod

HOST = "127.0.0.1"
# (NEXUS_PORT : tests, mode portable et lanceur natif — 0 = port choisi par uvicorn)
PORT = int(os.environ.get("NEXUS_PORT") or 8000)
# NEXUS_TOKEN : jeton local exigé pour les requêtes loopback (mode installé / fenêtre native).
# Vide = comportement historique (uniquement le PC, sans jeton).
TOKEN = os.environ.get("NEXUS_TOKEN", "").strip()
LOCAL_COOKIE = "nexus_local"
# Identifiant de ce démarrage du serveur : une alerte ignorée revient au prochain démarrage (ou mise à jour)
DEMARRAGE = f"{os.getpid()}-{int(dt.datetime.now().timestamp())}"
BASE_DIR = paths.APP_DIR
STATIC_DIR = paths.STATIC_DIR


# --------------------------------------------------------------------------- #
#  Application
# --------------------------------------------------------------------------- #
app = FastAPI(title="NEXUS", docs_url=None, redoc_url=None)
game_mode = gamemode_mod.GameMode()
sensors = stats.Sensors()  # (mode jeu : rien n'est mis en pause dans l'onglet PC, processus compris)
mixer = audio_mod.AudioMixer()
media = media_mod.MediaMonitor()
launcher = launcher_mod.Launcher()
pinger = lan.PingMonitor()
scanner = lan.LanScanner(lambda: pinger.gateway, paused=lambda: game_mode.active)
trafic = trafic_mod.TraficMonitor(lambda: pinger.gateway, stats.NetMonitor().read)  # relevés seulement quand l'onglet Réseau est ouvert
# NEXUS_DECK_DRYRUN=1 : mode simulation pour les tests (aucune action réelle n'est exécutée)
deck = deck_mod.Deck(executor=(lambda b: f"(simulation) {b['type']}") if os.environ.get("NEXUS_DECK_DRYRUN") else deck_mod.execute)
discord_bot = bot_mod.DiscordBot(sensors, deck)  # démarré dans start_services()
profile_lib = profiles_mod.ProfileLibrary()

# NEXUS de test (outils/nexus_test.py) : badge « TEST » sur la page (routes/base.py), pour ne jamais le confondre
# avec le vrai
COPIE_TEST = os.environ.get("NEXUS_COPIE_TEST") == "1"
BADGE_TEST = (
    '<div role="status" aria-label="NEXUS de test" style="position:fixed;left:10px;bottom:10px;z-index:2147483647;'
    "padding:3px 10px;border-radius:6px;background:#ffd400;color:#000;font:700 12px/1.4 system-ui,sans-serif;"
    'letter-spacing:2px;pointer-events:none">TEST</div>'
)

# Notifications : le lanceur natif installe un notifier Windows (toast) ; en navigateur,
# NATIVE_NOTIFIER reste vide et ce sont les notifications du navigateur qui prennent le relais.
NATIVE_NOTIFIER = None
ACTIVATE_CALLBACK = None


def set_native_notifier(fn) -> None:
    """Installe le notifier natif (winotify/windows-toasts) utilisé par les rappels et alertes."""
    global NATIVE_NOTIFIER
    NATIVE_NOTIFIER = fn


def set_activate_callback(fn) -> None:
    """Callback appelé par /api/activate : le lanceur natif y branche window.show()."""
    global ACTIVATE_CALLBACK
    ACTIVATE_CALLBACK = fn


def _notify_all(titre: str, texte: str):
    """Notifie sur le PC (toast natif si présent) et sur Discord si configuré."""
    ok = False
    if NATIVE_NOTIFIER:
        try:
            ok = bool(NATIVE_NOTIFIER(titre, texte))
        except Exception as exc:
            print(f"[Notifications] {exc}")
    try:
        envoye = discord_bot.notify(titre, texte)
    except Exception:
        envoye = False
    return ok or envoye


reminder_svc = reminders_mod.ReminderService(notifier=_notify_all)  # démarré dans start_services()
# Mises à jour : vérification en tâche de fond (démarrée dans start_services) ; le bot peut seulement PRÉVENIR
updater = maj_mod.Updater(notifier=_notify_all)


_gpu_vu: list[dict] = []  # dernière lecture de _gpu_load, reprise par _puissance (une seule lecture par mesure)


def _gpu_load():
    try:
        g = sensors.gpu.read(sensors.lhm.get())
        _gpu_vu[:] = g or []
        return g[0]["load_percent"] if g else None
    except Exception:
        _gpu_vu.clear()
        return None


def _puissance():
    """Watts du processeur et de la carte graphique (None : pas de capteur), pour la consommation estimée."""
    try:
        lhm = sensors.lhm.get()
        w = [g["power_w"] for g in _gpu_vu if g.get("power_w") is not None]
        # NVIDIA : toutes les cartes s'additionnent. Autres : la plus forte seulement (la puce graphique intégrée
        # est déjà comptée dans les watts du processeur)
        return lhm["cpu_power"], (sum(w) if sensors.gpu.last_source == "nvml" else max(w)) if w else None
    except Exception:
        return None, None


def _degres():
    """Températures du processeur et de la carte graphique la plus chaude (None : pas de capteur)."""
    try:
        t = [g["temperature"] for g in _gpu_vu if g.get("temperature") is not None]
        return sensors.lhm.get()["cpu"], max(t) if t else None
    except Exception:
        return None, None


# Minuteur Pomodoro / mode focus (le temps de travail compte dans les statistiques)
focus_svc = focus_mod.Focus(journal=activite.noter, inactif=statistiques_mod.idle_seconds)


# Philibert, l'iguane de NEXUS (docs/PHILIBERT.md) : Discord seulement si l'option est cochée dans ses réglages,
# envoyé dans un fil à part (le bot peut mettre jusqu'à 15 s à répondre)
def _philibert_discord(titre: str, texte: str) -> None:
    threading.Thread(target=lambda: _notify_all(titre, texte), name="philibert-notif", daemon=True).start()


philibert_svc = philibert_mod.Philibert(journal=activite.noter, notifier=_philibert_discord)
# Statistiques personnelles : réutilise le mode jeu, le panneau multimédia et la lecture GPU (démarré dans __main__)
tracker = statistiques_mod.Tracker(
    game_state=game_mode.state, media_state=media.state, gpu_load=_gpu_load, en_focus=focus_svc.en_travail, puissance=_puissance, degres=_degres
)
# Restauration d'une sauvegarde : ces deux services gardent leurs données en mémoire
sauvegardes_mod.RECHARGER.update({"philibert.json": philibert_svc.recharger, "deck.json": deck.recharger})
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


# ---- Accès téléphone : garde réseau --------------------------------------
remote_svc = remote_mod.Remote()
remote_svc.on_oubli = lambda d: activite.noter(
    "appareil", "appareil oublié (inactif)", "ok", f"{d.get('name', '?')} : aucune connexion depuis {remote_mod.INACTIF_MAX // 86400} jours", ""
)
RESTART_CODE = 3  # code de sortie qui demande au lanceur (icône ou lancer.bat) de relancer le serveur
# Accessibles sans appairage depuis le réseau : la page d'appairage et ce qu'elle affiche
PUBLIC_REMOTE_PATHS = {
    "/pair",
    "/api/pair/claim",
    "/static/nexus-logo.svg",
    "/favicon.ico",
    "/static/favicon.ico",
    "/static/manifest.webmanifest",
    "/static/icons/icon-192.png",
    "/static/icons/icon-512.png",
}
PC_SEULEMENT = (
    "/api/remote",
    "/api/maj",
    "/api/processus/fermer",
    "/api/philibert",
    "/api/demarrage",
    "/api/agenda/google",
    "/api/spotify/reglages",
    "/api/sauvegardes",
    "/api/alertes",
)
_hosts_cache = {"t": 0.0, "hosts": set()}


def allowed_hosts() -> set[str]:
    """Noms acceptés dans l'en-tête Host : le PC lui-même et ses adresses réseau.
    Bloque le « DNS rebinding » (un site piégé qui se ferait passer pour 127.0.0.1)."""
    if time.time() - _hosts_cache["t"] > 60:
        hosts = {"127.0.0.1", "localhost", "::1"}
        for addrs in psutil.net_if_addrs().values():
            for a in addrs:
                if a.family in (socket.AF_INET, socket.AF_INET6):
                    hosts.add(a.address.split("%")[0].lower())
        _hosts_cache.update(t=time.time(), hosts=hosts)
    return _hosts_cache["hosts"]


def _host_name(header: str) -> str:
    h = (header or "").strip().lower()
    if h.startswith("["):  # [::1]:8000
        return h[1 : h.find("]")] if "]" in h else h
    return h.rsplit(":", 1)[0] if h.count(":") == 1 else h


@app.middleware("http")
async def _guard(request: Request, call_next):
    if _host_name(request.headers.get("host", "")) not in allowed_hosts():
        return PlainTextResponse("Hôte non autorisé", status_code=421)
    ip = request.client.host if request.client else ""
    if remote_mod.is_loopback(ip):
        # Le PC lui-même. En mode installé, un jeton local empêche un autre compte Windows
        # (ou un programme local non autorisé) de lire les données privées via 127.0.0.1.
        if not TOKEN:
            return await call_next(request)
        supplied = request.cookies.get(LOCAL_COOKIE) or request.headers.get("x-nexus-token") or request.query_params.get("token") or ""
        if not hmac.compare_digest(str(supplied), TOKEN):
            return JSONResponse({"error": "jeton local requis"}, status_code=403)
        response = await call_next(request)
        if request.query_params.get("token") == TOKEN:  # 1re page : pose le cookie
            response.set_cookie(LOCAL_COOKIE, TOKEN, httponly=True, samesite="strict", path="/")
        return response
    # --- requête venant du réseau ---
    if not remote_svc.enabled or not remote_mod.is_private(ip):
        activite.noter("appareil", "accès refusé (réseau non autorisé)", "refusé", "", ip, unique_s=600)
        return PlainTextResponse("Accès refusé", status_code=403)
    path = request.url.path
    # (mises à jour, appairage, sauvegardes, alertes, fermeture de processus, Philibert : seulement depuis le PC)
    if path.startswith(PC_SEULEMENT):
        return JSONResponse({"error": "réservé au PC"}, status_code=403)
    if path in PUBLIC_REMOTE_PATHS:
        return await call_next(request)
    if not remote_svc.check(request.cookies.get(remote_mod.COOKIE), ip):
        activite.noter("appareil", "appareil non appairé", "refusé", path[:60], ip, unique_s=600)
        if request.method == "GET" and not path.startswith(("/api/", "/static/", "/profils/")):
            return RedirectResponse("/pair", status_code=303)
        return JSONResponse({"error": "appareil non appairé"}, status_code=401)
    return await call_next(request)


# Textes compressés (page, scripts, styles, JSON de l'API) : le téléphone charge le panel par le Wi-Fi, environ
# 4 fois moins de données au premier chargement d'une version (1,4 Mo -> 0,4 Mo). Les images et les photos, déjà
# compressées, passent telles quelles.
_TEXTES = (".js", ".css", ".html", ".svg", ".json", ".txt", ".md")
_BINAIRES_API = ("/photo/", "/icon/", "/cover/")


class _GzipTextes:
    def __init__(self, app):
        self.app = app
        self.gzip = GZipMiddleware(app, minimum_size=1024, compresslevel=5)

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http":
            p = scope.get("path", "")
            if p == "/" or p.endswith(_TEXTES) or (p.startswith("/api/") and not any(b in p for b in _BINAIRES_API)):
                return await self.gzip(scope, receive, send)
        return await self.app(scope, receive, send)


app.add_middleware(_GzipTextes)


@app.middleware("http")
async def _no_stale_pages(request: Request, call_next):
    """La page et ses scripts sont revalidés à chaque chargement : après une mise à jour
    du panel, le navigateur ne garde pas une ancienne version en cache."""
    response = await call_next(request)
    if request.url.path == "/" or request.url.path.startswith("/static/"):
        response.headers["Cache-Control"] = "no-cache"
    # Défense en profondeur (la page n'a pas de CSP stricte à cause de ses scripts inline).
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    return response


psutil.cpu_percent(percpu=True)  # amorce : le 1er appel renvoie toujours 0


class BadRequest(Exception):
    def __init__(self, message: str, status: int = 400) -> None:
        self.message, self.status = message, status


@app.exception_handler(BadRequest)
async def _bad_request(_: Request, exc: BadRequest) -> JSONResponse:
    return JSONResponse({"error": exc.message}, status_code=exc.status)


MAX_JSON_BODY = 2 * 1024 * 1024


async def json_body(request: Request, max_bytes: int = MAX_JSON_BODY) -> dict:
    """Corps JSON obligatoire : un autre site web ne peut pas envoyer ce type de requête
    vers 127.0.0.1 sans autorisation CORS (que ce serveur ne donne pas)."""
    if not request.headers.get("content-type", "").startswith("application/json"):
        raise BadRequest("JSON attendu", 415)
    if int(request.headers.get("content-length") or 0) > max_bytes:
        raise BadRequest("corps trop volumineux", 413)
    try:
        body = await request.json()
    except ValueError:
        raise BadRequest("JSON invalide")
    if not isinstance(body, dict):
        raise BadRequest("objet JSON attendu")
    return body


def text_field(body: dict, key: str, max_len: int, required: bool = True) -> str:
    value = str(body.get(key) or "").strip()[:max_len]
    if required and not value:
        raise BadRequest(f"champ « {key} » manquant")
    return value


def _ip(request: Request) -> str:
    return request.client.host if request.client else ""


# Données privées (souvenirs, statistiques, journal, Philibert) : jamais en cache.
NO_STORE = {"Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff"}


def _private(data, status: int = 200) -> JSONResponse:
    return JSONResponse(data, status_code=status, headers=NO_STORE)


# Mot de passe du panel (celui du stream deck) : déverrouillage du journal, installation d'une mise à jour.
def _verify_panel_password(password: str) -> bool:
    cfg = config.get("deck")
    return deck_mod.Deck.password_set(cfg) and deck_mod.verify_password(cfg, str(password or ""))


# ---- Accès téléphone ------------------------------------------------------
def lan_url() -> str | None:
    local = lan._local_network()
    return f"http://{local[0]}:{PORT}" if local else None


# Fenêtre native (nexus_launcher.py) : relance le serveur web DANS le processus (nouvelle adresse d'écoute)
# au lieu de quitter. Sans ce crochet, os._exit fermait NEXUS.exe, que rien ne relance (pas de lancer.bat).
RESTART_HOOK = None


def schedule_restart() -> None:
    """Le serveur s'arrête avec RESTART_CODE ; lancer.bat le relance aussitôt (nouvelle écoute réseau).
    En fenêtre native, le lanceur relance seulement le serveur web : la fenêtre reste ouverte."""
    if RESTART_HOOK is not None:
        threading.Timer(1.2, RESTART_HOOK).start()
        return
    threading.Timer(1.2, lambda: os._exit(RESTART_CODE)).start()


# --------------------------------------------------------------------------- #
#  Routes, par fonctionnalité (dossier routes/). Importées ici, une fois l'application, les services et les
#  outils ci-dessus définis : les modules de routes les lisent dans ce module (import app).
# --------------------------------------------------------------------------- #
import routes.agenda
import routes.audio
import routes.base
import routes.deck
import routes.demarrage
import routes.focus
import routes.journal
import routes.lanceur
import routes.maj
import routes.media
import routes.pc
import routes.philibert
import routes.profils
import routes.sante
import routes.sauvegardes
import routes.souvenirs
import routes.spotify
import routes.statistiques
import routes.stockage
import routes.telephone

# (ordre où chaque fonctionnalité apparaissait dans app.py ; aucune adresse n'est servie par deux modules)
for _module in (
    routes.pc,
    routes.stockage,
    routes.agenda,
    routes.souvenirs,
    routes.statistiques,
    routes.journal,
    routes.media,
    routes.spotify,
    routes.audio,
    routes.lanceur,
    routes.telephone,
    routes.deck,
    routes.maj,
    routes.demarrage,
    routes.sante,
    routes.sauvegardes,
    routes.focus,
    routes.philibert,
    routes.base,
    routes.profils,
):
    app.include_router(_module.router)


def _journaliser_resultat_maj() -> None:
    """Résultat d'une installation / d'un retour (maj_demarrage.py ou helper natif) : une seule fois dans le journal."""
    import json as _json

    f = maj_mod.MAJ_DIR / "resultat.json"
    try:
        r = _json.loads(f.read_text(encoding="utf-8-sig"))
    except (OSError, ValueError):
        return
    if r.get("journalise"):
        return
    action = {"retour": "retour effectué", "rollback": "retour automatique"}.get(r.get("type"), "installation terminée")
    activite.noter("maj", action, "ok" if r.get("ok") else "erreur", str(r.get("message") or ""), "", "panel")
    r["journalise"] = True
    try:
        f.write_text(_json.dumps(r, ensure_ascii=False, indent=2), encoding="utf-8")
    except OSError:
        pass


_MUTEX_HANDLE = None
_services_started = False
_native_alert_stop = threading.Event()
_native_alert_thread = None
_native_alert_tracker = bot_mod.AlertTracker()


def _native_alerts_loop() -> None:
    """Alertes CPU/RAM/disque en toast natif, même sans page ouverte ni bot Discord."""
    while not _native_alert_stop.is_set():
        try:
            s = sensors.core()
            for e in _native_alert_tracker.evaluate(s, alertes.seuils()):
                titre, texte, _ = bot_mod.alert_text(e)
                if NATIVE_NOTIFIER:
                    try:
                        NATIVE_NOTIFIER(titre, texte)
                    except Exception as exc:
                        print(f"[Alertes] notification impossible : {exc}")
        except Exception as exc:
            print(f"[Alertes] vérification impossible : {exc}")
        try:
            delai = alertes.seuils()["check_seconds"]
        except Exception:
            delai = 30.0
        _native_alert_stop.wait(delai)


def start_services() -> None:
    """Démarre les services d'arrière-plan (appelé par app.py et par le lanceur natif)."""
    global _services_started, _native_alert_thread
    if _services_started:
        return
    _services_started = True
    # Diagnostic matériel en arrière-plan : il ne retarde pas le démarrage du serveur
    threading.Thread(target=lambda: [print(ligne, flush=True) for ligne in sensors.hardware_report()], daemon=True, name="materiel").start()
    discord_bot.start()  # thread séparé ; un jeton absent ou invalide n'empêche pas NEXUS de démarrer
    try:
        agenda_mod.load()  # migre l'agenda au format 2 si besoin (avec sauvegarde) avant les rappels
    except Exception as exc:
        print(f"[Agenda] AVERTISSEMENT : {exc}")
    reminder_svc.start()
    focus_svc.demarrer_veilleur()  # minuteur Pomodoro : une session oubliée s'arrête toute seule
    google_mod.demarrer()  # relecture de Google Agenda (si relié) : 15 s après le démarrage, puis toutes les N minutes
    updater.demarrer()  # vérification des mises à jour : 20 s après le démarrage, puis toutes les N heures
    try:
        db_mod.migrate()  # base locale des souvenirs, statistiques et journal (créée vide sur une installation neuve)
        tracker.start()  # mesures légères toutes les 10 s ; une erreur n'arrête jamais le serveur
        sauvegardes_mod.demarrer()  # copie du jour : 1 min après le démarrage, puis vérifiée toutes les 10 min
    except Exception as exc:
        print(f"[Données perso] AVERTISSEMENT : {exc} — souvenirs, statistiques et journal indisponibles")
    if NATIVE_NOTIFIER and (_native_alert_thread is None or not _native_alert_thread.is_alive()):
        _native_alert_stop.clear()
        _native_alert_thread = threading.Thread(target=_native_alerts_loop, daemon=True, name="alertes-natives")
        _native_alert_thread.start()
    if paths.FROZEN:
        try:
            import maj_natif

            maj_natif.marquer_demarrage_ok()  # confirme au helper que la nouvelle version répond
        except Exception:
            pass


def stop_services() -> None:
    """Arrêt propre des services qui ont une boucle (les autres sont des threads daemon)."""
    _native_alert_stop.set()
    for arret in (reminder_svc.stop, google_mod.arreter, updater.arreter, tracker.stop, sauvegardes_mod.arreter, discord_bot.stop):
        try:
            arret()
        except Exception:
            pass


def _single_instance_guard() -> bool:
    """Empêche deux NEXUS dans la même session Windows (mode installé ou NEXUS_SINGLE_INSTANCE=1).

    Le second lancement lit runtime.json et ouvre l'instance existante (navigateur pour
    l'instant ; la fenêtre native sera activée en Phase 1).
    """
    global _MUTEX_HANDLE
    if sys.platform != "win32" or not (paths.FROZEN or os.environ.get("NEXUS_SINGLE_INSTANCE") == "1"):
        return True
    import ctypes

    user = (os.environ.get("USERNAME") or "utilisateur").replace("\\", "_")
    suffixe = ""
    if os.environ.get("NEXUS_PORTABLE") == "1":
        import hashlib

        suffixe = "-" + hashlib.sha1(str(paths.USER_ROOT).lower().encode("utf-8")).hexdigest()[:10]
    kernel32 = ctypes.windll.kernel32
    kernel32.CreateMutexW.restype = ctypes.c_void_p
    kernel32.CreateMutexW.argtypes = [ctypes.c_void_p, ctypes.c_bool, ctypes.c_wchar_p]
    _MUTEX_HANDLE = kernel32.CreateMutexW(None, False, f"Local\\NEXUS-{user}{suffixe}")
    if not _MUTEX_HANDLE:
        return True  # impossible de créer le mutex : on ne bloque pas
    if ctypes.windll.kernel32.GetLastError() != 183:  # ERROR_ALREADY_EXISTS
        return True
    runtime = paths.read_runtime()
    port, token = runtime.get("port"), runtime.get("token") or ""
    if port:
        url = f"http://{HOST}:{port}" + (f"/?token={token}" if token else "")
        print(f"NEXUS tourne déjà : {url}")
        if os.environ.get("NEXUS_OPEN_BROWSER") == "1":
            import webbrowser

            webbrowser.open(url)
    else:
        print("NEXUS tourne déjà dans cette session.")
    return False


def _test_demarrage(attendue: str) -> int:
    """Lancé par maj_demarrage.py après une mise à jour : migrations, serveur sur un port libre, /api/version doit
    répondre la version attendue. Code 0 = la nouvelle version démarre ; sinon la mise à jour est annulée."""
    import json as _json
    import urllib.request

    import uvicorn

    paths.prepare()
    config.migrer()
    config.load(force=True)
    agenda_mod.load()
    db_mod.migrate()
    probe = socket.socket()
    probe.bind((HOST, 0))
    port = probe.getsockname()[1]
    probe.close()
    threading.Thread(target=lambda: uvicorn.run(app, host=HOST, port=port, log_level="error"), daemon=True).start()
    for _ in range(120):
        try:
            with urllib.request.urlopen(f"http://{HOST}:{port}/api/version", timeout=2) as r:
                v = _json.loads(r.read().decode("utf-8"))["version"]
            if attendue and v != attendue:
                print(f"version {v} au lieu de {attendue}", file=sys.stderr)
                return 1
            with urllib.request.urlopen(f"http://{HOST}:{port}/", timeout=2) as r:
                r.read(64)
            print(f"TEST-DEMARRAGE-OK {v}")
            return 0
        except OSError:
            time.sleep(0.5)
    print("le serveur de test ne répond pas", file=sys.stderr)
    return 1


if __name__ == "__main__":
    import uvicorn

    paths.prepare()
    if "--test-demarrage" in sys.argv:
        i = sys.argv.index("--test-demarrage")
        try:
            os._exit(_test_demarrage(sys.argv[i + 1] if len(sys.argv) > i + 1 else ""))
        except Exception as exc:
            print(f"{type(exc).__name__}: {exc}", file=sys.stderr, flush=True)
            os._exit(1)
    if not _single_instance_guard():
        raise SystemExit(0)
    logs.install()  # journal fichier (utile sans console)
    sante_mod.install()  # dernières erreurs gardées pour la fenêtre « Santé de NEXUS »
    _journaliser_resultat_maj()
    try:
        config.migrer()  # schéma de config.json (sauvegarde avant chaque migration)
    except Exception as exc:
        print(f"[Config] AVERTISSEMENT : migration impossible ({exc})")
    try:
        saved = version_mod.snapshot()  # sauvegarde du code de cette version (une seule fois)
        if saved:
            print(f"Version {version_mod.current()} sauvegardée dans versions\\{saved.name}")
        retires = version_mod.nettoyer()  # au plus 8 sauvegardes de code (les plus récentes)
        if retires:
            print(f"Anciennes sauvegardes de code retirées : {len(retires)} (versions\\ garde les 8 plus récentes)")
    except OSError as exc:
        print(f"[avertissement] sauvegarde de version impossible : {exc}")
    # Accès téléphone activé : écoute aussi sur le réseau local (la garde exige un appareil appairé)
    host = "0.0.0.0" if remote_svc.enabled else HOST
    remote_svc.active = remote_svc.enabled
    # Port 0 : le lanceur natif demande un port libre ; on le choisit maintenant pour que
    # l'URL, le QR code et runtime.json soient cohérents.
    if PORT == 0:
        probe0 = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        try:
            probe0.bind((host, 0))
            PORT = probe0.getsockname()[1]
        finally:
            probe0.close()
    print(f"NEXUS v{version_mod.current()} : http://{HOST}:{PORT}  (Ctrl+C pour arrêter)")
    if remote_svc.enabled:
        print(f"Accès téléphone ACTIVÉ : {lan_url() or 'réseau local introuvable'}  (appareils appairés uniquement)")
    config.load()
    for w in config.warnings:
        print(f"[Config] AVERTISSEMENT : {w}")
    if not deck.password_set(config.get("deck")):
        print("[Deck] AVERTISSEMENT : aucun mot de passe : stream deck inaccessible (lance configurer.bat ou NEXUS.exe --configure)")
    # Port déjà pris (autre programme, ou NEXUS déjà ouvert) : message clair au lieu d'un plantage
    probe = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):  # Windows : échoue aussi si le port est pris sur une autre adresse
        probe.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
    try:
        probe.bind((host, PORT))
    except OSError:
        print(f"\n[ERREUR] Le port {PORT} est déjà utilisé sur ce PC.")
        print("  - NEXUS est peut-être déjà ouvert : son icône près de l'horloge, ou une autre fenêtre noire NEXUS.")
        print(f"  - Sinon, un autre programme utilise le port {PORT} : redémarre le PC, ou change PORT en haut de app.py.")
        raise SystemExit(4)
    finally:
        probe.close()

    # Fichier d'exécution : port + jeton local, pour l'instance unique et l'ouverture de la fenêtre.
    paths.write_runtime(PORT, TOKEN)

    # Ouvre le navigateur seulement quand le serveur répond vraiment (lancer.bat met NEXUS_OPEN_BROWSER=1)
    def _open_when_ready() -> None:
        import webbrowser

        for _ in range(240):  # jusqu'à 2 minutes (PC lent, antivirus…)
            try:
                with socket.create_connection((HOST, PORT), timeout=0.5):
                    break
            except OSError:
                time.sleep(0.5)
        else:
            print("[ERREUR] NEXUS ne répond pas : regarde le message d'erreur au-dessus dans cette fenêtre.")
            return
        url = f"http://{HOST}:{PORT}" + (f"/?token={TOKEN}" if TOKEN else "")
        print(f"NEXUS est prêt : ouverture de http://{HOST}:{PORT}", flush=True)
        webbrowser.open(url)

    if os.environ.get("NEXUS_OPEN_BROWSER") == "1":
        threading.Thread(target=_open_when_ready, daemon=True).start()

    start_services()
    try:
        uvicorn.run(app, host=host, port=PORT, log_level="warning")
    finally:
        stop_services()
        paths.clear_runtime()
