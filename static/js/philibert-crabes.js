"use strict";
/* Les crabes de l'île, animés par le moteur commun (js/philibert-moteur.js) comme Philibert.

   Deux espèces, vues de face (viewBox 48 × 32, le sable à y = 29,6) :
   - crabe fantôme (Ocypode) : carapace presque carrée couleur sable, granuleuse, sillon en H ; très longs pédoncules
     dont le bout est presque entièrement occupé par l'œil sombre ; pinces blanches inégales ; longues pattes fines et
     poilues, les plus rapides de la plage. Il trottine, sprinte, s'arrête net, guette les yeux dressés, creuse et
     s'enfouit (seuls les yeux dépassent), puis ressort ;
   - crabe violoniste (Uca) : petite carapace bleu-vert tachetée, pédoncules fins, et une pince énorme (orange, doigts
     blancs) qu'il lève et rabaisse pour faire signe.
   Squelette : 8 pattes en trois articles ; du corps à la « cheville » par cinématique inverse à deux os (genou vers
   le haut), le dernier article (dactyle) jusqu'au bout posé au sol. Le bout d'une patte posée reste à sa place à
   l'écran pendant que le corps avance (position retenue avec getScreenCTM) : il ne glisse pas. Marche de côté par
   groupes de quatre pattes (en diagonale), le corps se balance et penche vers où il va.
   Cerveau : états à durées enchaînés au hasard ; il fuit quand Philibert approche (position publiée par son squelette).
   Sur l'île : <div class="phb-crabe js" data-crabe="fantome"> (ou phb-violon) ; PhilibertCrabes.animer(décor) les
   anime. PhilibertCrabes.svg(espèce, id) donne aussi le dessin au repos (images de la course). */
(() => {
  const Mo = window.PhilibertMoteur;
  if (!Mo) return;
  const { RAD, lerp, lerp2, lisse, borne, rot, approche, cles, Cerveau } = Mo;
  const r1 = n => Math.round(n * 10) / 10;
  const pt = p => `${r1(p[0])} ${r1(p[1])}`;
  const SOL = 29.6;

  // ---------------- les deux espèces ----------------
  const ESPECES = {
    fantome: {
      // côté droit (le gauche est en miroir : x → 48 − x) : attache, genou, cheville, bout
      pattes: [[[33.6, 13.2], [38.6, 8.2], [41.6, 17.6], [40.2, 29.4]], [[34.2, 15.4], [42.6, 10.4], [46.2, 19.6], [45, 29.4]],
        [[34, 17.8], [45, 14.6], [48.6, 24], [49.4, 29.5]], [[32.8, 20], [41.4, 19.8], [43.4, 26.4], [42.6, 29.5]]],
      coul: { trait: "#9f8560", patte: "#e2d1ac", poils: "#b49c74", sable: "#dcc79c" }, epaisseur: 2,
      yeux: [[18.4, 11], [29.6, 11]], pinceG: [14, 16.6], pinceD: [33, 16],
      foulee: 14, vitesse: { trotte: 1, sprint: 3.6 },
      cerveau: {
        repos: { duree: [1.5, 4], suite: { trotte: .45, sprint: .15, guette: .25, creuse: .1, repos: .05 } },
        trotte: { duree: [.5, 1.4], suite: { repos: .65, sprint: .15, trotte: .2 } },
        sprint: { duree: [.3, .7], suite: { repos: .7, guette: .3 } },
        guette: { duree: [1.2, 2.6], suite: { repos: .6, trotte: .4 } },
        creuse: { duree: 1.3, suite: { enfoui: 1 } },
        enfoui: { duree: [3, 7], suite: { sort: 1 } },
        sort: { duree: .9, suite: { repos: 1 } },
      },
    },
    violoniste: {
      pattes: [[[31.4, 14.8], [35.4, 11.6], [37.6, 19.4], [36.4, 29.4]], [[31.8, 16.6], [38.6, 13], [41.4, 21.2], [40.6, 29.4]],
        [[31.4, 18.4], [40.6, 16.4], [43.4, 25], [44.2, 29.5]], [[30.4, 20], [37.4, 20.2], [39.2, 26.8], [38.6, 29.5]]],
      coul: { trait: "#6e4434", patte: "#c48a6c", poils: "#8a5a44", sable: "#cdb38a" }, epaisseur: 1.6,
      yeux: [[20.4, 13], [27.6, 13]], pinceG: [17, 18.4], pinceD: [31.6, 16.8],
      foulee: 11, vitesse: { trotte: .9, sprint: 3 },
      cerveau: {
        repos: { duree: [1.5, 3.5], suite: { signe: .45, trotte: .35, guette: .1, repos: .1 } },
        signe: { duree: [2, 3.6], suite: { repos: .7, trotte: .3 } },
        trotte: { duree: [.4, 1.2], suite: { repos: .7, signe: .3 } },
        sprint: { duree: [.3, .6], suite: { repos: 1 } },
        guette: { duree: [1, 2], suite: { repos: 1 } },
      },
    },
  };
  // pattes des deux côtés, longueurs des articles et côté du genou (vers le haut)
  for (const E of Object.values(ESPECES)) {
    E.P = [];
    for (const cote of [1, -1]) E.pattes.forEach((p, i) => {
      const X = q => [cote === 1 ? q[0] : 48 - q[0], q[1]];
      const [b, g, c, t] = p.map(X);
      const dx = c[0] - b[0], dy = c[1] - b[1];
      E.P.push({ id: (cote === 1 ? "d" : "g") + i, cote, i, b, g, c, t,
        l1: Math.hypot(g[0] - b[0], g[1] - b[1]), l2: Math.hypot(c[0] - g[0], c[1] - g[1]),
        dact: [c[0] - t[0], c[1] - t[1]],                                  // de la pointe à la cheville
        coteNeg: dx * (g[1] - b[1]) - dy * (g[0] - b[0]) < 0,
        groupe: (i % 2 === 0) === (cote === 1) ? 0 : .5 });              // deux groupes de quatre, en diagonale
    });
  }

  // ---------------- le dessin ----------------
  function alea(graine) { let s = graine >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
  function svg(espece, id, o = {}) {
    const E = ESPECES[espece], C = E.coul, tex = !o.image && window.PhilibertTextures && window.PhilibertTextures.pour(false);
    const g = geometrie(E, poseRepos(E)), G = id2 => g.pattes[id2];
    const pattes = E.P.map(L => `<g class="cr-p" data-p="${L.id}"><path data-k="t" d="${G(L.id).d}" stroke="${C.trait}" stroke-width="${E.epaisseur}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
        <path data-k="c" d="${G(L.id).d}" stroke="${C.patte}" stroke-width="${r1(E.epaisseur - .75)}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
        <path data-k="poils" d="${G(L.id).poils}" stroke="${C.poils}" stroke-width=".3" fill="none" stroke-linecap="round" opacity=".8"/>
        <path data-k="j" d="${G(L.id).j}" fill="${C.trait}"/></g>`).join("");
    let corps;
    if (espece === "fantome") {
      const r = alea(7);
      let grains = "";
      for (let i = 0; i < 26; i++) grains += `<circle cx="${r1(15.5 + r() * 17)}" cy="${r1(11.4 + r() * 9.6)}" r="${r1(.2 + r() * .3)}" fill="${r() < .5 ? "#c4ad84" : "#fff8ea"}" opacity=".8"/>`;
      const carapace = "M14.5 10.6 L33.5 10.6 C34.8 10.6 35.4 11.7 35 13 L33.6 19 C33 21 31 22 28.5 22 L19.5 22 C17 22 15 21 14.4 19 L13 13 C12.6 11.7 13.2 10.6 14.5 10.6 Z";
      corps = `<defs><radialGradient id="${id}-c" cx=".45" cy=".3" r=".8"><stop offset="0" stop-color="#f8efda"/><stop offset=".6" stop-color="#e2cfa6"/><stop offset="1" stop-color="#bba27a"/></radialGradient>
          <radialGradient id="${id}-p" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e3d8c2"/></radialGradient>
          <radialGradient id="${id}-y" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#4a4438"/><stop offset="1" stop-color="#14120e"/></radialGradient>
          ${tex ? `<pattern id="${id}-tx" href="#${tex.id("flanc")}" patternTransform="scale(.32)"/>` : ""}</defs>
        <g class="cr-oeil" data-o="0"><path d="M18.4 11 L16.4 4.8" stroke="#cfb98f" stroke-width="1.7" stroke-linecap="round"/><path d="M18.2 10 L16.8 5.6" stroke="#f0e2c2" stroke-width=".5" stroke-linecap="round"/>
          <ellipse cx="16.1" cy="4.2" rx="1.9" ry="2.9" fill="url(#${id}-y)" transform="rotate(-16 16.1 4.2)"/><circle cx="15.5" cy="3.1" r=".55" fill="#fff"/></g>
        <g class="cr-oeil" data-o="1"><path d="M29.6 11 L31.6 4.8" stroke="#cfb98f" stroke-width="1.7" stroke-linecap="round"/><path d="M29.8 10 L31.2 5.6" stroke="#f0e2c2" stroke-width=".5" stroke-linecap="round"/>
          <ellipse cx="31.9" cy="4.2" rx="1.9" ry="2.9" fill="url(#${id}-y)" transform="rotate(16 31.9 4.2)"/><circle cx="31.3" cy="3.1" r=".55" fill="#fff"/></g>
        <path d="${carapace}" fill="url(#${id}-c)" stroke="#a48b63" stroke-width=".5"/>
        ${tex ? `<path d="${carapace}" fill="url(#${id}-tx)" style="mix-blend-mode:overlay" opacity=".7"/>` : ""}${grains}
        <path d="M20.6 12.6 C21.6 15 21.6 17 20.8 19 M27.4 12.6 C26.4 15 26.4 17 27.2 19 M21.2 15.8 L26.8 15.8" stroke="#b49c74" stroke-width=".5" fill="none" opacity=".75"/>
        <path d="M15.6 11.6 L32.4 11.6" stroke="#fff" stroke-width=".6" opacity=".5"/><path d="M15 20.6 C19 22.4 29 22.4 33 20.6" stroke="#8f7652" stroke-width=".5" fill="none" opacity=".5"/>
        <g class="cr-pinceG"><path d="M14.6 15.4 C12.6 15.2 11 16 10.4 17.4 C10 18.8 11.2 19.8 12.8 19.4 C14 19 14.8 18 15.2 17.2 Z" fill="url(#${id}-p)" stroke="#bba27a" stroke-width=".5"/>
          <path d="M10.6 17.2 l-1.6 1.6" stroke="#e8dfcd" stroke-width="1.1" stroke-linecap="round"/></g>
        <g class="cr-pinceD"><path d="M33.2 15.2 C36.4 13.6 39.8 13.4 41.8 15 C43.6 16.6 43 19.6 40.6 20.2 C38.2 20.8 35.4 19.4 33.4 18.4 Z" fill="url(#${id}-p)" stroke="#bba27a" stroke-width=".5"/>
          <g class="cr-doigt"><path d="M41.6 15.2 l2.6 -1.4" stroke="#f4eee2" stroke-width="1.5" stroke-linecap="round"/><path d="M41.6 15.2 l2.6 -1.4" stroke="#bba27a" stroke-width=".4" stroke-linecap="round"/></g>
          <path d="M41.4 19.6 l2.8 .2" stroke="#f4eee2" stroke-width="1.5" stroke-linecap="round"/><path d="M41.4 19.6 l2.8 .2" stroke="#bba27a" stroke-width=".4" stroke-linecap="round"/>
          <path d="M35.4 15.4 C37 14.8 38.6 14.8 40 15.4" stroke="#fff" stroke-width=".6" fill="none" opacity=".8"/></g>`;
    } else {
      const r = alea(23);
      let taches = "";
      for (let i = 0; i < 16; i++) taches += `<circle cx="${r1(18.5 + r() * 11)}" cy="${r1(13.6 + r() * 6.8)}" r="${r1(.3 + r() * .45)}" fill="#a8e0e4" opacity=".75"/>`;
      const carapace = "M17 12.6 L31 12.6 C32.4 12.6 32.8 13.7 32.3 14.9 L30.4 19.6 C29.8 21 28.4 21.6 26.8 21.6 L21.2 21.6 C19.6 21.6 18.2 21 17.6 19.6 L15.7 14.9 C15.2 13.7 15.6 12.6 17 12.6 Z";
      corps = `<defs><linearGradient id="${id}-c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5d9bb4"/><stop offset="1" stop-color="#2c5a70"/></linearGradient>
          <linearGradient id="${id}-p" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7b56c"/><stop offset=".6" stop-color="#ec7a33"/><stop offset="1" stop-color="#c85a22"/></linearGradient>
          ${tex ? `<pattern id="${id}-tx" href="#${tex.id("flanc")}" patternTransform="scale(.25)"/>` : ""}</defs>
        <g class="cr-oeil" data-o="0"><path d="M20.4 13 L19.2 4" stroke="#3e6f84" stroke-width=".9" stroke-linecap="round"/><ellipse cx="19.1" cy="3.6" rx="1" ry="1.6" fill="#1c2226"/><circle cx="18.8" cy="3" r=".35" fill="#fff"/></g>
        <g class="cr-oeil" data-o="1"><path d="M27.6 13 L28.8 4" stroke="#3e6f84" stroke-width=".9" stroke-linecap="round"/><ellipse cx="28.9" cy="3.6" rx="1" ry="1.6" fill="#1c2226"/><circle cx="28.6" cy="3" r=".35" fill="#fff"/></g>
        <path d="${carapace}" fill="url(#${id}-c)" stroke="#23485a" stroke-width=".5"/>
        ${tex ? `<path d="${carapace}" fill="url(#${id}-tx)" style="mix-blend-mode:overlay" opacity=".6"/>` : ""}${taches}<path d="M17.6 13.6 L30.4 13.6" stroke="#cfeef0" stroke-width=".5" opacity=".6"/>
        <g class="cr-pinceG"><path d="M17 17.4 C15.6 17.2 14.6 17.8 14.4 18.8 C14.4 19.8 15.4 20.2 16.4 19.8 L17.6 19 Z" fill="#e9d6c4" stroke="#9a7a62" stroke-width=".4"/></g>
        <g class="cr-pinceD">
          <path d="M31.2 15.6 C32.8 14.6 34.4 13.6 35.8 12.4 L37.6 14.6 C36 15.8 34 17.2 31.8 18.2 Z" fill="#d9773a" stroke="#9c4e20" stroke-width=".4"/>
          <path d="M35.2 11.8 C35.4 8.6 38.6 6.8 42 7.2 C45.4 7.6 47 9.8 46.4 12.6 C45.8 15.2 43.4 16.4 40.6 16.4 C37.6 16.4 35.2 14.6 35.2 11.8 Z" fill="url(#${id}-p)" stroke="#9c4e20" stroke-width=".5"/>
          <g class="cr-doigt"><path d="M44.6 13.6 C46.4 16.4 47 20.2 46.2 24 C45.9 25.2 45.2 25.4 45 24.4 C45 21 44.2 18 42.6 15.8 Z" fill="#fbf4ea" stroke="#b49a80" stroke-width=".4"/>
            <path d="M45.4 18 l-.8 .2 M45.6 20.4 l-.8 .2" stroke="#c9b49c" stroke-width=".35"/></g>
          <path d="M41.2 16.4 C42 19.4 42.2 22.4 41.6 25.4 C41.4 26.4 40.6 26.4 40.6 25.4 C40.6 22.4 40 19.8 38.8 17.4 Z" fill="#f2e8da" stroke="#b49a80" stroke-width=".4"/>
          <path d="M41.6 19.6 l.7 .1 M41.8 22 l.7 .1" stroke="#c9b49c" stroke-width=".35"/>
          <path d="M37.6 9.6 C39 8 41.6 7.8 43.4 8.4" stroke="#fde2bf" stroke-width=".8" fill="none" opacity=".85"/>
          <circle cx="39.4" cy="11.6" r=".55" fill="#c85a22" opacity=".55"/><circle cx="42" cy="12.8" r=".5" fill="#c85a22" opacity=".55"/><circle cx="40.4" cy="14.2" r=".45" fill="#c85a22" opacity=".55"/></g>`;
    }
    return `<svg viewBox="0 0 48 32" aria-hidden="true" class="cr-svg" data-espece="${espece}"><defs>
        <radialGradient id="${id}-o"><stop offset="0" stop-color="#3b2a12" stop-opacity=".32"/><stop offset="1" stop-color="#3b2a12" stop-opacity="0"/></radialGradient>
        <clipPath id="${id}-s"><rect x="-30" y="-30" width="110" height="${SOL + 30}"/></clipPath></defs>
      <ellipse class="cr-ombre" cx="24" cy="${SOL + .2}" rx="18" ry="2.2" fill="url(#${id}-o)"/>
      <g class="cr-trou" opacity="0"><ellipse cx="24" cy="${SOL}" rx="7.5" ry="1.6" fill="#6e5a3a"/><path d="M14 29.8 C16 27.4 19 26.8 21 28.2 M34 29.8 C32 27.4 29 26.8 27 28.2" stroke="${C.sable}" stroke-width="2.4" fill="none" stroke-linecap="round"/></g>
      <g class="cr-grains" opacity="0">${[[13, 27, .9], [35, 26, .8], [10, 24.6, .6], [38, 24.4, .7], [16, 23, .5], [32, 22.6, .55]].map(([x, y, rr]) => `<circle cx="${x}" cy="${y}" r="${rr}" fill="${C.sable}"/>`).join("")}</g>
      <g clip-path="url(#${id}-s)"><g class="cr-tout">${pattes}<g class="cr-corps">${corps}</g></g></g></svg>`;
  }
  // ---------------- la pose ----------------
  // e = { corps: { y, r }, pieds: { id: [x, y] }, yeux: 0 (couchés) … 1 (dressés) … 1.25 (guet), pince: deg, doigt: deg, fond: 0..19 (enfoui) }
  function poseRepos(E) {
    const pieds = {};
    for (const L of E.P) pieds[L.id] = L.t.slice();
    return { corps: { y: 0, r: 0 }, pieds, yeux: 1, pince: 0, pinceG: 0, doigt: 0, fond: 0, trou: 0, grains: 0 };
  }
  function geometrie(E, e) {
    const cy = e.corps.y + e.fond, cr = e.corps.r;
    const autour = p => { const v = rot([p[0] - 24, p[1] - 16], cr * RAD); return [24 + v[0], 16 + v[1] + cy]; };   // le corps tourne autour de son milieu
    const pattes = {};
    for (const L of E.P) {
      const B = autour(L.b), T = e.pieds[L.id];
      // le dactyle penche selon l'écart du bout à sa place de repos
      const pench = borne((T[0] - L.t[0]) * 3.2, -35, 35) * RAD, dv = rot(L.dact, pench);
      const C = [T[0] + dv[0], T[1] + dv[1]], { G } = Mo.ik2(B, C, L.l1, L.l2, L.coteNeg);
      const d = `M${pt(B)} L${pt(G)} L${pt(C)} L${pt(T)}`;
      // poils (soies) sur la jambe et le dactyle, petites articulations
      const poil = (a, b, n) => { let s = ""; for (let k = 1; k <= n; k++) { const q = lerp2(a, b, k / (n + 1)), u = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(u[0], u[1]) || 1, nn = [-u[1] / l * L.cote, u[0] / l * L.cote]; s += `M${pt(q)} l${r1(nn[0] * 1 + u[0] / l * .5)} ${r1(nn[1] * 1 + u[1] / l * .5)} `; } return s; };
      pattes[L.id] = { d, poils: poil(G, C, 3) + poil(C, T, 2), j: `M${r1(G[0] - .75)} ${r1(G[1])} a.75 .75 0 1 0 1.5 0 a.75 .75 0 1 0 -1.5 0 Z M${r1(C[0] - .6)} ${r1(C[1])} a.6 .6 0 1 0 1.2 0 a.6 .6 0 1 0 -1.2 0 Z` };
    }
    return { pattes, corps: `translate(0 ${r1(cy)}) rotate(${r1(cr)} 24 16)` };
  }

  // ---------------- un crabe vivant ----------------
  class Crabe {
    constructor(el, espece) {
      this.el = el; this.E = ESPECES[espece]; this.espece = espece;
      this.svg = el.querySelector("svg"); this.tout = this.svg.querySelector(".cr-tout");
      this.corpsEl = this.svg.querySelector(".cr-corps");
      this.yeuxEl = [...this.svg.querySelectorAll(".cr-oeil")];
      this.pinceD = this.svg.querySelector(".cr-pinceD"); this.pinceG = this.svg.querySelector(".cr-pinceG"); this.doigtEl = this.svg.querySelector(".cr-doigt");
      this.trouEl = this.svg.querySelector(".cr-trou"); this.grainsEl = this.svg.querySelector(".cr-grains"); this.ombreEl = this.svg.querySelector(".cr-ombre");
      this.pEl = {};
      for (const g of this.svg.querySelectorAll(".cr-p")) { const o = {}; for (const p of g.querySelectorAll("[data-k]")) o[p.dataset.k] = p; this.pEl[g.dataset.p] = o; }
      this.e = poseRepos(this.E);
      this.x = 0; this.sens = Math.random() < .5 ? -1 : 1; this.vit = 0; this.phase = 0;
      this.min = parseFloat(el.dataset.min || -3); this.max = parseFloat(el.dataset.max || 3);   // en largeurs de crabe
      this.pieds = {}; for (const L of this.E.P) this.pieds[L.id] = { plante: null, leve: null, appui: false };
      this.cerveau = new Cerveau(this.E.cerveau, "repos");
      this.t = 0; this.cm = null; this.fuiteFin = 0; this.sale = true;
    }
    vivant() { return this.el.isConnected; }
    visible() { return this.el.getClientRects().length > 0; }
    cadence() { return this.vit > 2 ? 60 : this.vit > .05 || ["creuse", "sort", "signe"].includes(this.cerveau.etat) ? 30 : 12; }
    fin() {}
    // fuite : Philibert (sur l'île) s'approche à moins de 8 largeurs de crabe
    menace() {
      const p = Mo.repere("philibert"), r = this.el.getBoundingClientRect();
      if (!p || !r.width) return 0;
      const dx = (r.left + r.width / 2) - p.x, d = Math.hypot(dx, (r.top + r.height / 2) - p.y) / r.width;
      return d < 8 ? (dx >= 0 ? 1 : -1) : 0;
    }
    pas(dt, fige) {
      this.t += dt;
      const e = this.e, E = this.E, C = this.cerveau;
      if (fige) { this.vit = 0; e.fond = C.etat === "enfoui" ? 19 : 0; this.poser(1, true); return; }
      // --- cerveau : états, et la fuite quand Philibert approche (sauf enfoui) ---
      if (this.t > this.fuiteFin && C.etat !== "enfoui" && C.etat !== "creuse") {
        const m = this.menace();
        if (m) { this.sens = m; C.aller("sprint"); C.fin = .8; this.fuiteFin = this.t + 4; this.fuite = true; }
      }
      const etat = C.pas(dt);
      if (C.nouveau) {
        if (etat === "trotte" || (etat === "sprint" && !this.fuite)) this.sens = Math.random() < .5 ? -1 : 1;
        if (etat === "sort" || etat === "repos") this.fuite = false;
      }
      // reste sur son bout de plage
      if (this.x <= this.min) this.sens = 1; else if (this.x >= this.max) this.sens = -1;
      const cible = etat === "trotte" ? E.vitesse.trotte : etat === "sprint" ? E.vitesse.sprint : 0;
      this.vit = approche(this.vit, cible, etat === "sprint" ? .06 : .12, dt);           // il démarre vite et s'arrête net
      if (this.vit < .02 && !cible) this.vit = 0;
      this.x = borne(this.x + this.sens * this.vit * dt, this.min, this.max);

      // --- corps, yeux, pinces, enfouissement ---
      const dresse = { guette: 1.25, enfoui: 1.2, sort: 1.1, creuse: .2 }[etat] ?? (this.vit > 2 ? .55 : 1);
      e.yeux = approche(e.yeux, dresse, .15, dt);
      e.fond = approche(e.fond, etat === "creuse" ? 19 * lisse(C.avance) : etat === "enfoui" ? 19 : etat === "sort" ? 19 * (1 - lisse(C.avance)) : 0, .08, dt);
      e.trou = approche(e.trou, ["creuse", "enfoui", "sort"].includes(etat) ? 1 : 0, .4, dt);
      e.grains = etat === "creuse" || etat === "sort" ? .5 + .5 * Math.sin(this.t * 22) : approche(e.grains, 0, .1, dt);
      const signe = etat === "signe" ? cles([[0, 0], [.35, 1], [.55, 1], [1, 0]], (this.t % 1.1) / 1.1) : 0;   // la grosse pince se lève et retombe
      e.pince = approche(e.pince, -40 * signe, .05, dt);
      e.doigt = etat === "guette" ? 8 * Math.max(0, Math.sin(this.t * 3)) : approche(e.doigt, 0, .1, dt);
      e.pinceG = 4 * Math.sin(this.t * 1.7) * (this.vit ? 0 : 1);
      const ph = this.phase * Math.PI * 2;
      e.corps = { y: -.5 * Math.abs(Math.sin(ph * 2)) * Math.min(1, this.vit) + (etat === "guette" ? -1.2 : 0), r: this.sens * Math.min(4, this.vit * 1.5) };
      this.poser(dt, false);
    }
    // pieds : posés (retenus à l'écran) ou levés en arc, en deux groupes de quatre
    poser(dt, fige) {
      const e = this.e, E = this.E;
      let M = null, Mi = null, avance = 0;
      if (!fige && this.vit > 0) {
        const r = Mo.ecran(this.svg);
        if (r && r.M) {
          M = r.M; Mi = r.Mi;
          if (this.cm) { const w = Mo.versEcran(this.cm, [24, 20]), l = Mo.versLocal(Mi, w); avance = Math.abs(l[0] - 24); if (avance > E.foulee) avance = 0; }
        }
      }
      this.cm = M;
      if (M) this.phase += avance / E.foulee;
      for (const L of E.P) {
        const pi = this.pieds[L.id], repos = L.t;
        if (M) {
          const u = ((this.phase + L.groupe) % 1 + 1) % 1, APPUI = .5;
          if (u < APPUI) {
            if (!pi.appui) { pi.plante = Mo.versEcran(M, e.pieds[L.id]); pi.appui = true; }
            e.pieds[L.id] = Mo.versLocal(Mi, pi.plante);
          } else {
            if (pi.appui) { pi.leve = e.pieds[L.id].slice(); pi.appui = false; pi.plante = null; }
            const v = (u - APPUI) / (1 - APPUI), cible = [repos[0] + this.sens * E.foulee * .25, repos[1]];
            const p = lerp2(pi.leve || repos, cible, lisse(v));
            e.pieds[L.id] = [p[0], p[1] - 2.6 * Math.sin(Math.PI * v)];
          }
        } else {
          if (pi.appui || pi.leve) Object.assign(pi, { plante: null, leve: null, appui: false });
          const p = e.pieds[L.id], k = fige ? 1 : 1 - Math.exp(-dt / .1);
          e.pieds[L.id] = [lerp(p[0], repos[0], k), lerp(p[1], repos[1], k)];
        }
      }
    }
    dessiner() {
      const e = this.e, g = geometrie(this.E, e);
      this.el.style.transform = `translate3d(${(this.x * 100).toFixed(1)}%, 0, 0)`;
      this.corpsEl.setAttribute("transform", g.corps);
      for (const [id, p] of Object.entries(g.pattes)) { const o = this.pEl[id]; o.t.setAttribute("d", p.d); o.c.setAttribute("d", p.d); o.poils.setAttribute("d", p.poils); o.j.setAttribute("d", p.j); }
      // pédoncules : dressés (0°), couchés dans leur rainure (± 62°), ou tendus en guet
      this.yeuxEl.forEach((y, k) => {
        const [bx, by] = this.E.yeux[k], a = (1 - Math.min(1, e.yeux)) * 62 * (k ? 1 : -1), s = e.yeux > 1 ? 1 + (e.yeux - 1) * .6 : 1;
        y.setAttribute("transform", `rotate(${r1(a)} ${bx} ${by}) translate(${bx} ${by}) scale(1 ${r1(s * 100) / 100}) translate(${-bx} ${-by})`);
      });
      const [px, py] = this.E.pinceD, [qx, qy] = this.E.pinceG;
      this.pinceD.setAttribute("transform", `rotate(${r1(e.pince)} ${px} ${py})`);
      this.pinceG.setAttribute("transform", `rotate(${r1(e.pinceG)} ${qx} ${qy})`);
      if (this.doigtEl) this.doigtEl.setAttribute("transform", `rotate(${r1(-e.doigt)} ${this.espece === "fantome" ? "41.6 15.2" : "44 14"})`);
      this.trouEl.setAttribute("opacity", r1(e.trou * 10) / 10);
      this.grainsEl.setAttribute("opacity", r1(e.grains * 10) / 10);
      this.ombreEl.setAttribute("opacity", r1((1 - e.fond / 19 * .8) * 10) / 10);
    }
  }

  // les crabes du décor : <div class="phb-crabe js" data-crabe="fantome|violoniste">
  function animer(racine) {
    for (const el of racine.querySelectorAll("[data-crabe]:not([data-vu])")) {
      el.setAttribute("data-vu", "");
      const c = new Crabe(el, el.dataset.crabe);
      Mo.ajouter(c);
      Mo.sur(c, () => c.dessiner());
    }
  }

  window.PhilibertCrabes = { svg, animer, ESPECES, Crabe };
})();
