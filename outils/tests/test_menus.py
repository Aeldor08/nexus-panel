"""Test : menus de la barre du haut (profils, ⚙ Réglages, Focus) entiers dans la fenêtre, quelle que soit sa largeur (js/menus.js).
Prérequis : serveur de TEST (jamais le NEXUS en service) et Edge sans fenêtre avec --remote-debugging-port=9333 (voir cdp.py).
Usage : python outils/tests/test_menus.py [http://127.0.0.1:8001] [dossier des captures]"""

import os
import sys
import time
from pathlib import Path

from cdp import Page

B = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8001"
CAPTURES = Path(sys.argv[2]) if len(sys.argv) > 2 else None
MENUS = {"profils": ("#pf-wrap .pf-btn", "pf-menu"), "réglages": (".rg-btn", "rg-menu"), "focus": ("#btn-focus", "focus-menu")}
sys.stdout.reconfigure(errors="replace")
pg = Page(int(os.environ.get("NEXUS_CDP_PORT", "9333")))
passed = failed = 0


def ok(c, m):
    global passed, failed
    print(("OK   " if c else "ECHEC ") + m)
    passed += bool(c)
    failed += not c


def taille(largeur, hauteur=1010):
    pg.call("Emulation.setDeviceMetricsOverride", {"width": largeur, "height": hauteur, "deviceScaleFactor": 1, "mobile": False})
    time.sleep(0.25)


def cadre(menu):
    """Bords gauche et droit du menu, et largeur utile de la page."""
    return pg.ev(f"""(() => {{ const r = document.getElementById('{menu}').getBoundingClientRect();
      return [Math.round(r.left), Math.round(r.right), document.documentElement.clientWidth, document.getElementById('{menu}').hidden]; }})()""")


def dedans(c):
    return not c[3] and c[0] >= 0 and c[1] <= c[2]


taille(1400)
pg.go(f"{B}/?menus={time.time()}", 1.5)
pg.ev("""(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), S = document.getElementById('splash');
  for (let i = 0; i < 60 && !['ready', 'gone'].includes(S.dataset.state); i++) { S.click(); await w(200); }
  if (S.dataset.state !== 'gone') S.querySelector('.sp-enter').click();
  for (let i = 0; i < 60 && S.dataset.state !== 'gone'; i++) await w(150); })()""")
for nom, (bouton, menu) in MENUS.items():
    faux = []
    for largeur in (390, 700, 761, 800, 900, 1024, 1100, 1250, 1400, 1920):
        taille(largeur)
        pg.ev(f"document.querySelector('{bouton}').click()")
        time.sleep(0.2)
        c = cadre(menu)
        if not dedans(c):
            faux.append((largeur, c))
        if CAPTURES and largeur in (390, 800, 1024, 1400):
            pg.shot(CAPTURES / f"menu-{menu}-{largeur}.png")
        pg.ev(f"document.querySelector('{bouton}').click()")
    ok(not faux, f"menu {nom} : entier dans la fenêtre à toutes les largeurs {faux or ''}")
    # menu ouvert pendant que la fenêtre rétrécit puis s'agrandit
    taille(1400)
    pg.ev(f"document.querySelector('{bouton}').click()")
    vues = []
    for largeur in (1024, 800, 390, 1400):
        taille(largeur)
        vues.append(cadre(menu))
    ok(all(map(dedans, vues)), f"menu {nom} : suit la fenêtre quand elle change de taille {[v[:3] for v in vues]}")
    pg.ev(f"document.querySelector('{bouton}').click()")

print(f"\n{passed} OK, {failed} échec(s)")
sys.exit(1 if failed else 0)
