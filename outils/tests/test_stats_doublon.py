"""Test : un jeu n'est jamais compté deux fois dans les statistiques (ex. Valorant : le mode jeu voit
« VALORANT.exe », jeux.json compte « valorant-win64-shipping.exe »). Faux processus, aucune donnée touchée.
Usage : python outils/tests/test_stats_doublon.py"""

import sys
from pathlib import Path

BASE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BASE))
import statistiques as S

passed = failed = 0


def ok(c, m):
    global passed, failed
    print(("OK   " if c else "ÉCHEC ") + m)
    passed += bool(c)
    failed += not c


class P:
    def __init__(self, n, exe="", cmd=None):
        self.info = {"name": n}
        self.pid = id(self)
        self._exe, self._cmd = exe, cmd or []

    def create_time(self):
        return 1.0

    def exe(self):
        return self._exe

    def cmdline(self):
        return self._cmd

    def cwd(self):
        return ""


def mesure(procs, jeu_mode_jeu, premier_plan=None):
    S.psutil.process_iter = lambda attrs=None: [n if isinstance(n, P) else P(n) for n in procs]
    S.foreground_process = lambda: premier_plan
    S.idle_seconds = lambda: 0.0
    t = S.Tracker(game_state=lambda: {"game": jeu_mode_jeu} if jeu_mode_jeu else {}, media_state=dict)
    t.mapping = lambda: {
        "valorant-win64-shipping.exe": {"nom": "Valorant", "categorie": "jeu", "ouverte": False},
        "javaw.exe": {"nom": "Minecraft (Java)", "categorie": "jeu", "ouverte": False},
    }
    s = t.sample()
    mesure.premier_plan_jeu = s["premier_plan_jeu"]
    return sorted(a["nom"] for a in s["applis"] if a["categorie"] == "jeu")


r = mesure(["VALORANT.exe", "VALORANT-Win64-Shipping.exe", "explorer.exe"], "VALORANT.exe")
ok(r == ["Valorant"], f"Valorant compté une seule fois ({r})")
r = mesure(["RedM_b1491_GTAProcess.exe"], "RedM_b1491_GTAProcess.exe")
ok(r == ["RedM_b1491_GTAProcess"], f"jeu absent de jeux.json : compté par le mode jeu ({r})")
r = mesure(["VALORANT-Win64-Shipping.exe"], None)
ok(r == ["Valorant"], f"jeu de jeux.json sans mode jeu : compté ({r})")
r = mesure(["explorer.exe"], None)
ok(r == [], f"aucun jeu : rien ({r})")
# Java fait tourner Minecraft ET Wakfu : le nom « javaw.exe » ne suffit pas (Wakfu était compté comme Minecraft)
wakfu = P("javaw.exe", r"C:\Users\a\AppData\Local\Ankama\Wakfu\jre\bin\javaw.exe", ["javaw.exe", "-jar", "lib\\wakfu-client.jar"])
r = mesure([wakfu, "explorer.exe"], "javaw.exe", premier_plan="javaw.exe")
ok(r == ["Wakfu"], f"Wakfu (Java) compté comme Wakfu, pas Minecraft ({r})")
ok(mesure.premier_plan_jeu, "Wakfu au premier plan : compté comme jeu")
mc = P(
    "javaw.exe",
    r"C:\Program Files\Java\bin\javaw.exe",
    ["javaw.exe", "-Djava.library.path=C:\\Users\\a\\AppData\\Roaming\\.minecraft\\natives", "net.minecraft.client.main.Main"],
)
r = mesure([mc], None)
ok(r == ["Minecraft (Java)"], f"Minecraft Java toujours reconnu ({r})")
r = mesure([mc, wakfu], None)
ok(r == ["Minecraft (Java)", "Wakfu"], f"Minecraft et Wakfu en même temps : les deux ({r})")
autre = P("javaw.exe", r"C:\Program Files\Java\bin\javaw.exe", ["javaw.exe", "-jar", "C:\\outils\\jdownloader.jar"])
r = mesure([autre], None, premier_plan="javaw.exe")
ok(r == [] and not mesure.premier_plan_jeu, f"autre appli Java : ni Minecraft, ni jeu ({r})")
r = mesure([autre], "javaw.exe")
ok(r == [], f"Java vu par le mode jeu sans jeu reconnu : pas compté sous « javaw » ({r})")
print(f"\n{passed} réussis, {failed} échec(s)")
sys.exit(1 if failed else 0)
