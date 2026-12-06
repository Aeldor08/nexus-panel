"""Test : jeux détectés par le lanceur hors Steam / Epic (FiveM, RedM, Ankama), sur de faux dossiers.
Aucun jeu lancé, aucun fichier du PC touché (dossiers temporaires, faux programmes installés).
Usage : python outils/tests/test_lanceur_jeux.py"""

import json
import os
import shutil
import sys
import tempfile
from pathlib import Path

BASE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BASE))
TMP = Path(tempfile.mkdtemp(prefix="nexus-lanceur-"))
os.environ["NEXUS_DATA_DIR"] = str(TMP / "donnees")
import gamemode
import launcher as L

passed = failed = 0


def ok(c, m):
    global passed, failed
    print(("OK   " if c else "ÉCHEC ") + m)
    passed += bool(c)
    failed += not c


def fichier(p: Path, texte: str = "") -> Path:
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(texte, encoding="utf-8")
    return p


try:
    local, roaming = TMP / "Local", TMP / "Roaming"
    os.environ["LOCALAPPDATA"], os.environ["APPDATA"] = str(local), str(roaming)

    # FiveM au dossier par défaut, RedM installé ailleurs (connu de Windows seulement)
    fichier(local / "FiveM" / "FiveM.exe")
    redm = fichier(TMP / "Jeux" / "RedM" / "RedM.exe")
    desinst = [{"DisplayName": "RedM", "InstallLocation": str(redm.parent), "DisplayIcon": f"{redm},0", "UninstallString": ""}]
    cfx = {g["name"]: g for g in L.cfx_games(desinst)}
    ok(set(cfx) == {"FiveM", "RedM"}, f"FiveM et RedM détectés ({sorted(cfx)})")
    ok(cfx["RedM"]["_target"] == str(redm) and cfx["RedM"]["store"] == "Cfx.re", "RedM installé ailleurs : trouvé via Windows")
    ok(L.cfx_games([]) and all(g["id"].startswith("cfx:") for g in L.cfx_games([])), "identifiants cfx:…")

    # Ankama : lanceur + jeux installés (« location » renseignée) ; jeux non installés ignorés
    lanceur = fichier(TMP / "Ankama" / "Ankama Launcher" / "Ankama Launcher.exe")
    desinst = [
        {
            "DisplayName": "Ankama Launcher 3.15.20",
            "InstallLocation": "",
            "DisplayIcon": str(lanceur.parent / "icone.ico"),
            "UninstallString": f'"{lanceur.parent / "Uninstall Ankama Launcher.exe"}" /currentuser',
        }
    ]
    depot = roaming / "zaap" / "repositories" / "production"
    wakfu = TMP / "Ankama" / "Wakfu"
    wakfu.mkdir(parents=True)
    fichier(depot / "wakfu" / "main" / "release.json", json.dumps({"gameUid": "wakfu", "gameName": "Wakfu", "name": "main", "location": str(wakfu)}))
    fichier(depot / "retro" / "beta" / "release.json", json.dumps({"gameUid": "retro", "gameName": "Retro", "name": "beta", "location": str(wakfu)}))
    fichier(depot / "dofus" / "main" / "release.json", json.dumps({"gameUid": "dofus", "gameName": "Dofus", "name": "main", "location": False}))
    fichier(depot / "waven" / "main" / "release.json", "{pas du json")
    ank = {g["name"]: g for g in L.ankama_games(desinst)}
    ok(set(ank) == {"Ankama Launcher", "Wakfu", "Dofus Retro (beta)"}, f"Ankama : lanceur + jeux installés seulement ({sorted(ank)})")
    ok(all(g["_target"] == str(lanceur) for g in ank.values()), "jeux Ankama : ouverts par l'Ankama Launcher")
    ok(L.ankama_games([]) == [], "pas d'Ankama Launcher : rien")

    # Lecture des chemins dans le registre de désinstallation
    ok(
        L._exe_de('"C:\\Program Files\\Rockstar Games\\Red Dead Redemption 2\\RDR2.exe"')
        == Path(r"C:\Program Files\Rockstar Games\Red Dead Redemption 2\RDR2.exe"),
        "chemin entre guillemets",
    )
    ok(L._exe_de(r"D:\Jeux\RedM\RedM.exe,0") == Path(r"D:\Jeux\RedM\RedM.exe"), "chemin suivi de « ,0 »")
    ok(L._exe_de("icone.ico") is None, "pas de .exe : rien")

    # Tuiles : un jeu détecté sans jaquette a l'icône de son .exe ; champs internes jamais envoyés au panel
    lanceur_obj = L.Launcher()
    lanceur_obj._cache = (__import__("time").time(), list(cfx.values()))
    items = lanceur_obj.items()["games"]
    ok(items and all(g.get("icon", "").startswith("/api/launcher/icon/cfx:") for g in items), "tuiles : icône du jeu")
    ok(all(not k.startswith("_") for g in items for k in g), "tuiles : chemins internes non exposés")

    # Mode jeu : les jeux Ankama comptent, pas l'Ankama Launcher
    ok("\\ankama\\" in gamemode.GAME_DIRS, "mode jeu : dossier Ankama reconnu")
    ok(bool(gamemode.NOT_GAMES.search("ankama launcher.exe")), "mode jeu : l'Ankama Launcher n'est pas un jeu")
    ok(
        bool(gamemode.GAME_NAMES.match("fivem_b3258_gtaprocess.exe")) and bool(gamemode.GAME_NAMES.match("redm_b1491_gameprocess.exe")),
        "mode jeu : FiveM et RedM reconnus",
    )
finally:
    shutil.rmtree(TMP, ignore_errors=True)

print(f"{passed} tests réussis, {failed} échec(s)")
sys.exit(1 if failed else 0)
