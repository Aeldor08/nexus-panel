"""Statistiques personnelles (statistiques.py). Données privées, jamais en cache."""

from __future__ import annotations

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

import consommation
import db as db_mod
import statistiques as statistiques_mod
import temperatures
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


@router.get("/api/statistiques/conso")
def api_perso_conso(periode: str = "24h") -> JSONResponse:
    return _private(consommation.report(periode))


@router.get("/api/statistiques/temperatures")
def api_perso_temperatures(periode: str = "24h") -> JSONResponse:
    return _private(temperatures.report(periode))


@router.get("/api/statistiques/conso/reglages")
def api_perso_conso_settings() -> JSONResponse:
    return _private(consommation.reglages())


@router.post("/api/statistiques/conso/reglages")
async def api_perso_conso_settings_set(request: Request) -> JSONResponse:
    body = await json_body(request)
    try:
        return _private(consommation.regler(body.get("cout"), body.get("prix_kwh"), body.get("reste_w")))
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
