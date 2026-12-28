"""Historique des températures du processeur et de la carte graphique, pour l'onglet Statistiques.

Relevé toutes les 10 s par le service de statistiques (statistiques.py) : moyenne et maximum par heure, et par appli
au premier plan (le jeu en cours, ou « PC inactif »). Le détail à la minute est gardé 24 heures, pour les vues de 1 à
12 heures. Un capteur muet laisse un trou : jamais de zéro inventé."""

from __future__ import annotations

import datetime as dt

import consommation
import db

T_MIN, T_MAX = 1.0, 150.0  # hors de là, le capteur se trompe
COURTES = {"1h": (60, 1), "5h": (300, 5), "12h": (720, 10)}  # durée et pas d'un point, en minutes
GARDE_MIN = 24 * 60  # détail à la minute : conservé 24 heures
_CHAMPS = "cpu_somme, cpu_s, cpu_max, gpu_somme, gpu_s, gpu_max"
_CUMUL = ", ".join(
    f"{p}_somme = {p}_somme + excluded.{p}_somme, {p}_s = {p}_s + excluded.{p}_s, "
    f"{p}_max = MAX(COALESCE({p}_max, excluded.{p}_max), COALESCE(excluded.{p}_max, {p}_max))"
    for p in ("cpu", "gpu")
)


def _degres(v) -> float | None:
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not T_MIN <= v <= T_MAX:
        return None
    return float(v)


def noter(c, jour: str, heure: int, duree_s: float, cpu, gpu, appli: tuple[str, str], minute: int | None = None) -> None:
    """Appelé par statistiques.Tracker.tick, dans sa transaction."""
    cpu, gpu = _degres(cpu), _degres(gpu)
    if (cpu is None and gpu is None) or duree_s <= 0:
        return
    v = []
    for t in (cpu, gpu):
        v += [t * duree_s, duree_s, t] if t is not None else [0, 0, None]
    c.execute(
        f"INSERT INTO temp_heure(jour, heure, {_CHAMPS}) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(jour, heure) DO UPDATE SET {_CUMUL}",
        (jour, heure, *v),
    )
    c.execute(
        f"""INSERT INTO temp_appli(jour, heure, nom, categorie, {_CHAMPS}) VALUES(?,?,?,?,?,?,?,?,?,?)
            ON CONFLICT(jour, heure, nom, categorie) DO UPDATE SET {_CUMUL}""",
        (jour, heure, *appli, *v),
    )
    if minute is not None:
        c.execute(
            f"""INSERT INTO temp_minute(minute, nom, categorie, {_CHAMPS}) VALUES(?,?,?,?,?,?,?,?,?)
                ON CONFLICT(minute, nom, categorie) DO UPDATE SET {_CUMUL}""",
            (minute, *appli, *v),
        )


def purger(c, minute: int) -> None:
    """Retire le détail à la minute de plus de 24 heures (appelé par statistiques.Tracker.prune)."""
    c.execute("DELETE FROM temp_minute WHERE minute < ?", (minute - GARDE_MIN,))


def _bilan(rows: list) -> dict:
    """Moyenne (pondérée par le temps mesuré) et maximum ; None sans mesure."""
    out = {}
    for p in ("cpu", "gpu"):
        s = sum(r[p + "_s"] for r in rows)
        out[p + "_moy"] = sum(r[p + "_somme"] for r in rows) / s if s else None
        out[p + "_max"] = max((r[p + "_max"] for r in rows if r[p + "_max"] is not None), default=None)
    return out


def _par_jeu(rows) -> dict:
    """Les dix jeux qui chauffent le plus, et le PC au repos."""
    par_appli: dict[tuple[str, str], list] = {}
    for r in rows:
        par_appli.setdefault((r["nom"], r["categorie"]), []).append(r)
    jeux = [{"nom": n, "secondes": sum(max(r["cpu_s"], r["gpu_s"]) for r in rs), **_bilan(rs)} for (n, cat), rs in par_appli.items() if cat == "jeu"]
    jeux.sort(key=lambda j: -max(j["cpu_max"] or 0, j["gpu_max"] or 0))
    repos = par_appli.get(consommation.INACTIF)
    return {"jeux": jeux[:10], "repos": _bilan(repos) if repos else None}


def _report_court(periode: str, now: dt.datetime | None) -> dict:
    """1, 5 ou 12 dernières heures : un point par minute, ou toutes les 5 ou 10 minutes. t : début du point (secondes Unix)."""
    duree, pas = COURTES[periode]
    dernier = int((now or dt.datetime.now()).timestamp() // 60) // pas
    premier = dernier - duree // pas + 1
    rows = db.conn().execute("SELECT * FROM temp_minute WHERE minute >= ? AND minute < ?", (premier * pas, (dernier + 1) * pas)).fetchall()
    cases: dict[int, list] = {}
    for r in rows:
        cases.setdefault(r["minute"] // pas, []).append(r)
    points = [{"t": i * pas * 60, **_bilan(cases.get(i, []))} for i in range(premier, dernier + 1)]
    return {"periode": periode, "pas_min": pas, "points": points, **_par_jeu(rows), **_bilan(rows)}


def report(periode: str, now: dt.datetime | None = None) -> dict:
    """1, 5 ou 12 dernières heures (détail à la minute), 24 dernières heures (un point par heure), 7 ou 30 derniers jours
    (un point par jour), et le détail par jeu."""
    if periode in COURTES:
        return _report_court(periode, now)
    c = db.conn()
    periode, cases, ou, bornes = consommation.fenetre(periode, now)
    rows = c.execute(f"SELECT * FROM temp_heure {ou}", bornes).fetchall()
    points = []
    for jour, heure in cases:
        points.append({"jour": jour, "heure": heure, **_bilan([r for r in rows if r["jour"] == jour and heure in (None, r["heure"])])})
    applis = c.execute(f"SELECT * FROM temp_appli {ou}", bornes).fetchall()
    premier = c.execute("SELECT MIN(jour) j FROM temp_heure").fetchone()["j"]
    return {"periode": periode, "depuis": premier, "points": points, **_par_jeu(applis), **_bilan(rows)}


def jour(day: str) -> dict:
    """Bilan d'un seul jour (encart « Détail du jour »)."""
    return _bilan(db.conn().execute("SELECT * FROM temp_heure WHERE jour = ?", (day,)).fetchall())
