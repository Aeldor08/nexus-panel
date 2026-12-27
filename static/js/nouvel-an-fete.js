"use strict";
/* La fête de Philibert (Nouvel An), en plein écran : compte à rebours éventuel, « Bonne année », confettis, Philibert
   en chapeau pointu qui saute et souffle dans sa langue de belle-mère. Chargé par js/nouvel-an.js, qui décide quand.
   NxFeteNouvelAn.jouer({ an, minuit, philibert }) → promesse tenue à la fermeture (clic, Échap, Entrée, ou 20 s).
   Dans un « shadow root » : même allure avec tous les profils visuels. 60 images/s au plus (nxImage) ; seul le petit
   dessin de la langue est refait à chaque image, Philibert est déplacé d'un bloc. « Réduire les animations » : image fixe. */
(() => {
  const DUREE = 20000, PLUIE = 14000;
  const COULEURS = ["#e8492f", "#2f8f4e", "#ffffff", "#2b6fd6", "#ff8fb5"];
  const alea = (a, b) => a + Math.random() * (b - a), un = l => l[Math.random() * l.length | 0];
  const r2 = n => Math.round(n * 100) / 100;

  const STYLE = `
    dialog { position: fixed; inset: 0; width: 100%; height: 100%; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; overflow: hidden;
      background: #ffc928; color: #17301a; font: 700 24px/1.2 "Trebuchet MS", system-ui, sans-serif; text-align: center; cursor: pointer;
      user-select: none; -webkit-user-select: none; animation: arrive .35s ease-out; }
    dialog.part { opacity: 0; transition: opacity .35s; }
    @keyframes arrive { from { opacity: 0; } }
    .sol { position: absolute; inset: auto 0 0; height: 15vh; background: #e8492f; }
    .guir { position: absolute; top: 0; left: 0; width: 100%; height: 13vh; }
    .mots { z-index: 1; position: absolute; left: 4vw; right: 4vw; top: 14vh; }
    .titre { display: block; width: 100%; height: auto; max-height: 19vh; overflow: visible; }
    .titre text { font: 700 130px "Arial Rounded MT Bold", "Trebuchet MS", system-ui, sans-serif; fill: #17301a; stroke: #17301a; stroke-width: 9; stroke-linejoin: round; }
    p { margin: 1.6vh 0 0; font-size: min(5.4vw, 5.4vh); }
    .compte p { margin: 0 0 1vh; }
    .phil { position: absolute; bottom: 3.5vh; left: 50%; width: min(96vw, 152vh); translate: -50% 0; aspect-ratio: 168 / 64; will-change: transform; }
    .phil > svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
    canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
    button { z-index: 2; position: absolute; right: 24px; bottom: 24px; min-height: 48px; padding: 0 22px; border: 0; border-radius: 24px; background: #17301a; color: #fff;
      font: 700 18px/1 "Trebuchet MS", system-ui, sans-serif; cursor: pointer; }
    button:hover { background: #28502d; }
    button:focus-visible { outline: 3px solid #fff; outline-offset: 3px; }
    .arrive { animation: monte .55s cubic-bezier(.34, 1.5, .64, 1) both; }
    .arrive + p { animation: monte .5s .9s ease-out both; }
    @keyframes monte { from { opacity: 0; transform: translateY(30px) scale(.9); } }
    @media (max-aspect-ratio: 13/10) { .titre { max-height: 25vh; } }
    @media (max-aspect-ratio: 3/4) {                 /* téléphone : la tête en grand, le bout de la queue hors de l'écran */
      p { font-size: 6vw; }
      .phil { left: auto; right: 0; translate: none; width: 150vw; bottom: 11vh; }
      .sol { height: 20vh; }
      button { right: 50%; transform: translateX(50%); bottom: 20px; }
    }
    @media (prefers-reduced-motion: reduce) { dialog, .arrive, .arrive + p { animation: none; } dialog.part { transition: none; } }`;

  function guirlande() {
    let s = `<path d="M0 6 Q300 84 600 6 Q900 84 1200 6" fill="none" stroke="#17301a" stroke-width="3" vector-effect="non-scaling-stroke"/>`;
    for (let i = 0; i < 16; i++) {
      const x = 37 + i * 75, u = x % 600 / 600, y = 6 * (1 - u) ** 2 + 168 * u * (1 - u) + 6 * u * u;
      s += `<path d="M${x - 24} ${r2(y)} h48 l-24 54 z" fill="${COULEURS[i % 4]}"/>`;
    }
    return s;
  }

  // ---------------- Philibert et son chapeau ----------------
  function philibert(e) {
    const D = window.PhilibertDessin, a = e || {};
    const o = { stade: !a.stade ? "adulte" : a.stade === "oeuf" ? "bebe" : a.stade, variante: a.variante, mutation: a.mutation, marques: a.marques,
      portes: { ...(a.portes || {}), tete: null }, humeur: "joyeux", jambes: {}, texturesIntegrees: true, uid: "na", label: "Philibert fait la fête" };
    const m = D.interne.morceaux(o);
    // la paupière du dessin suit une règle de philibert.css, absente ici : elle garde sa position ouverte
    const dessin = D.svg(o).replace("<svg ", '<svg x="0" y="0" width="128" height="64" ');
    const chapeau = `<g transform="rotate(-8 97 27)" stroke="#17301a" stroke-width=".35" stroke-linejoin="round">
      <path d="M89.5 27.4 97 8.5 104.5 27.4 Q97 30.2 89.5 27.4 Z" fill="#e8492f"/>
      <path d="M94.6 14.6 h4.8 l1.4 3.4 h-7.6 Z M92 21.2 h10 l1.4 3.5 h-12.8 Z" fill="#fff" stroke="none"/>
      <path d="M97 8.5 104.5 27.4 Q101.4 28.6 98.8 28.8 Z" fill="#17301a" opacity=".16" stroke="none"/>
      <path d="M89.5 27.4 Q97 30.2 104.5 27.4" fill="none" stroke="#ffc928" stroke-width="1.5" stroke-linecap="round"/>
      ${[0, 45, 90, 135].map(r => `<path d="M94.4 8 h5.2" transform="rotate(${r} 97 8)" stroke="#2b6fd6" stroke-width="1.7" stroke-linecap="round"/>`).join("")}</g>`;
    const tete = g => `<g transform="${m.echelle}"><g transform="${m.teteEch}">${g}</g></g>`;
    return `<svg viewBox="0 0 168 64">${dessin}${tete(chapeau)}</svg><svg viewBox="0 0 168 64" aria-hidden="true" class="langue">${tete("<g></g>")}</svg>`;
  }

  // ---------------- la langue de belle-mère : un tuyau de papier rayé, enroulé en escargot, qui se déroule quand il souffle ----------------
  const PAPIER = 37, X0 = 120.6, Y0 = 35.6;
  // u : 0 = tout enroulé, 1 = tout déroulé. Rend le tracé et le bout (position, direction).
  function langue(u, onde = 0) {
    let x = X0, y = Y0, a = -.13, d = `M${x} ${y}`;
    const avance = ds => { x += Math.cos(a) * ds; y += Math.sin(a) * ds; d += `L${r2(x)} ${r2(y)}`; };
    const droit = .8 + PAPIER * u;
    for (let s = 0; s < droit; s += 1) { a += onde * Math.cos(s * .3) * .02; avance(Math.min(1, droit - s)); }
    const bout = { x, y, a }, reste = PAPIER * (1 - u), pas = 2.75;
    if (reste > .6) {
      const r0 = reste * pas / Math.PI + .5;
      for (let s = 0; s < reste; s += .4) { a -= .4 / Math.sqrt(Math.max(.5, r0 - s * pas / Math.PI)); avance(.4); }
    }
    const l = 1.75 + 1.75 * u, trait = (c, w, plus = "") => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${r2(w)}" stroke-linejoin="round" ${plus}/>`;
    // franges de papier brillant au bout, quand il est déroulé
    const franges = u < .55 ? "" : [-.95, -.5, 0, .5, .95].map((k, i) => {
      const b = a + k + onde * .25 * (i % 2 ? 1 : -1), L = 4.6 * (u - .4) / .6;
      return `<path d="M${r2(x)} ${r2(y)} q${r2(Math.cos(a) * L * .6)} ${r2(Math.sin(a) * L * .6)} ${r2(Math.cos(b) * L)} ${r2(Math.sin(b) * L)}" fill="none" stroke="${["#e8492f", "#fff", "#ff8fb5", "#fff", "#2f8f4e"][i]}" stroke-width="1" stroke-linecap="round"/>`;
    }).join("");
    return { bout, svg: `${franges}${trait("#17301a", l + .8)}${trait("#fff", l)}${trait("#2b6fd6", l, 'stroke-dasharray="2.3 2.3"')}
      <g transform="translate(0 ${r2(-l * .24)})">${trait("#fff", l * .2, 'opacity=".55"')}</g>
      <path d="M113.4 35.9 L119.6 33.5 Q121 33.1 121.2 34.4 L121.5 36.9 Q121.6 38.2 120.2 38.1 L113.6 37.5 Z" fill="#e8492f" stroke="#17301a" stroke-width=".4" stroke-linejoin="round"/>
      <path d="M114.4 36.1 L119.4 34.4" stroke="#fff" stroke-width=".55" opacity=".6" stroke-linecap="round"/>
      <path d="M118.6 33.9 L119.3 38" stroke="#ffc928" stroke-width="1.1"/>` };
  }
  // un souffle : se déroule d'un coup, vibre, se réenroule, reprend son souffle
  const SOUFFLE = 2500;
  function souffle(ms) {
    if (ms < 240) return [1 - (1 - ms / 240) ** 3, 0];
    if (ms < 1150) return [1 - .012 * (1 + Math.sin(ms / 28)), Math.sin(ms / 45)];
    if (ms < 1600) { const k = (ms - 1150) / 450; return [1 - k * k * (3 - 2 * k), 0]; }
    return [0, 0];
  }

  function jouer({ an, minuit = 0, philibert: etat = null }) {
    const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches, avant = document.activeElement;
    const hote = document.createElement("div");
    hote.id = "nx-nouvel-an";
    const ombre = hote.attachShadow({ mode: "open" });
    ombre.innerHTML = `<style>${STYLE}</style><dialog aria-label="Bonne année ${an}">
      <div class="sol"></div><svg class="guir" viewBox="0 0 1200 110" preserveAspectRatio="none" aria-hidden="true">${guirlande()}</svg>
      <div class="mots" aria-live="polite"></div><div class="phil">${philibert(etat)}</div><canvas aria-hidden="true"></canvas><button type="button">Continuer</button></dialog>`;
    document.body.appendChild(hote);
    const q = s => ombre.querySelector(s), dlg = q("dialog"), mots = q(".mots"), phil = q(".phil"), tuyau = q(".langue g g g"), cv = q("canvas"), cx = cv.getContext("2d");
    const defilement = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    dlg.showModal();
    q("button").focus({ preventScroll: true });

    let W = 0, H = 0, k = 1, P = [], t0 = 0, dernier = 0, vivant = true, debit = 0, coup = -1, bout = null, affiche = "", lignes = [];

    // titre dessiné en SVG, ajusté à la place disponible quelle que soit la police de l'appareil
    function titre(l) {
      lignes = l;
      const t = q(".titre");
      t.innerHTML = l.map((x, i) => `<text x="0" y="${i * 138}" text-anchor="middle">${x}</text>`).join("");
      const b = t.getBBox(), m = 8;
      t.setAttribute("viewBox", [b.x - m, b.y + 14, b.width + 2 * m, b.height - 24].join(" "));
    }
    const voeux = () => titre(W > H * 1.3 ? [`Bonne année ${an} !`] : ["Bonne année", `${an} !`]);
    function taille() {
      const z = Math.min(devicePixelRatio || 1, 1.5);
      W = innerWidth; H = innerHeight; k = Math.max(.75, Math.min(W, H) / 620);
      cv.width = W * z; cv.height = H * z; cx.setTransform(z, 0, 0, z, 0, 0);
      if (t0) voeux();
      if (t0 && reduit) fixe();
    }

    // ---- confettis ----
    const papier = (x, y, vx, vy) => P.push({ x, y, vx, vy, c: un(COULEURS), l: alea(7, 14) * k, h: alea(5, 9) * k, r: alea(0, 6.3), vr: alea(-5, 5), p: alea(0, 6.3), vp: alea(4, 10), q: alea(.8, 1.25), rond: Math.random() < .2 });
    function canon(x, y, angle, n, force = 1) {
      for (let i = 0; i < n; i++) { const a = angle + alea(-.34, .34), v = alea(.7, 1.8) * H * force; papier(x, y, Math.cos(a) * v, Math.sin(a) * v); }
    }
    function tracer(p) {
      cx.save(); cx.translate(p.x, p.y); cx.rotate(p.r); cx.scale(1, Math.max(.12, Math.abs(Math.cos(p.p)))); cx.fillStyle = p.c;
      if (p.rond) { cx.beginPath(); cx.arc(0, 0, p.l * .45, 0, 7); cx.fill(); } else cx.fillRect(-p.l / 2, -p.h / 2, p.l, p.h);
      cx.restore();
    }
    function fixe() {                                  // « réduire les animations » : confettis posés autour du message
      P = [];
      for (let i = 0; i < 110; i++) { const bord = Math.random() < .5; papier(bord ? un([alea(0, .12), alea(.88, 1)]) * W : alea(0, W), bord ? alea(.1, 1) * H : un([alea(0, .12), alea(.9, 1)]) * H, 0, 0); }
      cx.clearRect(0, 0, W, H); P.forEach(tracer); P = [];
    }
    function bouger(dt) {
      const f = Math.exp(-1.9 * dt);
      P = P.filter(p => {
        p.vx *= f; p.vy = p.vy * f + H * .42 * p.q * dt;
        p.x += (p.vx + Math.sin(p.p * .5) * 26 * k) * dt; p.y += p.vy * dt; p.r += p.vr * dt; p.p += p.vp * dt;
        return p.y < H + 30;
      });
    }

    // ---- déroulé ----
    function poserLangue(u, onde) { const l = langue(u, onde), cle = u + "|" + onde; bout = l.bout; if (cle !== affiche) { tuyau.innerHTML = l.svg; affiche = cle; } }
    function fete(t) {
      t0 = t || performance.now();
      mots.className = "mots";
      mots.innerHTML = `<svg class="titre arrive" role="img" aria-label="Bonne année ${an}"></svg><p>NEXUS continue en ${an}.</p>`;
      voeux();
      if (reduit) { poserLangue(1, 0); fixe(); return; }
      for (const ms of [0, 1700, 3600]) setTimeout(() => { if (vivant) { canon(-10, H * .86, -1.08, 60); canon(W + 10, H * .86, -2.06, 60); } }, ms);
    }
    function image(t) {
      if (!vivant) return;
      window.nxImage(image);
      const maintenant = Date.now();
      if (!t0) {
        const reste = Math.ceil((minuit - maintenant) / 1000);
        if (reste <= 0) fete(t);
        else if (!lignes.length || lignes[0] !== String(reste)) titre([String(reste)]);
        if (!t0) return;
      }
      if (t - t0 > DUREE) { fermer(); return; }
      if (reduit) return;
      const ecart = Math.min(.4, Math.max(0, t - (dernier || t)) / 1000), n = Math.max(1, Math.ceil(ecart / .035));
      dernier = t;
      const depuis = t - t0;
      if (depuis < PLUIE) { debit += ecart * (W > 900 ? 46 : 26); while (debit > 1) { debit--; papier(alea(0, W), alea(-60, -10), alea(-20, 20), alea(40, 110)); } }
      for (let i = 0; i < n; i++) bouger(ecart / n);
      cx.clearRect(0, 0, W, H);
      P.forEach(tracer);
      // il souffle, et saute en soufflant
      const s = Math.max(0, depuis - 350), ms = s % SOUFFLE, num = Math.floor(s / SOUFFLE);
      poserLangue(...(depuis < 350 ? [0, 0] : souffle(ms)));
      phil.style.transform = ms < 520 && depuis > 350 ? `translateY(${r2(-Math.sin(ms / 520 * Math.PI) * 6)}%)` : "";
      if (depuis > 350 && num !== coup && ms > 200) {
        coup = num;
        const r = tuyau.getBoundingClientRect();
        canon(r.right, r.top + r.height * .3, -.35, 16, .5);
      }
    }

    return new Promise(fini => {
      const ouvert = performance.now();
      const touche = ev => { ev.stopPropagation(); };             // les raccourcis de NEXUS et de la page de garde attendent
      function fin() {
        if (!vivant) return;
        vivant = false;
        removeEventListener("keydown", touche, true);
        removeEventListener("resize", taille);
        dlg.classList.add("part");
        setTimeout(() => {
          dlg.close(); hote.remove();
          document.documentElement.style.overflow = defilement;
          if (avant && avant.isConnected && avant.focus) avant.focus({ preventScroll: true });
          fini();
        }, reduit ? 0 : 360);
      }
      fermer = fin;
      addEventListener("keydown", touche, true);
      addEventListener("resize", taille);
      dlg.addEventListener("cancel", ev => { ev.preventDefault(); fin(); });
      dlg.addEventListener("click", () => { if (performance.now() - ouvert > 600) fin(); });       // (pas le double-clic d'entrée dans NEXUS)
      taille();
      poserLangue(0, 0);
      if (minuit > Date.now()) { mots.className = "mots compte"; mots.innerHTML = `<p>Bonne année dans…</p><svg class="titre" role="img" aria-label="Compte à rebours"></svg>`; }
      else fete();
      window.nxImage(image);
    });
  }
  let fermer = () => {};

  window.NxFeteNouvelAn = { jouer, fermer: () => fermer(), langue };
})();
