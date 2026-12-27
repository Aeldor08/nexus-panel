"""Sauvegardes des données (sauvegardes.py) et réglages des alertes (alertes.py). Réservé au PC (app.py, _guard)."""

from __future__ import annotations

from fastapi import APIRouter, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse

import activite
import alertes
import sauvegardes
from app import (
    BadRequest,
    _private,
    json_body,
    text_field,
)

router = APIRouter()


@router.get("/api/sauvegardes")
def api_sauvegardes() -> JSONResponse:
    return _private(sauvegardes.resume())


@router.post("/api/sauvegardes/creer")
async def api_sauvegardes_creer(request: Request) -> JSONResponse:
    await json_body(request)
    try:
        await run_in_threadpool(sauvegardes.creer, "manuelle")
    except sauvegardes.SauvegardeError as exc:
        raise BadRequest(f"sauvegarde impossible : {exc}", 500)
    return _private(sauvegardes.resume())


@router.post("/api/sauvegardes/restaurer")
async def api_sauvegardes_restaurer(request: Request) -> JSONResponse:
    nom = text_field(await json_body(request), "nom", 40)
    try:
        r = await run_in_threadpool(sauvegardes.restaurer, nom)
    except sauvegardes.SauvegardeError as exc:
        activite.noter("donnees", "restauration d'une sauvegarde", "erreur", str(exc)[:200], "", "panel")
        raise BadRequest(str(exc))
    activite.noter("donnees", "restauration d'une sauvegarde", "ok", nom, "", "panel")
    return _private(r)


@router.get("/api/alertes")
def api_alertes() -> JSONResponse:
    return _private(alertes.reglages())


@router.post("/api/alertes")
async def api_alertes_regler(request: Request) -> JSONResponse:
    body = await json_body(request)
    try:
        return _private(await run_in_threadpool(alertes.regler, body))
    except ValueError as exc:
        raise BadRequest(str(exc))
