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
for mode in ("compteur", "rouleau", "glitch"):
    m, err, warn = meta(effets={"style": "holo", "chiffres": mode})
    ok(not err and m["effets"].get("chiffres") == mode, f"effets.chiffres = {mode} accepté")
m, err, warn = meta(effets={"style": "holo", "chiffres": "toupie"})
ok(bool(err), "effets.chiffres inconnu refusé")
for mode in ("classique", "calibration", "controle"):
    m, err, warn = meta(effets={"style": "glitch", "demarrage": mode})
    ok(not err and m["effets"].get("demarrage") == mode, f"effets.demarrage = {mode} accepté")
m, err, warn = meta(effets={"style": "holo", "demarrage": "feu d'artifice"})
ok(bool(err), "effets.demarrage inconnu refusé")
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

_effets_js = (BASE / "static" / "js" / "effets-ia.js").read_text(encoding="utf-8")
ok('class="ia-trace"' in _effets_js and 'pathLength="100"' in _effets_js, "panel : contour SVG de chaque panneau pour les profils")
for pid in ("jarvis", "ultron"):
    css = (BASE / "profils" / pid / "style.css").read_text(encoding="utf-8")
    ok(".ia-calque > i:nth-child(1)" in css, f"{pid} : calque décoratif habillé")
    anim = {"jarvis": "jv-balaye 300s", "ultron": "ul-oeil 300s"}[pid]
    ok(
        anim in css and "--ia-fluide: 1" in css and "translateY(calc(100vh" in css,
        f"{pid} : une ligne descend l'écran d'une traite toutes les 5 min, à 60 images/s",
    )
    if pid == "jarvis":  # lasers dessinés sur le contour du panneau : ils prennent les virages
        ok(".ia-trace > rect" in css and "stroke-dashoffset" in css and "offset-path" not in css, "jarvis : 2 lasers qui suivent le contour des panneaux")
    else:
        ok(".ia-bord > i" in css and "offset-path: border-box" in css, f"{pid} : flux de données sur les bords des panneaux")
    mode = json.loads((BASE / "profils" / pid / "profil.json").read_text(encoding="utf-8"))["effets"].get("chiffres")
    ok(mode == {"jarvis": "rouleau", "ultron": "glitch"}[pid], f"{pid} : chiffres en {mode}")
    pj = json.loads((BASE / "profils" / pid / "profil.json").read_text(encoding="utf-8"))
    intro = {"jarvis": "calibration", "ultron": "controle"}[pid]
    ok(pj["effets"].get("demarrage") == intro, f"{pid} : démarrage « {intro} »")
    ok(pj["animations"]["intro_ms"] >= {"jarvis": 3500, "ultron": 4200}[pid], f"{pid} : la page de garde attend la fin de l'intro")
ok(
    "white-space: nowrap; min-width: 4.6ch" in (BASE / "static" / "theme.css").read_text(encoding="utf-8")
    and r"\u00a0%" in (BASE / "static" / "js" / "mixer.js").read_text(encoding="utf-8"),
    "volume : « % » jamais sous le chiffre",
)

# ---- profils officiels mis à jour quand NEXUS en fournit une version plus récente (paths.py) ----
import os

os.environ.setdefault("NEXUS_DATA_DIR", tempfile.mkdtemp(prefix="nexus-profils-ia-data-"))
import paths

tmp = Path(tempfile.mkdtemp(prefix="nexus-profils-fournis-"))
try:
    fournis, perso = tmp / "fournis", tmp / "perso"

    def profil(dossier: Path, version: str, css: str) -> None:
        dossier.mkdir(parents=True, exist_ok=True)
        (dossier / "profil.json").write_text(json.dumps({"format": 1, "nom": dossier.name, "version": version, "modes": ["terminal"]}), encoding="utf-8")
        (dossier / "style.css").write_text(css, encoding="utf-8")

    profil(fournis / "jarvis", "1.1", "nouveau")
    profil(fournis / "sakura", "1.0", "fourni")
    profil(perso / "jarvis", "1.0", "ancien retouché")
    profil(perso / "sakura", "1.0", "retouché")
    paths.BUNDLED_PROFILES_DIR, paths.PROFILES_DIR = fournis, perso
    paths._copier_profils_fournis()
    ok((perso / "jarvis" / "style.css").read_text(encoding="utf-8") == "nouveau", "version fournie plus récente : profil mis à jour")
    ok((perso / ".anciens" / "jarvis-1.0" / "style.css").read_text(encoding="utf-8") == "ancien retouché", "ancienne copie gardée dans .anciens/")
    ok((perso / "sakura" / "style.css").read_text(encoding="utf-8") == "retouché", "même version : la copie de l'utilisateur reste")
    ok(not any(p.name.startswith(".maj-") for p in perso.iterdir()), "aucune copie temporaire laissée")
    lib = profiles.ProfileLibrary(perso)
    scan = lib.scan()
    vus = {p["id"] for p in scan["profils"]} | {p["dossier"] for p in scan["invalides"]}
    ok({"jarvis", "sakura"} <= vus and not any(v.startswith(".") for v in vus), f"le dossier .anciens n'apparaît pas dans la liste ({sorted(vus)})")
    paths._copier_profils_fournis()
    ok((perso / "jarvis" / "style.css").read_text(encoding="utf-8") == "nouveau", "second démarrage : rien ne change")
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
ok('data-ia="appellation"' in (BASE / "static" / "js" / "reglages.js").read_text(encoding="utf-8"), "réglages : monsieur / madame")
_rg = (BASE / "static" / "js" / "reglages.js").read_text(encoding="utf-8")
ok(
    all(f'data-ia-essai="{q}"' in _rg for q in ("glitch", "intrusion", "demarrage")) and "nxEffetsIA.tester(" in _rg,
    "réglages : boutons pour essayer les effets IA",
)
for mot, quoi in (
    ("prefers-reduced-motion", "animations réduites"),
    ("document.hidden", "onglet caché"),
    ("gamemode", "mode jeu"),
    ('TOUCHES = { g: "glitch", i: "intrusion", b: "demarrage" }', "touches de test Ctrl+Alt+G / I / B"),
    ('CODES = { KeyG: "glitch", KeyI: "intrusion", KeyB: "demarrage" }', "touches de test par touche physique (AltGr)"),
    ("avertir(tester(quoi))", "touche de test impossible : la raison est affichée"),
    ("JARVIS ou ULTRON : choisis-en un", "sans profil IA : message au lieu du silence"),
    ("MAX_FLASH_HZ = 3", "jamais plus de 3 éclats par seconde"),
    ("sons: false", "sons coupés par défaut"),
    ("intrusion: false", "intrusion coupée par défaut"),
    ("lastStats", "charge lue sur le relevé du panel"),
    ("obs.takeRecords()", "compteur des jauges : ses propres écritures ignorées"),
    ('addEventListener("hashchange", changementOnglet)', "effet au changement d'onglet"),
    ('c.className = "ia-calque"', "calque décoratif créé pour le profil"),
    ('class="ia-lu"', "rouleau : valeur lisible par les lecteurs d'écran"),
    ('b.className = "ia-bord"', "bords des panneaux posés pour le profil"),
    ("glitch_ecart_ms", "glitch des chiffres espacé"),
    ("const SCENES = { classique, calibration, controle }", "trois cinématiques de démarrage"),
    ('charger("stats", "/api/stats")', "démarrage : vraies infos de NEXUS"),
    ('APPELLATIONS = ["", "monsieur", "madame"]', "salutation : monsieur ou madame"),
):
    ok(mot in js, f"effets-ia.js : {quoi}")
css_ia = (BASE / "static" / "effets-ia.css").read_text(encoding="utf-8")
entree = css_ia.split("@keyframes ia-entree", 1)[1].split("\n", 1)[0] if "@keyframes ia-entree" in css_ia else ""
ok(
    "animation-name: ia-entree" in css_ia and "transform" in entree and "opacity" not in entree,
    "changement d'onglet : panneaux en verre flouté sans fondu d'opacité (écran noir)",
)
onglet = js.split("function changementOnglet", 1)[1].split('addEventListener("hashchange"', 1)[0]
ok("deploiement(" not in onglet, "changement d'onglet : les panneaux ne se redéploient pas")

print(f"{passed} tests réussis, {failed} échec(s)")
sys.exit(1 if failed else 0)
