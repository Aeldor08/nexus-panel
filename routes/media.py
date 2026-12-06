"""Lecture en cours de Windows (media.py) : état, pochette, commandes."""

from __future__ import annotations

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse, Response
from starlette.concurrency import run_in_threadpool

from app import (
    BadRequest,
    json_body,
    media,
    text_field,
)

router = APIRouter()


# ---- Média ----------------------------------------------------------------
@router.get("/api/media")
def api_media(sig: str = "", attendre: float = 0) -> JSONResponse:
    # attendre > 0 : répond dès que l'état visible diffère de « sig » (ou au bout de « attendre » secondes).
    # (fonction synchrone : l'attente se fait dans un fil du serveur, jamais dans sa boucle principale)
    state = media.wait(sig, attendre) if attendre > 0 else media.state()
    return JSONResponse(state, headers={"Cache-Control": "no-store"})


@router.get("/api/media/cover")
def api_media_cover(source: str) -> Response:
    data = media.cover(source)
    if not data:
        return Response(status_code=404)
    mime = "image/png" if data[:4] == b"\x89PNG" else "image/jpeg"
    return Response(data, media_type=mime, headers={"Cache-Control": "max-age=3600"})


@router.post("/api/media/control")
async def api_media_control(request: Request) -> JSONResponse:
    body = await json_body(request)
    action = text_field(body, "action", 10)
    if action not in ("toggle", "next", "prev", "seek"):
        raise BadRequest("action inconnue")
    pos = body.get("position")
    # dans un fil à part : la commande attend l'application (jusqu'à 2,5 s) sans bloquer le reste du panel
    ok = await run_in_threadpool(media.control, text_field(body, "source", 300), action, float(pos) if isinstance(pos, (int, float)) else None)
    return JSONResponse({"ok": ok})
