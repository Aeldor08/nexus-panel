"use strict";
/* Les crabes de l'île, animés par le moteur commun (js/philibert-moteur.js) comme Philibert.

   Deux espèces, vues de face (viewBox 48 × 32, le sable à y = 29,6), choisies en quatre tours de propositions,
   dessinées d'après l'anatomie des vrais crabes :
   - crabe fantôme (Ocypode), « lisse » : carapace dorée, très longs pédoncules surmontés de gros yeux noirs (avec la
     petite corne), pinces blanches inégales tenues repliées devant la bouche. Il trottine, sprinte (penché vers où il
     va, yeux couchés dans leur rainure), s'arrête net, guette les yeux dressés et les pinces levées en se pinçant les
     doigts, creuse et s'enfouit (seuls les yeux dépassent), puis ressort ;
   - crabe violoniste (Uca) mâle : carapace bleu-vert tachetée, une très grande pince orange aux doigts blancs. Il fait
     signe en douceur : la pince se déplie d'un seul geste (épaule, coude, poignet qui tourne la pince vers le haut),
     s'ouvre et se referme une à trois fois en haut, redescend et se replie ; chaque vague est différente (durée,
     hauteur, pause, parfois deux d'affilée) ; il mange avec la petite pince ; petits pas de côté.
   Membres d'un seul tenant (contour lisse qui s'affine jusqu'à la griffe pointue, reflet fin), sans ronds aux
   articulations ; chaque patte a sa cinématique inverse à deux os (genou vers le haut) ; marche de côté en deux
   groupes de quatre pattes (pied levé en arc, puis planté pendant que le corps passe) ; les pattes passent derrière
   le corps. Cerveau : états à durées enchaînés au hasard ; il fuit quand Philibert approche (position publiée par
   son squelette).
   Sur l'île : <div class="phb-crabe js" data-crabe="fantome"> (ou phb-violon) ; PhilibertCrabes.animer(décor) les
   anime. PhilibertCrabes.svg(espèce, id) donne aussi le dessin au repos (images de la course). */
(() => {
  const Mo = window.PhilibertMoteur;
  if (!Mo) return;
  const { lerp, lisse, borne, approche, cles, Cerveau } = Mo;
  const SOL = 29.6, ECH = { fantome: .72, violoniste: .78 };   // dessiné autour de (0, 0) = sol ; posé en (24, SOL) à cette échelle
  const P = (x, y) => `${x.toFixed(2)} ${y.toFixed(2)}`;

  // ---------------- les deux espèces (comportements) ----------------
  const ESPECES = {
    fantome: {
      foulee: 3.8, vitesse: { trotte: 1, sprint: 3.6 },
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
      foulee: 2.8, vitesse: { trotte: .9, sprint: 3 },
      cerveau: {
        repos: { duree: [1.5, 3.5], suite: { signe: .45, mange: .25, trotte: .2, repos: .1 } },
        signe: { duree: [5, 9], suite: { repos: .5, mange: .3, trotte: .2 } },
        mange: { duree: [2.5, 5], suite: { repos: .5, signe: .5 } },
        trotte: { duree: [.4, 1.2], suite: { repos: .6, signe: .4 } },
        sprint: { duree: [.3, .6], suite: { repos: 1 } },
        guette: { duree: [1, 2], suite: { repos: 1 } },
      },
    },
  };

  // ---------------- le dessin ----------------
  let LISSE = { trait: .4, reflet: .3 };
  // un membre d'un seul tenant : contour lisse autour de la ligne des articles (épaisseur w à chaque point, 0 = pointe),
  // courbes douces aux articulations ; un reflet fin le long du bord du haut
  function membre(pts, ws, fill, trait) {
    const n = pts.length, G = [], D = [];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
      const nx = -dy / L, ny = dx / L, w = ws[i] / 2;
      G.push([pts[i][0] + nx * w, pts[i][1] + ny * w]); D.push([pts[i][0] - nx * w, pts[i][1] - ny * w]);
    }
    const lis = (A) => { let d = `${P(...A[0])}`; for (let i = 1; i < A.length - 1; i++) { const m = [(A[i][0] + A[i + 1][0]) / 2, (A[i][1] + A[i + 1][1]) / 2]; d += ` Q${P(...A[i])} ${P(...m)}`; } return d + ` L${P(...A[A.length - 1])}`; };
    const Dr = D.slice().reverse(), r0 = (ws[0] / 2).toFixed(2);
    const reflet = G.slice(0, -1).map((g, i) => [lerp(g[0], pts[i][0], .45), lerp(g[1], pts[i][1], .45)]);
    return `<path d="M${lis(G)} L${lis(Dr)} A${r0} ${r0} 0 0 1 ${P(...G[0])} Z" fill="${fill}" stroke="${trait}" stroke-width="${LISSE.trait}" stroke-linejoin="round"/>${reflet.length > 1 ? `<path d="M${lis(reflet)}" stroke="#fff" stroke-width="${(ws[1] * .2).toFixed(2)}" fill="none" stroke-linecap="round" opacity="${LISSE.reflet}"/>` : ""}`;
  }
  // cinématique inverse à deux os : de la hanche à la cheville, genou vers le haut (et vers l'extérieur)
  function ik(hx, hy, cx, cy, L1, L2, side) {
    const dx = cx - hx, dy = cy - hy, d = Math.min(L1 + L2 - .01, Math.hypot(dx, dy)) || .01, a = Math.atan2(dy, dx);
    const b = Math.acos(borne((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
    const ang = a - side * b;
    return [hx + Math.cos(ang) * L1, hy + Math.sin(ang) * L1];
  }
  // une patte : hanche → genou → deux articles → cheville → griffe pointue jusqu'au pied posé
  function patte(o, hx, hy, fx, fy, side, i) {
    const k = 1 - i * .06, cx = fx - side * o.griffe * .35, cy = fy - o.griffe;
    const [kx, ky] = ik(hx, hy, cx, cy, o.cuisse * k, o.jambe * k, side);
    const mx = lerp(kx, cx, .5) + side * .3, my = lerp(ky, cy, .5), w = o.ep * k;
    return membre([[hx, hy], [kx, ky], [mx, my], [cx, cy], [fx, fy]], [w * 1.3, w * 1.05, w * .85, w * .6, 0], o.coul.patte, o.coul.trait);
  }
  // huit pattes, deux groupes alternés : le pied posé recule pendant que le corps avance, puis se lève en arc
  function pattes(o, ph, vit, dir, enf) {
    let s = "";
    for (const side of [-1, 1]) for (let i = 3; i >= 0; i--) {
      const grp = (i + (side > 0 ? 0 : 1)) % 2, p = ph + grp * Math.PI;
      const pas = Math.min(1, vit) * o.pas * (side === dir ? 1 : .8), lev = Math.max(0, Math.sin(p)) * pas * .55;
      s += patte(o, side * (o.hx - i * o.hdx), o.hy - i * .55 + enf, side * (o.fx + i * o.fdx) + Math.cos(p) * pas, -lev, side, i);
    }
    return s;
  }
  // une pince : bras (épaule → coude → poignet), paume, doigt fixe et doigt mobile (ouverture « ouv » en degrés) ;
  // la main est tournée d'un angle continu (rot), en miroir pour pointer vers le milieu au repos
  function pince(o, sx, sy, ex, ey, wx, wy, side, taille, ouv, coulP, coulD, rot = 0) {
    const t = o.coul.trait, wp = o.ep * 1.3 * taille, L = 5.2 * taille, H = 3.4 * taille;
    return membre([[sx, sy], [ex, ey], [wx, wy]], [wp, wp * .85, wp], o.coul.bras, t)
      + `<g transform="translate(${wx.toFixed(2)} ${wy.toFixed(2)}) rotate(${(rot * side).toFixed(1)}) scale(${-side} 1)">
      <path d="M0 ${-H / 2} C${L * .4} ${-H * .75} ${L} ${-H * .6} ${L} ${-H * .1} L${L} ${H * .2} C${L * .7} ${H * .62} ${L * .3} ${H * .62} 0 ${H / 2} Z" fill="${coulP}" stroke="${t}" stroke-width=".35"/>
      <path d="M${L} ${H * .2} C${L * 1.35} ${H * .3} ${L * 1.7} ${H * .1} ${L * 1.9} ${-H * .05} C${L * 1.6} ${-H * .02} ${L * 1.3} ${-H * .02} ${L} ${-H * .05} Z" fill="${coulD}" stroke="${t}" stroke-width=".3"/>
      <g transform="translate(${L} ${-H * .15}) rotate(${(-ouv).toFixed(1)})"><path d="M0 0 C${L * .35} ${-H * .35} ${L * .7} ${-H * .3} ${L * .95} ${H * .08} C${L * .65} ${-H * .02} ${L * .3} ${H * .05} 0 ${H * .22} Z" fill="${coulD}" stroke="${t}" stroke-width=".3"/></g>
      <path d="M${L * .15} ${-H * .3} C${L * .45} ${-H * .5} ${L * .75} ${-H * .45} ${L * .9} ${-H * .25}" stroke="#fff" stroke-width=".4" opacity=".55" fill="none"/></g>`;
  }
  const FANTOME = { cuisse: 9.6, jambe: 10.6, griffe: 2.4, ep: 1.9, hx: 9, hdx: .9, hy: -7.2, fx: 17.5, fdx: 3.6, pas: 3.8,
    coul: { patte: "#ecdcb6", trait: "#6a5032", bras: "#ecdcb6" }, lisse: { trait: .4, reflet: .3 } };
  const VIOLON = { cuisse: 7, jambe: 7.8, griffe: 1.8, ep: 1.25, hx: 6.8, hdx: .7, hy: -5.4, fx: 12.6, fdx: 2.8, pas: 2.8,
    coul: { patte: "#c89a72", trait: "#4a3a3a", bras: "#d8502a" }, lisse: { trait: .35, reflet: .35 } };
  const TACHES = [[-5, -1, .7], [-2, -3, .6], [2.6, -1.6, .7], [5.4, -2.6, .6], [0, 1.4, .6], [-6.6, 1.6, .5], [6, 1.2, .5]];

  // c = { ph, vit, dir, enf (0 … 7,6), yeux (0 couchés … 1 dressés), alerte (0 … 1), pinceG, pinceD (degrés), t }
  function fantome(u, c) {
    const o = FANTOME, by = -9 + c.enf;
    LISSE = o.lisse;
    const carap = `<path d="M-11.6 ${by + 4.6} L-12.8 ${by - 3.6} C-10 ${by - 7.2} 10 ${by - 7.2} 12.8 ${by - 3.6} L11.6 ${by + 4.6} C6 ${by + 6.6} -6 ${by + 6.6} -11.6 ${by + 4.6} Z" fill="url(#${u}-car)" stroke="${o.coul.trait}" stroke-width=".55"/>
      <path d="M-6.2 ${by - 3.4} q6.2 3 12.4 0 M0 ${by - 1.6} v3.6" stroke="#a88e66" stroke-width=".45" fill="none" opacity=".7"/>
      <path d="M-10.4 ${by - 4.4} C-6 ${by - 6.6} 6 ${by - 6.6} 10.4 ${by - 4.4}" stroke="#fff6e0" stroke-width=".8" fill="none" opacity=".75"/>
      <path d="M-7 ${by + 2.6} C-3 ${by + 4.4} 3 ${by + 4.4} 7 ${by + 2.6} L6 ${by + 5.4} C2 ${by + 6.4} -2 ${by + 6.4} -6 ${by + 5.4} Z" fill="#d6c094" opacity=".85"/>
      ${[-1.6, 0, 1.6].map((x, i) => `<path d="M${x} ${by + 3.6} v${(1.4 + Math.sin(c.t * 9 + i) * .4).toFixed(2)}" stroke="#9a8060" stroke-width=".6" stroke-linecap="round"/>`).join("")}`;
    // yeux : pédoncules qui se dressent pour guetter et se couchent dans leur rainure pour courir
    const oeil = (s) => { const bx = s * 4.4, ang = (1 - c.yeux) * 70 * s, L = 6.4, ex = bx + Math.sin(ang * Math.PI / 180) * L, ey = by - 4.6 - Math.cos(ang * Math.PI / 180) * L;
      return `<path d="M${P(bx, by - 4.4)} L${P(ex, ey)}" stroke="#dcc8a0" stroke-width="1.5" stroke-linecap="round"/>
        <g transform="translate(${ex.toFixed(2)} ${ey.toFixed(2)}) rotate(${ang.toFixed(1)})"><ellipse cx="0" cy="-1.4" rx="1.45" ry="2.5" fill="#241e14"/><ellipse cx="-.4" cy="-2.3" rx=".4" ry=".7" fill="#fff" opacity=".75"/><path d="M0 -3.8 L.2 -6" stroke="#241e14" stroke-width=".6" stroke-linecap="round"/></g>`; };
    // pinces repliées devant la bouche (la droite plus grosse) ; elles se lèvent quand il guette, se pincent parfois
    const lev = c.alerte * 3.4;
    return pattes(o, c.ph, c.vit, c.dir, c.enf) + carap + oeil(-1) + oeil(1)
      + pince(o, -7.6, by + 1.6, -10.4, by + 4.8 - lev, -6.8, by + 5.4 - lev, -1, .82, c.pinceG, "#fffaf0", "#fbf6ec")
      + pince(o, 7.6, by + 1.6, 10.8, by + 4.4 - lev, 7, by + 5.2 - lev, 1, 1.05, c.pinceD, "#fffaf0", "#fbf6ec");
  }
  // c = { ph, vit, dir, plonge, vague (0 repliée … 1 en haut), doigt (degrés), mange (0 … 1), t }
  function violon(u, c) {
    const o = VIOLON, by = -7 - c.plonge, m = c.mange, w = c.vague, rad = Math.PI / 180;
    LISSE = o.lisse;
    const carap = `<path d="M-9.4 ${by + 3.8} L-10.4 ${by - 3.2} C-8 ${by - 6} 8 ${by - 6} 10.4 ${by - 3.2} L9.4 ${by + 3.8} C5 ${by + 5.4} -5 ${by + 5.4} -9.4 ${by + 3.8} Z" fill="url(#${u}-vi)" stroke="#1e3a48" stroke-width=".5"/>
      ${TACHES.map(([x, y, r]) => `<circle cx="${x}" cy="${by + y}" r="${r}" fill="#e8f4f0" opacity=".75"/>`).join("")}
      <path d="M-8.4 ${by - 3.6} C-4 ${by - 5.6} 4 ${by - 5.6} 8.4 ${by - 3.6}" stroke="#d8f4f8" stroke-width=".7" fill="none" opacity=".7"/>
      ${[-1.2, 0, 1.2].map((x, i) => `<path d="M${x} ${by + 3} v${(1.1 + Math.sin(c.t * 9 + i) * .3).toFixed(2)}" stroke="#3a3a3a" stroke-width=".5" stroke-linecap="round"/>`).join("")}`;
    const oeil = (s) => `<path d="M${P(s * 2.8, by - 3.8)} L${P(s * 3.3, by - 10.4)}" stroke="#9aa8a8" stroke-width=".9" stroke-linecap="round"/><ellipse cx="${s * 3.3}" cy="${by - 11.4}" rx=".95" ry="1.5" fill="#1a1a1a"/><circle cx="${s * 3.1}" cy="${by - 12}" r=".3" fill="#fff"/>`;
    // la petite pince porte le sable à la bouche ; la grande se déplie d'un seul geste (épaule, coude, poignet)
    const pG = pince(o, -6.4, by + 2.4, -8.2, by + 5 - m * 3.6, -5.2, by + 5.2 - m * 4.6, -1, .38, m * 25, o.coul.patte, "#e8d0b0");
    const sx = 8.2, sy = by + 1.6, a1 = lerp(40, -72, w) * rad, ex = sx + Math.cos(a1) * 6.4, ey = sy + Math.sin(a1) * 6.4;
    const a2 = lerp(152, -38, w) * rad, wx = ex + Math.cos(a2) * 4.6, wy = ey + Math.sin(a2) * 4.6;
    return pattes(o, c.ph, c.vit, c.dir, c.plonge) + carap + oeil(-1) + oeil(1) + pG + pince(o, sx, sy, ex, ey, wx, wy, 1, 2.1, c.doigt, `url(#${u}-pi)`, "#fff8ee", w * 125);
  }
  const REPOS = { ph: 0, vit: 0, dir: 1, enf: 0, yeux: 1, alerte: 0, pinceG: 0, pinceD: 0, t: 0, plonge: 0, vague: 0, doigt: 0, mange: 0 };
  const dessin = (espece, u, c) => `<g transform="translate(24 ${SOL}) scale(${ECH[espece]})">${espece === "fantome" ? fantome(u, c) : violon(u, c)}</g>`;

  function svg(espece, id) {
    const sable = espece === "fantome" ? "#dcc79c" : "#cdb38a";
    return `<svg viewBox="0 0 48 32" aria-hidden="true" class="cr-svg" data-espece="${espece}"><defs>
        <radialGradient id="${id}-o"><stop offset="0" stop-color="#3b2a12" stop-opacity=".32"/><stop offset="1" stop-color="#3b2a12" stop-opacity="0"/></radialGradient>
        <linearGradient id="${id}-car" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8e4b4"/><stop offset="1" stop-color="#c8a874"/></linearGradient>
        <linearGradient id="${id}-vi" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4ab0b8"/><stop offset="1" stop-color="#2a6a80"/></linearGradient>
        <linearGradient id="${id}-pi" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffa060"/><stop offset="1" stop-color="#d8401a"/></linearGradient>
        <clipPath id="${id}-s"><rect x="-30" y="-30" width="110" height="${SOL + 30}"/></clipPath></defs>
      <ellipse class="cr-ombre" cx="24" cy="${SOL + .2}" rx="18" ry="2.2" fill="url(#${id}-o)"/>
      <g class="cr-trou" opacity="0"><ellipse cx="24" cy="${SOL}" rx="7.5" ry="1.6" fill="#6e5a3a"/><path d="M14 29.8 C16 27.4 19 26.8 21 28.2 M34 29.8 C32 27.4 29 26.8 27 28.2" stroke="${sable}" stroke-width="2.4" fill="none" stroke-linecap="round"/></g>
      <g class="cr-grains" opacity="0">${[[13, 27, .9], [35, 26, .8], [10, 24.6, .6], [38, 24.4, .7], [16, 23, .5], [32, 22.6, .55]].map(([x, y, rr]) => `<circle cx="${x}" cy="${y}" r="${rr}" fill="${sable}"/>`).join("")}</g>
      <g clip-path="url(#${id}-s)"><g class="cr-tout" data-u="${id}">${dessin(espece, id, REPOS)}</g></g></svg>`;
  }

  // ---------------- un crabe vivant ----------------
  class Crabe {
    constructor(el, espece) {
      this.el = el; this.E = ESPECES[espece]; this.espece = espece;
      this.svg = el.querySelector("svg"); this.tout = this.svg.querySelector(".cr-tout"); this.u = this.tout.dataset.u;
      this.trouEl = this.svg.querySelector(".cr-trou"); this.grainsEl = this.svg.querySelector(".cr-grains"); this.ombreEl = this.svg.querySelector(".cr-ombre");
      this.c = { ...REPOS };
      this.x = 0; this.sens = Math.random() < .5 ? -1 : 1; this.vit = 0; this.ph = 0;
      this.yeux = 1; this.fond = 0; this.trou = 0; this.grains = 0;
      this.min = parseFloat(el.dataset.min || -3); this.max = parseFloat(el.dataset.max || 3);   // en largeurs de crabe
      this.cerveau = new Cerveau(this.E.cerveau, "repos");
      this.t = 0; this.fuiteFin = 0; this.vg = null; this.tv = 0; this.sale = true;
    }
    vivant() { return this.el.isConnected; }
    visible() { return Mo.visible(this.el); }
    cadence() { return this.vit > 2 ? 60 : this.vit > .05 || ["creuse", "sort", "signe", "mange", "guette"].includes(this.cerveau.etat) ? 30 : 12; }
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
      const E = this.E, C = this.cerveau, c = this.c;
      if (fige) { this.vit = 0; this.fond = C.etat === "enfoui" ? 19 : 0; return; }
      if (this.t > this.fuiteFin && C.etat !== "enfoui" && C.etat !== "creuse") {
        const m = this.menace();
        if (m) { this.sens = m; C.aller("sprint"); C.fin = .8; this.fuiteFin = this.t + 4; this.fuite = true; }
      }
      const etat = C.pas(dt);
      if (C.nouveau) {
        if (etat === "trotte" || (etat === "sprint" && !this.fuite)) this.sens = Math.random() < .5 ? -1 : 1;
        if (etat === "sort" || etat === "repos") this.fuite = false;
        if (etat === "signe") this.vg = null;
      }
      // reste sur son bout de plage
      if (this.x <= this.min) this.sens = 1; else if (this.x >= this.max) this.sens = -1;
      const cible = etat === "trotte" ? E.vitesse.trotte : etat === "sprint" ? E.vitesse.sprint : 0;
      this.vit = approche(this.vit, cible, etat === "sprint" ? .06 : .12, dt);          // il démarre vite et s'arrête net
      if (this.vit < .02 && !cible) this.vit = 0;
      this.x = borne(this.x + this.sens * this.vit * dt, this.min, this.max);
      // la démarche suit l'avancée : un tour de pas (2π) pour une foulée parcourue (en unités du dessin)
      this.ph += this.vit * dt * (48 / ECH[this.espece]) / (2 * E.foulee / Math.PI);
      // enfouissement, trou, sable projeté
      this.fond = approche(this.fond, etat === "creuse" ? 19 * lisse(C.avance) : etat === "enfoui" ? 19 : etat === "sort" ? 19 * (1 - lisse(C.avance)) : 0, .08, dt);
      this.trou = approche(this.trou, ["creuse", "enfoui", "sort"].includes(etat) ? 1 : 0, .4, dt);
      this.grains = etat === "creuse" || etat === "sort" ? .5 + .5 * Math.sin(this.t * 22) : approche(this.grains, 0, .1, dt);
      Object.assign(c, { ph: this.ph, vit: Math.min(1.6, this.vit * .9), dir: this.sens, t: this.t });
      if (this.espece === "fantome") {
        const dresse = { guette: 1, enfoui: 1, sort: 1, creuse: .3 }[etat] ?? (this.vit > 2 ? 0 : this.vit > .3 ? .5 : 1);
        this.yeux = approche(this.yeux, dresse, .12, dt);
        c.yeux = this.yeux; c.enf = this.fond / 19 * 7.6;
        c.alerte = approche(c.alerte, etat === "guette" ? 1 : 0, .15, dt);
        c.pinceD = etat === "guette" ? 30 * Math.max(0, Math.sin(this.t * 7)) : approche(c.pinceD, 0, .1, dt);
        c.pinceG = etat === "guette" ? 22 * Math.max(0, Math.sin(this.t * 7 + 1.4)) : approche(c.pinceG, 0, .1, dt);
        if (etat === "creuse") { c.vit = .6; c.dir = this.t % 1 < .5 ? 1 : -1; this.ph += dt * 22; }
      } else {
        if (etat === "signe") {
          // chaque vague tire sa durée, sa hauteur, son nombre d'ouvertures de pince et la pause qui suit
          if (!this.vg || this.tv >= this.vg.tot) { const per = 2.2 + Math.random() * 1.4; this.vg = { per, h: .72 + Math.random() * .28, n: 1 + Math.floor(Math.random() * 3), tot: per + (Math.random() < .3 ? 0 : .3 + Math.random() * 1.4), haut: .14 + Math.random() * .1 }; this.tv = 0; }
          this.tv += dt;
          const g = this.vg, q = Math.min(1, this.tv / g.per), monte = .38, fin = monte + g.haut, desc = .34;
          const doux = x => x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
          c.vague = g.h * (q < monte ? doux(q / monte) : q < fin ? 1 : q < fin + desc ? 1 - doux((q - fin) / desc) : 0);
          const ouv = q < monte ? doux(q / monte) : q < fin ? .55 + .45 * Math.cos(((q - monte) / g.haut) * Math.PI * 2 * g.n) : q < fin + desc ? 1 - doux((q - fin) / desc) : 0;
          c.doigt = Math.max(0, ouv) * 22;
          c.plonge = q >= fin && q < fin + desc ? .22 * Math.sin((q - fin) / desc * Math.PI) : 0;
        } else { c.vague = approche(c.vague, 0, .15, dt); c.doigt = approche(c.doigt, 0, .15, dt); c.plonge = 0; }
        c.mange = etat === "mange" ? Math.sin(((this.t / .85) % 1) * Math.PI) : approche(c.mange, 0, .1, dt);
      }
    }
    dessiner() {
      this.el.style.transform = `translate3d(${(this.x * 100).toFixed(1)}%, 0, 0)`;
      this.tout.innerHTML = dessin(this.espece, this.u, this.c);
      this.trouEl.setAttribute("opacity", Math.round(this.trou * 10) / 10);
      this.grainsEl.setAttribute("opacity", Math.round(this.grains * 10) / 10);
      this.ombreEl.setAttribute("opacity", Math.round((1 - this.fond / 19 * .8) * 10) / 10);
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
