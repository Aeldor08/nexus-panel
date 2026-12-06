"""Lanceur de jeux et d'applications (launcher.py)."""

from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Request
from fastapi.responses import FileResponse, JSONResponse, Response

import launcher as launcher_mod
import store
from app import (
    BadRequest,
    json_body,
    launcher,
    text_field,
)

router = APIRouter()


# ---- Lanceur --------------------------------------------------------------
@router.get("/api/launcher")
def api_launcher() -> JSONResponse:
    return JSONResponse(launcher.items(), headers={"Cache-Control": "no-store"})


@router.get("/api/launcher/cover/{appid}")
def api_launcher_cover(appid: str) -> Response:
    path = launcher_mod.steam_cover(appid)
    if not path:
        return Response(status_code=404)
    return FileResponse(path, headers={"Cache-Control": "max-age=86400"})


@router.get("/api/launcher/icon/{item_id}")
def api_launcher_icon(item_id: str) -> Response:
    path = launcher.icon(item_id)
    if not path:
        return Response(status_code=404)
    return FileResponse(path, media_type="image/png", headers={"Cache-Control": "max-age=86400"})


@router.post("/api/launcher/launch")
async def api_launcher_launch(request: Request) -> JSONResponse:
    body = await json_body(request)
    try:
        ok = launcher.launch(text_field(body, "id", 200))
    except OSError as exc:
        raise BadRequest(f"lancement impossible : {exc}", 500)
    return JSONResponse({"ok": ok})


@router.post("/api/launcher/app")
async def api_launcher_add(request: Request) -> JSONResponse:
    body = await json_body(request)
    name = text_field(body, "name", 40)
    target = text_field(body, "target", 500).strip('"')
    args = [str(a)[:200] for a in body.get("args") or []][:10]
    if "://" not in target and not target.lower().startswith("shell:") and not Path(target).exists():
        raise BadRequest("fichier introuvable : vérifiez le chemin")
    cfg = launcher.config()
    cfg["apps"].append({"id": launcher.new_app_id(name), "name": name, "target": target, "args": args})
    store.save("launcher", cfg)
    return JSONResponse({"ok": True})


@router.post("/api/launcher/remove")
async def api_launcher_remove(request: Request) -> JSONResponse:
    body = await json_body(request)
    item_id = text_field(body, "id", 200)
    cfg = launcher.config()
    cfg["apps"] = [a for a in cfg["apps"] if a["id"] != item_id]
    store.save("launcher", cfg)
    return JSONResponse({"ok": True})


@router.post("/api/launcher/hide")
async def api_launcher_hide(request: Request) -> JSONResponse:
    body = await json_body(request)
    item_id = text_field(body, "id", 200)
    cfg = launcher.config()
    hidden = set(cfg["hidden"])
    (hidden.add if body.get("hidden") else hidden.discard)(item_id)
    cfg["hidden"] = sorted(hidden)
    store.save("launcher", cfg)
    return JSONResponse({"ok": True})
