"""Débits en direct : ce PC (compteurs Windows) et la box (tous les appareils, via UPnP IGD).

La box est trouvée par SSDP (le protocole UPnP, sans mot de passe) : on lui demande ses compteurs d'octets
reçus et envoyés côté Internet (service WANCommonInterfaceConfig : GetTotalBytesReceived / GetTotalBytesSent)
et on en tire un débit. Si la box n'a pas l'UPnP (ou l'a désactivé), elle est « non disponible », sans erreur.

Les relevés n'ont lieu que pendant qu'une page les regarde (onglet Réseau ouvert) : rien en arrière-plan sinon.
"""

from __future__ import annotations

import ipaddress
import os
import re
import socket
import threading
import time
import urllib.request
from collections import deque
from urllib.parse import urljoin, urlsplit

HISTORY = 60  # une minute à 1 relevé/s (même longueur que les courbes de l'onglet PC)
PERIODE_S = 1.0
VEILLE_S = 30.0  # plus personne ne regarde depuis 30 s : les relevés s'arrêtent
RECHERCHE_S = 120.0  # box introuvable : nouvel essai toutes les 2 minutes (tant que la page est ouverte)
LISSAGE = 3  # débit de la box sur les 3 dernières secondes : elle met ses compteurs à jour par à-coups
APPS_MAX = 5  # applis affichées (les plus gourmandes)
APPS_MEMOIRE_S = 600.0  # une appli vue sur le réseau ces 10 dernières minutes reste listable (à 0 si muette) : toujours 5 lignes
ECHECS_MAX = 3  # réponses manquées d'affilée avant de déclarer la box injoignable
SOAP_TIMEOUT_S = 1.5
DESC_MAX = 256 * 1024  # description UPnP : quelques Ko d'habitude

SSDP_ADDR = ("239.255.255.250", 1900)
IGD_TYPES = ("urn:schemas-upnp-org:device:InternetGatewayDevice:2", "urn:schemas-upnp-org:device:InternetGatewayDevice:1")
WAN_CIF = "urn:schemas-upnp-org:service:WANCommonInterfaceConfig:1"
U32 = 2**32
DEBIT_MAX = 10e9 / 8  # au-delà de 10 Gb/s, un relevé de box est forcément faux


# --------------------------------------------------------------------------- #
#  Lecture des réponses UPnP (fonctions pures, testées dans outils/tests/test_trafic.py)
# --------------------------------------------------------------------------- #
def parse_ssdp(data: bytes) -> dict[str, str]:
    """En-têtes d'une réponse SSDP (clés en minuscules)."""
    lignes = data.decode("utf-8", "replace").split("\r\n")
    if not lignes or not lignes[0].upper().startswith("HTTP/1.1 200"):
        return {}
    hdr = {}
    for ligne in lignes[1:]:
        if ":" in ligne:
            k, v = ligne.split(":", 1)
            hdr[k.strip().lower()] = v.strip()
    return hdr


def _tag(xml: str, nom: str) -> str | None:
    m = re.search(rf"<{nom}>\s*([^<]*?)\s*</{nom}>", xml)
    return m.group(1) if m else None


def parse_description(xml: str, location: str) -> dict | None:
    """Adresse de contrôle du service WANCommonInterfaceConfig et nom de la box, d'après rootDesc.xml."""
    for bloc in re.findall(r"<service>(.*?)</service>", xml, re.S):
        if _tag(bloc, "serviceType") == WAN_CIF and _tag(bloc, "controlURL"):
            base = _tag(xml, "URLBase") or location
            fabricant, modele = _tag(xml, "manufacturer"), _tag(xml, "modelName")
            nom = " ".join(x for x in (fabricant, modele) if x) or _tag(xml, "friendlyName")
            return {"control": urljoin(base, _tag(bloc, "controlURL")), "modele": nom}
    return None


def compteur(xml: str, nom: str) -> int | None:
    v = _tag(xml, nom)
    try:
        return int(v) if v is not None else None
    except ValueError:
        return None


def ecart(avant: int, apres: int) -> int | None:
    """Octets passés entre deux relevés d'un compteur UPnP. Les compteurs sont sur 32 bits (ils repartent à 0
    après 4 Go) : un compteur passé du haut au bas de l'échelle a fait le tour. Un compteur qui recule un peu
    (relevé décalé de la box, vu sous forte charge) ou retombe d'un coup (box redémarrée) : relevé ignoré."""
    if apres >= avant:
        return apres - avant
    if U32 // 2 <= avant < U32 and apres < U32 // 2:
        return apres + U32 - avant
    return None


def _meme_hote(url: str, ip: str) -> bool:
    try:
        return urlsplit(url).hostname == ip and urlsplit(url).scheme == "http"
    except ValueError:
        return False


# --------------------------------------------------------------------------- #
#  Dialogue avec la box
# --------------------------------------------------------------------------- #
def _ip_locale_vers(gw: str) -> str | None:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect((gw, 9))  # UDP : aucun paquet envoyé, choisit juste l'interface
            return s.getsockname()[0]
    except OSError:
        return None


def chercher_box(gw: str, attente: float = 2.5) -> dict | None:
    """Envoie une recherche SSDP et garde la première réponse IGD de la passerelle elle-même (jamais d'un autre
    appareil du réseau) ; puis lit sa description. None si la box ne répond pas en UPnP."""
    locales: list[str] = []
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM, socket.IPPROTO_UDP) as s:
        s.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_TTL, 2)
        ip = _ip_locale_vers(gw)
        if ip:
            s.bind((ip, 0))
            s.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_IF, socket.inet_aton(ip))
        s.settimeout(0.3)
        for st in IGD_TYPES:
            msg = f'M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: 2\r\nST: {st}\r\n\r\n'
            s.sendto(msg.encode(), SSDP_ADDR)
        fin = time.monotonic() + attente
        while time.monotonic() < fin:
            try:
                data, (src, _port) = s.recvfrom(8192)
            except TimeoutError:
                continue
            except OSError:
                break
            loc = parse_ssdp(data).get("location", "")
            if src == gw and _meme_hote(loc, gw) and loc not in locales:
                locales.append(loc)
    for loc in locales:
        try:
            with urllib.request.urlopen(loc, timeout=3) as r:
                xml = r.read(DESC_MAX).decode("utf-8", "replace")
        except Exception:
            continue
        info = parse_description(xml, loc)
        if info and _meme_hote(info["control"], gw):
            return info
    return None


def soap(control: str, action: str) -> str:
    corps = (
        '<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" '
        's:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body>'
        f'<u:{action} xmlns:u="{WAN_CIF}"/></s:Body></s:Envelope>'
    ).encode()
    req = urllib.request.Request(control, data=corps, headers={"Content-Type": 'text/xml; charset="utf-8"', "SOAPAction": f'"{WAN_CIF}#{action}"'})
    with urllib.request.urlopen(req, timeout=SOAP_TIMEOUT_S) as r:
        return r.read(64 * 1024).decode("utf-8", "replace")


def lire_compteurs(control: str) -> tuple[int, int] | None:
    try:
        rx = compteur(soap(control, "GetTotalBytesReceived"), "NewTotalBytesReceived")
        tx = compteur(soap(control, "GetTotalBytesSent"), "NewTotalBytesSent")
    except Exception:
        return None
    return (rx, tx) if rx is not None and tx is not None else None


# --------------------------------------------------------------------------- #
#  Relevés
# --------------------------------------------------------------------------- #
class Serie:
    """Débit reçu / envoyé et sa dernière minute."""

    def __init__(self) -> None:
        self.rx: deque = deque(maxlen=HISTORY)
        self.tx: deque = deque(maxlen=HISTORY)

    def ajouter(self, rx: float, tx: float) -> None:
        self.rx.append(round(rx, 1))
        self.tx.append(round(tx, 1))

    def vider(self) -> None:
        self.rx.clear()
        self.tx.clear()

    def etat(self) -> dict:
        return {
            "rx": self.rx[-1] if self.rx else None,
            "tx": self.tx[-1] if self.tx else None,
            "hist_rx": list(self.rx),
            "hist_tx": list(self.tx),
        }


def noms_processus() -> dict[int, str]:
    """pid -> nom de l'exécutable (un seul appel système)."""
    import winproc

    liste = winproc.processus()
    if liste is None:
        import psutil

        return {p.pid: p.info["name"] or "" for p in psutil.process_iter(["name"])}
    return {pid: nom for pid, _ppid, nom, _cpu, _ram in liste}


class TraficMonitor:
    """pc_reader : stats.NetMonitor().read (débits du PC) ; gateway_getter : IP de la box (lan.PingMonitor) ;
    apps : etw_reseau.Ecoute (débit par appli), ou None."""

    def __init__(self, gateway_getter, pc_reader, chercher=chercher_box, lire=lire_compteurs, apps=None, noms=noms_processus) -> None:
        self._gateway = gateway_getter
        self._pc = pc_reader
        self._chercher, self._lire = chercher, lire
        self._apps, self._noms_f = apps, noms
        self._noms: dict[int, str] = {}
        self._apps_fen: deque = deque(maxlen=LISSAGE)  # (durée, {nom: [reçus, envoyés]}) des derniers relevés
        self._apps_t: float | None = None
        self._apps_vus: dict[str, float] = {}  # appli -> dernière fois qu'elle a utilisé le réseau
        self._moi = os.getpid()  # NEXUS lui-même (python.exe en version source) : affiché « NEXUS »
        self.apps_liste: list[dict] = []  # toutes les applis listables, avec leur débit
        self._lock = threading.Lock()
        self._thread: threading.Thread | None = None
        self._vu = 0.0  # dernier passage d'une page
        self.pc = Serie()
        self.box = Serie()
        self.box_statut = "recherche"  # recherche | ok | indisponible
        self.box_info: dict | None = None
        self._box_prec: tuple[int, int, float] | None = None
        self._fenetre: deque = deque(maxlen=LISSAGE + 1)  # (octets reçus, envoyés cumulés, heure)
        self._echecs = 0
        self._prochaine_recherche = 0.0

    # -- appelé par la route --
    @staticmethod
    def classer(liste: list[dict], tri: str = "rx") -> list[dict]:
        """Les APPS_MAX applis qui reçoivent (tri « rx ») ou envoient (« tx ») le plus."""
        autre = "tx" if tri == "rx" else "rx"
        return sorted(liste, key=lambda x: (-x[tri], -x[autre], x["nom"].lower()))[:APPS_MAX]

    def state(self, tri: str = "rx") -> dict:
        tri = tri if tri in ("rx", "tx") else "rx"
        with self._lock:
            self._vu = time.monotonic()
            if self._thread is None or not self._thread.is_alive():
                self._thread = threading.Thread(target=self._loop, daemon=True, name="trafic")
                self._thread.start()
            return {
                "pc": self.pc.etat(),
                "box": {
                    **self.box.etat(),
                    "statut": self.box_statut,
                    "modele": self.box_info["modele"] if self.box_info else None,
                },
                "apps": {"statut": self._apps.etat() if self._apps else "indisponible", "tri": tri, "liste": self.classer(self.apps_liste, tri)},
            }

    def arreter_apps(self) -> None:
        """Débit par appli désactivé : la lecture s'arrête tout de suite."""
        if self._apps:
            self._apps.arreter()
        with self._lock:
            self._apps_fen.clear()
            self._apps_vus.clear()
            self.apps_liste = []

    # -- relevés --
    def _loop(self) -> None:
        reprise = True
        while True:
            if time.monotonic() - self._vu > VEILLE_S:
                # Personne ne regarde : on s'arrête ; au retour, les courbes repartent de zéro
                with self._lock:
                    self.pc.vider()
                    self.box.vider()
                    self._box_prec = None
                    self._fenetre.clear()
                    self._apps_fen.clear()
                    self._apps_t = None
                    self._apps_vus.clear()
                    self.apps_liste = []
                    self._thread = None
                if self._apps:
                    self._apps.arreter()
                return
            t0 = time.monotonic()
            self.tick(reprise)
            reprise = False
            time.sleep(max(0.05, PERIODE_S - (time.monotonic() - t0)))

    def tick(self, reprise: bool = False) -> None:
        """Un relevé (PC puis box). reprise : le premier relevé sert seulement de point de départ."""
        try:
            n = self._pc()
            if not reprise:
                with self._lock:
                    self.pc.ajouter(n["rx_rate"], n["tx_rate"])
        except Exception:
            pass
        self._tick_apps(reprise)
        self._tick_box()

    def _tick_apps(self, reprise: bool) -> None:
        """Débit par appli : octets par pid depuis le relevé précédent, regroupés par nom (chrome.exe ×24 = une
        ligne), moyenne des 3 dernières secondes pour que le classement ne saute pas à chaque relevé."""
        a = self._apps
        if a is None:
            return
        a.demarrer()
        c = a.releve()
        t = time.monotonic()
        prec, self._apps_t = self._apps_t, t
        if reprise or prec is None or a.etat() != "ok":
            self._apps_fen.clear()
            with self._lock:
                self.apps_liste = []
            return
        if any(pid not in self._noms for pid in c):
            try:
                self._noms = self._noms_f() or self._noms
            except Exception:
                pass
        par_nom: dict[str, list[int]] = {}
        for pid, (rx, tx) in c.items():
            nom = "NEXUS" if pid == self._moi else "Système (Windows)" if pid in (0, 4) else self._noms.get(pid) or "Processus fermé"
            v = par_nom.setdefault(nom, [0, 0])
            v[0] += rx
            v[1] += tx
        self._apps_fen.append((t - prec, par_nom))
        duree = sum(d for d, _ in self._apps_fen)
        total: dict[str, list[int]] = {}
        for _, m in self._apps_fen:
            for nom, (rx, tx) in m.items():
                v = total.setdefault(nom, [0, 0])
                v[0] += rx
                v[1] += tx
        for nom, (rx, tx) in par_nom.items():
            if rx + tx:
                self._apps_vus[nom] = t
        for nom in [n for n, vu in self._apps_vus.items() if t - vu > APPS_MEMOIRE_S]:
            del self._apps_vus[nom]
        liste = []
        for nom in self._apps_vus:
            rx, tx = total.get(nom, (0, 0))
            liste.append({"nom": nom, "rx": round(rx / duree, 1), "tx": round(tx / duree, 1)})
        with self._lock:
            self.apps_liste = liste

    def _tick_box(self) -> None:
        maintenant = time.monotonic()
        if self.box_info is None:
            if maintenant < self._prochaine_recherche:
                return
            self._prochaine_recherche = maintenant + RECHERCHE_S
            gw = self._gateway()
            info = self._chercher(gw) if _valide_ipv4(gw) else None
            with self._lock:
                self.box_info, self.box_statut, self._echecs, self._box_prec = info, "ok" if info else "indisponible", 0, None
            if not info:
                return
        lu = self._lire(self.box_info["control"])
        t = time.monotonic()
        if lu is None:
            self._echecs += 1
            if self._echecs >= ECHECS_MAX:  # box injoignable : on la recherche à nouveau
                with self._lock:
                    self.box_info, self.box_statut, self._box_prec = None, "indisponible", None
                    self.box.vider()
                    self._fenetre.clear()
                self._prochaine_recherche = 0.0
            return
        self._echecs = 0
        prec, self._box_prec = self._box_prec, (lu[0], lu[1], t)
        if prec is None:
            return
        dt = t - prec[2]
        drx, dtx = ecart(prec[0], lu[0]), ecart(prec[1], lu[1])
        if dt <= 0 or dt > 5 * PERIODE_S or drx is None or dtx is None or max(drx, dtx) / dt > DEBIT_MAX:
            self._fenetre.clear()  # trou dans les relevés, box redémarrée ou valeur impossible : on repart d'ici
            return
        f = self._fenetre
        if not f:
            f.append((0, 0, prec[2]))
        f.append((f[-1][0] + drx, f[-1][1] + dtx, t))
        duree = f[-1][2] - f[0][2]
        with self._lock:
            self.box.ajouter((f[-1][0] - f[0][0]) / duree, (f[-1][1] - f[0][1]) / duree)


def _valide_ipv4(ip: str | None) -> bool:
    try:
        ipaddress.IPv4Address(ip or "")
        return True
    except ValueError:
        return False
