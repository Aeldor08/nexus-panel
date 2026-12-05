r"""Playlists Spotify dans l'onglet Média : deux façons, selon le compte.

1. Compte relié (Spotify Premium) : NEXUS lit la liste des playlists du compte (API Web de Spotify) et en lance une
   d'un clic sur l'appli Spotify du PC (Spotify Connect). L'utilisateur crée SA petite appli sur le tableau de bord
   développeur de Spotify (docs\SPOTIFY.md) et colle son identifiant client dans ⚙ Réglages → Spotify.
   Depuis février 2026, Spotify réserve ces applis aux propriétaires Premium (5 utilisateurs au plus), et le lancement
   d'une lecture à distance est de toute façon réservé à Premium.
2. Raccourcis (tout le monde, Spotify gratuit compris) : l'utilisateur colle le lien d'une playlist (Partager →
   Copier le lien) ; NEXUS en retrouve le nom et l'image (oEmbed public de Spotify, sans compte) et un clic l'ouvre
   dans l'appli Spotify du PC (lien spotify:…). Compte relié : un raccourci se lance directement, comme les autres.

Connexion : OAuth 2.0 avec PKCE (sans code secret). Spotify renvoie le navigateur vers un petit serveur temporaire
de NEXUS sur http://127.0.0.1:8890/callback (PORT_RETOUR : l'adresse à déclarer dans l'appli ; le tableau de bord
de Spotify refuse l'adresse sans port). Port occupé : un port libre, que Spotify accepte aussi pour 127.0.0.1,
5 minutes, une seule réponse, « state » vérifié. Le jeton de rafraîchissement est rangé dans le gestionnaire
d'identifiants de Windows (identifiants.py ; repli : config.json, exclu de Git) ; jamais renvoyé au navigateur ni
écrit dans les journaux, il ne part que vers accounts.spotify.com.

Tests : NEXUS_SPOTIFY_AUTH_TEST, NEXUS_SPOTIFY_TOKEN_TEST, NEXUS_SPOTIFY_API_TEST et NEXUS_SPOTIFY_OEMBED_TEST
pointent vers un faux Spotify (outils/tests/test_spotify.py) ; NEXUS_IDENTIFIANTS=memoire garde le jeton en mémoire.
"""

from __future__ import annotations

import base64
import hashlib
import html
import http.client
import http.server
import json
import os
import re
import secrets
import socket
import ssl
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

import config
import identifiants

AUTH_URL = os.environ.get("NEXUS_SPOTIFY_AUTH_TEST", "").strip() or "https://accounts.spotify.com/authorize"
TOKEN_URL = os.environ.get("NEXUS_SPOTIFY_TOKEN_TEST", "").strip() or "https://accounts.spotify.com/api/token"
API = (os.environ.get("NEXUS_SPOTIFY_API_TEST", "").strip() or "https://api.spotify.com/v1").rstrip("/")
OEMBED_URL = os.environ.get("NEXUS_SPOTIFY_OEMBED_TEST", "").strip() or "https://open.spotify.com/oembed"
SCOPES = "playlist-read-private playlist-read-collaborative user-read-playback-state user-modify-playback-state"
SECTION = "spotify"
SERVICE = identifiants.SERVICE_SPOTIFY
CONNEXION_SECONDES = 300
PORT_RETOUR = 8890  # http://127.0.0.1:8890/callback, à déclarer dans l'appli Spotify (Redirect URIs)
LISTE_SECONDES = 120  # la liste des playlists est relue au plus toutes les 2 minutes (bouton ⟳ : tout de suite)
MAX_PAGES = 6  # 50 playlists par page : 300 au plus
FAVORIS_MAX = 40
ATTENTE_APPAREIL = 12.0  # secondes pour que l'appli Spotify, lancée par NEXUS, apparaisse comme appareil

CLIENT_ID_RE = re.compile(r"^[0-9a-f]{32}$")
GENRES = ("playlist", "album", "artist", "show", "episode", "track")
URI_RE = re.compile(r"^spotify:(playlist|album|artist|show|episode|track):([A-Za-z0-9]{22})$")
LIEN_RE = re.compile(r"(?:open\.spotify\.com/(?:intl-[a-z]{2}(?:-[a-z]{2})?/)?|spotify:)(playlist|album|artist|show|episode|track)[/:]([A-Za-z0-9]{22})")
IMAGE_RE = re.compile(r"^https://[a-z0-9.-]+\.(?:scdn\.co|spotifycdn\.com)/[^\s\"'<>]{1,300}$")
NOMS_GENRE = {"playlist": "Playlist", "album": "Album", "artist": "Artiste", "show": "Podcast", "episode": "Épisode", "track": "Titre"}

_lock = threading.RLock()
_acces: dict = {"jeton": "", "expire": 0.0}  # jeton d'accès (1 h), jamais écrit sur le disque
_etat: dict = {"erreur": "", "connexion": None, "compte": ""}
_liste: dict = {"t": 0.0, "playlists": []}
_serveur_connexion = None
_ouvrir_lien = None  # (tests) remplace os.startfile


class SpotifyErreur(Exception):
    """Erreur lisible (affichée telle quelle dans le panel)."""


class AccesRetire(SpotifyErreur):
    """Jeton refusé par Spotify (expiré, révoqué) : il faut se reconnecter."""


# --------------------------------------------------------------------------- #
#  Réglages et jeton
# --------------------------------------------------------------------------- #
def reglages() -> dict:
    r = dict(config.get(SECTION))
    cid = str(r.get("client_id") or "").strip().lower()
    r["client_id"] = cid if CLIENT_ID_RE.match(cid) else ""
    favs = []
    for f in r.get("favoris") or []:
        if isinstance(f, dict) and URI_RE.match(str(f.get("uri") or "")):
            image = str(f.get("image") or "")
            favs.append({"uri": f["uri"], "nom": str(f.get("nom") or "")[:120] or "Playlist", "image": image if IMAGE_RE.match(image) else ""})
    r["favoris"] = favs[:FAVORIS_MAX]
    return r


def _jeton() -> tuple[str, str]:
    """(jeton de rafraîchissement, où il est rangé : 'windows' | 'config' | '')."""
    v = identifiants.lire(SERVICE, identifiants.CLE_JETON_SPOTIFY)
    if v:
        return v, "windows"
    v = str(config.get(SECTION).get("jeton") or "").strip()
    return (v, "config") if v else ("", "")


def _ranger_jeton(valeur: str) -> None:
    if valeur and identifiants.ecrire(SERVICE, identifiants.CLE_JETON_SPOTIFY, valeur):
        config.modifier_section(SECTION, {"jeton": ""}, vides_retires=("jeton",))  # jamais en double dans config.json
    elif valeur:
        config.modifier_section(SECTION, {"jeton": valeur})  # repli : config.json, exclu de Git
    else:
        identifiants.supprimer(SERVICE, identifiants.CLE_JETON_SPOTIFY)
        config.modifier_section(SECTION, {"jeton": ""}, vides_retires=("jeton",))


def configure() -> bool:
    return bool(reglages()["client_id"])


def connecte() -> bool:
    return configure() and bool(_jeton()[0])


def enregistrer_client(client_id: str) -> dict:
    """Identifiant client de l'appli créée sur developer.spotify.com. Un autre client = il faut se reconnecter."""
    client_id = str(client_id or "").strip().lower()
    if not client_id:
        deconnecter()
        config.modifier_section(SECTION, {"client_id": ""})
        return etat()
    if not CLIENT_ID_RE.match(client_id):
        raise SpotifyErreur("Identifiant client invalide : 32 caractères (chiffres et lettres a à f), dans les réglages de ton appli Spotify.")
    if client_id != reglages()["client_id"]:
        deconnecter()  # le jeton appartient à l'ancien client
    config.modifier_section(SECTION, {"client_id": client_id})
    return etat()


def etat() -> dict:
    """Pour ⚙ Réglages (jamais de secret)."""
    connexion = _etat.get("connexion")
    return {
        "configure": configure(),
        "connecte": connecte(),
        "client_id": reglages()["client_id"],
        "jeton_range": _jeton()[1],
        "compte": _etat.get("compte") or "",
        "erreur": _etat.get("erreur") or "",
        "connexion": dict(connexion) if connexion else None,
    }


def court() -> dict:
    """Pour l'onglet Média (téléphone compris)."""
    return {"connecte": connecte(), "favoris": reglages()["favoris"], "erreur": _etat.get("erreur") or ""}


# --------------------------------------------------------------------------- #
#  HTTP (uniquement vers Spotify)
# --------------------------------------------------------------------------- #
_CTX = ssl.create_default_context()


def _ouvrir(req: urllib.request.Request, timeout: float):
    return urllib.request.urlopen(req, timeout=timeout, context=_CTX if req.full_url.startswith("https:") else None)


def _post_jeton(champs: dict) -> dict:
    data = urllib.parse.urlencode(champs).encode()
    req = urllib.request.Request(TOKEN_URL, data=data, headers={"Content-Type": "application/x-www-form-urlencoded", "Accept": "application/json"})
    try:
        with _ouvrir(req, 20) as r:
            return json.loads(r.read().decode("utf-8") or "{}")
    except urllib.error.HTTPError as e:
        try:
            corps = json.loads(e.read().decode("utf-8") or "{}")
        except (ValueError, OSError):
            corps = {}
        code = str(corps.get("error") or "")
        if code == "invalid_grant":
            raise AccesRetire("Spotify a retiré l'accès de NEXUS (expiré au bout de quelques mois, ou retiré) : reconnecte-toi dans ⚙ Réglages → Spotify.")
        if code in ("invalid_client", "unauthorized_client"):
            raise SpotifyErreur("Spotify ne reconnaît pas l'identifiant client : vérifie-le dans ⚙ Réglages → Spotify.")
        raise SpotifyErreur(f"Spotify refuse la connexion ({code or e.code}).")
    except (urllib.error.URLError, OSError, http.client.HTTPException, ValueError):
        raise SpotifyErreur("Spotify injoignable (pas de connexion Internet ?) : réessaie plus tard.")


def _jeton_acces(forcer: bool = False) -> str:
    with _lock:
        if not forcer and _acces["jeton"] and _acces["expire"] > time.time() + 60:
            return _acces["jeton"]
    rt = _jeton()[0]
    if not rt or not configure():
        raise SpotifyErreur("Spotify n'est pas relié : ⚙ Réglages → Spotify.")
    try:
        r = _post_jeton({"grant_type": "refresh_token", "refresh_token": rt, "client_id": reglages()["client_id"]})
    except SpotifyErreur as exc:
        if isinstance(exc, AccesRetire):
            _ranger_jeton("")  # inutilisable : on le jette (reconnexion)
        _etat["erreur"] = str(exc)
        raise
    tok = str(r.get("access_token") or "")
    if not tok:
        raise SpotifyErreur("réponse inattendue de Spotify (pas de jeton d'accès)")
    nouveau = str(r.get("refresh_token") or "")
    if nouveau and nouveau != rt:  # Spotify peut en donner un nouveau : l'ancien ne marche alors plus
        _ranger_jeton(nouveau)
    with _lock:
        _acces["jeton"], _acces["expire"] = tok, time.time() + float(r.get("expires_in") or 3600)
    return tok


def _message_api(code: int, corps: dict) -> SpotifyErreur:
    err = corps.get("error") if isinstance(corps.get("error"), dict) else {}
    raison, message = str(err.get("reason") or ""), str(err.get("message") or "")
    if raison == "PREMIUM_REQUIRED" or (code == 403 and "premium" in message.lower()):
        return SpotifyErreur("Lancer une playlist depuis NEXUS demande Spotify Premium : utilise plutôt les raccourcis (ils s'ouvrent dans Spotify).")
    if raison == "NO_ACTIVE_DEVICE" or code == 404:
        return SpotifyErreur("Aucun appareil Spotify trouvé : ouvre l'appli Spotify sur ce PC, puis réessaie.")
    if code == 403 and "not registered" in message.lower():
        return SpotifyErreur("Ce compte n'est pas autorisé dans ton appli Spotify : ajoute son adresse dans User Management (tableau de bord développeur).")
    if code == 403:
        return SpotifyErreur("Spotify refuse cette demande" + (f" : {message[:120]}" if message else "."))
    if code == 429:
        return SpotifyErreur("Spotify limite les demandes : réessaie dans une minute.")
    if code >= 500:
        return SpotifyErreur("Spotify ne répond pas correctement : réessaie dans un instant.")
    return SpotifyErreur(f"erreur de Spotify ({code}" + (f" : {message[:120]}" if message else "") + ")")


def _appel(methode: str, chemin: str, query: dict | None = None, corps: dict | None = None, timeout: float = 15):
    """Appel de l'API Web (chemin relatif : jamais une autre adresse). Renvoie le JSON (ou None)."""
    if not chemin.startswith("/") or "://" in chemin:
        raise SpotifyErreur("adresse refusée")
    url = API + chemin + ("?" + urllib.parse.urlencode(query) if query else "")
    data = json.dumps(corps).encode("utf-8") if corps is not None else (b"" if methode in ("PUT", "POST") else None)
    for essai in range(2):
        tok = _jeton_acces(forcer=essai > 0)
        h = {"Authorization": f"Bearer {tok}", "Accept": "application/json", "User-Agent": "NEXUS-panel"}
        if corps is not None:
            h["Content-Type"] = "application/json"
        req = urllib.request.Request(url, data=data, method=methode, headers=h)
        try:
            with _ouvrir(req, timeout) as r:
                brut = r.read().decode("utf-8")
                return json.loads(brut) if brut.strip() else None
        except urllib.error.HTTPError as e:
            try:
                c = json.loads(e.read().decode("utf-8") or "{}")
            except (ValueError, OSError):
                c = {}
            if e.code == 401 and essai == 0:
                continue  # jeton d'accès périmé : on en redemande un
            if e.code == 401:
                raise SpotifyErreur("Spotify refuse l'accès : reconnecte-toi dans ⚙ Réglages → Spotify.")
            raise _message_api(e.code, c if isinstance(c, dict) else {})
        except (urllib.error.URLError, OSError, http.client.HTTPException, ValueError):
            raise SpotifyErreur("Spotify injoignable (pas de connexion Internet ?) : réessaie plus tard.")
    raise SpotifyErreur("Spotify refuse l'accès : reconnecte-toi dans ⚙ Réglages → Spotify.")


# --------------------------------------------------------------------------- #
#  Connexion (OAuth + PKCE, retour sur 127.0.0.1)
# --------------------------------------------------------------------------- #
PAGE_RETOUR = """<!doctype html><html lang="fr"><meta charset="utf-8"><title>NEXUS · Spotify</title>
<body style="font-family:Segoe UI,system-ui,sans-serif;background:#0f1115;color:#e8e8ea;display:grid;place-items:center;min-height:90vh">
<div style="max-width:520px;text-align:center"><h1 style="font-size:22px">{titre}</h1><p>{texte}</p></div></body></html>"""


class _ServeurRetour(http.server.ThreadingHTTPServer):
    """Serveur de retour : port à lui seul (sous Windows, SO_REUSEADDR laisserait prendre un port déjà occupé)."""

    allow_reuse_address = False
    daemon_threads = True

    def server_bind(self):
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def demarrer_connexion() -> str:
    """Prépare la connexion et renvoie l'adresse de la page de Spotify à ouvrir dans le navigateur."""
    global _serveur_connexion
    if not configure():
        raise SpotifyErreur("Enregistre d'abord l'identifiant client de ton appli Spotify (⚙ Réglages → Spotify).")
    _arreter_serveur_connexion()
    state = secrets.token_urlsafe(24)
    verifier = secrets.token_urlsafe(64)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    fini = threading.Event()

    class Retour(http.server.BaseHTTPRequestHandler):
        def log_message(self, *args):  # (l'adresse contient le code : jamais dans les journaux)
            pass

        def _page(self, code: int, titre: str, texte: str) -> None:
            corps = PAGE_RETOUR.format(titre=html.escape(titre), texte=html.escape(texte)).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(corps)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("Referrer-Policy", "no-referrer")
            self.end_headers()
            self.wfile.write(corps)

        def do_GET(self):
            u = urllib.parse.urlparse(self.path)
            q = dict(urllib.parse.parse_qsl(u.query))
            if u.path != "/callback" or fini.is_set():
                self._page(404, "Page inconnue", "Cette page n'existe pas.")
                return
            if not secrets.compare_digest(q.get("state", ""), state):
                self._page(400, "Demande inconnue", "Cette réponse ne correspond pas à la connexion lancée depuis NEXUS. Relance-la depuis ⚙ Réglages.")
                return
            fini.set()
            if q.get("error") or not q.get("code"):
                refus = q.get("error") == "access_denied"
                msg = "Connexion refusée sur la page de Spotify." if refus else f"Spotify n'a pas donné d'autorisation ({q.get('error') or 'réponse vide'})."
                _etat["connexion"] = {"etat": "erreur", "message": msg}
                self._page(200, "NEXUS n'est pas relié", msg + " Tu peux fermer cet onglet.")
            else:
                try:
                    _terminer_connexion(q["code"], redirect_uri, verifier)
                    self._page(200, "NEXUS est relié à Spotify ✔", "Tu peux fermer cet onglet et revenir dans NEXUS.")
                except SpotifyErreur as exc:
                    _etat["connexion"] = {"etat": "erreur", "message": str(exc)}
                    self._page(200, "NEXUS n'est pas relié", str(exc))
            threading.Thread(target=srv.shutdown, daemon=True).start()

    try:
        srv = _ServeurRetour(("127.0.0.1", PORT_RETOUR), Retour)
    except OSError:  # port pris (autre programme) : un port libre ; Spotify accepte n'importe quel port pour 127.0.0.1
        srv = _ServeurRetour(("127.0.0.1", 0), Retour)
    redirect_uri = f"http://127.0.0.1:{srv.server_address[1]}/callback"
    _serveur_connexion = srv

    def servir():
        srv.serve_forever(poll_interval=0.5)
        srv.server_close()

    def minuteur():
        if not fini.wait(CONNEXION_SECONDES):
            fini.set()
            if _serveur_connexion is srv and (_etat.get("connexion") or {}).get("etat") == "attente":
                _etat["connexion"] = {"etat": "erreur", "message": "Délai dépassé (5 minutes) : relance la connexion."}
            srv.shutdown()

    threading.Thread(target=servir, daemon=True, name="spotify-connexion").start()
    threading.Thread(target=minuteur, daemon=True, name="spotify-connexion-delai").start()
    query = {
        "client_id": reglages()["client_id"],
        "response_type": "code",
        "redirect_uri": redirect_uri,
        "scope": SCOPES,
        "state": state,
        "code_challenge_method": "S256",
        "code_challenge": challenge,
    }
    url = AUTH_URL + "?" + urllib.parse.urlencode(query)
    _etat["connexion"] = {"etat": "attente", "message": "Connecte-toi dans la page de Spotify qui vient de s'ouvrir…", "debut": time.time(), "url": url}
    return url


def _arreter_serveur_connexion() -> None:
    global _serveur_connexion
    srv, _serveur_connexion = _serveur_connexion, None
    if srv is not None:
        threading.Thread(target=srv.shutdown, daemon=True).start()


def _terminer_connexion(code: str, redirect_uri: str, verifier: str) -> None:
    r = _post_jeton(
        {"grant_type": "authorization_code", "code": code, "redirect_uri": redirect_uri, "client_id": reglages()["client_id"], "code_verifier": verifier}
    )
    rt, tok = str(r.get("refresh_token") or ""), str(r.get("access_token") or "")
    if not rt or not tok:
        raise SpotifyErreur("Spotify n'a pas donné d'accès durable : relance la connexion.")
    _ranger_jeton(rt)
    with _lock:
        _acces["jeton"], _acces["expire"] = tok, time.time() + float(r.get("expires_in") or 3600)
        _liste.update(t=0.0, playlists=[])
    _etat.update(erreur="", connexion={"etat": "ok", "message": "NEXUS est relié à Spotify."})
    try:
        moi = _appel("GET", "/me") or {}
        _etat["compte"] = str(moi.get("display_name") or moi.get("id") or "")[:80]
    except SpotifyErreur:
        pass


def deconnecter() -> None:
    """Oublie le jeton (Spotify n'a pas de révocation : l'accès se retire sur spotify.com → Applis) et la liste."""
    _arreter_serveur_connexion()
    if _jeton()[0]:
        _ranger_jeton("")
    with _lock:
        _acces["jeton"], _acces["expire"] = "", 0.0
        _liste.update(t=0.0, playlists=[])
    _etat.update(erreur="", connexion=None, compte="")


# --------------------------------------------------------------------------- #
#  Playlists du compte et lecture
# --------------------------------------------------------------------------- #
def _image(images, cible: int = 300) -> str:
    """La plus petite image d'au moins `cible` pixels (sinon la plus grande) ; adresses de Spotify seulement."""
    ok = [i for i in images or [] if isinstance(i, dict) and IMAGE_RE.match(str(i.get("url") or ""))]
    if not ok:
        return ""
    taille = lambda i: int(i.get("width") or 0)  # noqa: E731
    assez = [i for i in ok if taille(i) >= cible]
    return str((min(assez, key=taille) if assez else max(ok, key=taille))["url"])


def _playlist(p: dict) -> dict | None:
    uri = str(p.get("uri") or "")
    if not URI_RE.match(uri):
        return None
    compte = p.get("items") if isinstance(p.get("items"), dict) else p.get("tracks") if isinstance(p.get("tracks"), dict) else {}
    owner = p.get("owner") if isinstance(p.get("owner"), dict) else {}
    return {
        "uri": uri,
        "nom": str(p.get("name") or "Playlist")[:120],
        "image": _image(p.get("images")),
        "titres": int(compte.get("total") or 0),
        "de": str(owner.get("display_name") or "")[:60],
    }


def playlists(forcer: bool = False) -> list[dict]:
    """Playlists du compte relié (les siennes et celles suivies), dans l'ordre de Spotify."""
    with _lock:
        if not forcer and _liste["playlists"] and time.time() - _liste["t"] < LISTE_SECONDES:
            return list(_liste["playlists"])
    res, chemin, query = [], "/me/playlists", {"limit": 50, "offset": 0}
    for _ in range(MAX_PAGES):
        page = _appel("GET", chemin, query) or {}
        for p in page.get("items") or []:
            if isinstance(p, dict) and (x := _playlist(p)):
                res.append(x)
        if not page.get("next") or len(page.get("items") or []) < 50:
            break
        query = {"limit": 50, "offset": query["offset"] + 50}
    with _lock:
        _liste.update(t=time.time(), playlists=res)
    _etat["erreur"] = ""
    return list(res)


def _lancer_appli(lien: str) -> bool:
    """Ouvre un lien spotify:… (ou une adresse open.spotify.com) sur ce PC."""
    if _ouvrir_lien:
        return bool(_ouvrir_lien(lien))
    try:
        if os.name == "nt":
            os.startfile(lien)  # appli Spotify (lien spotify:…) ou navigateur (https://…)
            return True
        import webbrowser

        return bool(webbrowser.open(lien))
    except OSError:
        return False


def _appareil() -> dict | None:
    """L'appareil où jouer : celui qui joue déjà, sinon un ordinateur (ce PC en priorité), sinon le premier."""
    devs = [d for d in ((_appel("GET", "/me/player/devices") or {}).get("devices") or []) if isinstance(d, dict) and d.get("id") and not d.get("is_restricted")]
    if not devs:
        return None
    actif = next((d for d in devs if d.get("is_active")), None)
    if actif:
        return actif
    nom_pc = (os.environ.get("COMPUTERNAME") or "").lower()
    pcs = [d for d in devs if str(d.get("type") or "").lower() == "computer"]
    return next((d for d in pcs if nom_pc and str(d.get("name") or "").lower() == nom_pc), None) or (pcs[0] if pcs else devs[0])


def jouer(uri: str) -> dict:
    """Lance cette playlist (album, artiste…) sur l'appli Spotify. Appli fermée : NEXUS l'ouvre et attend qu'elle
    apparaisse. Renvoie {"appareil": nom}."""
    uri = str(uri or "").strip()
    if not URI_RE.match(uri):
        raise SpotifyErreur("lien Spotify invalide")
    if uri.split(":")[1] == "track":
        corps = {"uris": [uri]}
    else:
        corps = {"context_uri": uri}
    dev = _appareil()
    if dev is None:
        _lancer_appli("spotify:")
        fin = time.time() + ATTENTE_APPAREIL
        while dev is None and time.time() < fin:
            time.sleep(1.0)
            dev = _appareil()
    if dev is None:
        raise SpotifyErreur("L'appli Spotify n'apparaît pas sur ce PC : ouvre-la (connectée au même compte), puis réessaie.")
    _appel("PUT", "/me/player/play", {"device_id": dev["id"]}, corps)
    return {"appareil": str(dev.get("name") or "")[:60]}


# --------------------------------------------------------------------------- #
#  Raccourcis (sans compte relié)
# --------------------------------------------------------------------------- #
def analyser_lien(lien: str) -> str:
    """Lien de partage (https://open.spotify.com/playlist/…?si=…) ou spotify:playlist:… → spotify:playlist:<id>."""
    m = LIEN_RE.search(str(lien or "").strip())
    if not m:
        raise SpotifyErreur("Lien non reconnu : dans Spotify, Partager → Copier le lien de la playlist, puis colle-le ici.")
    return f"spotify:{m.group(1)}:{m.group(2)}"


def _web(uri: str) -> str:
    _, genre, ident = uri.split(":")
    return f"https://open.spotify.com/{genre}/{ident}"


def _oembed(uri: str) -> dict:
    """Nom et image publics (oEmbed de Spotify, sans compte). Hors connexion : {}."""
    url = OEMBED_URL + "?" + urllib.parse.urlencode({"url": _web(uri)})
    req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "NEXUS-panel"})
    try:
        with _ouvrir(req, 8) as r:
            d = json.loads(r.read().decode("utf-8") or "{}")
    except (urllib.error.URLError, OSError, http.client.HTTPException, ValueError):
        return {}
    image = str(d.get("thumbnail_url") or "")
    return {"nom": str(d.get("title") or "")[:120], "image": image if IMAGE_RE.match(image) else ""}


def ajouter_favori(lien: str, nom: str = "") -> dict:
    uri = analyser_lien(lien)
    favs = reglages()["favoris"]
    if any(f["uri"] == uri for f in favs):
        raise SpotifyErreur("Ce raccourci existe déjà.")
    if len(favs) >= FAVORIS_MAX:
        raise SpotifyErreur(f"{FAVORIS_MAX} raccourcis au plus : retires-en un d'abord.")
    infos = _oembed(uri)
    nom = " ".join(str(nom or "").split())[:120] or infos.get("nom") or NOMS_GENRE[uri.split(":")[1]]
    fav = {"uri": uri, "nom": nom, "image": infos.get("image") or ""}
    config.modifier_section(SECTION, {"favoris": favs + [fav]})
    return fav


def retirer_favori(uri: str) -> None:
    favs = reglages()["favoris"]
    config.modifier_section(SECTION, {"favoris": [f for f in favs if f["uri"] != str(uri or "")]})


def ouvrir(uri: str) -> dict:
    """Clic sur un raccourci : compte relié → lecture directe ; sinon (ou si Spotify refuse) → ouvert dans l'appli
    Spotify du PC (ou dans le navigateur si l'appli n'est pas installée). Renvoie {"mode": "lecture"|"appli"|"web"}."""
    uri = str(uri or "").strip()
    if not URI_RE.match(uri):
        raise SpotifyErreur("lien Spotify invalide")
    if connecte():
        try:
            return {"mode": "lecture", **jouer(uri)}
        except SpotifyErreur as exc:
            if "Premium" not in str(exc):
                raise
    if _lancer_appli(uri):
        return {"mode": "appli"}
    if _lancer_appli(_web(uri)):
        return {"mode": "web"}
    raise SpotifyErreur("Impossible d'ouvrir Spotify sur ce PC.")
