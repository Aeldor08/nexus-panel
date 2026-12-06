"""Lanceur : jeux détectés automatiquement (Steam, Epic, Rockstar, FiveM / RedM, Ankama) + applications ajoutées à la main."""

from __future__ import annotations

import base64
import hashlib
import json
import os
import re
import subprocess
import threading
import time
import winreg
from pathlib import Path

import store

ICON_DIR = store.DATA_DIR / "icons"
STEAM_SKIP = re.compile(
    r"redistributable|steamworks|proton|steamvr|steam linux runtime|"
    r"directx|vcredist|dedicated server|soundtrack",
    re.I,
)
CREATE_NO_WINDOW = 0x08000000
DETACHED = 0x00000008 | 0x00000200  # DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP


def _steam_path() -> Path | None:
    for hive, key in ((winreg.HKEY_CURRENT_USER, r"Software\Valve\Steam"), (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\WOW6432Node\Valve\Steam")):
        try:
            with winreg.OpenKey(hive, key) as k:
                for name in ("SteamPath", "InstallPath"):
                    try:
                        p = Path(winreg.QueryValueEx(k, name)[0])
                        if p.exists():
                            return p
                    except OSError:
                        pass
        except OSError:
            pass
    return None


def _vdf_values(text: str, key: str) -> list[str]:
    return [m.replace("\\\\", "\\") for m in re.findall(rf'"{key}"\s+"([^"]*)"', text, re.I)]


def steam_games() -> list[dict]:
    root = _steam_path()
    if not root:
        return []
    libs = {root}
    try:
        text = (root / "steamapps" / "libraryfolders.vdf").read_text(encoding="utf-8", errors="replace")
        libs |= {Path(p) for p in _vdf_values(text, "path")}
    except OSError:
        pass
    games = {}
    for lib in libs:
        for acf in (lib / "steamapps").glob("appmanifest_*.acf"):
            try:
                t = acf.read_text(encoding="utf-8", errors="replace")
            except OSError:
                continue
            appid = (_vdf_values(t, "appid") or [""])[0]
            name = (_vdf_values(t, "name") or [""])[0]
            if not appid.isdigit() or not name or STEAM_SKIP.search(name):
                continue
            last = int((_vdf_values(t, "LastPlayed") or ["0"])[0] or 0)
            size = int((_vdf_values(t, "SizeOnDisk") or ["0"])[0] or 0)
            cover = _find_cover(root, appid)
            games[appid] = {
                "id": f"steam:{appid}",
                "kind": "game",
                "store": "Steam",
                "name": name,
                "last_played": last or None,
                "size": size or None,
                "cover": f"/api/launcher/cover/{appid}" if cover else None,
                "_target": f"steam://rungameid/{appid}",
            }
    return list(games.values())


def _find_cover(root: Path, appid: str) -> Path | None:
    """Image « header » (460x215) d'un jeu dans le cache local de Steam.
    Anciennes versions : librarycache/<appid>_header.jpg ou <appid>/header.jpg ;
    récentes : librarycache/<appid>/<hash>/library_header[_langue].jpg."""
    cache = root / "appcache" / "librarycache"
    for p in (cache / appid / "header.jpg", cache / f"{appid}_header.jpg"):
        if p.exists():
            return p
    folder = cache / appid
    if folder.is_dir():
        found = sorted(folder.glob("*/library_header*.jpg"), key=lambda p: "_" in p.stem.replace("library_header", ""))
        if found:
            return found[0]
    return None


def steam_cover(appid: str) -> Path | None:
    root = _steam_path()
    if not root or not appid.isdigit():
        return None
    return _find_cover(root, appid)


def epic_games() -> list[dict]:
    folder = Path(os.environ.get("PROGRAMDATA", r"C:\ProgramData")) / "Epic" / "EpicGamesLauncher" / "Data" / "Manifests"
    games = []
    for item in folder.glob("*.item"):
        try:
            m = json.loads(item.read_text(encoding="utf-8", errors="replace"))
        except (OSError, ValueError):
            continue
        if not m.get("bIsApplication", True) or not m.get("AppName"):
            continue
        games.append(
            {
                "id": f"epic:{m['AppName']}",
                "kind": "game",
                "store": "Epic",
                "name": m.get("DisplayName") or m["AppName"],
                "last_played": None,
                "size": m.get("InstallSize"),
                "cover": None,
                "_target": f"com.epicgames.launcher://apps/{m['AppName']}?action=launch&silent=true",
            }
        )
    return games


def _desinstallations() -> list[dict]:
    """Programmes déclarés à Windows (Ajout/Suppression de programmes) : nom, dossier, icône, désinstalleur."""
    out = []
    for hive, chemin in (
        (winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Uninstall"),
        (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"),
        (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"),
    ):
        try:
            racine = winreg.OpenKey(hive, chemin)
        except OSError:
            continue
        with racine:
            for i in range(winreg.QueryInfoKey(racine)[0]):
                try:
                    with winreg.OpenKey(racine, winreg.EnumKey(racine, i)) as k:
                        v = {}
                        for nom in ("DisplayName", "InstallLocation", "DisplayIcon", "UninstallString"):
                            try:
                                v[nom] = str(winreg.QueryValueEx(k, nom)[0] or "")
                            except OSError:
                                v[nom] = ""
                        if v["DisplayName"]:
                            out.append(v)
                except OSError:
                    continue
    return out


def _exe_de(texte: str) -> Path | None:
    """Chemin du .exe lu dans DisplayIcon ou UninstallString (guillemets, « ,0 » et arguments ignorés)."""
    m = re.search(r'"?([a-z]:\\[^"]*?\.exe)', texte or "", re.I)
    return Path(m.group(1)) if m else None


def _jeu(ident: str, store_: str, nom: str, exe: Path) -> dict:
    return {"id": ident, "kind": "game", "store": store_, "name": nom, "last_played": None, "size": None, "cover": None, "_target": str(exe), "_icon": str(exe)}


# Clés « Rockstar Games » qui ne sont pas des jeux
ROCKSTAR_PAS_JEUX = {"launcher", "rockstar games social club", "social club", "installguid", "rockstar games sdk"}
# Exécutable à lancer quand Windows ne le dit pas (le jeu passe ensuite par le Rockstar Games Launcher)
ROCKSTAR_EXES = ("RDR2.exe", "PlayGTAV.exe", "GTA5_Enhanced.exe", "GTA5.exe", "LaunchGTAIV.exe", "LANoire.exe", "Bully.exe", "MaxPayne3.exe")


def rockstar_games(desinst: list[dict] | None = None) -> list[dict]:
    """Rockstar Games Launcher (et ses jeux), d'après le registre de Windows."""
    desinst = _desinstallations() if desinst is None else desinst
    jeux = []
    try:
        racine = winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\WOW6432Node\Rockstar Games")
    except OSError:
        return jeux
    with racine:
        for i in range(winreg.QueryInfoKey(racine)[0]):
            try:
                titre = winreg.EnumKey(racine, i)
                with winreg.OpenKey(racine, titre) as k:
                    dossier = Path(str(winreg.QueryValueEx(k, "InstallFolder")[0] or ""))
            except OSError:
                continue
            if not str(dossier) or not dossier.is_dir():
                continue
            if titre.lower() == "launcher":
                exe = dossier / "Launcher.exe"
                if exe.is_file():
                    jeux.append(_jeu("rockstar:launcher", "Rockstar", "Rockstar Games Launcher", exe))
                continue
            if titre.lower() in ROCKSTAR_PAS_JEUX:
                continue
            exe = next(
                (
                    e
                    for d in desinst
                    if d["InstallLocation"].rstrip("\\").lower() == str(dossier).rstrip("\\").lower()
                    for e in [_exe_de(d["DisplayIcon"])]
                    if e and e.is_file() and e.parent == dossier
                ),
                None,
            ) or next((dossier / n for n in ROCKSTAR_EXES if (dossier / n).is_file()), None)
            if exe:
                jeux.append(_jeu("rockstar:" + re.sub(r"[^a-z0-9]+", "-", titre.lower()).strip("-"), "Rockstar", titre, exe))
    return jeux


def cfx_games(desinst: list[dict] | None = None) -> list[dict]:
    """FiveM (GTA V en ligne, serveurs RP) et RedM (Red Dead) : installés dans %LOCALAPPDATA% par défaut."""
    desinst = _desinstallations() if desinst is None else desinst
    la = os.environ.get("LOCALAPPDATA", "")
    jeux = []
    for nom in ("FiveM", "RedM"):
        exe = Path(la) / nom / f"{nom}.exe"
        if not exe.is_file():  # installé ailleurs : Windows connaît son dossier
            d = next((d for d in desinst if d["DisplayName"].strip().lower() == nom.lower()), None)
            exe = (Path(d["InstallLocation"]) / f"{nom}.exe") if d and d["InstallLocation"] else (_exe_de(d["DisplayIcon"]) if d else None)
        if exe and Path(exe).is_file():
            jeux.append(_jeu(f"cfx:{nom.lower()}", "Cfx.re", nom, Path(exe)))
    return jeux


ANKAMA_NOMS = {"dofus": "Dofus", "retro": "Dofus Retro", "wakfu": "Wakfu", "waven": "Waven", "krosmaga": "Krosmaga", "onemoregate": "One More Gate"}


def ankama_games(desinst: list[dict] | None = None) -> list[dict]:
    """Ankama Launcher et les jeux Ankama installés (lus dans ses fichiers : %APPDATA%\\zaap). Les jeux Ankama se
    lancent depuis l'Ankama Launcher (connexion au compte) : leur tuile l'ouvre."""
    desinst = _desinstallations() if desinst is None else desinst
    d = next((d for d in desinst if d["DisplayName"].lower().startswith("ankama launcher")), None)
    lanceur = None
    if d:
        for chemin in (
            d["InstallLocation"],
            str((_exe_de(d["UninstallString"]) or Path()).parent),
            str(Path(d["DisplayIcon"]).parent) if d["DisplayIcon"] else "",
        ):
            if chemin and (Path(chemin) / "Ankama Launcher.exe").is_file():
                lanceur = Path(chemin) / "Ankama Launcher.exe"
                break
    if not lanceur:
        defaut = Path(os.environ.get("LOCALAPPDATA", "")) / "Programs" / "zaap" / "Ankama Launcher.exe"
        lanceur = defaut if defaut.is_file() else None
    if not lanceur:
        return []
    jeux = [_jeu("ankama:launcher", "Ankama", "Ankama Launcher", lanceur)]
    depot = Path(os.environ.get("APPDATA", "")) / "zaap" / "repositories" / "production"
    vus = set()
    for rel in sorted(depot.glob("*/*/release.json")):
        try:
            m = json.loads(rel.read_text(encoding="utf-8", errors="replace"))
        except (OSError, ValueError):
            continue
        lieu, uid, version = m.get("location"), str(m.get("gameUid") or ""), str(m.get("name") or "main")
        if not lieu or not uid or not Path(str(lieu)).is_dir() or (uid, version) in vus:
            continue
        vus.add((uid, version))
        nom = ANKAMA_NOMS.get(uid, str(m.get("gameName") or uid).title()) + ("" if version == "main" else f" ({version})")
        jeu = _jeu(f"ankama:{uid}-{version}", "Ankama", nom, lanceur)
        jeux.append(jeu)
    return jeux


def autres_jeux() -> list[dict]:
    """Rockstar, FiveM / RedM, Ankama : une seule lecture des programmes installés pour les trois."""
    desinst = _desinstallations()
    jeux = []
    for f in (rockstar_games, cfx_games, ankama_games):
        try:
            jeux += f(desinst)
        except Exception:  # (registre ou fichiers illisibles : le reste du lanceur marche)
            pass
    return jeux


def _default_apps() -> list[dict]:
    """Applications proposées au premier lancement, si elles sont installées."""
    la, ad = os.environ.get("LOCALAPPDATA", ""), os.environ.get("APPDATA", "")
    pf = os.environ.get("ProgramFiles", r"C:\Program Files")
    candidates = [
        ("Steam", "steam://open/main", []),
        ("Discord", rf"{la}\Discord\Update.exe", ["--processStart", "Discord.exe"]),
        ("Spotify", rf"{ad}\Spotify\Spotify.exe", []),
        ("Opera GX", rf"{la}\Programs\Opera GX\opera.exe", []),
        ("OBS Studio", rf"{pf}\obs-studio\bin\64bit\obs64.exe", []),
        ("Medal", rf"{la}\Medal\Medal.exe", []),
    ]
    apps = []
    for name, target, args in candidates:
        if "://" in target or Path(target).exists():
            apps.append({"id": "app:" + hashlib.md5(name.encode()).hexdigest()[:10], "name": name, "target": target, "args": args})
    # Applis Microsoft Store : Spotify, Claude
    for app_id, name, package, entry in (("app:spotify", "Spotify", "SpotifyAB.SpotifyMusic", "Spotify"), ("app:claude", "Claude", "Claude", "Claude")):
        if any(a["name"] == name for a in apps):
            continue
        try:
            out = subprocess.run(
                ["powershell", "-NoProfile", "-Command", f"(Get-AppxPackage {package}).PackageFamilyName"],
                capture_output=True,
                text=True,
                encoding="oem",
                errors="replace",
                timeout=10,
                creationflags=CREATE_NO_WINDOW,
            ).stdout.strip()
            if out:
                apps.append({"id": app_id, "name": name, "target": rf"shell:AppsFolder\{out}!{entry}", "args": []})
        except Exception:
            pass
    apps.append(
        {
            "id": "app:claude-web",
            "name": "claude.ai",
            "target": "https://claude.ai",
            "args": [],
            "icon_from": next((a["target"] for a in apps if a["id"] == "app:claude"), None),
        }
    )
    return apps


def exe_icon(exe: str) -> Path | None:
    """Icône d'un .exe, extraite une fois et mise en cache en PNG dans data/icons/."""
    if not exe or not Path(exe).exists():
        return None
    ICON_DIR.mkdir(parents=True, exist_ok=True)
    out = ICON_DIR / (hashlib.md5(exe.lower().encode()).hexdigest()[:12] + ".png")
    if not out.exists():
        # Chemins passés en base64 pour éviter tout problème d'échappement PowerShell.
        def b(s: str) -> str:
            return base64.b64encode(s.encode("utf-16-le")).decode()

        ps = (
            "Add-Type -AssemblyName System.Drawing;"
            f"$e=[Text.Encoding]::Unicode.GetString([Convert]::FromBase64String('{b(exe)}'));"
            f"$o=[Text.Encoding]::Unicode.GetString([Convert]::FromBase64String('{b(str(out))}'));"
            "[System.Drawing.Icon]::ExtractAssociatedIcon($e).ToBitmap().Save($o,[System.Drawing.Imaging.ImageFormat]::Png)"
        )
        try:
            subprocess.run(["powershell", "-NoProfile", "-Command", ps], timeout=15, capture_output=True, creationflags=CREATE_NO_WINDOW)
        except Exception:
            return None
    return out if out.exists() else None


def _store_app_exe(family: str, name: str) -> str | None:
    """Exécutable d'une appli Microsoft Store (pour en extraire l'icône)."""
    if not re.fullmatch(r"[\w.\-]+", family):
        return None
    try:
        loc = subprocess.run(
            ["powershell", "-NoProfile", "-Command", f"(Get-AppxPackage | Where-Object PackageFamilyName -eq '{family}').InstallLocation"],
            capture_output=True,
            text=True,
            encoding="oem",
            errors="replace",
            timeout=10,
            creationflags=CREATE_NO_WINDOW,
        ).stdout.strip()
    except Exception:
        return None
    if not loc or not Path(loc).is_dir():
        return None
    exes = list(Path(loc).glob("*.exe")) + list(Path(loc).glob("app/*.exe"))
    best = next((e for e in exes if e.stem.lower() in name.lower().replace(" ", "")), None)
    return str(best or (exes[0] if exes else "")) or None


class Launcher:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._cache: tuple[float, list[dict]] | None = None
        cfg = store.load("launcher")
        if not isinstance(cfg, dict):
            cfg = {"apps": _default_apps(), "hidden": []}
            store.save("launcher", cfg)

    def config(self) -> dict:
        cfg = store.load("launcher", {}) or {}
        cfg.setdefault("apps", [])
        cfg.setdefault("hidden", [])
        return cfg

    def _games(self) -> list[dict]:
        with self._lock:
            if self._cache and time.time() - self._cache[0] < 60:
                return self._cache[1]
            games = steam_games() + epic_games() + autres_jeux()
            games.sort(key=lambda g: (g["last_played"] or 0, g["name"].lower()), reverse=True)
            self._cache = (time.time(), games)
            return games

    def items(self) -> dict:
        cfg = self.config()
        hidden = set(cfg["hidden"])
        apps = [{"id": a["id"], "kind": "app", "name": a["name"], "target": a["target"], "icon": f"/api/launcher/icon/{a['id']}"} for a in cfg["apps"]]
        games = [
            {k: v for k, v in g.items() if not k.startswith("_")}
            | {"hidden": g["id"] in hidden}
            | ({"icon": f"/api/launcher/icon/{g['id']}"} if g.get("_icon") else {})
            for g in self._games()
        ]
        return {"games": games, "apps": apps}

    def _find(self, item_id: str) -> tuple[str, list[str]] | None:
        for g in self._games():
            if g["id"] == item_id:
                return g["_target"], []
        for a in self.config()["apps"]:
            if a["id"] == item_id:
                return a["target"], list(a.get("args") or [])
        return None

    def launch(self, item_id: str) -> bool:
        found = self._find(item_id)
        if not found:
            return False
        target, args = found
        if "://" in target or target.lower().startswith("shell:") or not args:
            os.startfile(target)  # protocoles (steam://), applis Store, .exe/.lnk sans argument
        else:
            subprocess.Popen([target, *args], cwd=str(Path(target).parent), creationflags=DETACHED, close_fds=True)
        return True

    def icon(self, item_id: str) -> Path | None:
        """Icône d'une appli, extraite une fois de son .exe et mise en cache (PNG)."""
        jeu = next((g for g in self._games() if g["id"] == item_id and g.get("_icon")), None)
        if jeu:  # jeu détecté sans jaquette (Rockstar, FiveM, Ankama) : icône de son .exe
            return exe_icon(jeu["_icon"])
        app = next((a for a in self.config()["apps"] if a["id"] == item_id), None)
        if not app:
            return None
        target = app.get("icon_from") or app["target"]  # icon_from : icône d'une autre appli (ex. lien web)
        exe = target if target.lower().endswith((".exe", ".lnk")) and Path(target).exists() else None
        if target.lower().startswith("steam://") and _steam_path():
            exe = str(_steam_path() / "steam.exe")
        elif target.lower().startswith("shell:appsfolder\\"):
            exe = _store_app_exe(target.split("\\", 1)[1].split("!")[0], app["name"])
        if exe and exe.lower().endswith("update.exe") and "discord" in exe.lower():
            # L'icône de Discord est dans app-x.y.z\Discord.exe
            versions = sorted(Path(exe).parent.glob("app-*/Discord.exe"))
            exe = str(versions[-1]) if versions else exe
        return exe_icon(exe) if exe else None

    @staticmethod
    def new_app_id(name: str) -> str:
        return "app:" + hashlib.md5(f"{name}{time.time()}".encode()).hexdigest()[:10]
