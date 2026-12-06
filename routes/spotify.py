"""Playlists Spotify (spotify.py)."""

from __future__ import annotations

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool

import activite
import spotify as spotify_mod
from app import (
    BadRequest,
    _ip,
    json_body,
    text_field,
)

router = APIRouter()


# ---- Playlists Spotify (spotify.py) ---------------------------------------
# Liste, lecture et raccourcis : aussi depuis le téléphone. Liaison du compte (/api/spotify/reglages…) : PC seulement.
def _spotify_error(exc: Exception) -> JSONResponse:
    return JSONResponse({"error": str(exc)}, status_code=400)


@router.get("/api/spotify")
def api_spotify() -> JSONResponse:
    return JSONResponse(spotify_mod.court(), headers={"Cache-Control": "no-store"})


@router.get("/api/spotify/playlists")
async def api_spotify_playlists(forcer: int = 0) -> JSONResponse:
    try:
        return JSONResponse({"playlists": await run_in_threadpool(spotify_mod.playlists, bool(forcer))}, headers={"Cache-Control": "no-store"})
    except spotify_mod.SpotifyErreur as exc:
        return _spotify_error(exc)


@router.post("/api/spotify/ouvrir")
async def api_spotify_ouvrir(request: Request) -> JSONResponse:
    body = await json_body(request)
    try:
        r = await run_in_threadpool(spotify_mod.ouvrir, text_field(body, "uri", 60))
    except spotify_mod.SpotifyErreur as exc:
        return _spotify_error(exc)
    return JSONResponse({"ok": True, **r})


@router.post("/api/spotify/favoris")
async def api_spotify_favoris(request: Request) -> JSONResponse:
    body = await json_body(request)
    try:
        if body.get("retirer"):
            spotify_mod.retirer_favori(text_field(body, "retirer", 60))
        else:
            await run_in_threadpool(spotify_mod.ajouter_favori, text_field(body, "lien", 400), text_field(body, "nom", 120, required=False))
    except spotify_mod.SpotifyErreur as exc:
        return _spotify_error(exc)
    except ValueError as exc:
        raise BadRequest(str(exc))
    return JSONResponse(spotify_mod.court())


@router.get("/api/spotify/reglages")
def api_spotify_reglages() -> JSONResponse:
    return JSONResponse(spotify_mod.etat(), headers={"Cache-Control": "no-store"})


@router.post("/api/spotify/reglages/client")
async def api_spotify_client(request: Request) -> JSONResponse:
    body = await json_body(request)
    try:
        e = await run_in_threadpool(spotify_mod.enregistrer_client, text_field(body, "client_id", 64, required=False))
    except spotify_mod.SpotifyErreur as exc:
        return _spotify_error(exc)
    except ValueError as exc:
        raise BadRequest(str(exc))
    activite.noter("media", "Spotify : identifiant client " + ("enregistré" if e["configure"] else "effacé"), "ok", "", _ip(request))
    return JSONResponse(e)


@router.post("/api/spotify/reglages/connexion")
async def api_spotify_connexion(request: Request) -> JSONResponse:
    body = await json_body(request)
    try:
        url = spotify_mod.demarrer_connexion()
    except spotify_mod.SpotifyErreur as exc:
        return _spotify_error(exc)
    ouvert = False
    if body.get("ouvrir") == "serveur":  # fenêtre native : la page de Spotify s'ouvre dans le navigateur de Windows
        import webbrowser

        ouvert = bool(webbrowser.open(url))
    activite.noter("media", "Spotify : connexion demandée", "ok", "", _ip(request))
    return JSONResponse({"ok": True, "url": url, "ouvert": ouvert})


@router.post("/api/spotify/reglages/deconnexion")
async def api_spotify_deconnexion(request: Request) -> JSONResponse:
    await json_body(request)
    await run_in_threadpool(spotify_mod.deconnecter)
    activite.noter("media", "Spotify : déconnecté", "ok", "", _ip(request))
    return JSONResponse(spotify_mod.etat())
