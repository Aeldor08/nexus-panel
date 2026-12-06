"""Profils visuels (profiles.py, profils\\FORMAT.md)."""

from __future__ import annotations

import base64

from fastapi import APIRouter, Request
from fastapi.responses import FileResponse, JSONResponse, PlainTextResponse, Response

import profiles as profiles_mod
from app import (
    BadRequest,
    json_body,
    profile_lib,
)

router = APIRouter()


# --------------------------------------------------------------------------- #
#  Profils visuels (dossier profils\, voir profiles.py et profils\FORMAT.md)
#  Même garde que tout le panel (middleware _guard) : ce PC, ou un téléphone appairé.
# --------------------------------------------------------------------------- #
MAX_IMPORT_BODY = 9 * 1024 * 1024  # 5 Mo de profil, encodés en base64 dans du JSON


@router.get("/api/profils")
def api_profiles() -> JSONResponse:
    return JSONResponse(profile_lib.scan(), headers={"Cache-Control": "no-store"})


def _profile_cache(request: Request, pid: str, etag: str) -> tuple[dict, bool]:
    """Fichiers STATIQUES des profils (jamais une page ni une API) :
    - adresse versionnée (?v= version actuelle du profil) : gardée en cache (privé, 1 an) — une nouvelle
      version du profil change l'adresse ;
    - sinon : revalidée à chaque fois, avec une vraie réponse 304 si rien n'a changé."""
    headers = dict(profiles_mod.SAFE_HEADERS)
    headers["ETag"] = f'"{etag}"'
    if request.query_params.get("v") and request.query_params.get("v") == profile_lib.signature(pid):
        headers["Cache-Control"] = "private, max-age=31536000, immutable"
    inm = request.headers.get("if-none-match", "")
    return headers, f'"{etag}"' in [t.strip() for t in inm.split(",")]


@router.get("/profils/{pid}/style.css")
def profile_css(pid: str, request: Request) -> Response:
    css = profile_lib.css(pid)
    if css is None:
        return PlainTextResponse("/* profil introuvable ou invalide */", status_code=404, media_type="text/css", headers=profiles_mod.SAFE_HEADERS)
    headers, same = _profile_cache(request, pid, "css-" + (profile_lib.signature(pid) or ""))
    if same:
        return Response(status_code=304, headers=headers)
    return Response(css, media_type="text/css; charset=utf-8", headers=headers)


@router.get("/profils/{pid}/assets/{rel:path}")
def profile_asset(pid: str, rel: str, request: Request) -> Response:
    found = profile_lib.asset(pid, rel)
    if not found:
        return PlainTextResponse("introuvable", status_code=404, headers=profiles_mod.SAFE_HEADERS)
    path, mime = found
    st = path.stat()
    headers, same = _profile_cache(request, pid, f"{st.st_size:x}-{st.st_mtime_ns:x}")
    if same:
        return Response(status_code=304, headers=headers)
    return FileResponse(path, media_type=mime, headers=headers)


@router.get("/api/profils/{pid}/export")
def api_profile_export(pid: str) -> Response:
    try:
        name, data = profile_lib.export_zip(pid)
    except profiles_mod.ProfileError as exc:
        raise BadRequest(str(exc), 404)
    return Response(data, media_type="application/zip", headers={"Content-Disposition": f'attachment; filename="{name}"', "Cache-Control": "no-store"})


@router.post("/api/profils/import")
async def api_profile_import(request: Request) -> JSONResponse:
    if int(request.headers.get("content-length") or 0) > MAX_IMPORT_BODY:
        raise BadRequest(f"fichier trop gros (maximum {profiles_mod.MAX_TOTAL // 1048576} Mo)", 413)
    body = await json_body(request, MAX_IMPORT_BODY)
    on_conflict = body.get("si_existe") if body.get("si_existe") in ("replace", "keep") else None
    try:
        if body.get("zip_base64"):
            try:
                data = base64.b64decode(str(body["zip_base64"]), validate=True)
            except ValueError:
                raise BadRequest("fichier illisible")
            result = profile_lib.import_zip(data, on_conflict)
        elif body.get("fichiers"):
            result = profile_lib.import_files(body["fichiers"], on_conflict)
        else:
            raise BadRequest("aucun fichier reçu")
    except profiles_mod.ProfileError as exc:
        return JSONResponse({"error": str(exc), "details": exc.details}, status_code=400)
    return JSONResponse(result, status_code=409 if result.get("conflict") else 200)


@router.post("/api/profils/{pid}/supprimer")
async def api_profile_delete(pid: str, request: Request) -> JSONResponse:
    await json_body(request)
    try:
        profile_lib.delete(pid)
    except profiles_mod.ProfileError as exc:
        raise BadRequest(str(exc))
    return JSONResponse({"ok": True})
