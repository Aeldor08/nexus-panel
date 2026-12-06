"""Tests du bot Discord (bot.py) sans Discord : contenu de /stats, /disques, /gpu et /command, alertes automatiques
(anti-spam, rappel, retour à la normale avec marge), démarrage selon la configuration (jeton absent, ID invalides,
désactivé), envoi des rappels, et commandes réservées au propriétaire dans son salon (fausses interactions).
Aucune connexion à Discord, aucun jeton réel.
Usage : python outils/tests/test_bot.py"""

import asyncio
import io
import sys
from contextlib import redirect_stdout
from pathlib import Path
from types import SimpleNamespace as NS

BASE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BASE))
import bot

passed = failed = 0


def ok(c, m):
    global passed, failed
    print(("OK   " if c else "ÉCHEC ") + m)
    passed += bool(c)
    failed += not c


Go = 1024**3


def instantane(cpu_temp=55.0, gpu_temp=60.0, ram=40.0, disque=50.0, gpus=True):
    return {
        "cpu": {"percent": 23.4, "temperature": cpu_temp, "power_w": 65.0},
        "ram": {"percent": ram, "used": 12.8 * Go, "total": 32 * Go},
        "gpu": {
            "devices": [
                {
                    "index": 0,
                    "name": "Radeon RX 7800 XT",
                    "vendor": "AMD",
                    "load_percent": 87.0,
                    "temperature": gpu_temp,
                    "vram_used": 10 * Go,
                    "vram_total": 16 * Go,
                    "vram_percent": 62.5,
                    "power_w": 250.4,
                    "power_limit_w": 263,
                    "clock_core_mhz": 2430,
                    "clock_mem_mhz": 2425,
                    "fan_percent": 0,
                }
            ]
            if gpus
            else [],
            "source_label": "LibreHardwareMonitor" if gpus else None,
            "hint": None,
            "error": None if gpus else "aucune carte graphique détectée",
        },
        "disks": [
            {"mountpoint": "C:\\", "fstype": "NTFS", "percent": disque, "used": 500 * Go, "free": 500 * Go, "total": 1000 * Go},
            {"mountpoint": "D:\\", "fstype": "exFAT", "percent": 10.0, "used": 100 * Go, "free": 900 * Go, "total": 1000 * Go},
        ],
    }


# ---- Petites fonctions de mise en forme ------------------------------------------------------------
ok(bot._gb(1.5 * Go) == "1.5 Go" and bot._gb(None) == "–", "_gb : octets -> Go, inconnu -> tiret")
ok(bot._bar(50) == "▰" * 6 + "▱" * 6, "_bar : moitié remplie")
ok(bot._bar(-20) == "▱" * 12 and bot._bar(250) == "▰" * 12, "_bar : bornée entre 0 et 100 %")
ok(bot._p(None) == "–" and bot._p(42.6) == "43 %", "_p : pourcentage arrondi")
ok(bot._t(None) == "indisponible" and bot._t(71.4) == "71 °C", "_t : température, ou « indisponible »")

# ---- /stats, /disques, /gpu ----------------------------------------------------------------------------
f = dict(bot.stats_fields(instantane()))
ok(f["🧠 CPU"] == "**23 %** · 55 °C · 65 W", f"/stats : CPU ({f['🧠 CPU']})")
ok(f["💾 RAM"] == "**40 %** · 12.8 Go / 32.0 Go", f"/stats : RAM ({f['💾 RAM']})")
ok(f["🎮 GPU"].startswith("**87 %** · 60 °C · VRAM 10.0 Go / 16.0 Go"), f"/stats : GPU ({f['🎮 GPU']})")
ok(f["🗄️ Disques"].count("\n") == 1 and "`C:\\` 50 %" in f["🗄️ Disques"], "/stats : une ligne par disque")
s = instantane(cpu_temp=None, gpus=False)
s["cpu"]["power_w"] = None
s["disks"] = []
f = dict(bot.stats_fields(s))
ok(f["🧠 CPU"] == "**23 %** · indisponible", "/stats sans LHM : température « indisponible », pas de conso")
ok(f["🎮 GPU"] == "indisponible" and f["🗄️ Disques"] == "–", "/stats sans GPU ni disque : pas de plantage")

d = bot.disks_fields(instantane())
ok(len(d) == 2 and d[0][0] == "`C:\\` (NTFS)", "/disques : un champ par disque, avec le système de fichiers")
ok("**50 %**" in d[0][1] and "**500.0 Go libres**" in d[0][1], "/disques : pourcentage et espace libre")

g = bot.gpu_fields(instantane())
ok(len(g) == 1 and g[0][0] == "Radeon RX 7800 XT", "/gpu : une carte")
texte = g[0][1]
for morceau, quoi in (
    ("Charge **87 %**", "charge"),
    ("(62 %)", "VRAM en %"),
    ("Consommation 250 W / 263 W", "consommation et limite"),
    ("Fréquence 2430 MHz · mémoire 2425 MHz", "fréquences"),
    ("Ventilateur à l'arrêt (0 dB)", "ventilateur à l'arrêt"),
    ("*AMD · lu par LibreHardwareMonitor*", "source de la mesure"),
):
    ok(morceau in texte, f"/gpu : {quoi}")
s = instantane()
s["gpu"]["devices"][0].update(power_w=None, clock_core_mhz=None, fan_percent=55, vram_percent=None)
s["gpu"]["hint"] = "installe LibreHardwareMonitor"
texte = bot.gpu_fields(s)[0][1]
ok("Consommation" not in texte and "Fréquence" not in texte and "%)" not in texte.split("\n")[1], "/gpu : lignes inconnues omises")
ok("Ventilateur 55 %" in texte and "*installe LibreHardwareMonitor*" in texte, "/gpu : ventilateur en % et conseil affiché")
g = bot.gpu_fields(instantane(gpus=False))
ok(g == [("GPU", "indisponible — aucune carte graphique détectée")], "/gpu sans carte : raison affichée")

# ---- /command ------------------------------------------------------------------------------------------
seuils = {"cpu_temp": 85, "gpu_temp": 83, "ram_percent": 90, "disk_percent": 95, "cooldown_minutes": 20}
h = dict(bot.help_fields([("gpu", "Carte graphique"), ("stats", "Résumé")], ["Mode jeu", "Discord"], seuils))
ok(h["📜 Commandes"] == "**/gpu** — Carte graphique\n**/stats** — Résumé", "/command : liste des commandes")
ok(h["🎛️ Boutons utilisables avec /deck"] == "`Mode jeu`, `Discord`", "/command : boutons du deck autorisés")
ok("CPU ≥ 85 °C" in h["🚨 Alertes automatiques"] and "toutes les 20 min" in h["🚨 Alertes automatiques"], "/command : seuils et rappel")
h = dict(bot.help_fields([], [], {}))
ok(h["📜 Commandes"] == "–" and "aucun" in h["🎛️ Boutons utilisables avec /deck"], "/command : rien de configuré, texte d'aide")
ok("toutes les 30 min" in h["🚨 Alertes automatiques"], "/command : rappel par défaut 30 min")

# ---- Alertes automatiques -------------------------------------------------------------------------------
th = {"cpu_temp": 85, "gpu_temp": 83, "ram_percent": 90, "disk_percent": 95, "cooldown_minutes": 30}
tr = bot.AlertTracker()
ok(tr.evaluate(instantane(), th, now=0) == [], "tout va bien : aucune alerte")
ev = tr.evaluate(instantane(cpu_temp=88), th, now=10)
ok([(e["type"], e["key"]) for e in ev] == [("alert", "cpu_temp")], "CPU à 88 °C : alerte")
ok(tr.evaluate(instantane(cpu_temp=90), th, now=10 + 29 * 60) == [], "toujours chaud 29 min après : pas de spam")
ev = tr.evaluate(instantane(cpu_temp=90), th, now=10 + 30 * 60)
ok([e["type"] for e in ev] == ["reminder"], "toujours chaud 30 min après : rappel")
ok(tr.evaluate(instantane(cpu_temp=83), th, now=2000) == [], "redescendu à 83 °C (dans la marge de 3 °C) : pas encore « normal »")
ev = tr.evaluate(instantane(cpu_temp=82), th, now=2010)
ok([e["type"] for e in ev] == ["recovered"], "redescendu à 82 °C : retour à la normale")
ok(tr.evaluate(instantane(cpu_temp=70), th, now=2020) == [], "retour à la normale annoncé une seule fois")
ev = tr.evaluate(instantane(cpu_temp=86), th, now=2030)
ok([e["type"] for e in ev] == ["alert"], "nouvelle surchauffe juste après : nouvelle alerte immédiate")

tr = bot.AlertTracker()
ev = tr.evaluate(instantane(gpu_temp=85, ram=92, disque=96), th, now=0)
ok(sorted(e["key"] for e in ev) == ["disk_C:\\", "gpu_temp_0", "ram"], f"GPU, RAM et disque : une alerte chacun ({[e['key'] for e in ev]})")
ok(next(e for e in ev if e["key"] == "gpu_temp_0")["label"] == "Température GPU (Radeon RX 7800 XT)", "alerte GPU : nom de la carte")
ok(tr.evaluate(instantane(gpu_temp=85, ram=88.5, disque=96), th, now=60) == [], "RAM à 88,5 % (marge de 2 %) : pas encore normale")
ev = tr.evaluate(instantane(gpu_temp=85, ram=88, disque=96), th, now=120)
ok([(e["type"], e["key"]) for e in ev] == [("recovered", "ram")], "RAM à 88 % : retour à la normale")
ok(bot.AlertTracker().evaluate(instantane(cpu_temp=None), th, now=0) == [], "température inconnue : jamais d'alerte")
ok(bot.AlertTracker().evaluate(instantane(cpu_temp=99), {**th, "cpu_temp": None}, now=0) == [], "seuil non défini : pas d'alerte")
tr = bot.AlertTracker()
tr.evaluate(instantane(cpu_temp=90), {**th, "cooldown_minutes": 0}, now=0)
ok(tr.evaluate(instantane(cpu_temp=90), {**th, "cooldown_minutes": 0}, now=30) == [], "délai de rappel à 0 : au moins 1 min (anti-spam)")

titre, desc, couleur = bot.alert_text({"type": "alert", "label": "Température CPU", "value": 88.4, "limit": 85, "unit": "°C"})
ok(titre == "⚠️ Température CPU" and desc == "**88 °C** — seuil 85 °C." and couleur == bot.COLOR_HOT, "texte d'alerte")
titre, _, _ = bot.alert_text({"type": "reminder", "label": "RAM utilisée", "value": 93, "limit": 90, "unit": "%"})
ok(titre.startswith("⏰ Toujours en alerte"), "texte de rappel")
titre, desc, couleur = bot.alert_text({"type": "recovered", "label": "RAM utilisée", "value": 80, "limit": 90, "unit": "%"})
ok("retour à la normale" in titre and "Maintenant **80 %**" in desc and couleur == bot.COLOR_OK, "texte de retour à la normale")

# ---- Démarrage selon la configuration --------------------------------------------------------------------
conf = {"discord": {}, "alerts": th}
bot.config.get = lambda section: conf[section]
lances = []
vrai_threading = bot.threading
# faux fil (seulement dans bot.py) : on note la connexion au lieu de la lancer
bot.threading = NS(Thread=lambda target=None, args=(), **k: NS(start=lambda: lances.append(args)), Event=vrai_threading.Event)


def demarrer(discord_cfg, sans_bot=False):
    conf["discord"] = discord_cfg
    if sans_bot:
        bot.os.environ["NEXUS_NO_BOT"] = "1"
    else:
        bot.os.environ.pop("NEXUS_NO_BOT", None)
    b = bot.DiscordBot(sensors=None)
    with redirect_stdout(io.StringIO()):
        b.start()
    return b.status["state"]


VALIDE = {"token": "faux.jeton.de.test", "user_id": "4242", "alert_channel_id": 5151}
ok(demarrer(VALIDE, sans_bot=True) == "disabled", "NEXUS_NO_BOT (tests, CI) : bot désactivé")
ok(demarrer({**VALIDE, "enabled": False}) == "disabled", "désactivé dans config.json")
ok(demarrer({**VALIDE, "token": ""}) == "no_token", "jeton absent : avertissement, NEXUS démarre quand même")
ok(demarrer({**VALIDE, "token": "COLLE_ICI_TON_JETON"}) == "no_token", "jeton d'exemple non remplacé : traité comme absent")
ok(demarrer({**VALIDE, "user_id": "pas un nombre"}) == "bad_config", "ID utilisateur invalide : configuration refusée")
ok(demarrer({**VALIDE, "alert_channel_id": None}) == "bad_config", "salon d'alertes manquant : configuration refusée")
ok(not lances, "aucune connexion lancée tant que la configuration est incomplète")
disponible = bot.AVAILABLE
bot.AVAILABLE, bot.IMPORT_ERROR = False, "module discord introuvable"
ok(demarrer(VALIDE) == "missing_lib", "discord.py absent : avertissement clair")
bot.AVAILABLE = disponible
if disponible:
    ok(demarrer(VALIDE) == "stopped" and lances == [("faux.jeton.de.test",)], "configuration complète : connexion lancée en arrière-plan avec le jeton")

bot.threading = vrai_threading

# ---- Rappels de l'agenda (notify) -----------------------------------------------------------------------
b = bot.DiscordBot(sensors=None)
for etat in ("stopped", "disabled", "missing_lib", "no_token", "bad_config", "bad_token"):
    b.status["state"] = etat
    if b.notify("Rappel", "texte") is not None:
        ok(False, f"rappel avec un bot « {etat} » : None (pas de bot)")
        break
else:
    ok(True, "rappel sans bot configuré : None (rien à réessayer)")
b.status["state"] = "connecting"
ok(b.notify("Rappel", "texte") is False, "rappel pendant la connexion : False (à réessayer)")
b.status["state"] = "online"
ok(b.notify("Rappel", "texte") is False, "rappel en ligne mais salon pas encore prêt : False")

# ---- Commandes réservées au propriétaire, dans son salon (vraies commandes, fausses interactions) ---------
if disponible and bot._charger_discord():
    PROPRIO, SALON = 4242, 5151
    conf["discord"] = {**VALIDE, "alert_channel_id": str(SALON)}
    lances_deck = []

    class Deck:
        def discord_buttons(self):
            return [{"id": "b1", "label": "Mode jeu"}, {"id": "b2", "label": "Musique"}]

        def find_for_discord(self, nom):
            return next((b for b in self.discord_buttons() if b["label"].lower() == nom.lower()), None)

        def run(self, bid, source=""):
            lances_deck.append((bid, source))
            return True, "lancé"

    capteurs = NS(core=lambda: instantane(cpu_temp=61))
    b = bot.DiscordBot(capteurs, deck=Deck())

    async def scenario():
        client = b._build_client()
        cmds = {c.name: c for c in client._connection._command_tree.get_commands()}  # arbre des commandes du client
        envois = []

        def inter(user_id=PROPRIO, salon=SALON):
            async def send_message(content=None, **k):
                envois.append(NS(content=content, **k))

            return NS(user=NS(id=user_id), channel_id=salon, response=NS(send_message=send_message))

        await cmds["stats"].callback(inter(user_id=111))
        refus_intrus = envois[-1]
        await cmds["gpu"].callback(inter(salon=222))
        refus_salon = envois[-1]
        await cmds["deck"].callback(inter(user_id=111), bouton="Mode jeu")
        n_deck_intrus = len(lances_deck)
        await cmds["stats"].callback(inter())
        stats_ok = envois[-1]
        await cmds["deck"].callback(inter(), bouton="mode JEU")
        deck_ok = envois[-1]
        await cmds["deck"].callback(inter(), bouton="Éteindre le PC")
        deck_inconnu = envois[-1]
        await client.close()
        return cmds, refus_intrus, refus_salon, n_deck_intrus, stats_ok, deck_ok, deck_inconnu

    cmds, refus_intrus, refus_salon, n_deck_intrus, stats_ok, deck_ok, deck_inconnu = asyncio.run(scenario())
    ok(set(cmds) == {"stats", "disques", "gpu", "deck", "command"}, f"commandes enregistrées ({sorted(cmds)})")
    ok("réservée au propriétaire" in (refus_intrus.content or "") and refus_intrus.ephemeral, "autre utilisateur : refusé, en message privé")
    ok("réservée au propriétaire" in (refus_salon.content or ""), "propriétaire dans un autre salon : refusé")
    ok(n_deck_intrus == 0, "autre utilisateur : aucun bouton du deck déclenché")
    champs = {f.name: f.value for f in stats_ok.embed.fields}
    ok(stats_ok.embed.title == "📊 État du PC" and "61 °C" in champs["🧠 CPU"], "propriétaire dans son salon : /stats répond avec les mesures")
    ok(
        lances_deck == [("b1", "discord")] and "**Mode jeu** — lancé" in deck_ok.content,
        "/deck : bouton autorisé déclenché (nom sans tenir compte des majuscules)",
    )
    ok("Aucun bouton autorisé" in deck_inconnu.content and deck_inconnu.ephemeral, "/deck : bouton non autorisé pour Discord refusé")
else:
    print("IGNORÉ commandes Discord : discord.py absent")

print(f"{passed} tests réussis, {failed} échec(s)")
sys.exit(1 if failed else 0)
