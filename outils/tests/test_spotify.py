"""Playlists Spotify (spotify.py) sans compte Spotify ni réseau : faux Spotify local (OAuth PKCE, API Web, oEmbed),
dossier de données temporaire, jeton en mémoire (jamais dans le vrai gestionnaire d'identifiants de Windows).
Couvre : raccourcis (liens de partage, nom et image, ouverture dans l'appli ou le navigateur), identifiant client,
connexion (PKCE, state, adresse de retour /callback), liste des playlists (pages, « items » et ancien « tracks »),
jeton renouvelé (et remplacé quand Spotify en donne un nouveau), lecture (appareil choisi, appli lancée si fermée),
Premium refusé (repli sur l'appli), accès retiré, déconnexion, garde PC des réglages.
Usage : python outils/tests/test_spotify.py <dossier de NEXUS>"""

import base64
import hashlib
import http.server
import json
import os
import socket
import sys
import tempfile
import threading
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

BASE = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[2]
os.chdir(BASE)
sys.path.insert(0, str(BASE))
TMP = Path(tempfile.mkdtemp(prefix="nexus-spotify-")).resolve()

CLIENT_ID = "0123456789abcdef0123456789abcdef"
PID = "37i9dQZF1DXcBWIGoYBM5M"  # identifiants Spotify : 22 caractères


def port_libre(port: int) -> bool:
    with socket.socket() as so:
        try:
            so.bind(("127.0.0.1", port))
            return True
        except OSError:
            return False


FS = {  # état du faux Spotify
    "codes": {},
    "refresh": "rt-1",
    "rotation": "",
    "refus_refresh": False,
    "acces": set(),
    "devices": [],
    "apparait": None,
    "joues": [],
    "premium": True,
    "playlists": [],
}


class Faux(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _json(self, code, obj=None):
        b = json.dumps(obj).encode() if obj is not None else b""
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def _auth(self):
        tok = (self.headers.get("Authorization") or "").removeprefix("Bearer ")
        if tok not in FS["acces"]:
            self._json(401, {"error": {"status": 401, "message": "The access token expired"}})
            return False
        return True

    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        q = dict(urllib.parse.parse_qsl(u.query))
        if u.path == "/oembed":
            ident = q.get("url", "").rsplit("/", 1)[-1]
            return self._json(200, {"title": f"Ma playlist {ident[:4]}", "thumbnail_url": "https://image-cdn-ak.spotifycdn.com/image/ab67"})
        if not self._auth():
            return None
        if u.path == "/v1/me":
            return self._json(200, {"id": "moi", "display_name": "Moi"})
        if u.path == "/v1/me/playlists":
            off, lim = int(q.get("offset", 0)), int(q.get("limit", 20))
            page = FS["playlists"][off : off + lim]
            return self._json(200, {"items": page, "next": "x" if off + lim < len(FS["playlists"]) else None})
        if u.path == "/v1/me/player/devices":
            return self._json(200, {"devices": FS["devices"]})
        self._json(404, {"error": {"status": 404, "message": "?"}})
        return None

    def do_PUT(self):
        u = urllib.parse.urlparse(self.path)
        q = dict(urllib.parse.parse_qsl(u.query))
        n = int(self.headers.get("Content-Length") or 0)
        corps = json.loads(self.rfile.read(n) or b"{}")
        if not self._auth():
            return None
        if u.path == "/v1/me/player/play":
            if not FS["premium"]:
                return self._json(403, {"error": {"status": 403, "message": "Player command failed: Premium required", "reason": "PREMIUM_REQUIRED"}})
            FS["joues"].append((q.get("device_id"), corps))
            return self._json(204)
        self._json(404, {})
        return None

    def do_POST(self):
        n = int(self.headers.get("Content-Length") or 0)
        f = dict(urllib.parse.parse_qsl(self.rfile.read(n).decode()))
        if self.path != "/api/token" or f.get("client_id") != CLIENT_ID:
            return self._json(400, {"error": "invalid_client"})
        if f.get("grant_type") == "authorization_code":
            ch = FS["codes"].pop(f.get("code"), None)
            calc = base64.urlsafe_b64encode(hashlib.sha256(f.get("code_verifier", "").encode()).digest()).rstrip(b"=").decode()
            if not ch or ch[0] != calc or ch[1] != f.get("redirect_uri"):
                return self._json(400, {"error": "invalid_grant"})
            FS["acces"].add("at-1")
            return self._json(200, {"access_token": "at-1", "refresh_token": FS["refresh"], "expires_in": 3600})
        if f.get("grant_type") == "refresh_token":
            if FS["refus_refresh"] or f.get("refresh_token") != FS["refresh"]:
                return self._json(400, {"error": "invalid_grant"})
            tok = f"at-{len(FS['acces']) + 1}"
            FS["acces"].add(tok)
            r = {"access_token": tok, "expires_in": 3600}
            if FS["rotation"]:
                FS["refresh"] = r["refresh_token"] = FS["rotation"]
                FS["rotation"] = ""
            return self._json(200, r)
        self._json(400, {"error": "unsupported_grant_type"})
        return None


SRV = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Faux)
threading.Thread(target=SRV.serve_forever, daemon=True).start()
P = SRV.server_address[1]
os.environ.update(
    NEXUS_DATA_DIR=str(TMP),
    NEXUS_IDENTIFIANTS="memoire",
    NEXUS_SPOTIFY_AUTH_TEST=f"http://127.0.0.1:{P}/authorize",
    NEXUS_SPOTIFY_TOKEN_TEST=f"http://127.0.0.1:{P}/api/token",
    NEXUS_SPOTIFY_API_TEST=f"http://127.0.0.1:{P}/v1",
    NEXUS_SPOTIFY_OEMBED_TEST=f"http://127.0.0.1:{P}/oembed",
    COMPUTERNAME="MON-PC",
)

import config
import identifiants
import paths
import spotify as S

assert paths.USER_ROOT == TMP, paths.USER_ROOT  # jamais les vraies données
assert identifiants._keyring() is identifiants.MEMOIRE  # jamais le vrai gestionnaire de Windows
passed = failed = 0


def ok(c, m):
    global passed, failed
    if c:
        passed += 1
    else:
        failed += 1
        print("  ÉCHEC", m, flush=True)


def erreur(f, *a, **k) -> str:
    try:
        f(*a, **k)
    except S.SpotifyErreur as exc:
        return str(exc)
    return ""


ouverts = []
S._ouvrir_lien = lambda lien: ouverts.append(lien) or True
config_txt = lambda: config.CONFIG_FILE.read_text(encoding="utf-8") if config.CONFIG_FILE.exists() else ""  # noqa: E731

# =========================================================================== raccourcis (sans compte relié)
print("--- raccourcis")
U = f"spotify:playlist:{PID}"
ok(S.analyser_lien(f"https://open.spotify.com/playlist/{PID}?si=abc123") == U, "lien de partage (avec ?si=…)")
ok(S.analyser_lien(f"https://open.spotify.com/intl-fr/playlist/{PID}") == U, "lien « intl-fr »")
ok(S.analyser_lien(f"spotify:playlist:{PID}") == U, "lien spotify:playlist:…")
ok(S.analyser_lien(f"https://open.spotify.com/album/{PID}") == f"spotify:album:{PID}", "album accepté aussi")
ok("Copier le lien" in erreur(S.analyser_lien, "https://exemple.fr/playlist/abc"), "autre lien refusé")
f = S.ajouter_favori(f"https://open.spotify.com/playlist/{PID}?si=x")
ok(f["nom"] == f"Ma playlist {PID[:4]}" and f["image"].startswith("https://image-cdn-ak.spotifycdn.com/"), f"nom et image retrouvés ({f})")
ok("existe déjà" in erreur(S.ajouter_favori, U), "pas de doublon")
f2 = S.ajouter_favori(f"spotify:album:{'B' * 22}", "  Mon   album  ")
ok(f2["nom"] == "Mon album", "nom donné à la main gardé")
ok([x["uri"] for x in S.court()["favoris"]] == [U, f"spotify:album:{'B' * 22}"] and not S.court()["connecte"], "raccourcis listés, pas relié")
ok(S.ouvrir(U) == {"mode": "appli"} and ouverts[-1] == U, "clic sans compte relié : ouvert dans l'appli Spotify")
S._ouvrir_lien = lambda lien: (ouverts.append(lien) or True) if lien.startswith("https://") else False
ok(S.ouvrir(U) == {"mode": "web"} and ouverts[-1] == f"https://open.spotify.com/playlist/{PID}", "appli absente : ouvert dans le navigateur")
S._ouvrir_lien = lambda lien: ouverts.append(lien) or True
S.retirer_favori(f"spotify:album:{'B' * 22}")
ok([x["uri"] for x in S.court()["favoris"]] == [U], "raccourci retiré")
ok("invalide" in erreur(S.ouvrir, "spotify:playlist:court"), "lien invalide refusé")

# =========================================================================== identifiant client et connexion
print("--- connexion")
ok("32 caractères" in erreur(S.enregistrer_client, "pas-un-identifiant"), "identifiant client invalide refusé")
ok("Enregistre d'abord" in erreur(S.demarrer_connexion), "connexion impossible sans identifiant")
e = S.enregistrer_client(CLIENT_ID.upper())
ok(e["configure"] and not e["connecte"] and e["client_id"] == CLIENT_ID, "identifiant enregistré (minuscules)")
url = S.demarrer_connexion()
q = dict(urllib.parse.parse_qsl(urllib.parse.urlparse(url).query))
ok(
    url.startswith(f"http://127.0.0.1:{P}/authorize?") and q["code_challenge_method"] == "S256" and "user-modify-playback-state" in q["scope"],
    "page de Spotify (PKCE, droits)",
)
ok(q["redirect_uri"].startswith("http://127.0.0.1:") and q["redirect_uri"].endswith("/callback"), f"retour sur 127.0.0.1/callback ({q['redirect_uri']})")
ok(
    q["redirect_uri"] == f"http://127.0.0.1:{S.PORT_RETOUR}/callback" or not port_libre(S.PORT_RETOUR),
    "adresse de retour à déclarer : http://127.0.0.1:8890/callback (le tableau de bord refuse l'adresse sans port)",
)
ok(S.etat()["connexion"]["etat"] == "attente", "connexion en attente")
try:
    urllib.request.urlopen(q["redirect_uri"] + "?code=c1&state=mauvais", timeout=5)
    ok(False, "state faux refusé")
except urllib.error.HTTPError as exc:
    ok(exc.code == 400, "state faux refusé")
# le faux Spotify garde le challenge : la réponse ne passe que si NEXUS envoie le bon code_verifier
FS["codes"]["c1"] = (q["code_challenge"], q["redirect_uri"])
page = urllib.request.urlopen(q["redirect_uri"] + "?" + urllib.parse.urlencode({"code": "c1", "state": q["state"]}), timeout=5).read().decode()
ok("relié à Spotify" in page, "page de retour : relié")
e = S.etat()
ok(e["connecte"] and e["jeton_range"] == "windows" and e["compte"] == "Moi", f"relié, jeton dans le gestionnaire ({e})")
ok(
    "rt-1" not in config_txt() and "rt-1" not in json.dumps(S.etat()) and "rt-1" not in json.dumps(S.court()),
    "jeton jamais dans config.json ni renvoyé au panel",
)
# port 8890 déjà pris par un autre programme : un port libre (Spotify accepte n'importe quel port pour 127.0.0.1)
avant = S._etat.get("connexion")
with socket.socket() as bloque:
    try:
        bloque.bind(("127.0.0.1", S.PORT_RETOUR))
        bloque.listen()
    except OSError:
        pass  # (déjà pris ailleurs : même situation)
    q2 = dict(urllib.parse.parse_qsl(urllib.parse.urlparse(S.demarrer_connexion()).query))
    ok(q2["redirect_uri"].endswith("/callback") and f":{S.PORT_RETOUR}/" not in q2["redirect_uri"], f"port 8890 pris : autre port ({q2['redirect_uri']})")
    S._arreter_serveur_connexion()
S._etat["connexion"] = avant

# =========================================================================== playlists
print("--- playlists")
img = [
    {"url": "https://i.scdn.co/image/grande", "width": 640},
    {"url": "https://i.scdn.co/image/moyenne", "width": 300},
    {"url": "https://i.scdn.co/image/petite", "width": 60},
]
FS["playlists"] = [
    {"uri": f"spotify:playlist:{i:022d}", "name": f"Liste {i}", "images": img, "items": {"total": i}, "owner": {"display_name": "Moi"}} for i in range(55)
]
FS["playlists"][1] = {"uri": f"spotify:playlist:{1:022d}", "name": "Ancienne", "images": None, "tracks": {"total": 7}, "owner": {}}
FS["playlists"].append({"uri": "spotify:playlist:pas-bon", "name": "?"})
pl = S.playlists()
ok(len(pl) == 55 and pl[0]["nom"] == "Liste 0" and pl[54]["nom"] == "Liste 54", f"deux pages lues, lien invalide écarté ({len(pl)})")
ok(pl[3]["image"] == "https://i.scdn.co/image/moyenne" and pl[3]["titres"] == 3, "image de 300 px choisie, nombre de titres (items)")
ok(pl[1]["image"] == "" and pl[1]["titres"] == 7, "ancien champ tracks.total, sans image")
FS["playlists"] = FS["playlists"][:2]
ok(len(S.playlists()) == 55 and len(S.playlists(forcer=True)) == 2, "liste gardée 2 minutes, ⟳ la relit")

# =========================================================================== jeton renouvelé
print("--- jeton")
S._acces["expire"] = 0
FS["rotation"] = "rt-2"
S.playlists(forcer=True)
ok(identifiants.lire(identifiants.SERVICE_SPOTIFY, identifiants.CLE_JETON_SPOTIFY) == "rt-2", "nouveau jeton de Spotify rangé à la place de l'ancien")
FS["acces"].clear()  # jeton d'accès refusé (401) : NEXUS en redemande un
ok(len(S.playlists(forcer=True)) == 2, "jeton d'accès périmé : renouvelé tout seul")

# =========================================================================== lecture
print("--- lecture")
FS["devices"] = [
    {"id": "tel", "name": "Téléphone", "type": "Smartphone", "is_active": False},
    {"id": "autre", "name": "Portable", "type": "Computer", "is_active": False},
    {"id": "pc", "name": "MON-PC", "type": "Computer", "is_active": False},
]
r = S.jouer(U)
ok(r["appareil"] == "MON-PC" and FS["joues"][-1] == ("pc", {"context_uri": U}), f"lancée sur ce PC ({FS['joues'][-1]})")
FS["devices"][0]["is_active"] = True
S.jouer(f"spotify:track:{'T' * 22}")
ok(FS["joues"][-1] == ("tel", {"uris": [f"spotify:track:{'T' * 22}"]}), "appareil déjà en lecture gardé ; un titre seul passe en « uris »")
FS["devices"] = []
S.ATTENTE_APPAREIL = 4.0
n = len(ouverts)


def apparait(lien):
    ouverts.append(lien)
    FS["devices"] = [{"id": "pc", "name": "MON-PC", "type": "Computer", "is_active": False}]
    return True


S._ouvrir_lien = apparait
ok(S.ouvrir(U)["mode"] == "lecture" and ouverts[n:] == ["spotify:"] and FS["joues"][-1][0] == "pc", "appli fermée : NEXUS l'ouvre puis lance la playlist")
FS["devices"] = []
S._ouvrir_lien = lambda lien: ouverts.append(lien) or True
S.ATTENTE_APPAREIL = 1.5
ok("n'apparaît pas" in erreur(S.jouer, U), "appli qui ne vient pas : message clair")
FS["devices"] = [{"id": "pc", "name": "MON-PC", "type": "Computer", "is_active": True}]
FS["premium"] = False
ok("Premium" in erreur(S.jouer, U), "compte sans Premium : message clair")
ok(S.ouvrir(U) == {"mode": "appli"} and ouverts[-1] == U, "sans Premium, le raccourci s'ouvre quand même dans l'appli")
FS["premium"] = True

# =========================================================================== accès retiré, déconnexion
print("--- accès retiré")
S._acces["expire"] = 0
FS["refus_refresh"] = True
ok("reconnecte-toi" in erreur(S.playlists, True), "jeton refusé : il faut se reconnecter")
ok(not S.connecte() and not identifiants.lire(identifiants.SERVICE_SPOTIFY, identifiants.CLE_JETON_SPOTIFY), "jeton inutilisable jeté")
FS["refus_refresh"] = False
S._ranger_jeton("rt-2")
ok(S.connecte(), "reconnecté")
S.deconnecter()
ok(
    not S.connecte() and S.etat()["compte"] == "" and not identifiants.lire(identifiants.SERVICE_SPOTIFY, identifiants.CLE_JETON_SPOTIFY),
    "déconnecté : jeton oublié",
)
ok([x["uri"] for x in S.court()["favoris"]] == [U], "les raccourcis restent")
e = S.enregistrer_client("")
ok(not e["configure"], "identifiant effacé")

# =========================================================================== garde PC
src = (BASE / "app.py").read_text(encoding="utf-8")
garde = src[src.index("PC_SEULEMENT = (") :].split(")", 1)[0]
ok('"/api/spotify/reglages"' in garde and "if path.startswith(PC_SEULEMENT):" in src, "réglages Spotify réservés au PC (garde réseau)")
ok('"/api/sauvegardes"' in garde and '"/api/alertes"' in garde, "sauvegardes et alertes réservées au PC (garde réseau)")
src = (BASE / "routes" / "spotify.py").read_text(encoding="utf-8")
ok('enregistrer_client, text_field(body, "client_id", 64, required=False)' in src, "bouton Effacer : identifiant vide accepté par la route")

SRV.shutdown()
print(f"{passed} tests réussis, {failed} échec(s)")
sys.exit(1 if failed else 0)
