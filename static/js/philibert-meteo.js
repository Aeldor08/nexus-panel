"use strict";
/* Effets de météo de l'île, en plus du ciel de js/philibert-ile.js (qui les pose dans le décor). Une saison à la fois
   (philibert.py), et dans la saison une météo par tranche de 2 h, qui alterne : soleil, nuages, pluie, orage, brume,
   grand vent, arc-en-ciel.

   - étoiles filantes : nuits claires ; bien plus nombreuses l'été (la ponte des tortues) ;
   - éclairs de chaleur au loin : nuits nuageuses de l'été et de la saison des pluies ; l'orage reste au large
     (lueurs derrière des bancs de nuages bas, reflet sur la mer), sans pluie sur l'île ;
   - coups de vent : par grand vent (et plus calmes les jours gris de la saison des pluies et de la saison fraîche) ;
     traînées de vent, sable qui file au ras de la plage, feuilles qui tournoient, dans le sens du vent de l'île ;
   - air qui tremble de chaleur : grand soleil en début d'après-midi (pas en saison fraîche) ; l'île voisine ondule ;
   - rayons de soleil à travers les nuages : jours nuageux (une heure sur deux) ; un nuage devant le soleil, des
     rayons qui en sortent et une tache de lumière sur la mer ;
   - brume sur la mer : par temps de brume, et à l'aube (sauf l'été) ;
   - arc-en-ciel de lune : la nuit qui suit une pluie, par pleine lune (philibert.py renvoie alors « arc » la nuit) ;
     un arc pâle, presque blanc ;
   - orage : éclairs fourchus au large et la scène qui s'illumine.

   calques(c) → le HTML des calques, rangé par place dans le décor (ciel : derrière l'île voisine ; nuages : juste
   derrière la mer ; mer : sur l'eau ; dessus : par-dessus tout, sous la lumière de la scène).
   animer(décor) → ce qui arrive au hasard (étoile filante, éclair, rafale…) passe par le moteur commun
   (js/philibert-moteur.js) : rien quand la fenêtre est cachée, en mode repos, pendant un mini-jeu, en mode jeu (sauf
   « garder l'île animée ») ou avec « réduire les animations ». Les lents mouvements continus (rayons qui respirent,
   brume qui glisse) sont des animations CSS (philibert.css), coupées dans les mêmes cas. */
(() => {
  const Mo = window.PhilibertMoteur;
  const NS = "http://www.w3.org/2000/svg";
  const al = (a, b) => a + Math.random() * (b - a);
  const f0 = n => n.toFixed(0), f1 = n => n.toFixed(1);

  // Le serveur envoie la météo de la tranche de 2 h (soleil, nuages, pluie, orage, brume, vent, arc). Le dessin de l'île
  // (js/philibert-ile.js) ne connaît que trois ciels de base : ciel(e) garde la vraie météo dans e.ciel.temps et met
  // dans e.ciel.meteo le ciel à dessiner (orage → pluie, brume → nuages, vent → soleil), dans e.ciel.teinte les
  // couleurs (tempête, brume, ou celles de la saison) et dans e.ciel.decor le décor de la plage (fleurs au printemps,
  // ponte des tortues l'été, laisses de mer de la saison des pluies). Sans effet si c'est déjà fait.
  const BASE = { orage: "pluie", brume: "nuages", vent: "soleil" };
  const DECOR = { printemps: "floraison", ete: "tortues", automne: "tempetes" }, TEINTE = { printemps: "floraison", ete: "tortues" };
  function ciel(e) {
    const c = e && e.ciel;
    if (!c || c.temps) return e;
    const t = c.meteo || "soleil";
    c.temps = t;
    c.meteo = BASE[t] || t;
    c.teinte = t === "orage" ? "tempetes" : t === "brume" ? "brumes" : TEINTE[c.saison] || null;
    c.decor = DECOR[c.saison] || null;
    return e;
  }

  // quels effets, d'après le ciel : c = { ph, met (ciel de base), temps (vraie météo), nuit, sa, heure, S (astre), vf, vd }
  function etat(c) {
    const { ph, met, nuit, sa } = c, t = c.temps || met, h = c.heure;
    return {
      filantes: nuit && (t === "soleil" || t === "arc" || t === "vent") ? (sa === "ete" ? 2 : 1) : 0,
      eclairsLoin: nuit && t === "nuages" && (sa === "ete" || sa === "automne"),
      vent: nuit ? 0 : t === "vent" ? 2 : t === "nuages" && (sa === "automne" || sa === "hiver") ? 1 : 0,
      mirage: ph === "jour" && t === "soleil" && h >= 12 && h < 16 && sa !== "hiver",
      percee: ph === "jour" && t === "nuages" && Math.floor(h) % 2 === 0,
      brume: t === "brume" || (ph === "aube" && met !== "pluie" && sa !== "ete"),
      arcLune: nuit && t === "arc",
      orage: t === "orage",
    };
  }

  const svg = (cls, inner, style = "") => `<svg class="phb-l phb-meteo ${cls}" viewBox="0 0 1000 500" preserveAspectRatio="none"${style ? ` style="${style}"` : ""} aria-hidden="true">${inner}</svg>`;
  // bancs de nuages bas au large, derrière lesquels l'orage lointain s'allume
  const BANCS = "M0 252 C40 236 70 226 110 230 C140 210 190 208 220 224 C250 214 290 216 310 232 C340 226 360 236 380 252 Z M560 252 C590 232 630 224 670 232 C700 214 760 212 790 230 C820 222 860 228 880 252 Z";

  function calques(c) {
    const E = etat(c), out = { ciel: "", nuages: "", mer: "", dessus: "", mirage: "" };
    const actifs = Object.keys(E).filter(k => E[k]).join(" ");
    if (!actifs) return out;
    // --- derrière l'île voisine : arc de lune, orage lointain, étoiles filantes
    let ciel = "";
    if (E.arcLune) ciel += `<defs><radialGradient id="phbm-al" cx="380" cy="560" r="500" gradientUnits="userSpaceOnUse">
      <stop offset=".8" stop-color="#fff" stop-opacity="0"/><stop offset=".83" stop-color="#d8d0ff" stop-opacity=".1"/><stop offset=".87" stop-color="#e8f4ff" stop-opacity=".2"/>
      <stop offset=".91" stop-color="#fff8e8" stop-opacity=".22"/><stop offset=".94" stop-color="#ffe8e0" stop-opacity=".12"/><stop offset=".97" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
      <rect x="0" y="0" width="1000" height="252" fill="url(#phbm-al)"/>`;
    if (E.eclairsLoin) ciel += `<defs><radialGradient id="phbm-el" cx=".5" cy=".6" r=".5"><stop offset="0" stop-color="#fff4dc" stop-opacity=".95"/><stop offset=".4" stop-color="#c8b8ff" stop-opacity=".5"/><stop offset="1" stop-color="#8aa0ff" stop-opacity="0"/></radialGradient></defs>
      <ellipse class="phbm-lueur" cx="200" cy="225" rx="170" ry="60" fill="url(#phbm-el)" opacity="0"/><ellipse class="phbm-lueur" cx="720" cy="228" rx="150" ry="55" fill="url(#phbm-el)" opacity="0"/>
      <path d="${BANCS}" fill="#0d1830" opacity=".85"/>`;
    if (E.filantes) ciel += `<g class="phbm-filantes" data-k="${E.filantes}"></g>`;
    if (ciel) out.ciel = svg("phb-meteo-ciel", ciel);
    // --- derrière la mer : percée de soleil, éclairs de l'orage
    let nuages = "";
    if (E.percee) {
      const sx = c.S.x, sy = c.S.y;
      const rayons = [[-40, 34], [-26, 24], [-12, 40], [2, 26], [16, 38], [30, 22], [44, 32]].map(([a, l], i) => {
        const r = a * Math.PI / 180, L = 560, w = l * Math.PI / 180 / 6;
        return `<path class="phbm-rayon" style="animation-delay:-${f1(i * .9)}s" d="M${f0(sx)} ${f0(sy)} L${f0(sx + Math.sin(r - w) * L)} ${f0(sy + Math.cos(r - w) * L)} L${f0(sx + Math.sin(r + w) * L)} ${f0(sy + Math.cos(r + w) * L)} Z"/>`;
      }).join("");
      const bouffees = [[-70, 6, 46, 26], [-28, -10, 50, 34], [18, -14, 52, 36], [62, 2, 44, 26], [-4, 14, 90, 22]];
      const nuage = dy => bouffees.map(([x, y, rx, ry]) => `<ellipse cx="${f0(sx + x)}" cy="${f0(sy + y + dy)}" rx="${rx}" ry="${ry}"/>`).join("");
      nuages += svg("phb-meteo-percee", `<defs><radialGradient id="phbm-pr" cx="${f0(sx)}" cy="${f0(sy)}" r="600" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff8dc" stop-opacity=".7"/><stop offset=".55" stop-color="#fff4cc" stop-opacity=".3"/><stop offset="1" stop-color="#fff4cc" stop-opacity="0"/></radialGradient></defs>
        <g fill="url(#phbm-pr)">${rayons}</g>`, "mix-blend-mode:screen")
        + svg("phb-meteo-nuage", `<defs><filter id="phbm-pf" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="1.6"/></filter></defs>
        <g filter="url(#phbm-pf)"><g fill="#c9d3de">${nuage(8)}</g><g fill="#fbfcfd">${nuage(0)}</g>
        <path d="M${f0(sx - 110)} ${f0(sy + 22)} Q${f0(sx)} ${f0(sy + 40)} ${f0(sx + 104)} ${f0(sy + 22)}" stroke="#fff4c8" stroke-width="3" fill="none" opacity=".8"/></g>`);
    }
    if (E.orage) nuages += svg("phb-meteo-orage", `<defs><filter id="phbm-of" x="-50%" y="-10%" width="200%" height="120%"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs><g class="phbm-eclairs"></g>`);
    out.nuages = nuages;
    // --- sur l'eau : reflet des éclairs lointains, lumière de la percée, brume du matin, voile de chaleur
    let mer = "";
    if (E.eclairsLoin) mer += svg("phb-meteo-reflet", `<defs><radialGradient id="phbm-em" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#e6dcff" stop-opacity=".55"/><stop offset="1" stop-color="#e6dcff" stop-opacity="0"/></radialGradient>
      <clipPath id="phbm-ec"><rect x="0" y="253" width="1000" height="247"/></clipPath></defs>
      <g clip-path="url(#phbm-ec)"><ellipse class="phbm-lueur" cx="200" cy="253" rx="170" ry="40" fill="url(#phbm-em)" opacity="0"/><ellipse class="phbm-lueur" cx="720" cy="253" rx="150" ry="36" fill="url(#phbm-em)" opacity="0"/></g>`, "mix-blend-mode:screen");
    if (E.percee) mer += svg("phb-meteo-tache", `<defs><radialGradient id="phbm-pm" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff6d0" stop-opacity=".45"/><stop offset="1" stop-color="#fff6d0" stop-opacity="0"/></radialGradient></defs>
      <ellipse cx="${f0(c.S.x + 40)}" cy="300" rx="170" ry="22" fill="url(#phbm-pm)"/>`, "mix-blend-mode:screen");
    if (E.brume) mer += svg("phb-meteo-brume", `<defs><radialGradient id="phbm-bm" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff1f3" stop-opacity=".95"/><stop offset=".6" stop-color="#fbe6ea" stop-opacity=".6"/><stop offset="1" stop-color="#fbe6ea" stop-opacity="0"/></radialGradient></defs>
      <g fill="url(#phbm-bm)">${[[100, 250, 280, 16, 0], [480, 248, 360, 18, 6], [860, 250, 280, 16, 12], [280, 270, 400, 20, 3], [720, 276, 340, 18, 9], [520, 300, 460, 18, 15], [60, 296, 260, 14, 18]]
        .map(([x, y, rx, ry, d]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" style="animation-delay:-${d}s"/>`).join("")}</g>`);
    if (E.mirage) {
      mer += svg("phb-meteo-chaleur", `<defs><linearGradient id="phbm-ch" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6e0" stop-opacity="0"/><stop offset=".5" stop-color="#fff6e0" stop-opacity=".35"/><stop offset="1" stop-color="#fff6e0" stop-opacity="0"/></linearGradient></defs>
        <rect x="0" y="222" width="1000" height="40" fill="url(#phbm-ch)"/>`);
      // l'île voisine ondule : filtre posé sur son dessin (js/philibert-ile.js), décalé à chaque image par animer()
      out.mirage = `<filter id="phbm-mi" filterUnits="userSpaceOnUse" x="740" y="212" width="190" height="46"><feTurbulence type="turbulence" baseFrequency=".006 .12" numOctaves="1" seed="3" result="t"/>
        <feOffset class="phbm-mi-dy" in="t" dy="0" result="o"/><feDisplacementMap in="SourceGraphic" in2="o" scale="5" xChannelSelector="R" yChannelSelector="G"/></filter>`;
    }
    out.mer = mer;
    // --- par-dessus tout : rafales de vent, éclair qui illumine la scène
    if (E.vent) out.dessus += svg("phb-meteo-vent", `<defs class="phbm-vent-defs"></defs><g class="phbm-vent" data-force="${E.vent}" data-sens="${c.vd < 0 ? -1 : 1}"></g>`);
    if (E.orage) out.dessus += svg("phb-meteo-voile", `<rect class="phbm-voile" width="1000" height="500" fill="#eef2ff" opacity="0"/>`, "mix-blend-mode:screen");
    return out;
  }

  // ---------------- ce qui arrive au hasard ----------------
  // une apparition : un élément SVG, sa durée (s), et f(u, el) qui le pose à l'instant u (0..1) ; retiré à la fin
  const el = (parent, tag, attrs, html) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (html) n.innerHTML = html;
    parent.appendChild(n); return n;
  };
  const cles = (K, u) => Mo.cles(K, u);
  const FLASH = [[0, 0], [.06, .9], [.16, .15], [.24, .7], [.45, 0], [.6, .35], [1, 0]];

  class Meteo {
    constructor(dec) {
      this.dec = dec;
      this.sondes = [...dec.querySelectorAll(".phb-meteo")];
      this.filantes = dec.querySelector(".phbm-filantes");
      this.lueurs = [...dec.querySelectorAll(".phbm-lueur")];             // [ciel gauche, ciel droite, mer gauche, mer droite]
      this.eclairs = dec.querySelector(".phbm-eclairs");
      this.voile = dec.querySelector(".phbm-voile");
      this.vent = dec.querySelector(".phbm-vent");
      this.ventDefs = dec.querySelector(".phbm-vent-defs");
      this.mirage = dec.querySelector(".phbm-mi-dy");
      this.force = this.vent ? +this.vent.dataset.force : 0;
      this.sens = this.vent ? +this.vent.dataset.sens : 1;
      this.apparitions = [];
      this.minuteurs = [];
      const tous = (f, a, b) => this.minuteurs.push({ f, a, b, t: al(.3, 1) * al(a, b) });
      if (this.filantes) { const k = this.filantes.dataset.k === "2" ? 2.6 : 1; tous(() => this.filante(), 6 / k, 16 / k); }
      if (this.lueurs.length >= 4) tous(() => this.eclairLoin(), 2.5, 6);
      if (this.vent) {
        const k = this.force === 2 ? 1 : 2.2;
        tous(() => this.trait(), .35 * k, 1.1 * k);
        tous(() => this.sable(), 1 * k, 2.4 * k);
        tous(() => this.feuille(), 2.5 * k, 5 * k);
      }
      if (this.eclairs) tous(() => this.eclair(), 3, 7);
      this.tm = 0; this.dt = 0; this.sale = true;
    }
    vivant() { return this.sondes.length > 0 && this.sondes[0].isConnected; }
    visible() { return Mo.visible(this.dec); }
    cadence() { return this.apparitions.length ? 60 : this.mirage ? 30 : 10; }
    fin() { for (const a of this.apparitions) a.el.remove(); this.apparitions = []; }
    pas(dt, fige) { this.dt = fige ? 0 : dt; }
    dessiner() {
      const dt = this.dt;
      if (!dt) return;
      for (const m of this.minuteurs) { m.t -= dt; if (m.t <= 0) { m.t = al(m.a, m.b); m.f(); } }
      this.apparitions = this.apparitions.filter(a => {
        a.t += dt;
        const u = a.t / a.d;
        if (u < 0) return true;
        if (u >= 1) { a.el.remove(); if (a.fin) a.fin(); return false; }
        a.f(u, a.el);
        return true;
      });
      if (this.mirage) { this.tm = (this.tm + dt / 3.2) % 1; this.mirage.setAttribute("dy", f1(-90 * this.tm)); }
    }
    ajouter(el, d, f, retard = 0, fin = null) { f(0, el); this.apparitions.push({ el, d, f, t: -retard, fin }); }

    // une étoile filante : un trait qui s'allonge et s'éteint en glissant
    filante() {
      const x = al(180, 820), y = al(30, 150), L = al(150, 230), s = Math.random() < .5 ? 1 : -1, a = al(18, 34) * Math.PI / 180;
      const vx = s * Math.cos(a), vy = Math.sin(a), rot = Math.atan2(vy, vx) * 180 / Math.PI, id = "phbm-f" + Math.random().toString(36).slice(2, 7);
      const g = el(this.filantes, "g", {}, `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f0(-L)}" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".8" stop-color="#e8f2ff" stop-opacity=".85"/><stop offset="1" stop-color="#fff"/></linearGradient></defs>
        <line x1="${f0(-L)}" y1="0" x2="0" y2="0" stroke="url(#${id})" stroke-width="2.4" stroke-linecap="round"/><circle r="2.2" fill="#fff"/><circle r="8" fill="#cfe2ff" opacity=".3"/>`);
      this.ajouter(g, al(.65, 1), (u, n) => {
        const e = 1 - (1 - u) * (1 - u), k = .2 + .8 * e;
        n.setAttribute("transform", `translate(${f1(x + vx * 180 * e)} ${f1(y + vy * 180 * e)}) rotate(${f1(rot)}) scale(${k.toFixed(3)} 1)`);
        n.setAttribute("opacity", cles([[0, 0], [.25, 1], [1, 0]], u).toFixed(3));
      });
    }
    // un éclair de chaleur au large : la lueur derrière un banc de nuages, et son reflet sur l'eau
    eclairLoin() {
      const i = Math.random() < .55 ? 0 : 1, d = al(.9, 1.5);
      for (const n of [this.lueurs[i], this.lueurs[i + 2]]) {
        if (this.apparitions.some(a => a.lueur === n)) continue;
        this.apparitions.push({ lueur: n, el: { remove: () => n.setAttribute("opacity", "0") }, d, t: 0, f: u => n.setAttribute("opacity", cles(FLASH, u).toFixed(3)) });
      }
    }
    // l'orage : un éclair fourchu au large, la scène s'illumine un instant
    eclair() {
      let x = al(120, 880), y = 20, d = `M${f0(x)} ${y}`, br = "";
      while (y < 248) {
        x += al(-22, 22); y += al(14, 30); d += ` L${f0(x)} ${f0(Math.min(248, y))}`;
        if (Math.random() < .25) {
          let bx = x, by = y, bd = `M${f0(bx)} ${f0(by)}`;
          for (let k = 0; k < 3; k++) { bx += al(-26, 26); by += al(10, 22); bd += ` L${f0(bx)} ${f0(by)}`; }
          br += `<path d="${bd}" stroke="#f4f0ff" stroke-width="1" fill="none" opacity=".7"/>`;
        }
      }
      const g = el(this.eclairs, "g", { filter: "url(#phbm-of)" }, `<path d="${d}" stroke="#fffdf4" stroke-width="2" fill="none" stroke-linejoin="round"/>${br}`);
      const K = [[0, 0], [.05, 1], [.15, .2], [.22, 1], [.5, 0], [1, 0]];
      this.ajouter(g, .9, (u, n) => n.setAttribute("opacity", cles(K, u).toFixed(3)));
      const v = this.voile;
      if (v && !this.apparitions.some(a => a.voile)) {
        const V = [[0, 0], [.05, .45], [.15, .05], [.22, .3], [.5, 0], [1, 0]];
        this.apparitions.push({ voile: true, el: { remove: () => v.setAttribute("opacity", "0") }, d: .9, t: 0, f: u => v.setAttribute("opacity", cles(V, u).toFixed(3)) });
      }
    }
    // une traînée de vent qui file au-dessus de la mer et de l'île
    trait() {
      const y = al(60, 320), L = al(120, 260), c = al(-14, 14), s = this.sens, id = "phbm-v" + Math.random().toString(36).slice(2, 7);
      const dg = el(this.ventDefs, "linearGradient", { id, gradientUnits: "userSpaceOnUse", x1: "0", y1: "0", x2: f0(L), y2: "0" },
        `<stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>`);
      const p = el(this.vent, "path", { d: `M0 0 C${f0(L * .3)} ${f1(c)} ${f0(L * .6)} ${f1(-c)} ${f0(L)} ${f1(c * .4)} c${f1(L * .08)} -6 ${f1(L * .02)} -14 -8 -10`,
        stroke: `url(#${id})`, "stroke-width": al(1.4, 2.4).toFixed(1), fill: "none", "stroke-linecap": "round" });
      // dans le sens du vent : de la droite vers la gauche (sens -1) ou l'inverse (dessin retourné)
      const x0 = s < 0 ? 1100 : -100, x1 = s < 0 ? -L - 100 : 1100 + L, y1 = y + al(-20, 20);
      this.ajouter(p, al(1.3, 2.1), (u, n) => {
        n.setAttribute("transform", `translate(${f1(x0 + (x1 - x0) * u)} ${f1(y + (y1 - y) * u)}) scale(${-s} 1)`);
        n.setAttribute("opacity", cles([[0, 0], [.2, 1], [.7, 1], [1, 0]], u).toFixed(3));
      }, 0, () => dg.remove());
    }
    // des grains de sable soulevés au ras de la plage
    sable() {
      const s = this.sens;
      for (let i = 0; i < 14; i++) {
        const y = al(330, 440), xa = s < 0 ? al(500, 950) : al(50, 500), xb = s < 0 ? al(-50, 300) : al(700, 1050), yb = y + al(-14, 4);
        const c = el(this.vent, "circle", { r: al(1.1, 2).toFixed(1), fill: "#f3e3b6", opacity: "0" });
        this.ajouter(c, al(.9, 1.6), (u, n) => {
          n.setAttribute("transform", `translate(${f1(xa + (xb - xa) * u)} ${f1(y + (yb - y) * u)})`);
          n.setAttribute("opacity", cles([[0, 0], [.15, .9], [1, 0]], u).toFixed(3));
        }, al(0, .4));
      }
    }
    // une feuille arrachée qui file en tournoyant
    feuille() {
      const s = this.sens, y = al(160, 380), coul = ["#6aa043", "#9bb04a", "#c79a3a"][Math.floor(al(0, 3))];
      const g = el(this.vent, "g", {}, `<path d="M-7 0 C-3 -4 3 -4 7 0 C3 4 -3 4 -7 0 Z" fill="${coul}"/><path d="M-6 0 H6" stroke="#3d5f24" stroke-width=".6"/>`);
      const X = s < 0 ? [[0, 1050], [.5, 500], [1, -60]] : [[0, -50], [.5, 500], [1, 1060]], Y = [[0, y], [.5, y - 60], [1, y + 20]], R = [[0, 0], [.5, 400 * -s], [1, 900 * -s]];
      this.ajouter(g, al(2.2, 3.2), (u, n) => n.setAttribute("transform", `translate(${f1(cles(X, u))} ${f1(cles(Y, u))}) rotate(${f0(cles(R, u))})`));
    }
  }

  function animer(dec) {
    if (!Mo || !dec.querySelector(".phb-meteo:not([data-vu])")) return;
    for (const n of dec.querySelectorAll(".phb-meteo")) n.setAttribute("data-vu", "");
    const m = new Meteo(dec);
    if (!m.minuteurs.length && !m.mirage) return;
    Mo.ajouter(m);
  }

  window.PhilibertMeteo = { ciel, etat, calques, animer };
})();
