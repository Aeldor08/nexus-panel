"""Stream deck (deck.py)."""

from __future__ import annotations

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

import config
import deck as deck_mod
from app import (
    BadRequest,
    _ip,
    deck,
    discord_bot,
    json_body,
    text_field,
)

router = APIRouter()


# ---- Stream deck ----------------------------------------------------------
# Toutes les routes exigent une session (mot de passe de config.json) et sont limitées en débit.


def deck_guard(request: Request) -> None:
    cfg = config.get("deck")
    if not deck.rate_ok(_ip(request), "deck", int(cfg.get("rate_limit_per_minute") or 30)):
        raise BadRequest("trop de requêtes : réessaie dans une minute", 429)
    deck.suivre_mot_de_passe(cfg)
    if not deck.check_session(request.cookies.get(deck_mod.SESSION_COOKIE)):
        raise BadRequest("mot de passe du deck requis", 401)


@router.post("/api/deck/login")
async def api_deck_login(request: Request) -> JSONResponse:
    body = await json_body(request)
    cfg = config.get("deck")
    if not deck.rate_ok(_ip(request), "login", 5):
        raise BadRequest("trop d'essais : réessaie dans une minute", 429)
    if not deck.password_set(cfg):
        raise BadRequest("aucun mot de passe défini : lance configurer.bat sur le PC", 503)
    token = deck.login(cfg, str(body.get("password") or ""))
    if not token:
        deck._log("web", _ip(request), "-", "connexion", "refusé", "mauvais mot de passe")
        raise BadRequest("mot de passe incorrect", 403)
    deck._log("web", _ip(request), "-", "connexion", "ok", "nouvelle session du deck")
    resp = JSONResponse({"ok": True})
    resp.set_cookie(deck_mod.SESSION_COOKIE, token, max_age=deck_mod.SESSION_DAYS * 86400, httponly=True, samesite="strict", path="/")
    return resp


@router.post("/api/deck/logout")
async def api_deck_logout(request: Request) -> JSONResponse:
    await json_body(request)
    deck.logout(request.cookies.get(deck_mod.SESSION_COOKIE))
    resp = JSONResponse({"ok": True})
    resp.delete_cookie(deck_mod.SESSION_COOKIE, path="/")
    return resp


@router.get("/api/deck")
def api_deck(request: Request) -> JSONResponse:
    deck.suivre_mot_de_passe(config.get("deck"))
    if not deck.check_session(request.cookies.get(deck_mod.SESSION_COOKIE)):
        return JSONResponse({"logged_in": False, "password_set": deck.password_set(config.get("deck"))}, headers={"Cache-Control": "no-store"})
    deck_guard(request)
    return JSONResponse(
        {
            "logged_in": True,
            "buttons": deck.buttons,
            "warnings": deck.warnings,
            "catalog": {
                "types": deck_mod.ACTION_TYPES,
                "media": deck_mod.MEDIA_LABELS,
                "power": deck_mod.POWER_OPS,
                "scripts": deck_mod.list_scripts(),
                "app_exts": deck_mod.APP_EXTS,
            },
            "log": deck.recent_log(12),
            "discord": discord_bot.status,
        },
        headers={"Cache-Control": "no-store"},
    )


@router.post("/api/deck/run")
async def api_deck_run(request: Request) -> JSONResponse:
    deck_guard(request)
    body = await json_body(request)
    # Le client n'envoie QUE l'identifiant (et la confirmation) : l'action est lue dans deck.json
    ok, msg = deck.run(text_field(body, "id", 40), source="web", ip=_ip(request), confirmed=body.get("confirmed") is True)
    return JSONResponse({"ok": ok, "message": msg}, status_code=200 if ok else 400)


@router.put("/api/deck")
async def api_deck_save(request: Request) -> JSONResponse:
    deck_guard(request)
    body = await json_body(request)
    try:
        buttons = deck.save(body.get("buttons"))
    except deck_mod.DeckError as exc:
        raise BadRequest(str(exc))
    deck._log("web", _ip(request), "-", "édition", "ok", f"{len(buttons)} boutons enregistrés")
    return JSONResponse({"ok": True, "buttons": buttons})
