"""Accès téléphone (remote.py) : appairage, appareils, pare-feu Windows."""

from __future__ import annotations

import os
import threading
import time

from fastapi import APIRouter, Request
from fastapi.responses import FileResponse, JSONResponse, Response

import activite
import app as nx
import paths
import remote as remote_mod
from app import (
    STATIC_DIR,
    BadRequest,
    _ip,
    json_body,
    lan_url,
    remote_svc,
    schedule_restart,
    text_field,
)

router = APIRouter()


@router.get("/pair")
def pair_page() -> FileResponse:
    return FileResponse(STATIC_DIR / "pair.html", headers={"Cache-Control": "no-store"})


@router.post("/api/pair/claim")
async def api_pair_claim(request: Request) -> JSONResponse:
    body = await json_body(request)
    ip = request.client.host if request.client else ""
    token = remote_svc.claim(
        ip,
        str(body.get("secret") or "")[:100] or None,
        str(body.get("code") or "")[:10] or None,
        text_field(body, "name", 40, required=False),
        request.headers.get("user-agent", ""),
    )
    if not token:
        activite.noter("appareil", "appairage refusé", "refusé", "code invalide ou expiré", ip, unique_s=30)
        raise BadRequest("code invalide ou expiré : relance l'appairage sur le PC", 403)
    nom = text_field(body, "name", 40, required=False) or remote_mod.device_label(request.headers.get("user-agent", ""))
    activite.noter("appareil", "nouvel appareil appairé", "ok", nom, ip)
    # Alerte sur le PC (et Discord) : un appairage qui n'est pas le sien se voit tout de suite et se révoque d'un clic
    threading.Thread(
        target=nx._notify_all,
        args=("NEXUS : nouvel appareil appairé", f"{nom} ({ip}) peut maintenant ouvrir NEXUS. Si ce n'est pas toi : 📱 Téléphone → Révoquer."),
        daemon=True,
    ).start()
    resp = JSONResponse({"ok": True})
    resp.set_cookie(remote_mod.COOKIE, token, max_age=remote_mod.COOKIE_MAX_AGE, httponly=True, samesite="strict", path="/")
    return resp


# Pare-feu Windows (version exe / portable) : NEXUS.exe n'est pas python.exe, l'ancienne règle « Python » ne
# s'applique pas. Règle par PORT (et non par programme) : elle reste valable si le dossier portable est déplacé.
PARE_FEU_REGLE = "NEXUS (telephone, portable)"
_pare_feu_cache = {"t": 0.0, "ok": None}


def _pare_feu_ok() -> bool | None:
    """True/False en version exe sous Windows ; None ailleurs (mode source : Windows demande pour Python)."""
    if not paths.FROZEN or os.name != "nt":
        return None
    if time.time() - _pare_feu_cache["t"] < 5:
        return _pare_feu_cache["ok"]
    import subprocess

    try:
        p = subprocess.run(
            ["netsh", "advfirewall", "firewall", "show", "rule", f"name={PARE_FEU_REGLE}"],
            capture_output=True,
            text=True,
            timeout=10,
            errors="replace",
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        sortie = p.stdout or ""
        ok = p.returncode == 0 and any(ligne.strip().endswith(str(nx.PORT)) for ligne in sortie.splitlines() if "LocalPort" in ligne)
    except (OSError, subprocess.TimeoutExpired):
        ok = None
    _pare_feu_cache.update(t=time.time(), ok=ok)
    return ok


@router.get("/api/remote")
def api_remote() -> JSONResponse:
    p = remote_svc.pairing()
    return JSONResponse(
        {
            **remote_svc.state(),
            "url": lan_url(),
            "port": nx.PORT,
            "pare_feu": _pare_feu_ok(),
            "pairing": {"code": p["code"], "expires": p["expires"]} if p else None,
        },
        headers={"Cache-Control": "no-store"},
    )


@router.post("/api/remote/pare-feu")
async def api_remote_pare_feu(request: Request) -> JSONResponse:
    """Crée (ou met à jour) la règle entrante du pare-feu pour le port de NEXUS. Windows affiche la demande
    d'autorisation administrateur (UAC) : rien n'est modifié sans l'accord de l'utilisateur."""
    await json_body(request)
    if not paths.FROZEN or os.name != "nt":
        raise BadRequest("seulement pour la version exe sous Windows", 409)
    import subprocess

    regle = f'name="{PARE_FEU_REGLE}"'
    args = (
        f"/c netsh advfirewall firewall delete rule {regle} & "
        f"netsh advfirewall firewall add rule {regle} dir=in action=allow protocol=TCP "
        f"localport={int(nx.PORT)} remoteip=localsubnet profile=private"
    )
    script = f"Start-Process -FilePath cmd.exe -ArgumentList '{args}' -Verb RunAs -WindowStyle Hidden -Wait"
    try:
        subprocess.Popen(["powershell", "-NoProfile", "-NonInteractive", "-Command", script], creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    except OSError as exc:
        raise BadRequest(f"impossible d'ouvrir la demande d'autorisation ({exc})", 500) from exc
    _pare_feu_cache["t"] = 0.0
    activite.noter("appareil", "règle pare-feu demandée", "ok", f"port {nx.PORT}", "")
    return JSONResponse({"ok": True})


@router.post("/api/remote/config")
async def api_remote_config(request: Request) -> JSONResponse:
    body = await json_body(request)
    restart = remote_svc.set_enabled(bool(body.get("enabled")))
    activite.noter("appareil", "accès téléphone " + ("activé" if body.get("enabled") else "désactivé"), "ok", "", _ip(request))
    if restart:
        schedule_restart()
    return JSONResponse({"ok": True, "restart": restart})


@router.post("/api/remote/pair")
async def api_remote_pair(request: Request) -> JSONResponse:
    await json_body(request)
    if not remote_svc.active:
        raise BadRequest("active d'abord l'accès téléphone", 409)
    p = remote_svc.start_pairing()
    activite.noter("appareil", "appairage lancé (code affiché)", "ok", "", _ip(request))
    return JSONResponse({"code": p["code"], "expires": p["expires"], "url": lan_url()})


@router.post("/api/remote/pair/cancel")
async def api_remote_pair_cancel(request: Request) -> JSONResponse:
    await json_body(request)
    remote_svc.cancel_pairing()
    return JSONResponse({"ok": True})


@router.get("/api/remote/qr.svg")
def api_remote_qr() -> Response:
    p, url = remote_svc.pairing(), lan_url()
    if not p or not url:
        return Response(status_code=404)
    import qrcode
    import qrcode.image.svg

    img = qrcode.make(f"{url}/pair#{p['secret']}", image_factory=qrcode.image.svg.SvgPathImage, border=2)
    return Response(img.to_string(), media_type="image/svg+xml", headers={"Cache-Control": "no-store"})


@router.post("/api/remote/revoke")
async def api_remote_revoke(request: Request) -> JSONResponse:
    body = await json_body(request)
    did = text_field(body, "id", 40)
    nom = next((d.get("name") for d in remote_svc.state()["devices"] if d.get("id") == did), did)
    ok = remote_svc.revoke(did)
    activite.noter("appareil", "appareil retiré", "ok" if ok else "erreur", str(nom), _ip(request))
    return JSONResponse({"ok": ok})


@router.post("/api/remote/rename")
async def api_remote_rename(request: Request) -> JSONResponse:
    body = await json_body(request)
    return JSONResponse({"ok": remote_svc.rename(text_field(body, "id", 40), text_field(body, "name", 40))})
