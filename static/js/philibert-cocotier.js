"use strict";
/* La couronne du cocotier de l'île, animée par le moteur commun (js/philibert-moteur.js).

   Chaque palme est une chaîne de 6 os le long de sa nervure (la courbe de la palme au repos) : les os sont des groupes
   SVG imbriqués, chacun tourne autour de son articulation, et emporte ses folioles et la suite de la palme. Chaque os
   a un ressort peu amorti, plus souple vers la pointe : la palme ploie, se balance et se rattrape.
   Le vent de l'île (--vd, --vf sur .phb-decor) couche les palmes du côté où il souffle ; des rafales arrivent au hasard
   (plus souvent et plus fort quand le vent forcit), traversent la couronne dans le sens du vent (les palmes au vent
   d'abord), et les folioles frémissent. Les palmes horizontales montent et descendent doucement ; la palme sèche,
   plus raide, pend ; les noix se balancent ; toute la couronne penche un peu. 30 images/s (20 par vent faible).
   Quand Philibert dort sur la couronne, les palmes qui le portent bougent à peine.
   Sur l'île : <svg class="phb-l phb-palmes js" data-cocotier>, animé par PhilibertCocotier.animer(décor) ;
   « Animations naturelles » décoché : l'ancienne couronne (PhilibertNature.couronne) balancée en CSS. */
(() => {
  const Mo = window.PhilibertMoteur, N = window.PhilibertNature;
  if (!Mo || !N) return;
  const { ressort, borne, lisse } = Mo;
  const r1 = n => Math.round(n * 10) / 10;
  const pt = p => `${r1(p[0])} ${r1(p[1])}`;
  const qz = (A, K, B, t) => [(1 - t) * (1 - t) * A[0] + 2 * (1 - t) * t * K[0] + t * t * B[0], (1 - t) * (1 - t) * A[1] + 2 * (1 - t) * t * K[1] + t * t * B[1]];
  const qzd = (A, K, B, t) => [2 * (1 - t) * (K[0] - A[0]) + 2 * t * (B[0] - K[0]), 2 * (1 - t) * (K[1] - A[1]) + 2 * t * (B[1] - K[1])];
  const unit = v => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
  const OS = 6;

  // ---------------- une palme en 6 os (même dessin que PhilibertNature.palme, découpé) ----------------
  function palme(C, ang, L, droop, coul, o = {}) {
    const a = ang * Math.PI / 180, dir = [Math.cos(a), Math.sin(a)];
    const T = [C[0] + dir[0] * L, C[1] + dir[1] * L + L * droop];
    const K = [C[0] + dir[0] * L * .55, C[1] + dir[1] * L * .55 - L * .1];
    const n = o.n || 24, rnd = N.alea(o.graine || Math.round(ang * 7 + L));
    const A = Array(OS).fill(""), B = Array(OS).fill("");
    for (let i = 2; i <= n; i++) {
      const s = i / n, p = qz(C, K, T, s), d = unit(qzd(C, K, T, s)), b = Math.min(OS - 1, Math.floor(s * OS - 1e-9));
      for (const side of [-1, 1]) {
        if (o.sec && rnd() < .3) continue;
        const nrm = [-d[1] * side, d[0] * side];
        const dl = unit([nrm[0] * .78 + d[0] * .5, nrm[1] * .78 + d[1] * .5 + (o.sec ? 1.1 : .7)]);
        const len = L * (o.court || .3) * Math.pow(Math.sin(Math.PI * (s * .86 + .1)), .7) * (1 - s * .2) * (.85 + rnd() * .3);
        const tip = [p[0] + dl[0] * len, p[1] + dl[1] * len + len * .1];
        const mid = [p[0] + dl[0] * len * .5, p[1] + dl[1] * len * .5 + len * .1];
        const pp = [-dl[1], dl[0]], w = 1.2 + len * .055;
        const seg = `M${pt(p)} Q${pt([mid[0] + pp[0] * w, mid[1] + pp[1] * w])} ${pt(tip)} Q${pt([mid[0] - pp[0] * w * .6, mid[1] - pp[1] * w * .6])} ${pt(p)} Z `;
        if ((side < 0) === (dir[0] >= 0)) A[b] += seg; else B[b] += seg;
      }
    }
    const J = [], os = [];
    for (let j = 0; j <= OS; j++) J.push(qz(C, K, T, j / OS));
    let html = "";
    for (let j = 0; j < OS; j++) {
      const P = [0, 1, 2, 3].map(k => qz(C, K, T, (j + k / 3) / OS));
      const ep = (o.epais || 2.2) * (1 - .45 * j / OS);
      const v = unit([J[j + 1][0] - J[j][0], J[j + 1][1] - J[j][1]]);
      os.push({ J: J[j], v });
      html += `<g data-o="${pt(J[j])}" transform="rotate(0 ${pt(J[j])})"><path data-c="b" d="${B[j]}" fill="${coul[1]}"/><path data-c="a" d="${A[j]}" fill="${coul[0]}"/>
        <path d="M${P.map(pt).join(" L")}" stroke="${coul[2]}" stroke-width="${r1(ep * 10) / 10}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    return { html: `<g class="pc-palme"${o.sec ? " data-sec" : ""}>${html}${"</g>".repeat(OS)}</g>`, os, T };
  }

  // la couronne (mêmes palmes que l'ancienne) : palmes du fond, palme sèche, bourre, noix, palmes de devant
  function couronne(C, P, id) {
    const f = P.palmes, k = P.echelle || 1;
    const fond = [[-100, 92, .28], [-58, 108, .36], [-132, 104, .36], [-18, 118, .55], [-166, 116, .55]];
    const devant = [[-78, 100, .3], [-38, 124, .55], [-146, 122, .55], [6, 128, .62], [-188, 122, .7], [-8, 104, .95], [-172, 98, .95]];
    const g = (L, sc) => L.map(([a, l, d], i) => palme(C, a, l * k, d, sc ? [f[1], f[3], f[4]] : [f[0], f[1], f[2]], { graine: i * 31 + (sc ? 7 : 3) }).html).join("");
    const seche = palme([C[0] + 2, C[1] + 6], 104, 70 * k, .05, [P.sec[0], P.sec[1], P.sec[1]], { sec: true, court: .22, n: 16, graine: 5 }).html;
    const noix = [[-8, 10, 9, 1], [8, 12, 9, 0], [0, 17, 8.4, 1], [-15, 16, 7.8, 0], [14, 5, 7.6, 1]].map(([dx, dy, r, brun], i) =>
      `<circle cx="${C[0] + dx}" cy="${C[1] + dy}" r="${r}" fill="url(#${id}-${brun ? "nb" : "nv"})"/>${i % 2 ? "" : `<ellipse cx="${C[0] + dx - r * .3}" cy="${C[1] + dy - r * .35}" rx="${r * .32}" ry="${r * .22}" fill="#fff" opacity=".22"/>`}`).join("");
    return `<defs><radialGradient id="${id}-nb" cx=".38" cy=".32" r=".7"><stop offset="0" stop-color="${P.noix[0]}"/><stop offset="1" stop-color="${P.noix[1]}"/></radialGradient>
        <radialGradient id="${id}-nv" cx=".38" cy=".32" r=".7"><stop offset="0" stop-color="${P.noix[2]}"/><stop offset="1" stop-color="${P.noix[3]}"/></radialGradient></defs>
      <g class="pc-tout" data-c="${C.join(" ")}">${g(fond, true)}${seche}
      <path d="M${C[0] - 9} ${C[1] + 4} q9 -9 18 0 q-2 7 -9 9 q-7 -2 -9 -9 Z" fill="${P.sec[1]}"/>
      <g class="pc-noix">${noix}</g>${g(devant, false)}</g>`;
  }

  // ---------------- le cocotier vivant ----------------
  class Cocotier {
    constructor(svg) {
      this.svg = svg; this.tout = svg.querySelector(".pc-tout");
      this.C = this.tout.dataset.c.split(" ").map(Number);
      this.noix = svg.querySelector(".pc-noix");
      this.palmes = [...svg.querySelectorAll(".pc-palme")].map((g, i) => {
        const os = [], sec = g.hasAttribute("data-sec");
        let el = g.querySelector(":scope > g[data-o]");
        while (el) {
          os.push({ el, J: el.dataset.o.split(" ").map(Number), a: el.querySelector(':scope > [data-c="a"]'), b: el.querySelector(':scope > [data-c="b"]'), s: { x: 0, v: 0 }, ecrit: "" });
          el = el.querySelector(":scope > g[data-o]");
        }
        os.forEach((o, j) => { const q = os[j + 1] ? os[j + 1].J : o.J; o.v = unit([q[0] - o.J[0], q[1] - o.J[1]]); });
        const bout = os[os.length - 1];
        return { os, sec, i, x: (bout.J[0] + os[0].J[0]) / 2, frein: 1, ph: i * 1.7 };
      });
      this.racine = { x: 0, v: 0 }; this.balNoix = { x: 0, v: 0 };
      this.t = Math.random() * 20; this.rafales = []; this.prochaine = 2; this.vd = 1; this.vf = .3; this.ventT = 0; this.persoT = 0;
      this.sale = true;
    }
    vivant() { return this.svg.isConnected; }
    visible() { return this.svg.getClientRects().length > 0; }
    cadence() { return this.vf > .25 ? 30 : 20; }
    fin() {}
    // les rafales : montée en 0,5 s, retombée en 1,8 s
    rafale(t) {
      let g = 0;
      for (const r of this.rafales) { const u = t - r.t0; if (u > 0 && u < 2.3) g += r.a * (u < .5 ? lisse(u / .5) : 1 - lisse((u - .5) / 1.8)); }
      return g;
    }
    pas(dt, fige) {
      this.t += dt;
      if (!(this.ventT > 0)) {
        const deco = this.svg.closest(".phb-decor"), cs = deco && getComputedStyle(deco);
        this.vd = cs ? parseFloat(cs.getPropertyValue("--vd")) || 1 : 1; this.vf = cs ? parseFloat(cs.getPropertyValue("--vf")) || .3 : .3; this.ventT = 1;
      }
      this.ventT -= dt;
      if (!(this.persoT > 0)) {                             // Philibert dort-il sur la couronne ? (centre de son corps, en unités du dessin)
        this.persoT = .5;
        const sc = this.svg.closest(".phb-scene"), p = sc && sc.querySelector(".phb-perso");
        const x = p ? parseFloat(p.style.getPropertyValue("--x")) : NaN, y = p ? parseFloat(p.style.getPropertyValue("--y")) : NaN;
        // son corps : un segment du bout du museau à la base de la queue (le dessin fait 17 % de large)
        const A = [(x + 2) * 10, (y - 4) * 5], Bc = [(x + 15) * 10, (y - 7) * 5];
        const dseg = q => { const ab = [Bc[0] - A[0], Bc[1] - A[1]], u = borne(((q[0] - A[0]) * ab[0] + (q[1] - A[1]) * ab[1]) / (ab[0] ** 2 + ab[1] ** 2), 0, 1); return Math.hypot(q[0] - A[0] - u * ab[0], q[1] - A[1] - u * ab[1]); };
        const sur = isFinite(x) && isFinite(y) && Math.abs(Bc[0] - this.C[0]) < 160 && Math.abs(Bc[1] - this.C[1]) < 60;
        for (const P of this.palmes) {
          let d = 1e9;
          if (sur) for (const o of P.os.slice(3)) d = Math.min(d, dseg(o.J));   // (toutes partent de la cime : on regarde la moitié extérieure)
          P.frein = sur ? borne((d - 8) / 24, .25, 1) : 1;
        }
      }
      const vd = this.vd, vf = this.vf, t = this.t;
      if (!fige && t > this.prochaine) {
        this.rafales = this.rafales.filter(r => t - r.t0 < 3);
        this.rafales.push({ t0: t, a: (.5 + Math.random() * .6) * (.5 + vf) });
        this.prochaine = t + (3 + Math.random() * 6) / (.4 + vf);
      }
      for (const P of this.palmes) {
        // la rafale arrive d'abord sur les palmes au vent
        const tl = t - (P.x - this.C[0]) * vd / 350, g = fige ? 0 : this.rafale(tl) + .18 * Math.sin(tl * .7 + P.i * .3);
        const W = vd * (vf * (.55 + .6 * g) + .05);
        const B = fige ? 0 : (vf + .1) * .8 * Math.sin(t * (1.1 + .13 * P.i) + P.ph);
        const n = P.os.length;
        P.os.forEach((o, j) => {
          // couché par le vent : un angle qui déplace l'os dans le sens du vent ; haut-bas : un angle qui le fait descendre
          const cible = (W * -o.v[1] * 8 + B * o.v[0] * 3) * (.4 + j / n) * P.frein * (P.sec ? .5 : 1);
          if (fige) { o.s.x = cible; o.s.v = 0; } else ressort(o.s, cible, (8 - 4 * j / n) * (P.sec ? 1.3 : 1), dt, .28);
          o.fr = fige || j < 3 ? 0 : vf * (.4 + g) * 2.2 * Math.sin(t * (8 + P.i * .7 + j) + P.i + j) * P.frein;   // (les folioles du bout)
        });
      }
      const Wr = vd * vf * 1.4;
      if (fige) { this.racine.x = Wr; this.balNoix.x = 0; } else {
        ressort(this.racine, Wr * (1 + .4 * this.rafale(t)), 3, dt, .5);
        ressort(this.balNoix, -this.racine.v * .25 + (vf + .1) * 2 * Math.sin(t * 1.9), 5, dt, .25);
      }
    }
    dessiner() {
      const C = this.C;
      this.tout.setAttribute("transform", `rotate(${this.racine.x.toFixed(2)} ${C[0]} ${C[1] + 40})`);
      this.noix.setAttribute("transform", `rotate(${this.balNoix.x.toFixed(2)} ${C[0]} ${C[1]})`);
      for (const P of this.palmes) for (const o of P.os) {
        const tr = `rotate(${o.s.x.toFixed(2)} ${o.J[0]} ${o.J[1]})`;
        if (tr !== o.ecrit) { o.el.setAttribute("transform", tr); o.ecrit = tr; }
        const f = (o.fr || 0).toFixed(1);
        if (f !== o.fe) { o.a.setAttribute("transform", `rotate(${f} ${o.J[0]} ${o.J[1]})`); o.b.setAttribute("transform", `rotate(${-f} ${o.J[0]} ${o.J[1]})`); o.fe = f; }
      }
    }
  }

  function animer(racine) {
    for (const el of racine.querySelectorAll("svg[data-cocotier]:not([data-vu])")) {
      el.setAttribute("data-vu", "");
      const c = new Cocotier(el);
      Mo.ajouter(c);
      Mo.sur(c, () => { c.pas(0, Mo.fige()); c.dessiner(); });
    }
  }

  window.PhilibertCocotier = { couronne, palme, animer, Cocotier };
})();
