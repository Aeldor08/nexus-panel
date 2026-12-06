"""Agenda (agenda.py), liaison Google Agenda (agenda_google.py) et rappels (reminders.py)."""

from __future__ import annotations

import datetime as dt

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool

import activite
import agenda as agenda_mod
import agenda_google as google_mod
import reminders as reminders_mod
from app import (
    BadRequest,
    _ip,
    json_body,
    reminder_svc,
)

router = APIRouter()


# ---- Agenda (agenda.py) et rappels (reminders.py) --------------------------
def _agenda_error(exc: agenda_mod.AgendaError) -> JSONResponse:
    return JSONResponse({"error": str(exc), "champs": exc.champs}, status_code=400)


def _range_param(value: str | None, default) -> dt.date:
    try:
        return agenda_mod.parse_date(value) if value else default
    except ValueError:
        raise BadRequest("date invalide")


@router.get("/api/agenda")
def api_agenda(debut: str | None = None, fin: str | None = None) -> JSONResponse:
    today = dt.date.today()
    start = _range_param(debut, today - dt.timedelta(days=7))
    end = _range_param(fin, today + dt.timedelta(days=42))
    if end < start or (end - start).days > 400:
        raise BadRequest("plage de dates invalide (400 jours maximum)")
    db = agenda_mod.load()
    mins, ref, _ = reminders_mod.settings()
    occs = agenda_mod.occurrences(db, start, end)
    google = google_mod.court()
    if google["connecte"]:  # évènements de Google Agenda (copie locale, relue toutes les N minutes)
        occs = sorted(occs + google_mod.occurrences(start, end), key=lambda o: (o["date"], 0 if o["time"] is None else 1, o["time"] or "", o["title"].lower()))
    return JSONResponse(
        {
            "evenements": db["events"],
            "occurrences": occs,
            "todos": db["todos"],
            "notes": db["notes"],
            "reglages": {"rappels_minutes": mins, "heure_reference": ref},
            "repetitions": {**agenda_mod.REPEAT_LABELS, google_mod.REPEAT_CUSTOM: google_mod.REPEAT_CUSTOM_LABEL},
            "google": google,
        },
        headers={"Cache-Control": "no-store"},
    )


# Évènements : NEXUS (agenda.py) ou Google Agenda (agenda_google.py, identifiants « g:… », appels réseau hors de la boucle)
@router.post("/api/agenda/evenements")
async def api_agenda_create(request: Request) -> JSONResponse:
    body = await json_body(request)
    try:
        if body.get("agenda") == "google":
            e = await run_in_threadpool(google_mod.creer, body.get("champs") or {})
            activite.noter("agenda", "évènement créé dans Google Agenda", "ok", "", _ip(request))
            return JSONResponse({"ok": True, "evenement": e})
        # choix explicite « NEXUS (sur ce PC seulement) » : jamais envoyé dans Google Agenda (envoi automatique)
        return JSONResponse({"ok": True, "evenement": agenda_mod.create(body.get("champs") or {}, seulement_nexus=body.get("agenda") == "nexus")})
    except agenda_mod.AgendaError as exc:
        return _agenda_error(exc)


@router.post("/api/agenda/evenements/{eid}/modifier")
async def api_agenda_update(eid: str, request: Request) -> JSONResponse:
    body = await json_body(request)
    args = (eid, body.get("champs") or {}, body.get("occurrence"), body.get("portee") or "all")
    try:
        e = await run_in_threadpool(google_mod.modifier, *args) if google_mod.est_google(eid) else agenda_mod.update(*args)
    except agenda_mod.AgendaError as exc:
        return _agenda_error(exc)
    return JSONResponse({"ok": True, "evenement": e})


@router.post("/api/agenda/evenements/{eid}/supprimer")
async def api_agenda_delete(eid: str, request: Request) -> JSONResponse:
    body = await json_body(request)
    args = (eid, body.get("occurrence"), body.get("portee") or "all")
    try:
        if google_mod.est_google(eid):
            await run_in_threadpool(google_mod.supprimer, *args)
            activite.noter("agenda", "évènement supprimé dans Google Agenda", "ok", f"portée : {args[2]}", _ip(request))
        else:
            agenda_mod.delete(*args)
    except agenda_mod.AgendaError as exc:
        return _agenda_error(exc)
    return JSONResponse({"ok": True})


@router.post("/api/agenda/synchroniser")
async def api_agenda_synchroniser(request: Request) -> JSONResponse:
    await json_body(request)  # (JSON obligatoire : pas de déclenchement depuis un autre site)
    await run_in_threadpool(google_mod.synchroniser)
    return JSONResponse({"ok": True, "google": google_mod.court()})


# ---- Liaison Google Agenda (réglages : depuis le PC seulement, voir _guard) ----
# Les secrets (code secret du client, jeton de Google) ne sont jamais renvoyés : seulement « enregistré » et où.
@router.get("/api/agenda/google")
def api_google_etat() -> JSONResponse:
    return JSONResponse(google_mod.etat(), headers={"Cache-Control": "no-store"})


@router.post("/api/agenda/google/client")
async def api_google_client(request: Request) -> JSONResponse:
    body = await json_body(request)
    try:
        e = await run_in_threadpool(google_mod.enregistrer_client, str(body.get("client_id") or ""), str(body.get("client_secret") or ""))
    except agenda_mod.AgendaError as exc:
        return _agenda_error(exc)
    except ValueError as exc:
        raise BadRequest(str(exc))
    activite.noter("agenda", "Google Agenda : identifiant client " + ("enregistré" if e["configure"] else "effacé"), "ok", "", _ip(request))
    return JSONResponse(e)


@router.post("/api/agenda/google/reglages")
async def api_google_reglages(request: Request) -> JSONResponse:
    body = await json_body(request)
    try:
        return JSONResponse(google_mod.modifier_reglages({k: body[k] for k in ("agenda", "cible", "rappels", "intervalle_minutes", "envoi_auto") if k in body}))
    except agenda_mod.AgendaError as exc:
        return _agenda_error(exc)
    except ValueError as exc:
        raise BadRequest(str(exc))


@router.get("/api/agenda/google/agendas")
async def api_google_agendas() -> JSONResponse:
    try:
        return JSONResponse({"agendas": await run_in_threadpool(google_mod.agendas)}, headers={"Cache-Control": "no-store"})
    except agenda_mod.AgendaError as exc:
        return _agenda_error(exc)


@router.post("/api/agenda/google/connexion")
async def api_google_connexion(request: Request) -> JSONResponse:
    body = await json_body(request)
    try:
        url = google_mod.demarrer_connexion()
    except agenda_mod.AgendaError as exc:
        return _agenda_error(exc)
    ouvert = False
    if body.get("ouvrir") == "serveur":  # fenêtre native : la page de Google s'ouvre dans le navigateur de Windows
        import webbrowser

        ouvert = bool(webbrowser.open(url))
    activite.noter("agenda", "Google Agenda : connexion demandée", "ok", "", _ip(request))
    return JSONResponse({"ok": True, "url": url, "ouvert": ouvert})


@router.post("/api/agenda/google/deconnexion")
async def api_google_deconnexion(request: Request) -> JSONResponse:
    await json_body(request)
    await run_in_threadpool(google_mod.deconnecter)
    activite.noter("agenda", "Google Agenda : déconnecté", "ok", "", _ip(request))
    return JSONResponse(google_mod.etat())


@router.put("/api/agenda/carnet")
async def api_agenda_notebook(request: Request) -> JSONResponse:
    body = await json_body(request)
    try:
        agenda_mod.save_notebook(body.get("todos"), body.get("notes"))
    except agenda_mod.AgendaError as exc:
        return _agenda_error(exc)
    except ValueError as exc:
        raise BadRequest(str(exc), 413)
    return JSONResponse({"ok": True})


@router.get("/api/agenda/rappels")
def api_agenda_reminders() -> JSONResponse:
    return JSONResponse({"rappels": reminder_svc.recent()}, headers={"Cache-Control": "no-store"})
