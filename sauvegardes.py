r"""Sauvegarde automatique des données personnelles : une copie par jour, les 7 dernières gardées.

- Où : sauvegardes\<date_heure>\ (à côté de data\, donc jamais recopié par les sauvegardes de mise à jour).
- Quoi : la base (journal, souvenirs, statistiques), les photos, l'agenda, Philibert, le lanceur, le Deck, jeux.json.
  Jamais config.json, les appareils appairés ni les jetons.
- Photos : liens physiques (elles ne changent jamais une fois ajoutées), donc sans place en plus ; copie si le disque
  ne le permet pas (clé USB en FAT32).
- Une base abîmée ne remplace jamais une bonne copie : elle est vérifiée avant que les anciennes soient effacées.
- Restaurer : l'état actuel est d'abord copié (« avant restauration »), on peut donc revenir en arrière.
"""

from __future__ import annotations

import datetime as dt
import json
import os
import re
import shutil
import sqlite3
import threading
import time
from pathlib import Path

import agenda
import db
import paths
import store
import version

DOSSIER = paths.USER_ROOT / "sauvegardes"
GARDER = {"auto": 7, "manuelle": 3, "avant": 3}  # copies gardées, par genre
NOMS = {"auto": "automatique", "manuelle": "à la demande", "avant": "avant une restauration"}
NOM_RE = re.compile(r"^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}(-\d+)?$")
PHOTOS = store.DATA_DIR / "souvenirs"
# fichier de la sauvegarde -> emplacement réel
FICHIERS = {
    "agenda.json": store.DATA_DIR / "agenda.json",
    "launcher.json": store.DATA_DIR / "launcher.json",
    "philibert.json": store.DATA_DIR / "philibert.json",
    "deck.json": paths.DECK_FILE,
    "jeux.json": paths.JEUX_FILE,
}
DEPART_S, VERIF_S, ESSAI_S = 60, 600, 3600  # 1re vérification, puis toutes les 10 min ; après un échec : 1 h

_verrou = threading.RLock()
_stop = threading.Event()
_thread: threading.Thread | None = None
etat: dict = {"erreur": None, "essai": 0.0}
# Appelés avec le contenu restauré, pour les services qui gardent ces données en mémoire (posés par app.py)
RECHARGER: dict = {}


class SauvegardeError(ValueError):
    """Message lisible, affiché tel quel sur la page."""


# --------------------------------------------------------------------------- #
#  Lecture
# --------------------------------------------------------------------------- #
def _infos(dossier: Path) -> dict | None:
    try:
        d = json.loads((dossier / "infos.json").read_text(encoding="utf-8"))
        return d if isinstance(d, dict) else None
    except (OSError, ValueError):
        return None


def liste() -> list[dict]:
    """Sauvegardes terminées, la plus récente d'abord."""
    out = []
    for d in DOSSIER.glob("*"):
        i = _infos(d) if d.is_dir() and NOM_RE.match(d.name) else None
        if i:
            genre = i.get("genre") if i.get("genre") in GARDER else "manuelle"
            out.append(
                {
                    "nom": d.name,
                    "cree": float(i.get("cree") or 0),
                    "genre": genre,
                    "genre_nom": NOMS[genre],
                    "version": str(i.get("version") or "?"),
                    "photos": int(i.get("photos") or 0),
                    "abimee": bool(i.get("abimee")),
                }
            )
    return sorted(out, key=lambda s: (s["cree"], s["nom"]), reverse=True)


# --------------------------------------------------------------------------- #
#  Création
# --------------------------------------------------------------------------- #
def _verifier(fichier: Path) -> int:
    """Contrôle une copie de la base ; renvoie son numéro de schéma. SauvegardeError si elle est abîmée."""
    try:
        con = sqlite3.connect(fichier)
        try:
            r = con.execute("PRAGMA quick_check").fetchone()[0]
            v = con.execute("PRAGMA user_version").fetchone()[0]
        finally:
            con.close()
    except sqlite3.Error as exc:
        raise SauvegardeError(f"base de données abîmée ({exc})") from exc
    if r != "ok":
        raise SauvegardeError(f"base de données abîmée ({r[:120]})")
    return v


def _copier_base(cible: Path) -> None:
    """Copie cohérente, même pendant que NEXUS écrit (API de sauvegarde de SQLite)."""
    try:
        src = sqlite3.connect(db.DB_FILE, timeout=10)
        try:
            dst = sqlite3.connect(cible)
            try:
                src.backup(dst)
                dst.execute("PRAGMA journal_mode=DELETE")  # un seul fichier, sans -wal à côté
            finally:
                dst.close()
        finally:
            src.close()
    except sqlite3.Error as exc:
        raise SauvegardeError(f"base de données illisible ({exc})") from exc
    _verifier(cible)


def _lier(src: Path, dst: Path) -> None:
    dst.parent.mkdir(parents=True, exist_ok=True)
    try:
        os.link(src, dst)
    except OSError:
        shutil.copy2(src, dst)


def creer(genre: str = "manuelle", garder_aussi: str = "") -> str:
    """Crée une sauvegarde et renvoie son nom. genre « avant » : une base abîmée est quand même gardée, telle quelle."""
    with _verrou:
        base = nom = time.strftime("%Y-%m-%d_%H-%M-%S")
        n = 1
        while (DOSSIER / nom).exists():  # (deux sauvegardes dans la même seconde)
            n += 1
            nom = f"{base}-{n}"
        tmp = DOSSIER / f"{nom}.encours"
        shutil.rmtree(tmp, ignore_errors=True)
        tmp.mkdir(parents=True)
        try:
            abimee = False
            if db.DB_FILE.exists():
                try:
                    _copier_base(tmp / "nexus.db")
                except SauvegardeError:
                    if genre != "avant":
                        raise
                    abimee = True
                    for suffixe in ("", "-wal"):
                        f = db.DB_FILE.with_name(db.DB_FILE.name + suffixe)
                        if f.is_file():
                            shutil.copy2(f, tmp / f"nexus.db{suffixe}")
            for rel, src in FICHIERS.items():
                if src.is_file():
                    shutil.copy2(src, tmp / rel)
            photos = 0
            if PHOTOS.is_dir():
                for f in PHOTOS.rglob("*"):
                    if f.is_file():
                        _lier(f, tmp / "souvenirs" / f.relative_to(PHOTOS))
                        photos += f.parent == PHOTOS
            infos = {"cree": time.time(), "genre": genre, "version": version.current(), "photos": photos, "abimee": abimee}
            (tmp / "infos.json").write_text(json.dumps(infos, ensure_ascii=False, indent=1), encoding="utf-8")
            tmp.rename(DOSSIER / nom)
        except OSError as exc:
            shutil.rmtree(tmp, ignore_errors=True)
            raise SauvegardeError(f"écriture impossible ({exc.strerror or exc})") from exc
        except SauvegardeError:
            shutil.rmtree(tmp, ignore_errors=True)
            raise
        nettoyer({nom, garder_aussi})
        return nom


def nettoyer(proteges: set[str] | None = None) -> list[str]:
    """Efface les sauvegardes au-delà du nombre gardé, par genre, et les restes d'une copie interrompue."""
    retires = []
    vus = dict.fromkeys(GARDER, 0)
    for s in liste():
        vus[s["genre"]] += 1
        if vus[s["genre"]] > GARDER[s["genre"]] and s["nom"] not in (proteges or ()):
            shutil.rmtree(DOSSIER / s["nom"], ignore_errors=True)
            retires.append(s["nom"])
    for d in DOSSIER.glob("*.encours"):
        shutil.rmtree(d, ignore_errors=True)
    return retires


# --------------------------------------------------------------------------- #
#  Restauration
# --------------------------------------------------------------------------- #
def restaurer(nom: str) -> dict:
    """Remet les données de cette sauvegarde. Les photos ajoutées depuis restent dans leur dossier."""
    if not NOM_RE.match(str(nom or "")) or not (infos := _infos(DOSSIER / nom)):
        raise SauvegardeError("sauvegarde introuvable")
    dossier = DOSSIER / nom
    base = dossier / "nexus.db"
    if infos.get("abimee"):
        raise SauvegardeError("la base de cette sauvegarde est abîmée : choisis-en une autre")
    with _verrou:
        # Tout est lu et vérifié AVANT de toucher aux données
        if base.is_file() and _verifier(base) > db.VERSION:
            raise SauvegardeError("cette sauvegarde vient d'une version plus récente de NEXUS")
        contenus = {}
        for rel in FICHIERS:
            f = dossier / rel
            if f.is_file():
                try:
                    texte = f.read_text(encoding="utf-8-sig")
                    json.loads(texte)
                except (OSError, ValueError) as exc:
                    raise SauvegardeError(f"{rel} est illisible dans cette sauvegarde") from exc
                contenus[rel] = texte
        avant = creer("avant", garder_aussi=nom)
        try:
            if base.is_file():
                _remettre_base(base)
            for src in (dossier / "souvenirs").rglob("*"):
                cible = PHOTOS / src.relative_to(dossier / "souvenirs")
                if src.is_file() and not cible.exists():
                    _lier(src, cible)
            for rel, texte in contenus.items():
                if rel in RECHARGER:
                    RECHARGER[rel](texte)
                else:
                    _ecrire(FICHIERS[rel], texte)
        except (OSError, sqlite3.Error, ValueError) as exc:
            raise SauvegardeError(f"restauration incomplète ({exc}) : tes données d'avant sont dans la sauvegarde « avant une restauration »") from exc
    return {"nom": nom, "cree": infos.get("cree"), "avant": avant}


def _ecrire(cible: Path, texte: str) -> None:
    with agenda._lock, store._lock:
        cible.parent.mkdir(parents=True, exist_ok=True)
        tmp = cible.with_suffix(".tmp")
        tmp.write_text(texte, encoding="utf-8")
        tmp.replace(cible)


def _remettre_base(source: Path) -> None:
    """Remplace le contenu de la base en service, d'un seul coup (les connexions ouvertes voient la suite), puis
    applique les migrations si la sauvegarde date d'un ancien schéma."""
    src = sqlite3.connect(source)
    try:
        dst = sqlite3.connect(db.DB_FILE, timeout=20)
        try:
            src.backup(dst)
        finally:
            dst.close()
    finally:
        src.close()
    db.migrate()


# --------------------------------------------------------------------------- #
#  Service : une par jour
# --------------------------------------------------------------------------- #
def a_faire(maintenant: dt.datetime | None = None) -> bool:
    """Pas encore de sauvegarde automatique aujourd'hui ?"""
    jour = (maintenant or dt.datetime.now()).date()
    return not any(s["genre"] == "auto" and dt.datetime.fromtimestamp(s["cree"]).date() == jour for s in liste())


def verifier_jour() -> str | None:
    """Fait la sauvegarde du jour si elle manque. Renvoie son nom, ou None."""
    if time.time() - etat["essai"] < ESSAI_S and etat["erreur"]:
        return None
    if not a_faire():
        return None
    etat["essai"] = time.time()
    try:
        nom = creer("auto")
        etat["erreur"] = None
        return nom
    except Exception as exc:  # jamais d'arrêt du service : l'erreur s'affiche dans Santé et dans les Réglages
        etat["erreur"] = str(exc)
        print(f"[Sauvegarde] AVERTISSEMENT : sauvegarde du jour impossible : {exc}")
        return None


def demarrer() -> None:
    global _thread
    if _thread and _thread.is_alive():
        return
    _stop.clear()

    def boucle():
        attente = DEPART_S
        while not _stop.wait(attente):
            attente = VERIF_S
            verifier_jour()

    _thread = threading.Thread(target=boucle, daemon=True, name="sauvegardes")
    _thread.start()


def arreter() -> None:
    _stop.set()


def resume() -> dict:
    s = liste()
    return {"sauvegardes": s, "erreur": etat["erreur"], "garder": GARDER["auto"], "dossier": str(DOSSIER)}
