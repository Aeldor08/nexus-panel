"""Minuteur Pomodoro / mode focus (état sur le serveur : le même sur le PC et le téléphone).

Cycle : travail (25 min par défaut) → pause courte (5 min), et toutes les N séances une pause longue (15 min).
Pendant une phase de TRAVAIL, le temps compte dans la catégorie « travail » des statistiques personnelles
(statistiques.py). La page applique un profil sobre pendant la session si l'option est cochée (js/focus.js).
État gardé dans data/focus.json : un redémarrage du panel ne perd pas la séance en cours.
Session oubliée : arrêtée toute seule si le PC a été éteint ou en veille plus de 30 min, ou si personne n'a touché au
clavier ni à la souris pendant 2 h (plus si les séances sont longues). Le temps sans personne n'est pas compté.
"""

from __future__ import annotations

import json
import threading
import time

import store

FICHIER = store.DATA_DIR / "focus.json"
DEFAUT = {"travail_min": 25, "pause_min": 5, "longue_min": 15, "cycles": 4, "profil_sobre": True}
TROU_S = 30 * 60  # NEXUS n'a pas tourné pendant ce temps (PC éteint, en veille) : session arrêtée
OUBLI_S = 2 * 3600  # personne au clavier pendant ce temps (au moins une séance, une pause et 30 min) : session arrêtée
PRESENT_S = 120  # clavier ou souris depuis moins de 2 min : quelqu'un est là
VEILLEUR_S = 30  # s entre deux vérifications
LIMITES = {"travail_min": (5, 180), "pause_min": (1, 60), "longue_min": (1, 90), "cycles": (1, 12)}


class Focus:
    def __init__(self, journal=None, inactif=None) -> None:
        self.journal = journal or (lambda *a, **k: None)  # activite.noter
        self.inactif = inactif or (lambda: 0.0)  # secondes sans clavier ni souris (statistiques.idle_seconds)
        self.arret = None  # dernier arrêt automatique : {"raison", "seances", "travail_s"} (message de la page)
        self._lock = threading.Lock()
        try:
            self.e = json.loads(FICHIER.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            self.e = {}
        self.e = {"reglages": {**DEFAUT, **(self.e.get("reglages") or {})}, "session": self.e.get("session")}

    def _sauver(self) -> None:
        try:
            FICHIER.parent.mkdir(parents=True, exist_ok=True)
            tmp = FICHIER.with_suffix(".tmp")
            tmp.write_text(json.dumps(self.e, ensure_ascii=False), encoding="utf-8")
            tmp.replace(FICHIER)
        except OSError:
            pass

    # -- phases ----------------------------------------------------------------
    def _duree(self, phase: str) -> float:
        r = self.e["reglages"]
        return 60 * float(r["travail_min"] if phase == "travail" else r["longue_min"] if phase == "longue" else r["pause_min"])

    def _travail(self, s: dict, now: float) -> float:
        """Temps de travail de la session à l'heure now (séance en cours comprise)."""
        cours = self._duree("travail") - max(0.0, s["fin"] - now) if s["phase"] == "travail" else 0.0
        return s["travail_s"] + max(0.0, cours)

    def _arret_auto(self, raison: str, seances: int, travail_s: float) -> None:
        self.e["session"] = None
        self.arret = {"raison": raison, "seances": seances, "travail_s": round(travail_s)}
        self._sauver()
        self.journal("focus", "session arrêtée toute seule", "ok", f"{raison} ; {seances} séance(s), {round(travail_s / 60)} min de travail")

    def _avancer(self, now: float) -> None:
        s = self.e["session"]
        if not s or s.get("suspendu"):
            return
        vu = float(s.get("vu") or min(now, s["fin"]))
        if now - vu > TROU_S:
            self._arret_auto("PC éteint ou en veille", s["seances"], self._travail(s, vu))
            return
        s["vu"] = now
        change = False
        while now >= s["fin"]:
            debut = s["fin"]
            if s["phase"] == "travail":
                s["travail_s"] += self._duree("travail")
                s["seances"] += 1
                s["phase"] = "longue" if s["seances"] % int(self.e["reglages"]["cycles"]) == 0 else "pause"
            else:
                s["phase"] = "travail"
            s["fin"] = debut + self._duree(s["phase"])
            s["changement"] = debut  # la page joue un son / affiche un message
            change = True
        if change:
            self._sauver()

    def veiller(self) -> None:
        """Appelée régulièrement, même sans page ouverte : fait avancer la session et arrête celle qu'on a oubliée."""
        now = time.time()
        with self._lock:
            self._avancer(now)
            s = self.e["session"]
            if not s or s.get("suspendu"):
                return
            try:
                inactif = float(self.inactif())
            except Exception:
                inactif = 0.0
            # un bouton de la session utilisé depuis le téléphone compte aussi comme une présence
            inactif = min(inactif, now - float(s.get("action") or now))
            if inactif < PRESENT_S or not s.get("present"):
                s["present"] = {"seances": s["seances"], "travail_s": self._travail(s, now)}
            limite = max(OUBLI_S, self._duree("travail") + self._duree("longue") + 1800)
            if inactif >= limite:
                self._arret_auto("personne devant le PC", s["present"]["seances"], s["present"]["travail_s"])
                return
            self._sauver()  # garde l'heure : après un arrêt du PC, on sait jusqu'où compter

    def demarrer_veilleur(self) -> None:
        def boucle() -> None:
            while True:
                try:
                    self.veiller()
                except Exception as exc:
                    print(f"[Focus] erreur : {exc}")
                time.sleep(VEILLEUR_S)

        threading.Thread(target=boucle, daemon=True, name="focus").start()

    def etat(self) -> dict:
        now = time.time()
        with self._lock:
            self._avancer(now)
            s = self.e["session"]
            out = {"reglages": dict(self.e["reglages"]), "actif": bool(s), "maintenant": now, "arret": None if s else self.arret}
            if s:
                reste = s["reste"] if s.get("suspendu") else max(0.0, s["fin"] - now)
                cours = 0.0 if s["phase"] != "travail" else self._duree("travail") - reste
                out.update(
                    phase=s["phase"],
                    suspendu=bool(s.get("suspendu")),
                    reste_s=round(reste, 1),
                    duree_s=self._duree(s["phase"]),
                    seances=s["seances"],
                    debut=s["debut"],
                    changement=s.get("changement"),
                    travail_s=round(s["travail_s"] + cours),
                )
            return out

    def en_travail(self) -> bool:
        """Phase de travail en cours (non suspendue) : utilisé par les statistiques."""
        e = self.etat()
        return e["actif"] and e.get("phase") == "travail" and not e.get("suspendu")

    # -- actions ---------------------------------------------------------------
    def demarrer(self, reglages: dict | None = None) -> dict:
        if reglages:
            self.regler(reglages)
        now = time.time()
        with self._lock:
            self.arret = None
            self.e["session"] = {
                "phase": "travail",
                "debut": now,
                "fin": now + self._duree("travail"),
                "seances": 0,
                "travail_s": 0.0,
                "suspendu": False,
                "reste": None,
                "changement": None,
                "vu": now,
                "action": now,
            }
            self._sauver()
        r = self.e["reglages"]
        self.journal("focus", "session démarrée", "ok", f"{r['travail_min']} min / {r['pause_min']} min")
        return self.etat()

    def suspendre(self) -> dict:
        with self._lock:
            self._avancer(time.time())
            s = self.e["session"]
            if s and not s.get("suspendu"):
                s["suspendu"], s["reste"], s["action"] = True, max(0.0, s["fin"] - time.time()), time.time()
                self._sauver()
        return self.etat()

    def reprendre(self) -> dict:
        with self._lock:
            s = self.e["session"]
            if s and s.get("suspendu"):
                now = time.time()
                s["fin"], s["suspendu"], s["reste"] = now + float(s["reste"] or 0), False, None
                s["vu"] = s["action"] = now
                self._sauver()
        return self.etat()

    def passer(self) -> dict:
        """Passe directement à la phase suivante (fin de la séance ou de la pause)."""
        with self._lock:
            now = time.time()
            self._avancer(now)
            s = self.e["session"]
            if s:
                reste = float(s["reste"] or 0) if s.get("suspendu") else max(0.0, s["fin"] - now)
                s["suspendu"], s["reste"] = False, None
                if s["phase"] == "travail":  # séance écourtée : seul le temps fait compte
                    s["travail_s"] -= min(reste, self._duree("travail"))
                s["fin"] = s["vu"] = s["action"] = now
        return self.etat()

    def arreter(self) -> dict:
        e = self.etat()
        with self._lock:
            self.arret = None
            self.e["session"] = None
            self._sauver()
        if e["actif"]:
            self.journal("focus", "session terminée", "ok", f"{e['seances']} séance(s), {round(e['travail_s'] / 60)} min de travail")
        return self.etat()

    def regler(self, changes: dict) -> dict:
        with self._lock:
            r = self.e["reglages"]
            for k, (lo, hi) in LIMITES.items():
                if k in changes:
                    try:
                        r[k] = max(lo, min(hi, int(float(changes[k]))))
                    except (TypeError, ValueError):
                        pass
            if "profil_sobre" in changes:
                r["profil_sobre"] = bool(changes["profil_sobre"])
            self._sauver()
        return self.etat()
