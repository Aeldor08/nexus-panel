r"""Consommation électrique ESTIMÉE du PC, pour l'onglet Statistiques.

Mesuré : les watts du processeur (LibreHardwareMonitor) et de la carte graphique, relevés toutes les 10 s par le
service de statistiques (statistiques.py). Un PC ne sait pas mesurer le reste (carte mère, ventilateurs, disques,
pertes de l'alimentation) : on y ajoute un forfait en watts, réglable. L'écran n'est pas compté.
Ce qui est enregistré : des wattheures par heure et par appli (nom affiché). Le forfait et le prix du kWh sont
appliqués à la lecture : les changer corrige aussi le passé.
Un capteur muet n'est pas compté comme zéro sans le dire : le temps réellement mesuré est gardé (cpu_s, gpu_s).
"""

from __future__ import annotations

import datetime as dt

import db

RESTE_W = 50  # forfait par défaut : carte mère, mémoire, disques, ventilateurs, pertes de l'alimentation
PRIX_KWH = 0.20  # euros, valeur de départ : à remplacer par celle de la facture
W_MAX = 2000.0  # au-delà, le capteur se trompe
INACTIF = ("PC inactif", "autre")
AUTRES = ("Autres applis", "autre")
PERIODES = {"24h": 1, "7j": 7, "30j": 30}


def _watts(v) -> float | None:
    """Une puissance plausible, ou None (capteur absent, valeur impossible)."""
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not 0 <= v <= W_MAX:
        return None
    return float(v)


# --------------------------------------------------------------------------- #
#  Réglages
# --------------------------------------------------------------------------- #
def reglages() -> dict:
    return {
        "cout": bool(db.get_setting("conso_cout", False)),  # coût en euros : seulement si l'option est activée
        "prix_kwh": float(db.get_setting("conso_prix_kwh", PRIX_KWH)),
        "reste_w": int(db.get_setting("conso_reste_w", RESTE_W)),
    }


def regler(cout=None, prix_kwh=None, reste_w=None) -> dict:
    """Enregistre les réglages donnés. ValueError si une valeur est refusée (rien n'est alors enregistré)."""
    if prix_kwh is not None:
        try:
            prix_kwh = round(float(str(prix_kwh).replace(",", ".")), 4)
        except ValueError:
            raise ValueError("prix du kWh : un nombre, par exemple 0,20")
        if not 0 < prix_kwh <= 5:
            raise ValueError("prix du kWh : entre 0 et 5 €")
    if reste_w is not None:
        try:
            reste_w = int(reste_w)
        except (TypeError, ValueError):
            raise ValueError("reste du PC : un nombre de watts")
        if not 0 <= reste_w <= 500:
            raise ValueError("reste du PC : entre 0 et 500 W")
    if cout is not None:
        db.set_setting("conso_cout", bool(cout))
    if prix_kwh is not None:
        db.set_setting("conso_prix_kwh", prix_kwh)
    if reste_w is not None:
        db.set_setting("conso_reste_w", reste_w)
    return reglages()


# --------------------------------------------------------------------------- #
#  Enregistrement (appelé par statistiques.Tracker.tick, dans sa transaction)
# --------------------------------------------------------------------------- #
def noter(c, jour: str, heure: int, duree_s: float, cpu_w, gpu_w, appli: tuple[str, str]) -> None:
    cpu, gpu = _watts(cpu_w), _watts(gpu_w)
    cpu_wh, gpu_wh = (cpu or 0) * duree_s / 3600, (gpu or 0) * duree_s / 3600
    c.execute(
        """INSERT INTO conso_heure(jour, heure, duree_s, cpu_wh, cpu_s, gpu_wh, gpu_s) VALUES(?,?,?,?,?,?,?)
           ON CONFLICT(jour, heure) DO UPDATE SET duree_s = duree_s + excluded.duree_s,
             cpu_wh = cpu_wh + excluded.cpu_wh, cpu_s = cpu_s + excluded.cpu_s,
             gpu_wh = gpu_wh + excluded.gpu_wh, gpu_s = gpu_s + excluded.gpu_s""",
        (jour, heure, duree_s, cpu_wh, duree_s if cpu is not None else 0, gpu_wh, duree_s if gpu is not None else 0),
    )
    c.execute(
        """INSERT INTO conso_appli(jour, heure, nom, categorie, secondes, wh) VALUES(?,?,?,?,?,?)
           ON CONFLICT(jour, heure, nom, categorie) DO UPDATE SET secondes = secondes + excluded.secondes, wh = wh + excluded.wh""",
        (jour, heure, *appli, duree_s, cpu_wh + gpu_wh),
    )


# --------------------------------------------------------------------------- #
#  Lecture pour la page
# --------------------------------------------------------------------------- #
def _point(rows: list, reste_w: int) -> dict:
    d = sum(r["duree_s"] for r in rows)
    cpu, gpu = sum(r["cpu_wh"] for r in rows), sum(r["gpu_wh"] for r in rows)
    reste = d / 3600 * reste_w
    return {"duree_s": d, "cpu_wh": cpu, "gpu_wh": gpu, "reste_wh": reste, "total_wh": cpu + gpu + reste}


def _bilan(rows: list, applis: list, r: dict) -> dict:
    """Total, applis et capteurs manquants pour ces lignes. « cout » : absent si l'option est désactivée."""
    p = _point(rows, r["reste_w"])
    d = p["duree_s"]
    somme: dict[tuple[str, str], list[float]] = {}
    for a in applis:
        s = somme.setdefault((a["nom"], a["categorie"]), [0.0, 0.0])
        s[0] += a["secondes"]
        s[1] += a["wh"] + a["secondes"] / 3600 * r["reste_w"]
    liste = [{"nom": n, "categorie": cat, "secondes": s, "wh": wh} for (n, cat), (s, wh) in somme.items()]
    p["applis"] = sorted(liste, key=lambda a: -a["wh"])
    # part du temps où un capteur n'a rien donné (0 à 1) : le total est alors trop bas, la page le dit
    p["cpu_manque"] = 1 - sum(x["cpu_s"] for x in rows) / d if d else 0
    p["gpu_manque"] = 1 - sum(x["gpu_s"] for x in rows) / d if d else 0
    p["reste_w"] = r["reste_w"]
    if r["cout"]:
        p["prix_kwh"] = r["prix_kwh"]
    return p


def fenetre(periode: str, now: dt.datetime | None = None) -> tuple[str, list, str, tuple]:
    """Période demandée : son nom, ses cases (jour, heure ou None), la condition SQL et ses bornes."""
    now = now or dt.datetime.now()
    periode = periode if periode in PERIODES else "24h"
    if periode == "24h":
        h0 = now.replace(minute=0, second=0, microsecond=0)
        cases = [((h0 - dt.timedelta(hours=i)).date().isoformat(), (h0 - dt.timedelta(hours=i)).hour) for i in range(23, -1, -1)]
    else:
        cases = [((now.date() - dt.timedelta(days=i)).isoformat(), None) for i in range(PERIODES[periode] - 1, -1, -1)]
    debut = (cases[0][0], cases[0][1] or 0)
    fin = (cases[-1][0], 23 if cases[-1][1] is None else cases[-1][1])
    return periode, cases, "WHERE (jour, heure) >= (?, ?) AND (jour, heure) <= (?, ?)", (*debut, *fin)


def report(periode: str, now: dt.datetime | None = None) -> dict:
    """24 dernières heures (un point par heure), 7 ou 30 derniers jours (un point par jour)."""
    r, c = reglages(), db.conn()
    periode, cases, ou, bornes = fenetre(periode, now)
    rows = c.execute(f"SELECT * FROM conso_heure {ou}", bornes).fetchall()
    applis = c.execute(f"SELECT * FROM conso_appli {ou}", bornes).fetchall()
    points = []
    for jour, heure in cases:
        ici = [x for x in rows if x["jour"] == jour and heure in (None, x["heure"])]
        points.append({"jour": jour, "heure": heure, **_point(ici, r["reste_w"])})
    premier = c.execute("SELECT MIN(jour) j FROM conso_heure").fetchone()["j"]
    return {"periode": periode, "depuis": premier, "points": points, **_bilan(rows, applis, r)}


def jour(day: str) -> dict:
    """Bilan d'un seul jour (encart « Détail du jour »)."""
    c = db.conn()
    return _bilan(
        c.execute("SELECT * FROM conso_heure WHERE jour = ?", (day,)).fetchall(),
        c.execute("SELECT * FROM conso_appli WHERE jour = ?", (day,)).fetchall(),
        reglages(),
    )
