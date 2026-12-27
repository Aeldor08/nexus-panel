"""Test : fête du Nouvel An (js/nouvel-an.js, js/nouvel-an-fete.js) avec une horloge truquée : compte à rebours, ouverture
après minuit, partie en cours, personne devant l'écran, banderole.
Prérequis : serveur de TEST (jamais le NEXUS en service) et Edge sans fenêtre avec --remote-debugging-port=9333 (voir cdp.py).
Usage : python outils/tests/test_nouvel_an.py [http://127.0.0.1:8001] [dossier des captures] [parties, ex. dates,minuit]
Plusieurs parties en même temps : un Edge par partie (profil et port différents, variable NEXUS_CDP_PORT)."""

import json
import os
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from cdp import Page

B = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8001"
CAPTURES = Path(sys.argv[2]) if len(sys.argv) > 2 else None
pg = Page(int(os.environ.get("NEXUS_CDP_PORT", "9333")))
pg.call("Page.enable")
ok = ko = 0
script = None


def check(c, m):
    global ok, ko
    print(("OK  " if c else "ÉCHEC ") + m, flush=True)
    ok += bool(c)
    ko += not c


def ouvre(date, vierge=False, garde=False, profil=""):
    """Recharge NEXUS à la date donnée (heure locale), l'horloge continue d'avancer ; passe la page de garde sauf « garde »."""
    global script
    if script:
        pg.call("Page.removeScriptToEvaluateOnNewDocument", {"identifier": script})
    js = f"""(() => {{ const D0 = Date; let dec = new D0({json.dumps(date)}).getTime() - D0.now();
      window.Date = class extends D0 {{ constructor(...a) {{ if (a.length) super(...a); else super(D0.now() + dec); }} static now() {{ return D0.now() + dec; }} }};
      window.__regler = d => {{ dec = new D0(d).getTime() - D0.now(); document.dispatchEvent(new Event('visibilitychange')); }};
      if ({json.dumps(vierge)}) localStorage.removeItem('nexus-nouvel-an');
      localStorage['nexus-theme'] = 'terminal'; localStorage['nexus-profil-terminal'] = {json.dumps(profil)}; }})()"""
    script = pg.call("Page.addScriptToEvaluateOnNewDocument", {"source": js})["identifier"]
    pg.go(f"{B}/?intro&t={time.time()}", 1.5)
    if not garde:
        passe()


def passe():
    pg.ev("""(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), S = document.getElementById('splash');
      for (let i = 0; i < 80 && !['ready', 'gone'].includes(S.dataset.state); i++) { S.click(); await w(200); }
      if (S.dataset.state !== 'gone') S.querySelector('.sp-enter').click();
      for (let i = 0; i < 80 && S.dataset.state !== 'gone'; i++) await w(150);
      await w(900); })()""")


def etat():
    return pg.ev("""(() => { const f = document.getElementById('nx-nouvel-an'), b = document.getElementById('nx-banderole'), r = f && f.shadowRoot;
      return { fete: !!f, rebours: !!(r && r.querySelector('.compte')), titre: r ? r.querySelector('.titre').textContent : '', phrase: r ? r.querySelector('p').textContent : '',
        banderole: b ? b.shadowRoot.querySelector('.fil').getAttribute('aria-label') : '', memoire: JSON.parse(localStorage.getItem('nexus-nouvel-an')) }; })()""")


def ferme():
    for t in ("keyDown", "keyUp"):
        pg.call("Input.dispatchKeyEvent", {"type": t, "key": "Escape", "code": "Escape", "windowsVirtualKeyCode": 27})
    time.sleep(0.8)


def capture(nom):
    if CAPTURES:
        CAPTURES.mkdir(parents=True, exist_ok=True)
        pg.shot(CAPTURES / f"{nom}.png")


def geste():
    pg.call("Input.dispatchMouseEvent", {"type": "mouseMoved", "x": 300 + int(time.time()) % 50, "y": 300})
    time.sleep(1.2)


def dates():
    ouvre("2026-12-27T12:00", vierge=True)
    e = etat()
    check(not e["fete"] and not e["banderole"], "jour ordinaire : rien")

    ouvre("2027-01-01T09:15", vierge=True, garde=True)
    time.sleep(1)
    check(not etat()["fete"], "1er janvier : la page de garde passe d'abord")
    passe()
    time.sleep(1.5)
    e = etat()
    check(
        e["fete"] and not e["rebours"] and "2027" in e["titre"] and e["phrase"] == "NEXUS continue en 2027.",
        f"… puis la fête, sans compte à rebours ({e['titre']} · {e['phrase']})",
    )
    capture("ouverture")
    ferme()
    e = etat()
    check(not e["fete"] and "Bonne année 2027" in e["banderole"] and e["memoire"] == {"an": 2027, "vu": True}, "Échap : fête fermée, banderole posée")
    capture("banderole")

    ouvre("2027-01-02T10:00")
    e = etat()
    check(not e["fete"] and e["banderole"], "2 janvier : la fête n'est pas rejouée, la banderole reste")
    pg.ev("document.getElementById('nx-banderole').shadowRoot.querySelector('.fil').click()")
    time.sleep(1.5)
    check(etat()["fete"], "clic sur la banderole : la fête est rejouée")
    ferme()
    pg.ev("document.getElementById('nx-banderole').shadowRoot.querySelector('.x').click()")
    check(not etat()["banderole"], "✕ : banderole retirée")
    ouvre("2027-01-02T11:00")
    e = etat()
    check(not e["fete"] and not e["banderole"], "… et elle ne revient pas")

    ouvre("2027-01-08T09:00", vierge=True)
    e = etat()
    check(not e["fete"] and not e["banderole"], "8 janvier : plus rien")


def minuit():
    ouvre("2026-12-31T23:59:30", vierge=True)
    check(not etat()["fete"], "31 décembre à 23:59:35 : rien encore")
    pg.ev("__regler('2026-12-31T23:59:48')")
    time.sleep(4)
    e = etat()
    check(e["fete"] and e["rebours"] and e["titre"] in ("7", "8", "9"), f"compte à rebours dans les 10 dernières secondes ({e['titre']})")
    time.sleep(10)
    e = etat()
    check(e["fete"] and not e["rebours"] and "2027" in e["titre"], "minuit : la fête")
    capture("minuit")
    time.sleep(21)
    e = etat()
    check(not e["fete"] and e["banderole"] and e["memoire"].get("vu"), "20 secondes plus tard : NEXUS revient tout seul, avec la banderole")


def absent():
    ouvre("2026-12-31T22:00", vierge=True)
    pg.ev("__regler('2026-12-31T23:59:57')")
    time.sleep(5)
    check(etat()["fete"], "personne devant l'écran depuis 2 h : la fête a lieu quand même")
    pg.ev("NxFeteNouvelAn.fermer()")
    time.sleep(1)
    e = etat()
    check(not e["fete"] and not (e["memoire"] or {}).get("vu"), "… mais elle n'est pas comptée comme vue")
    geste()
    time.sleep(1)
    e = etat()
    check(e["fete"] and not e["rebours"], "… et elle se rejoue au premier geste")
    ferme()
    geste()
    check(not etat()["fete"], "… une seule fois")


def partie():
    ouvre("2026-12-31T23:50", vierge=True)
    # (le relevé du serveur remettrait la classe à jour chaque seconde : il est ignoré ici)
    pg.ev("""document.body.classList.toggle = function (c, v) { return c === 'gamemode' ? v : DOMTokenList.prototype.toggle.call(this, c, v); };
      document.body.classList.add('gamemode'); __regler('2026-12-31T23:59:57')""")
    time.sleep(5)
    check(not etat()["fete"], "partie en cours à minuit : on ne dérange pas")
    pg.ev("document.body.classList.remove('gamemode')")
    time.sleep(1.5)
    e = etat()
    check(e["fete"] and not e["rebours"], "partie finie : la fête, sans compte à rebours")
    ferme()


def affichage():
    pg.call("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": "reduce"}]})
    ouvre("2027-01-01T09:15", vierge=True)
    time.sleep(1)
    check(etat()["fete"], "« réduire les animations » : la fête en image fixe")
    capture("sans-animation")
    ferme()
    pg.call("Emulation.setEmulatedMedia", {"features": []})

    pg.call("Emulation.setDeviceMetricsOverride", {"width": 390, "height": 844, "deviceScaleFactor": 2, "mobile": True})
    ouvre("2027-01-01T09:15", vierge=True)
    time.sleep(1.6)
    capture("telephone")
    ferme()
    check(
        pg.ev("(() => { const b = document.getElementById('nx-banderole').getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth; })()"),
        "téléphone : la banderole tient dans l'écran",
    )
    capture("telephone-banderole")
    pg.call("Emulation.clearDeviceMetricsOverride")


def profils():
    for p in ("jarvis", "sakura", "phosphore", "ardoise") if CAPTURES else ():
        ouvre("2027-01-01T09:15", vierge=True, profil=p)
        time.sleep(1.5)
        capture("profil-" + p)
        ferme()
        capture("profil-" + p + "-banderole")


PARTIES = {f.__name__: f for f in (dates, minuit, absent, partie, affichage, profils)}
for nom in sys.argv[3].split(",") if len(sys.argv) > 3 else PARTIES:
    PARTIES[nom]()
if script:
    pg.call("Page.removeScriptToEvaluateOnNewDocument", {"identifier": script})
pg.ev("localStorage.removeItem('nexus-nouvel-an')")
print(f"\n{ok} réussis, {ko} échec(s)")
sys.exit(1 if ko else 0)
