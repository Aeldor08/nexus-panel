"""Souvenirs : photos, post-it et disposition du mur (souvenirs.py). Données privées, jamais en cache."""

from __future__ import annotations

import asyncio

from fastapi import APIRouter, Request
from fastapi.responses import FileResponse, JSONResponse, Response

import souvenirs as souvenirs_mod
from app import (
    NO_STORE,
    BadRequest,
    _private,
    json_body,
)

router = APIRouter()


@router.get("/api/souvenirs/jour/{day}")
def api_souv_day(day: str) -> JSONResponse:
    try:
        return _private(souvenirs_mod.wall(day))  # photos, notes et disposition du mur de ce jour
    except souvenirs_mod.SouvenirError as exc:
        raise BadRequest(str(exc))


@router.put("/api/souvenirs/disposition/{day}")
async def api_souv_layout(day: str, request: Request) -> JSONResponse:
    body = await json_body(request)
    try:
        return _private(souvenirs_mod.save_layout(day, body.get("elements") or {}))
    except souvenirs_mod.SouvenirError as exc:
        raise BadRequest(str(exc))


@router.post("/api/souvenirs/disposition/{day}/auto")
async def api_souv_layout_auto(day: str, request: Request) -> JSONResponse:
    await json_body(request)
    try:
        return _private(souvenirs_mod.auto_layout(day))
    except souvenirs_mod.SouvenirError as exc:
        raise BadRequest(str(exc))


@router.post("/api/souvenirs/notes")
async def api_souv_note_add(request: Request) -> JSONResponse:
    body = await json_body(request)
    try:
        n = souvenirs_mod.add_note(
            str(body.get("jour") or ""), str(body.get("texte") or ""), str(body.get("couleur") or "jaune"), body.get("police") or 18, body.get("position")
        )
    except souvenirs_mod.SouvenirError as exc:
        raise BadRequest(str(exc))
    return _private({"ok": True, "note": n})


@router.post("/api/souvenirs/notes/{nid}/modifier")
async def api_souv_note_update(nid: str, request: Request) -> JSONResponse:
    body = await json_body(request)
    try:
        return _private(
            {
                "ok": True,
                "note": souvenirs_mod.update_note(
                    nid,
                    texte=body.get("texte"),
                    couleur=body.get("couleur"),
                    police=body.get("police"),
                    epinglee=body.get("epinglee"),
                    encre=body.get("encre"),
                    fonte=body.get("fonte"),
                ),
            }
        )
    except souvenirs_mod.SouvenirError as exc:
        raise BadRequest(str(exc))


@router.post("/api/souvenirs/notes/{nid}/supprimer")
async def api_souv_note_delete(nid: str, request: Request) -> JSONResponse:
    await json_body(request)
    try:
        souvenirs_mod.delete_note(nid)
    except souvenirs_mod.SouvenirError as exc:
        raise BadRequest(str(exc), 404)
    return _private({"ok": True})


@router.get("/api/souvenirs/mois/{month}")
def api_souv_month(month: str) -> JSONResponse:
    try:
        return _private({"jours": souvenirs_mod.month_counts(month)})
    except souvenirs_mod.SouvenirError as exc:
        raise BadRequest(str(exc))


@router.get("/api/souvenirs/frise")
def api_souv_timeline() -> JSONResponse:
    return _private({"jours": souvenirs_mod.timeline()})


@router.get("/api/souvenirs/ce-jour-la/{day}")
def api_souv_onthisday(day: str) -> JSONResponse:
    try:
        return _private({"photos": souvenirs_mod.on_this_day(day)})
    except souvenirs_mod.SouvenirError as exc:
        raise BadRequest(str(exc))


@router.get("/api/souvenirs/aleatoire")
def api_souv_random(avant: str) -> JSONResponse:
    try:
        return _private({"photos": souvenirs_mod.random_old(avant)})
    except souvenirs_mod.SouvenirError as exc:
        raise BadRequest(str(exc))


@router.post("/api/souvenirs")
async def api_souv_add(request: Request, jour: str, legende: str = "", exif: int = 0) -> JSONResponse:
    # Corps brut (application/octet-stream) : un autre site ne peut pas l'envoyer sans autorisation CORS
    if request.headers.get("content-type", "").split(";")[0].strip() != "application/octet-stream":
        raise BadRequest("type de contenu attendu : application/octet-stream", 415)
    if int(request.headers.get("content-length") or 0) > souvenirs_mod.MAX_BYTES:
        raise BadRequest(f"photo trop lourde (maximum {souvenirs_mod.MAX_BYTES // 1048576} Mo)", 413)
    data = await request.body()
    try:
        p = await asyncio.get_running_loop().run_in_executor(None, souvenirs_mod.add, data, jour, legende, bool(exif))
    except souvenirs_mod.SouvenirError as exc:
        raise BadRequest(str(exc))
    return _private({"ok": True, "photo": p})


@router.get("/api/souvenirs/photo/{pid}")
def api_souv_photo(pid: str, taille: str = "") -> Response:
    found = souvenirs_mod.file_for(pid, taille == "mini")
    if not found:
        raise BadRequest("photo introuvable", 404)
    path, mime = found
    return FileResponse(path, media_type=mime, headers=NO_STORE)


@router.post("/api/souvenirs/{pid}/modifier")
async def api_souv_update(pid: str, request: Request) -> JSONResponse:
    body = await json_body(request)
    try:
        return _private({"ok": True, "photo": souvenirs_mod.update(pid, body.get("jour"), body.get("legende"))})
    except souvenirs_mod.SouvenirError as exc:
        raise BadRequest(str(exc))


@router.post("/api/souvenirs/{pid}/supprimer")
async def api_souv_delete(pid: str, request: Request) -> JSONResponse:
    await json_body(request)
    try:
        souvenirs_mod.delete(pid)
    except souvenirs_mod.SouvenirError as exc:
        raise BadRequest(str(exc), 404)
    return _private({"ok": True})
