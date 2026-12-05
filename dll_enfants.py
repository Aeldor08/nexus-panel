"""Programmes lancés par NEXUS.exe : sans le dossier _internal de NEXUS dans leur recherche de DLL.

Le chargeur de PyInstaller appelle SetDllDirectoryW(_internal) au démarrage de NEXUS.exe. Les programmes que NEXUS
lance en héritent : navigateur (connexion à Spotify ou Google, liens), appli Spotify, jeux et applis du Lanceur et du
deck… Ils chargent alors des DLL de NEXUS (VCRUNTIME140.dll…) et les gardent ouvertes tant qu'ils tournent : la mise
à jour suivante ne peut plus remplacer ces fichiers (installeur en échec « code 5 », NEXUS.exe disparu).

installer() enveloppe les deux portes de sortie de Python sous Windows : _winapi.CreateProcess (subprocess) et
os.startfile (ShellExecute : webbrowser, liens, raccourcis). Le temps du lancement, le dossier de DLL revient à celui
de Windows ; il est rétabli juste après pour NEXUS. Le dossier _internal est aussi retiré du PATH transmis.
Sans effet hors de l'exe (sources, tests) et hors Windows.
"""

from __future__ import annotations

import functools
import os
import sys
import threading

_verrou = threading.RLock()  # (le dossier de DLL est commun à tout le processus)
_installe = False


def dossier_nexus() -> str:
    """Dossier _internal de NEXUS.exe ('' hors de l'exe)."""
    return str(getattr(sys, "_MEIPASS", "") or "") if getattr(sys, "frozen", False) else ""


def _sans_dll_nexus(fonction, dossier: str):
    import ctypes

    k32 = ctypes.WinDLL("kernel32", use_last_error=True)
    k32.SetDllDirectoryW.argtypes = [ctypes.c_wchar_p]

    @functools.wraps(fonction)
    def lancer(*args, **kwargs):
        with _verrou:
            k32.SetDllDirectoryW(None)
            try:
                return fonction(*args, **kwargs)
            finally:
                k32.SetDllDirectoryW(dossier)

    lancer._nexus_sans_dll = True
    return lancer


def _path_sans(dossier: str) -> None:
    norme = os.path.normcase(os.path.normpath(dossier))
    parts = [p for p in os.environ.get("PATH", "").split(os.pathsep) if p and os.path.normcase(os.path.normpath(p)) != norme]
    os.environ["PATH"] = os.pathsep.join(parts)


def nettoyer(dossier: str) -> int:
    """Efface les DLL mises de côté par la mise à jour (*.verrouille-…, encore ouvertes à ce moment-là par un
    autre programme) dès qu'elles sont libres. Renvoie le nombre de fichiers effacés."""
    from pathlib import Path

    n = 0
    try:
        for f in Path(dossier).rglob("*.verrouille-*"):
            try:
                f.unlink()
                n += 1
            except OSError:
                pass  # (toujours utilisé : à un prochain démarrage)
    except OSError:
        pass
    return n


def installer(dossier: str | None = None) -> bool:
    """À appeler au démarrage de NEXUS.exe (nexus_launcher.main). Renvoie True si actif."""
    global _installe
    dossier = dossier if dossier is not None else dossier_nexus()
    if os.name != "nt" or not dossier:
        return False
    if _installe:
        return True
    import _winapi

    if not getattr(_winapi.CreateProcess, "_nexus_sans_dll", False):
        _winapi.CreateProcess = _sans_dll_nexus(_winapi.CreateProcess, dossier)
    if hasattr(os, "startfile") and not getattr(os.startfile, "_nexus_sans_dll", False):
        os.startfile = _sans_dll_nexus(os.startfile, dossier)
    _path_sans(dossier)
    nettoyer(dossier)
    _installe = True
    return True
