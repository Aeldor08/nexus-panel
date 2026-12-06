"""Journal (journal.py) et aperçus du sommaire. Données privées, jamais en cache."""

from __future__ import annotations

import datetime as dt

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse, Response

import config
import db as db_mod
import deck as deck_mod
import journal as journal_mod
import souvenirs as souvenirs_mod
import statistiques as statistiques_mod
from app import (
    NO_STORE,
    BadRequest,
    _ip,
    _private,
    _verify_panel_password,
    deck,
    json_body,
)

router = APIRouter()


# -- Journal : verrou facultatif par mot de passe (celui du stream deck), même si la session est active --
def _journal_check(request: Request) -> None:
    if not journal_mod.unlocked(request.cookies.get(journal_mod.COOKIE)):
        raise BadRequest("Journal verrouillé : mot de passe demandé", 401)


@router.get("/api/journal/etat")
def api_journal_state(request: Request) -> JSONResponse:
    return _private(
        {
            "verrou_actif": journal_mod.lock_enabled(),
            "deverrouille": journal_mod.unlocked(request.cookies.get(journal_mod.COOKIE)),
            "mot_de_passe_defini": deck_mod.Deck.password_set(config.get("deck")),
            "humeurs": [{"emoji": e, "nom": n} for e, n in journal_mod.MOODS],
            "activites": journal_mod.activities(),
        }
    )


@router.post("/api/journal/deverrouiller")
async def api_journal_unlock(request: Request) -> JSONResponse:
    body = await json_body(request)
    if not deck.rate_ok(_ip(request), "journal", 10):
        raise BadRequest("trop d'essais : patiente une minute", 429)
    token = journal_mod.unlock(str(body.get("mot_de_passe") or ""), _verify_panel_password)
    if not token:
        raise BadRequest("mot de passe incorrect", 403)
    r = _private({"ok": True})
    r.set_cookie(journal_mod.COOKIE, token, httponly=True, samesite="strict", path="/api/journal")
    return r


@router.post("/api/journal/reverrouiller")
async def api_journal_relock(request: Request) -> JSONResponse:
    await json_body(request)
    journal_mod.relock()
    return _private({"ok": True})


@router.post("/api/journal/verrou")
async def api_journal_lock(request: Request) -> JSONResponse:
    body = await json_body(request)
    if not deck.rate_ok(_ip(request), "journal", 10):
        raise BadRequest("trop d'essais : patiente une minute", 429)
    if not deck_mod.Deck.password_set(config.get("deck")):
        raise BadRequest("aucun mot de passe défini : lance configurer.bat")
    if not _verify_panel_password(body.get("mot_de_passe")):
        raise BadRequest("mot de passe incorrect", 403)
    db_mod.set_setting("journal_verrou", bool(body.get("actif")))
    journal_mod.relock()
    return _private({"ok": True, "verrou_actif": journal_mod.lock_enabled()})


@router.get("/api/journal/jour/{day}")
def api_journal_get(day: str, request: Request) -> JSONResponse:
    _journal_check(request)
    try:
        return _private(journal_mod.get(day))
    except journal_mod.JournalError as exc:
        raise BadRequest(str(exc))


@router.put("/api/journal/jour/{day}")
async def api_journal_put(day: str, request: Request) -> JSONResponse:
    _journal_check(request)
    body = await json_body(request)
    try:
        return _private(journal_mod.save(day, str(body.get("humeur") or ""), body.get("activites") or [], str(body.get("texte") or "")))
    except journal_mod.JournalError as exc:
        raise BadRequest(str(exc))


@router.get("/api/journal/mois/{month}")
def api_journal_month(month: str, request: Request) -> JSONResponse:
    _journal_check(request)
    try:
        return _private({"jours": journal_mod.month(month)})
    except journal_mod.JournalError as exc:
        raise BadRequest(str(exc))


@router.get("/api/journal/recherche")
def api_journal_search(q: str, request: Request) -> JSONResponse:
    _journal_check(request)
    return _private({"resultats": journal_mod.search(q)})


@router.get("/api/journal/export")
def api_journal_export(request: Request, format: str = "md") -> Response:
    _journal_check(request)
    name, text = journal_mod.export("md" if format == "md" else "txt")
    return Response(
        text.encode("utf-8"),
        media_type="text/markdown; charset=utf-8" if name.endswith(".md") else "text/plain; charset=utf-8",
        headers={**NO_STORE, "Content-Disposition": f'attachment; filename="{name}"'},
    )


@router.get("/api/perso/resume")
def api_perso_summary(request: Request) -> JSONResponse:
    """Aperçus du sommaire (sans contenu : nombre de photos, temps actif, humeur si le Journal est ouvert)."""
    today = dt.date.today().isoformat()
    rep = statistiques_mod.report("jour")
    top = rep["jeux"][0] if rep["jeux"] else None
    j = journal_mod.summary(today) if journal_mod.unlocked(request.cookies.get(journal_mod.COOKIE)) else {"verrouille": True}
    return _private({"souvenirs": souvenirs_mod.summary(today), "journal": j, "stats": {"actif_s": rep["actif_s"], "pause": rep["pause"], "jeu": top}})
