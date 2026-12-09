"""NEXUS de test : la version en cours de développement (ce dossier), lancée à côté du vrai NEXUS.

- Adresse http://127.0.0.1:8780, données dans %LOCALAPPDATA%\\NEXUS-test : une copie des vraies données, faite au
  premier lancement (ou avec --rafraichir). Rien de ce qu'on fait dans le test ne touche le vrai NEXUS.
- Badge jaune « TEST » sur la page. Pas de bot Discord, pas d'accès téléphone, pas de changement du plan
  d'alimentation. Spotify et Google Agenda ne sont pas connectés : leurs identifiants restent en mémoire, le test
  ne peut donc pas déconnecter ceux du vrai NEXUS.
- Relancé à chaque fois : un double-clic sur outils\\NEXUS-test.bat prend les dernières modifications.

Usage : python outils/nexus_test.py [--rafraichir | --arreter] [--sans-navigateur]
"""

from __future__ import annotations

import json
import os
import shutil
import sqlite3
import subprocess
import sys
import time
import urllib.request
import webbrowser
from pathlib import Path

import psutil

BASE = Path(__file__).resolve().parents[1]
PORT = 8780  # hors des ports du vrai NEXUS (8765 à 8767) et du mode navigateur (8000)
ADRESSE = f"http://127.0.0.1:{PORT}/"
LOCAL = Path(os.environ.get("LOCALAPPDATA") or Path.home() / "AppData" / "Local")
VRAI = LOCAL / "NEXUS"  # données du vrai NEXUS (lues seulement)
TEST = LOCAL / "NEXUS-test"
# Copiés depuis le vrai NEXUS ; data\ sans le cache du navigateur intégré (170 Mo) ni les sauvegardes
FICHIERS = ("config.json", "deck.json", "jeux.json")
DOSSIERS = ("actions", "profils")
DATA_EXCLUS = {"webview", "backups"}
CREATE_NO_WINDOW = 0x08000000
CREATE_NEW_PROCESS_GROUP = 0x00000200


def dire(texte: str) -> None:
    print(f"[NEXUS test] {texte}", flush=True)


def serveurs() -> list[psutil.Process]:
    """Le serveur de test : ce qui écoute sur le port 8780 avec app.py, et son parent app.py (lanceur du venv)."""
    trouves: dict[int, psutil.Process] = {}
    for c in psutil.net_connections("tcp"):
        if c.laddr and c.laddr.port == PORT and c.status == psutil.CONN_LISTEN and c.pid:
            try:
                p = psutil.Process(c.pid)
                if any(a.endswith("app.py") for a in p.cmdline()):
                    trouves[p.pid] = p
                    parent = p.parent()
                    if parent and any(a.endswith("app.py") for a in parent.cmdline()):
                        trouves[parent.pid] = parent
            except (psutil.Error, OSError):
                pass
    return list(trouves.values())


def arreter() -> bool:
    procs = serveurs()
    for p in procs:
        try:
            p.kill()
        except psutil.Error:
            pass
    psutil.wait_procs(procs, timeout=10)
    return bool(procs)


def copier_db(source: Path, cible: Path) -> None:
    """Base SQLite copiée proprement même pendant que le vrai NEXUS écrit dedans."""
    src = sqlite3.connect(f"file:{source}?mode=ro", uri=True)
    dst = sqlite3.connect(cible)
    try:
        src.backup(dst)
    finally:
        dst.close()
        src.close()


def copier_data(source: Path, cible: Path) -> None:
    cible.mkdir(parents=True, exist_ok=True)
    for el in source.iterdir():
        if el.name in DATA_EXCLUS or el.name.endswith(("-wal", "-shm", "-journal")):
            continue
        if el.is_dir():
            shutil.copytree(el, cible / el.name)
        elif el.suffix == ".db":
            copier_db(el, cible / el.name)
        else:
            shutil.copy2(el, cible / el.name)


def regler(fichier: Path, **valeurs) -> None:
    try:
        d = json.loads(fichier.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return
    d.update(valeurs)
    fichier.write_text(json.dumps(d, ensure_ascii=False, indent=2), encoding="utf-8")


def copier_vraies_donnees() -> None:
    if not (VRAI / "config.json").exists():
        dire("pas de vrai NEXUS installé sur ce PC : le test démarre avec des données vides")
        TEST.mkdir(parents=True, exist_ok=True)
        return
    if TEST.exists():
        shutil.rmtree(TEST)
    TEST.mkdir(parents=True)
    for nom in FICHIERS:
        if (VRAI / nom).is_file():
            shutil.copy2(VRAI / nom, TEST / nom)
    for nom in DOSSIERS:
        if (VRAI / nom).is_dir():
            shutil.copytree(VRAI / nom, TEST / nom)
    if (VRAI / "data").is_dir():
        copier_data(VRAI / "data", TEST / "data")
    # Le test reste sur ce PC (le téléphone parle au vrai NEXUS) et ne touche pas au plan d'alimentation
    regler(TEST / "data" / "remote.json", enabled=False)
    regler(TEST / "data" / "gamemode.json", power_enabled=False)
    (TEST / ".copie-test").write_text(time.strftime("%Y-%m-%d %H:%M:%S"), encoding="utf-8")
    dire(f"copie des vraies données faite dans {TEST}")


def profils_du_code() -> None:
    """Profils fournis (JARVIS, ULTRON…) repris du code à chaque lancement : le test montre toujours ceux en cours de
    développement, même sans changement de version (NEXUS, lui, ne remplace un profil que par une version plus récente)."""
    source = BASE / "profils"
    if not source.is_dir():
        return
    for dossier in source.iterdir():
        if not dossier.is_dir() or dossier.name.startswith(("_", ".")):
            continue
        cible = TEST / "profils" / dossier.name
        shutil.rmtree(cible, ignore_errors=True)  # (fichiers retirés du code : partis aussi ; un fichier encore ouvert reste)
        shutil.copytree(dossier, cible, dirs_exist_ok=True)


def demarrer() -> int:
    python = BASE / ".venv" / "Scripts" / "python.exe"
    if not python.exists():
        python = Path(sys.executable)
    env = {k: v for k, v in os.environ.items() if k not in ("PYTHONPATH", "PYTHONHOME")}
    env.update(
        NEXUS_PORT=str(PORT),
        NEXUS_DATA_DIR=str(TEST),
        NEXUS_COPIE_TEST="1",
        NEXUS_NO_BOT="1",
        NEXUS_IDENTIFIANTS="memoire",
        NEXUS_OPEN_BROWSER="0",
        PYTHONIOENCODING="utf-8",
        PYTHONUTF8="1",
    )
    (TEST / "logs").mkdir(parents=True, exist_ok=True)
    with (TEST / "logs" / "serveur-test.log").open("a", encoding="utf-8") as sortie:
        sortie.write(f"\n===== NEXUS test {time.strftime('%Y-%m-%d %H:%M:%S')} =====\n")
        sortie.flush()
        subprocess.Popen(
            [str(python), "app.py"],
            cwd=BASE,
            env=env,
            stdout=sortie,
            stderr=subprocess.STDOUT,
            stdin=subprocess.DEVNULL,
            creationflags=CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP,
        )
    limite = time.time() + 40
    while time.time() < limite:
        try:
            with urllib.request.urlopen(ADRESSE, timeout=2) as r:
                if r.status == 200:
                    return 0
        except OSError:
            time.sleep(0.5)
    dire(f"le serveur de test ne répond pas : voir {TEST / 'logs' / 'serveur-test.log'}")
    return 1


def main() -> int:
    args = set(sys.argv[1:])
    if "--arreter" in args:
        dire("NEXUS de test arrêté" if arreter() else "le NEXUS de test ne tournait pas")
        return 0
    if arreter():
        dire("ancien NEXUS de test arrêté")
    if "--rafraichir" in args or not (TEST / ".copie-test").exists():
        copier_vraies_donnees()
    profils_du_code()
    if demarrer() != 0:
        return 1
    dire(f"NEXUS de test prêt : {ADRESSE}")
    if "--sans-navigateur" not in args:
        webbrowser.open(ADRESSE)
    return 0


if __name__ == "__main__":
    sys.exit(main())
