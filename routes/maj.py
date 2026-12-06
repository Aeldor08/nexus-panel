"""Mises à jour du panel (maj.py), depuis le PC seulement (voir _guard dans app.py)."""

from __future__ import annotations

import os
import sys
import threading

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool

import activite
import config
import deck as deck_mod
import maj as maj_mod
import paths
import version as version_mod
from app import (
    BASE_DIR,
    RESTART_CODE,
    BadRequest,
    _ip,
    _verify_panel_password,
    deck,
    json_body,
    updater,
)

router = APIRouter()


# ---- Mises à jour (PC uniquement : voir _guard) ---------------------------
def _redemarrer_pour_maj() -> None:
    """Arrêt du serveur pour mettre la mise à jour en place. Avec lancer.bat (NEXUS_LANCEUR=1) : code 3, il relance
    maj_demarrage.py puis app.py. Sans lui (lancement direct) : on relance soi-même maj_demarrage.py --puis-lancer.
    En version installée, le helper PowerShell attend la fin de ce processus avant de lancer l'installeur."""
    if paths.FROZEN:
        print("[MAJ] Arrêt de NEXUS pour l'installeur natif.", flush=True)
        threading.Timer(0.4, lambda: os._exit(RESTART_CODE)).start()
        return
    if os.environ.get("NEXUS_LANCEUR") != "1":
        import subprocess

        flags = getattr(subprocess, "CREATE_NEW_CONSOLE", 0)
        subprocess.Popen(
            [sys.executable, str(BASE_DIR / "maj_demarrage.py"), "--puis-lancer"],
            cwd=BASE_DIR,
            creationflags=flags,
            env={**os.environ, "NEXUS_OPEN_BROWSER": "0"},
        )
        threading.Timer(0.4, lambda: os._exit(0)).start()
        return
    threading.Timer(0.4, lambda: os._exit(RESTART_CODE)).start()


def _maj_mot_de_passe(request: Request, body: dict, action: str = "mise à jour") -> None:
    if not deck.rate_ok(_ip(request), "maj", 5):
        raise BadRequest("trop d'essais : attends une minute", 429)
    if not deck_mod.Deck.password_set(config.get("deck")):
        raise BadRequest("aucun mot de passe défini pour le panel : lance configurer.bat ou NEXUS.exe --configure, puis réessaie", 403)
    if not _verify_panel_password(body.get("mot_de_passe")):
        activite.noter("maj", action, "refusé", "mauvais mot de passe", _ip(request))
        raise BadRequest("mot de passe incorrect", 403)


@router.get("/api/maj")
def api_maj() -> JSONResponse:
    return JSONResponse(updater.public(), headers={"Cache-Control": "no-store"})


@router.post("/api/maj/verifier")
async def api_maj_verifier(request: Request) -> JSONResponse:
    await json_body(request)  # (JSON obligatoire : pas de déclenchement depuis un autre site)
    return JSONResponse(await run_in_threadpool(updater.verifier))


@router.post("/api/maj/plus-tard")
async def api_maj_plus_tard(request: Request) -> JSONResponse:
    body = await json_body(request)
    h = body.get("heures")
    return JSONResponse(updater.plus_tard(float(h) if isinstance(h, (int, float)) and 1 <= h <= 24 * 30 else 24))


@router.post("/api/maj/reglages")
async def api_maj_reglages(request: Request) -> JSONResponse:
    body = await json_body(request)
    try:
        avant = maj_mod.reglages()
        apres = maj_mod.modifier_reglages({k: body[k] for k in ("depot", "actif", "intervalle_heures", "discord") if k in body})
    except maj_mod.MajError as exc:
        raise BadRequest(str(exc))
    changes = [f"{k} : {avant.get(k)} → {apres.get(k)}" for k in ("depot", "actif", "intervalle_heures", "discord") if avant.get(k) != apres.get(k)]
    if changes:
        activite.noter("maj", "réglages des mises à jour", "ok", " ; ".join(changes), _ip(request))
    return JSONResponse(updater.public())


@router.post("/api/maj/jeton")
async def api_maj_jeton(request: Request) -> JSONResponse:
    body = await json_body(request)
    try:
        ou = maj_mod.enregistrer_jeton(maj_mod.reglages()["depot"], str(body.get("jeton") or ""))
    except maj_mod.MajError as exc:
        raise BadRequest(str(exc))
    activite.noter("maj", "jeton GitHub " + ("enregistré" if ou else "effacé"), "ok", f"rangé : {ou}" if ou else "", _ip(request))
    # (le jeton n'est jamais renvoyé : seulement « enregistré » et où)
    return JSONResponse(await run_in_threadpool(updater.verifier))


@router.post("/api/maj/resultat-vu")
async def api_maj_resultat_vu(request: Request) -> JSONResponse:
    await json_body(request)
    (maj_mod.MAJ_DIR / "resultat.json").unlink(missing_ok=True)
    return JSONResponse({"ok": True})


@router.post("/api/maj/installer")
async def api_maj_installer(request: Request) -> JSONResponse:
    body = await json_body(request)
    dispo = updater.public().get("disponible")
    # validation explicite de CETTE version (étape « Valider la mise à jour » de la fenêtre Version) : obligatoire
    if not dispo or str(body.get("validation") or "") != dispo["version"]:
        raise BadRequest("validation requise : confirme l'installation de cette version dans la fenêtre Version", 400)
    _maj_mot_de_passe(request, body, "installation")
    try:
        updater.installer(_redemarrer_pour_maj)
    except maj_mod.MajError as exc:
        activite.noter("maj", "installation", "erreur", str(exc), _ip(request))
        raise BadRequest(str(exc))
    activite.noter("maj", "installation validée", "ok", f"{version_mod.current()} → {dispo['version']}", _ip(request))
    return JSONResponse({"ok": True, **updater.public()})


@router.post("/api/maj/revenir")
async def api_maj_revenir(request: Request) -> JSONResponse:
    body = await json_body(request)
    sauv = updater.retours()
    if not sauv or str(body.get("validation") or "") != sauv[0]["version"]:
        raise BadRequest("validation requise : confirme le retour à la version précédente", 400)
    _maj_mot_de_passe(request, body, "retour à la version précédente")
    try:
        v = updater.revenir(_redemarrer_pour_maj)
    except maj_mod.MajError as exc:
        raise BadRequest(str(exc))
    activite.noter("maj", "retour à la version précédente validé", "ok", f"{version_mod.current()} → {v}", _ip(request))
    return JSONResponse({"ok": True, "vers": v})
