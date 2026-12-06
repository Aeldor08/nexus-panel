"""Page d'accueil, favicon, version et retour de la fenêtre native au premier plan."""

from __future__ import annotations

from fastapi import APIRouter, Request
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse, Response

import app as nx
import version as version_mod
from app import (
    STATIC_DIR,
    json_body,
)

router = APIRouter()


@router.get("/api/version")
def api_version() -> JSONResponse:
    return JSONResponse(version_mod.info(), headers={"Cache-Control": "no-store"})


@router.post("/api/activate")
async def api_activate(request: Request) -> JSONResponse:
    """Ramène la fenêtre native au premier plan (utilisé par le deuxième lancement)."""
    await json_body(request)
    if nx.ACTIVATE_CALLBACK is None:
        return JSONResponse({"ok": False, "error": "aucune fenêtre native"}, status_code=404)
    try:
        nx.ACTIVATE_CALLBACK()
        return JSONResponse({"ok": True})
    except Exception as exc:
        return JSONResponse({"ok": False, "error": str(exc)}, status_code=500)


@router.get("/favicon.ico", include_in_schema=False)
def favicon() -> RedirectResponse:
    # Les navigateurs demandent /favicon.ico d'eux-mêmes : on renvoie au logo (plus de 404 dans le journal)
    return RedirectResponse("/static/nexus-logo.svg", status_code=301)


@router.get("/")
def index() -> Response:
    if nx.COPIE_TEST:  # NEXUS de test : badge « TEST » et titre « [TEST] NEXUS »
        page = (STATIC_DIR / "index.html").read_text(encoding="utf-8")
        page = page.replace("<title>", "<title>[TEST] ", 1).replace("</body>", nx.BADGE_TEST + "</body>", 1)
        return Response(page, media_type="text/html; charset=utf-8")
    return FileResponse(STATIC_DIR / "index.html")
