"""Démarrage de Windows (demarrage.py), depuis le PC seulement."""

from __future__ import annotations

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool

import activite
import demarrage as demarrage_mod
from app import (
    BadRequest,
    _ip,
    json_body,
)

router = APIRouter()


# --------------------------------------------------------------------------- #
#  Démarrage de Windows : lancer NEXUS à l'ouverture de session, LibreHardwareMonitor sans fenêtre (PC seulement)
# --------------------------------------------------------------------------- #
@router.get("/api/demarrage")
def api_demarrage() -> JSONResponse:
    return JSONResponse(demarrage_mod.etat())


@router.post("/api/demarrage")
async def api_demarrage_regler(request: Request) -> JSONResponse:
    body = await json_body(request)
    try:
        if "autostart" in body:
            demarrage_mod.regler_autostart(bool(body["autostart"]))
            activite.noter("systeme", "démarrage avec Windows " + ("activé" if body["autostart"] else "désactivé"), "ok", "", _ip(request))
        if "autostart_fenetre" in body:
            demarrage_mod.regler_fenetre(bool(body["autostart_fenetre"]))
            quoi = "fenêtre ouverte" if body["autostart_fenetre"] else "icône seulement"
            activite.noter("systeme", f"démarrage avec Windows : {quoi}", "ok", "", _ip(request))
        if "lhm_sans_fenetre" in body:
            # fenêtre d'autorisation de Windows UNE fois : on attend la réponse sans bloquer le serveur
            await run_in_threadpool(demarrage_mod.regler_lhm_sans_fenetre, bool(body["lhm_sans_fenetre"]))
            activite.noter(
                "systeme",
                "LibreHardwareMonitor sans fenêtre d'autorisation " + ("activé" if body["lhm_sans_fenetre"] else "désactivé"),
                "ok",
                "tâche planifiée " + demarrage_mod.TACHE,
                _ip(request),
            )
    except demarrage_mod.DemarrageErreur as exc:
        activite.noter("systeme", "réglage du démarrage de Windows", "erreur", str(exc), _ip(request))
        raise BadRequest(str(exc))
    return JSONResponse(await run_in_threadpool(demarrage_mod.etat))
