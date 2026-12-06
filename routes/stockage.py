"""Petites données enregistrées par la page (store.py), par exemple l'historique des tests de débit."""

from __future__ import annotations

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

import store
from app import (
    BadRequest,
    json_body,
)

router = APIRouter()


# ---- Stockage (agenda, horloges) ------------------------------------------
# L'agenda a ses propres routes (/api/agenda…) : le navigateur ne réécrit plus tout le fichier.
# (« clocks » : ancien onglet Horloges, retiré en 3.11 ; data\clocks.json est conservé mais n'est plus utilisé.)
EDITABLE_KEYS = {"speedtests"}


@router.get("/api/store/{key}")
def api_store_get(key: str) -> JSONResponse:
    if key not in EDITABLE_KEYS:
        raise BadRequest("clé inconnue", 404)
    return JSONResponse({"value": store.load(key)}, headers={"Cache-Control": "no-store"})


@router.put("/api/store/{key}")
async def api_store_put(key: str, request: Request) -> JSONResponse:
    if key not in EDITABLE_KEYS:
        raise BadRequest("clé inconnue", 404)
    body = await json_body(request)
    try:
        store.save(key, body.get("value"))
    except ValueError as exc:
        raise BadRequest(str(exc), 413)
    return JSONResponse({"ok": True})
