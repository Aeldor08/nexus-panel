"""Santé de NEXUS et journal d'activité (activite.py)."""

from __future__ import annotations

import time

import psutil
from fastapi import APIRouter
from fastapi.responses import JSONResponse

import activite
import app as nx
import db as db_mod
import paths
import sante as sante_mod
import sauvegardes as sauvegardes_mod
import statistiques as statistiques_mod
import stats
import version as version_mod
from app import (
    discord_bot,
    media,
    remote_svc,
    sensors,
    tracker,
    updater,
)

router = APIRouter()


# ---- Santé de NEXUS, journal d'activité -----------------------------------
def _etat(ok: bool | None, detail: str = "", attention: bool = False) -> dict:
    """ok : True / False / None (inactif ou facultatif) ; attention : marche, mais à surveiller."""
    return {"etat": "inactif" if ok is None else "attention" if (attention and ok) else "ok" if ok else "erreur", "detail": detail}


def _duree(s: float) -> str:
    s = max(0, int(s))
    if s < 60:
        return f"{s} s"
    if s < 3600:
        return f"{s // 60} min"
    if s < 86400:
        return f"{s // 3600} h {s % 3600 // 60:02d}"
    return f"{s // 86400} j {s % 86400 // 3600} h"


BOT_ETATS = {
    "online": (True, "connecté"),
    "connecting": (True, "connexion en cours"),
    "disabled": (None, "désactivé"),
    "no_token": (None, "aucun jeton (facultatif)"),
    "stopped": (None, "arrêté"),
    "missing_lib": (False, "bibliothèque discord.py absente"),
    "bad_token": (False, "jeton refusé par Discord"),
    "bad_config": (False, "configuration incomplète"),
}


def _sante_elements(now: float) -> list[dict]:
    proc = psutil.Process()
    b = discord_bot.status
    ok_b, txt_b = BOT_ETATS.get(b.get("state"), (False, str(b.get("state") or "?")))
    lhm = sensors.lhm.get()
    tr = tracker.status
    derniere = tr.get("derniere_mesure")
    en_retard = bool(derniere and now - derniere > 3 * statistiques_mod.TICK + 15)
    md = media.state()
    v = updater.etat
    try:
        libre = psutil.disk_usage(str(paths.USER_ROOT)).free
    except OSError:
        libre = None
    src = getattr(sensors.gpu, "last_source", None)
    if tr.get("etat") == "pause":
        stats_e = _etat(None, "en pause (onglet Statistiques)")
    elif tr.get("etat") == "erreur":
        stats_e = _etat(False, f"erreur : {tr.get('erreur')}")
    elif tr.get("etat") == "arrete":
        stats_e = _etat(False, "arrêté (base de données indisponible ?)")
    else:
        stats_e = _etat(
            not en_retard,
            (f"dernière mesure il y a {_duree(now - derniere)}" if derniere else "en attente de la 1re mesure") + (" — en retard" if en_retard else ""),
        )
    res = v.get("resultat")
    maj_txt = "dernière vérification " + time.strftime("%d/%m %H:%M", time.localtime(v["derniere"])) + " : " if v.get("derniere") else ""
    maj_txt += {"ok": "à jour" if v.get("a_jour") else "une nouvelle version est disponible", "non_configure": "aucun dépôt configuré"}.get(res) or (
        v.get("erreur") or "pas encore vérifié"
    )
    copies = sauvegardes_mod.liste()
    if sauvegardes_mod.etat["erreur"]:
        sauv_e = _etat(False, f"copie du jour impossible : {sauvegardes_mod.etat['erreur']}")
    elif copies:
        vieille = now - copies[0]["cree"] > 2 * 86400
        sauv_e = _etat(True, f"dernière copie il y a {_duree(now - copies[0]['cree'])} · {len(copies)} gardée(s)", attention=vieille)
    else:
        sauv_e = _etat(None, "la première se fait une minute après le démarrage")
    db_f = db_mod.DB_FILE
    lhm_pas_encore = lhm.get("error") == "pas encore interrogé" or bool(lhm.get("demarre"))
    return [
        {
            "id": "serveur",
            "nom": "Serveur",
            **_etat(
                True,
                f"v{version_mod.current()} · démarré il y a {_duree(now - proc.create_time())} · "
                f"{proc.memory_info().rss / 2**20:.0f} Mo · {proc.num_threads()} fils · port {nx.PORT}",
            ),
        },
        {
            "id": "bot",
            "nom": "Bot Discord",
            **_etat(ok_b, (txt_b if not b.get("detail") or b["detail"].startswith(txt_b) else f"{txt_b} — {b['detail']}")[:200]),
        },
        {
            "id": "lhm",
            "nom": "LibreHardwareMonitor",
            **_etat(
                None if lhm_pas_encore else bool(lhm.get("available")),
                "démarrage en cours, les températures arrivent dans un instant"
                if lhm_pas_encore
                else "répond (températures, ventilateurs)"
                if lhm.get("available")
                else f"{lhm.get('error') or 'ne répond pas'} : températures CPU et ventilateurs indisponibles"
                + (". Pour le lancer, quitte puis relance NEXUS" if lhm.get("error") == "n'est pas lancé" else ""),
            ),
        },
        {"id": "gpu", "nom": "Carte graphique", **_etat(bool(src) or None, f"lue par : {stats.SOURCE_LABELS.get(src, src) if src else 'aucune source'}")},
        {"id": "stats", "nom": "Suivi des statistiques", **stats_e},
        {
            "id": "media",
            "nom": "Lecture en cours (Windows)",
            **_etat(
                bool(md.get("available")) and not md.get("error"),
                f"{len(md.get('sessions') or [])} lecteur(s) détecté(s)" if md.get("available") else f"indisponible : {md.get('error') or '?'}",
            ),
        },
        {"id": "maj", "nom": "Mises à jour", **_etat(None if res in (None, "non_configure") else res == "ok", maj_txt)},
        {
            "id": "base",
            "nom": "Base de données",
            **_etat(db_f.exists() or None, f"schéma {db_mod.VERSION} · {db_f.stat().st_size / 2**20:.1f} Mo" if db_f.exists() else "pas encore créée"),
        },
        {"id": "sauvegarde", "nom": "Sauvegarde des données", **sauv_e},
        {
            "id": "disque",
            "nom": "Espace disque (dossier de NEXUS)",
            **_etat(libre is not None, f"{libre / 2**30:.1f} Go libres" if libre is not None else "inconnu", attention=libre is not None and libre < 5 * 2**30),
        },
        {
            "id": "telephone",
            "nom": "Accès téléphone",
            **_etat(
                True if remote_svc.active else None,
                f"activé · {len(remote_svc.state()['devices'])} appareil(s) appairé(s)" if remote_svc.active else "désactivé",
            ),
        },
    ]


@router.get("/api/sante")
def api_sante() -> JSONResponse:
    now = time.time()
    elems = _sante_elements(now)
    erreurs = sante_mod.liste()
    recentes = [x for x in erreurs if x["niveau"] == "erreur" and now - x["t"] < 3600]
    resume = "erreur" if any(e["etat"] == "erreur" for e in elems) else "attention" if recentes or any(e["etat"] == "attention" for e in elems) else "ok"
    return JSONResponse({"elements": elems, "erreurs": erreurs, "resume": resume, "maintenant": now}, headers={"Cache-Control": "no-store"})


@router.get("/api/activite")
def api_activite(cat: str = "", n: int = 200) -> JSONResponse:
    return JSONResponse(
        {"evenements": activite.lire(max(1, min(1000, n)), cat if cat in activite.CATEGORIES else None), "categories": activite.CATEGORIES},
        headers={"Cache-Control": "no-store"},
    )
