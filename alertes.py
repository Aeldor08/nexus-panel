"""Réglages des alertes (config.json, section « alerts ») : les mêmes seuils pour le bandeau de la page, les
notifications Windows et Discord. Un seuil à null = alerte désactivée. Modifiables dans ⚙ Réglages → Alertes."""

from __future__ import annotations

import config

DEFAUTS = config.DEFAULTS["alerts"]
# seuil -> (nom, unité, minimum, maximum, écart au-dessus duquel le bandeau de la page devient « critique »)
SEUILS = {
    "cpu_temp": ("Température du processeur", "°C", 50, 110, 5),
    "gpu_temp": ("Température de la carte graphique", "°C", 50, 110, 4),
    "ram_percent": ("Mémoire utilisée", "%", 50, 99, 4),
    "disk_percent": ("Disque plein", "%", 50, 99, 2),
}
DELAI = (5, 1440)  # minutes entre deux rappels de la même alerte


def _nombre(v, defaut, mini, maxi):
    """Valeur écrite à la main dans config.json : ramenée à quelque chose d'utilisable."""
    if isinstance(v, bool):
        return defaut
    try:
        return max(mini, min(maxi, float(v)))
    except (TypeError, ValueError):
        return defaut


def seuils() -> dict:
    """Section « alerts » toujours utilisable (bot Discord, notifications Windows)."""
    brut = config.get("alerts")
    out = {k: None if brut.get(k) is None else _nombre(brut.get(k), DEFAUTS[k], 1, 150) for k in SEUILS}
    out["cooldown_minutes"] = _nombre(brut.get("cooldown_minutes"), DEFAUTS["cooldown_minutes"], 1, DELAI[1])
    out["check_seconds"] = _nombre(brut.get("check_seconds"), DEFAUTS["check_seconds"], 10, 3600)
    return out


def niveaux() -> dict:
    """Pour le bandeau de la page : (avertissement, critique), ou None si l'alerte est désactivée."""
    s = seuils()
    return {k: None if s[k] is None else (s[k], s[k] + ecart if unite == "°C" else min(100, s[k] + ecart)) for k, (_, unite, _, _, ecart) in SEUILS.items()}


def reglages() -> dict:
    s = seuils()
    return {
        "seuils": [
            {"id": k, "nom": nom, "unite": unite, "min": mini, "max": maxi, "valeur": s[k], "defaut": DEFAUTS[k]}
            for k, (nom, unite, mini, maxi, _) in SEUILS.items()
        ],
        "cooldown_minutes": s["cooldown_minutes"],
    }


def regler(valeurs: dict) -> dict:
    """Enregistre les réglages donnés (None : alerte désactivée). ValueError si une valeur est refusée."""
    propres = {}
    for k, v in valeurs.items():
        if k in SEUILS:
            nom, unite, mini, maxi, _ = SEUILS[k]
            if v is None:
                propres[k] = None
                continue
        elif k == "cooldown_minutes":
            nom, unite, (mini, maxi) = "Rappel", "minutes", DELAI
        else:
            raise ValueError("réglage inconnu")
        try:
            n = int(v) if not isinstance(v, bool) else None
        except (TypeError, ValueError):
            n = None
        if n is None or not mini <= n <= maxi:
            raise ValueError(f"{nom} : entre {mini} et {maxi} {unite}")
        propres[k] = n
    if propres:
        config.modifier_section("alerts", propres)
    return reglages()
