"""Statistiques personnelles (statistiques.py). Données privées, jamais en cache."""

from __future__ import annotations

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

import db as db_mod
import statistiques as statistiques_mod
from app import (
    BadRequest,
    _private,
    json_body,
    tracker,
)

router = APIRouter()


@router.get("/api/statistiques")
def api_perso_stats(periode: str = "jour") -> JSONResponse:
    data = statistiques_mod.report(periode)
    data["service"] = dict(tracker.status)
    return _private(data)


@router.get("/api/statistiques/jour/{day}")
def api_perso_stats_day(day: str) -> JSONResponse:
    try:
        return _private(statistiques_mod.day_detail(day))
    except ValueError as exc:
        raise BadRequest(str(exc))


@router.post("/api/statistiques/reglages")
async def api_perso_stats_settings(request: Request) -> JSONResponse:
    body = await json_body(request)
    if "pause" in body:
        db_mod.set_setting("stats_pause", bool(body["pause"]))
    if "conservation_jours" in body:
        try:
            days = int(body["conservation_jours"])
            if not 7 <= days <= 3650:
                raise ValueError
        except (TypeError, ValueError):
            raise BadRequest("durée de conservation : entre 7 et 3650 jours")
        db_mod.set_setting("stats_conservation_jours", days)
        tracker.prune()
    return _private(
        {
            "ok": True,
            "pause": bool(db_mod.get_setting("stats_pause", False)),
            "conservation_jours": db_mod.get_setting("stats_conservation_jours", statistiques_mod.DEFAULT_RETENTION),
        }
    )


@router.post("/api/statistiques/effacer")
async def api_perso_stats_clear(request: Request) -> JSONResponse:
    body = await json_body(request)
    if body.get("confirmation") != "EFFACER":
        raise BadRequest("confirmation manquante")
    statistiques_mod.clear_all()
    return _private({"ok": True})
