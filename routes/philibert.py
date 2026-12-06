"""Philibert, l'iguane de NEXUS (philibert.py, docs/PHILIBERT.md)."""

from __future__ import annotations

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

import philibert as philibert_mod
from app import (
    NO_STORE,
    BadRequest,
    json_body,
    philibert_svc,
)

router = APIRouter()


# ---- Philibert (l'iguane) ----------------------------------------------------
def _philibert(fn, *a):
    try:
        return JSONResponse(fn(*a), headers=NO_STORE)
    except philibert_mod.PhilibertErreur as e:
        raise BadRequest(str(e))


@router.get("/api/philibert")
def api_philibert() -> JSONResponse:
    return _philibert(philibert_svc.etat)


@router.get("/api/philibert/catalogue")
def api_philibert_catalogue() -> JSONResponse:
    return _philibert(philibert_svc.catalogue)


@router.get("/api/philibert/carnet")
def api_philibert_carnet() -> JSONResponse:
    return _philibert(philibert_svc.carnet)


@router.post("/api/philibert/action")
async def api_philibert_action(request: Request) -> JSONResponse:
    body = await json_body(request)
    return _philibert(philibert_svc.action, str(body.get("action") or "")[:30], body)


@router.post("/api/philibert/jeu/{etape}")
async def api_philibert_jeu(etape: str, request: Request) -> JSONResponse:
    body = await json_body(request)
    if etape == "debut":
        return _philibert(philibert_svc.jeu_debut, str(body.get("jeu") or ""))
    if etape == "coup":
        return _philibert(philibert_svc.jeu_coup, body.get("jeton"), body.get("choix"), body.get("reponse"))
    if etape == "fin":
        return _philibert(
            philibert_svc.jeu_fin, body.get("jeton"), body.get("score"), body.get("insectes"), body.get("arrivee"), body.get("palier"), body.get("distance")
        )
    if etape == "annuler":
        return _philibert(philibert_svc.jeu_annuler, body.get("jeton"))
    raise BadRequest("étape inconnue", 404)
