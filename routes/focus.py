"""Minuteur Pomodoro / mode focus (focus.py)."""

from __future__ import annotations

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from app import (
    BadRequest,
    focus_svc,
    json_body,
)

router = APIRouter()


# ---- Focus (Pomodoro) --------------------------------------------------------
@router.get("/api/focus")
def api_focus() -> JSONResponse:
    return JSONResponse(focus_svc.etat(), headers={"Cache-Control": "no-store"})


@router.post("/api/focus/{action}")
async def api_focus_action(action: str, request: Request) -> JSONResponse:
    body = await json_body(request)
    actions = {
        "demarrer": lambda: focus_svc.demarrer(body.get("reglages") or None),
        "suspendre": focus_svc.suspendre,
        "reprendre": focus_svc.reprendre,
        "passer": focus_svc.passer,
        "arreter": focus_svc.arreter,
        "reglages": lambda: focus_svc.regler(body),
    }
    if action not in actions:
        raise BadRequest("action inconnue", 404)
    return JSONResponse(actions[action]())
