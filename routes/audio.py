"""Son : volume général et mélangeur par application (audio.py)."""

from __future__ import annotations

from fastapi import APIRouter, Request
from fastapi.responses import FileResponse, JSONResponse, Response
from starlette.concurrency import run_in_threadpool

import launcher as launcher_mod
from app import (
    BadRequest,
    json_body,
    mixer,
    text_field,
)

router = APIRouter()


# ---- Son : volume général et mélangeur par application -------------------
@router.get("/api/audio")
def api_audio() -> JSONResponse:
    return JSONResponse(mixer.state(), headers={"Cache-Control": "no-store"})


@router.get("/api/audio/niveaux")
def api_audio_levels() -> JSONResponse:
    """Niveaux sonores seuls, tous regroupés dans une réponse légère (≈ 0,2 ms de lecture) : le mélangeur
    les demande ~10 fois par seconde pour des jauges fluides ; l'état complet reste à 1 fois par seconde."""
    return JSONResponse(mixer.levels(), headers={"Cache-Control": "no-store"})


@router.post("/api/audio")
async def api_audio_set(request: Request) -> JSONResponse:
    body = await json_body(request)
    target = text_field(body, "target", 200)
    vol, muted = body.get("volume"), body.get("muted")
    seq, client = body.get("seq"), body.get("client")
    if vol is not None and (isinstance(vol, bool) or not isinstance(vol, (int, float))):
        raise BadRequest("volume : nombre entre 0 et 1 attendu")
    if muted is not None and not isinstance(muted, bool):
        raise BadRequest("muted : vrai/faux attendu")
    if seq is not None and (isinstance(seq, bool) or not isinstance(seq, int) or seq < 0):
        raise BadRequest("seq : entier positif attendu")
    if client is not None and (not isinstance(client, str) or len(client) > 40):
        raise BadRequest("client : texte court attendu")
    try:
        # dans un thread : le réglage (COM, ≈ 20 ms, jusqu'à 3 s) ne bloque plus tout le serveur
        ok = await run_in_threadpool(mixer.set, target, vol, muted, seq, client)
    except Exception as exc:
        raise BadRequest(f"réglage impossible : {exc}", 500)
    return JSONResponse({"ok": ok})


@router.get("/api/audio/icon/{key}")
def api_audio_icon(key: str) -> Response:
    exe = mixer.exe_paths.get(key.lower())
    path = launcher_mod.exe_icon(exe) if exe else None
    if not path:
        return Response(status_code=404)
    return FileResponse(path, media_type="image/png", headers={"Cache-Control": "max-age=86400"})
