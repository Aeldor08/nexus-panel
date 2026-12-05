"""Profils « IA » (JARVIS, ULTRON) : champ "effets" de profil.json, profils fournis valides, branchement du module.

Vérifie la lecture du champ "effets" (profiles.py), que les deux profils fournis passent le validateur, que leurs
polices ont leur licence, et que static/js/effets-ia.js est bien chargé par la page et branché (salutation,
réglages, touches de test, pause, animations réduites).
Usage : python outils/tests/test_profils_ia.py [dossier de NEXUS]
"""

from __future__ import annotations

import json
import shutil
import sys
import tempfile
from pathlib import Path

BASE = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BASE))

import profiles

passed = failed = 0


def ok(cond: bool, msg: str) -> None:
    global passed, failed
    if cond:
        passed += 1
        print(f"  OK    {msg}")
    else:
        failed += 1
        print(f"  ÉCHEC {msg}")


def meta(**extra) -> tuple[dict | None, list[str], list[str]]:
    data = {"format": 1, "nom": "Test", "version": "1.0", "modes": ["terminal"], **extra}
    return profiles._check_meta(json.dumps(data).encode())


# ---- champ « effets » ----
m, err, warn = meta()
ok(not err and m["effets"] is None, "sans « effets » : rien de demandé")
m, err, warn = meta(effets={"style": "holo", "salutation": "monsieur", "retour": "MENACE NEUTRALISÉE", "messages": ["JE TE VOIS"]})
ok(
    not err and m["effets"] == {"style": "holo", "salutation": "monsieur", "retour": "MENACE NEUTRALISÉE", "messages": ["JE TE VOIS"]},
    f"holo complet accepté ({err})",
)
m, err, warn = meta(effets={"style": "glitch"})
ok(not err and m["effets"]["style"] == "glitch", "glitch seul accepté")
for bad, nom in (
    ({"style": "laser"}, "style inconnu"),
    ("holo", "pas un objet"),
    ({}, "style absent"),
    ({"style": "holo", "salutation": "<b>x</b>"}, "balise dans la salutation"),
    ({"style": "holo", "salutation": "x" * 31}, "salutation trop longue"),
    ({"style": "glitch", "messages": []}, "liste de messages vide"),
    ({"style": "glitch", "messages": ["x" * 49]}, "message trop long"),
    ({"style": "glitch", "messages": ["ok"] * 41}, "plus de 40 messages"),
    ({"style": "glitch", "messages": "JE TE VOIS"}, "messages qui ne sont pas une liste"),
):
    m, err, warn = meta(effets=bad)
    ok(bool(err), f"refusé : {nom}")
m, err, warn = meta(effets={"style": "holo", "son": True})
ok(not err and any("effets" in w for w in warn), "clé inconnue dans effets : simple avertissement")

# ---- profils fournis ----
for pid, style in (("jarvis", "holo"), ("ultron", "glitch")):
    dossier = BASE / "profils" / pid
    res = profiles.validate_dir(dossier, strict=True)
    ok(res["ok"], f"{pid} : valide ({res['errors']})")
    eff = (res.get("meta") or {}).get("effets") or {}
    ok(eff.get("style") == style, f"{pid} : effets.style = {style}")
    ok(set((res.get("meta") or {}).get("modes") or []) == {"terminal", "sentinelle"}, f"{pid} : modes Terminal et Sentinelle")
    ok((dossier / "OFL-Orbitron.txt").exists() and (dossier / "OFL-Rajdhani.txt").exists(), f"{pid} : licences des polices à la racine")
    css = (dossier / "style.css").read_text(encoding="utf-8")
    ok("prefers-reduced-motion" in css, f"{pid} : animations réduites prises en compte")
    # (les courbes du panel ajoutent une transparence hexadécimale aux couleurs principales)
    for var in ("--cyan", "--magenta", "--green", "--yellow"):
        ligne = next((x for x in css.split(";") if x.strip().startswith(var + ":")), "")
        ok(ligne.split(":", 1)[1].strip().startswith("#") if ligne else False, f"{pid} : {var} en #rrggbb")
ok(
    len(json.loads((BASE / "profils" / "ultron" / "profil.json").read_text(encoding="utf-8"))["effets"]["messages"]) >= 4,
    "ultron : liste de messages hostiles dans profil.json",
)

# export / import : le profil se partage avec ses effets
tmp = Path(tempfile.mkdtemp(prefix="nexus-profils-ia-"))
try:
    lib = profiles.ProfileLibrary(tmp / "profils")
    (tmp / "profils").mkdir()
    shutil.copytree(BASE / "profils" / "jarvis", tmp / "profils" / "jarvis")
    scan = lib.scan()
    p = next((x for x in scan["profils"] if x["id"] == "jarvis"), None)
    ok(bool(p) and (p.get("effets") or {}).get("style") == "holo", "liste des profils : « effets » transmis au panel")
finally:
    shutil.rmtree(tmp, ignore_errors=True)

# ---- branchement côté page ----
html = (BASE / "static" / "index.html").read_text(encoding="utf-8")
js = (BASE / "static" / "js" / "effets-ia.js").read_text(encoding="utf-8")
ok(
    '<script src="/static/js/effets-ia.js"></script>' in html and '<link rel="stylesheet" href="/static/effets-ia.css">' in html,
    "index.html charge effets-ia.js et effets-ia.css",
)
tag = lambda n: html.index(f'<script src="/static/js/{n}"></script>')  # noqa: E731
ok(tag("profiles.js") < tag("effets-ia.js") < tag("reglages.js"), "chargé après profiles.js, avant reglages.js")
ok("nxEffetsIA.salutation" in (BASE / "static" / "js" / "home.js").read_text(encoding="utf-8"), "home.js : salutation confiée au profil IA")
ok("effets: p.effets" in (BASE / "static" / "js" / "profiles.js").read_text(encoding="utf-8"), "profiles.js : effets exposés (nexusProfile)")
ok('data-ia="intrusion"' in (BASE / "static" / "js" / "reglages.js").read_text(encoding="utf-8"), "réglages : section des effets IA")
for mot, quoi in (
    ("prefers-reduced-motion", "animations réduites"),
    ("document.hidden", "onglet caché"),
    ("gamemode", "mode jeu"),
    ('k === "g"', "touche de test glitch"),
    ('k === "i"', "touche de test intrusion"),
    ('k === "b"', "touche de test démarrage"),
    ("MAX_FLASH_HZ = 3", "jamais plus de 3 éclats par seconde"),
    ("sons: false", "sons coupés par défaut"),
    ("intrusion: false", "intrusion coupée par défaut"),
    ("lastStats", "charge lue sur le relevé du panel"),
):
    ok(mot in js, f"effets-ia.js : {quoi}")

print(f"{passed} tests réussis, {failed} échec(s)")
sys.exit(1 if failed else 0)
