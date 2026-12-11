"""PC : relevés des capteurs, nom des ventilateurs, processus, mode jeu et réseau."""

from __future__ import annotations

import threading
import time

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse, Response
from starlette.concurrency import run_in_threadpool

import activite
import demarrage
import etw_reseau
import stats
from app import (
    DEMARRAGE,
    BadRequest,
    _ip,
    game_mode,
    json_body,
    pinger,
    scanner,
    sensors,
    text_field,
    trafic,
)

router = APIRouter()


_stats_cache = {"t": 0.0, "corps": b""}
_stats_lock = threading.Lock()


@router.get("/api/stats")
def api_stats() -> Response:
    # Un seul relevé par demi-seconde, partagé par tous les appareils ouverts (PC, téléphone…) : moins de calcul,
    # et des débits réseau plus réguliers (calculés sur l'intervalle entre deux relevés).
    with _stats_lock:
        now = time.monotonic()
        if now - _stats_cache["t"] > 0.5:
            payload = {**sensors.full(), "gamemode": game_mode.state(), "demarrage": DEMARRAGE}
            _stats_cache.update(t=now, corps=JSONResponse(payload).body)
        corps = _stats_cache["corps"]
    return Response(corps, media_type="application/json", headers={"Cache-Control": "no-store"})


@router.post("/api/fan-name")
async def api_fan_name(request: Request) -> JSONResponse:
    body = await json_body(request)
    fan_id = text_field(body, "id", 200)
    label = text_field(body, "label", 40, required=False)
    return JSONResponse({"ok": True, "names": stats.save_fan_name(fan_id, label)})


# ---- Processus : classement complet et fermeture (PC uniquement, avec confirmation) ----
@router.get("/api/processus")
def api_processus(tri: str = "cpu") -> JSONResponse:
    return JSONResponse(sensors.procs.classement(tri), headers={"Cache-Control": "no-store"})


@router.post("/api/processus/fermer")
async def api_processus_fermer(request: Request) -> JSONResponse:
    body = await json_body(request)
    nom = text_field(body, "nom", 120)
    if str(body.get("confirmation") or "") != nom:  # nom confirmé par l'utilisateur dans la page
        raise BadRequest("confirmation manquante")
    try:
        r = await run_in_threadpool(sensors.procs.fermer, nom)
    except ValueError as exc:
        activite.noter("processus", f"fermeture de {nom}", "refusé", str(exc), _ip(request))
        raise BadRequest(str(exc))
    activite.noter(
        "processus",
        f"fermeture de {nom}",
        "partiel" if r["refuses"] else "ok",
        f"{r['fermes']}/{r['trouves']} fermé(s)"
        + (f", {r['forces']} de force" if r["forces"] else "")
        + (f", {r['refuses']} refusé(s) par Windows" if r["refuses"] else ""),
        _ip(request),
    )
    return JSONResponse(r)


# ---- Mode jeu -------------------------------------------------------------
@router.get("/api/gamemode")
def api_gamemode() -> JSONResponse:
    return JSONResponse(game_mode.details(), headers={"Cache-Control": "no-store"})


@router.post("/api/gamemode/config")
async def api_gamemode_config(request: Request) -> JSONResponse:
    body = await json_body(request)
    return JSONResponse({"ok": True, "config": game_mode.update_config(body)})


# ---- Réseau ---------------------------------------------------------------
@router.get("/api/net")
def api_net() -> JSONResponse:
    return JSONResponse({**pinger.state(), "lan": scanner.state()}, headers={"Cache-Control": "no-store"})


@router.get("/api/net/trafic")
def api_net_trafic(tri: str = "rx") -> JSONResponse:
    """Débits en direct du PC et de la box (tous les appareils) : voir trafic.py. tri : applis qui reçoivent (rx)
    ou envoient (tx) le plus."""
    return JSONResponse(trafic.state(tri), headers={"Cache-Control": "no-store"})


@router.post("/api/net/apps")
async def api_net_apps(request: Request) -> JSONResponse:
    """Active / désactive le débit par appli (PC seulement) : UNE fenêtre d'autorisation de Windows."""
    body = await json_body(request)
    actif = bool(body.get("actif"))
    try:
        await run_in_threadpool(etw_reseau.regler, actif)  # attend la réponse à la fenêtre sans bloquer le serveur
    except demarrage.DemarrageErreur as exc:
        activite.noter("systeme", "débit réseau par appli", "erreur", str(exc), _ip(request))
        raise BadRequest(str(exc))
    if not actif:
        trafic.arreter_apps()
    activite.noter("systeme", "débit réseau par appli " + ("activé" if actif else "désactivé"), "ok", "tâche planifiée " + etw_reseau.TACHE, _ip(request))
    return JSONResponse({"ok": True})


@router.post("/api/net/scan")
async def api_net_scan(request: Request) -> JSONResponse:
    await json_body(request)
    scanner.request_scan()
    return JSONResponse({"ok": True})


@router.post("/api/net/device")
async def api_net_device(request: Request) -> JSONResponse:
    body = await json_body(request)
    mac = text_field(body, "mac", 40)
    if body.get("forget"):
        return JSONResponse({"ok": scanner.forget(mac)})
    return JSONResponse({"ok": scanner.rename(mac, text_field(body, "label", 40, required=False))})
