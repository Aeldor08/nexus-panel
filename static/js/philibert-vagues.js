"use strict";
/* La houle de l'île : un calque <canvas> animé par le moteur commun (js/philibert-moteur.js), 30 images/s.

   Des trains de houle arrivent de l'horizon : chaque crête est une longue ligne en perspective (fine, serrée et pâle
   au loin ; épaisse, espacée et contrastée près de nous), éclairée sur le dessus, avec son creux sombre devant ; elle
   est faite de groupes de vagues (plus hautes par endroits, interrompues ailleurs) et dérive avec le vent.
   En entrant dans le lagon (eau peu profonde), la crête s'efface ; elle se dresse et **déferle autour de l'île** :
   une ligne d'écume qui se resserre sur la plage, frangée d'embruns poussés par le vent, et qui passe la main au
   ressac (.phb-lame, cycle CSS de 6,5 s) au moment où la lame monte sur le sable : la houle suit l'horloge du ressac.
   Une vague par cycle de ressac ; six crêtes visibles à la fois.
   Sur l'île : <canvas class="phb-l phb-houle" data-houle>, animé par PhilibertVagues.animer(décor) ; couleurs
   passées en data-* (crête, creux, écume, nuit). Coordonnées du dessin : celles de la scène (1000 × 500). */
(() => {
  const Mo = window.PhilibertMoteur;
  if (!Mo) return;
  const { borne, lisse, lerp } = Mo;
  const CYCLE = 6.5, VAGUES = 6, HORIZON = 251;
  // le contour de l'île (le même que la plage de js/philibert-ile.js), échantillonné une fois
  const ILE_S = [[[108, 500], [138, 404], [262, 352], [470, 342]], [[470, 342], [560, 338], [640, 340], [702, 352]], [[702, 352], [800, 372], [868, 418], [894, 500]]];
  const bz = (s, t) => { const u = 1 - t; return [0, 1].map(k => u * u * u * s[0][k] + 3 * u * u * t * s[1][k] + 3 * u * t * t * s[2][k] + t * t * t * s[3][k]); };
  const CONTOUR = [];
  for (let i = 0; i <= 150; i++) { const u = i / 150 * 3, s = ILE_S[Math.min(2, Math.floor(u))]; CONTOUR.push(bz(s, Math.min(1, u - Math.floor(u)))); }
  // bruit lisse à une dimension (valeurs au hasard aux entiers, interpolées)
  const H = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) { let x = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); H[i] = ((x ^ (x >>> 16)) >>> 0) / 4294967296; }
  const bruit = x => { const i = Math.floor(x), f = x - i, a = H[i & 1023], b = H[(i + 1) & 1023]; return a + (b - a) * f * f * (3 - 2 * f); };
  const rgba = (c, a) => `rgba(${c},${borne(a, 0, 1).toFixed(3)})`;

  class Houle {
    constructor(cv) {
      this.cv = cv; this.ctx = cv.getContext("2d");
      const d = cv.dataset;
      const rgb = (h, defaut) => /^#[0-9a-f]{6}$/i.test(h || "") ? [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(",") : defaut;
      this.crete = rgb(d.crete, "255,255,255"); this.creux = rgb(d.creux, "6,40,70"); this.ecume = rgb(d.ecume, "255,255,255");
      this.k = d.nuit ? .45 : 1;
      // la nuit : la lune (x, y, force) et la lanterne du phare (x, y du pied du rocher) se reflètent sur l'eau
      this.nuit = d.nuit != null;
      const nb = (v) => (v || "").split(",").map(Number);
      this.lune = d.lune ? nb(d.lune) : null; this.phare = d.phare ? nb(d.phare) : null;
      if (this.nuit) this.rides = Houle.rides();
      this.t = Math.random() * 100; this.tau = 0; this.cycles = 0; this.tauPrec = 0; this.vd = 1; this.vf = .3; this.ventT = 0; this.sale = true; this.taille = "";
    }
    // la mer de nuit : des rangées de petites rides en perspective (serrées et petites au loin, plus grandes près de
    // nous), chacune avec son clair (le ciel qui s'y reflète) et son sombre ; tirées une fois pour toutes
    static rides() {
      if (Houle._rides) return Houle._rides;
      let g = 7; const al = () => ((g = (g * 16807) % 2147483647) / 2147483647);
      const L = [];
      for (let i = 0; i < 46; i++) {
        const u = (i + .5) / 46, y = HORIZON + 1 + 249 * Math.pow(u, 2.1), zz = (y - HORIZON) / 249, n = Math.round(120 - 80 * zz), R = [];
        for (let j = 0; j < n; j++) R.push([(j + al() * .9) * 1020 / n - 10, (2 + zz * 22) * (.5 + al()), (.3 + zz * 2.6) * (.6 + al() * .8), al() < .55, (al() - .5) * zz * 4]);
        L.push({ y, zz, R, v: 1.6 + al() * 1.6, p: al() * 6.3, a: .6 + zz * 3.4 });
      }
      return (Houle._rides = L);
    }
    vivant() { return this.cv.isConnected; }
    visible() { return Mo.visible(this.cv); }
    // 30 images/s pour la houle (elle avance lentement) ; 60 pendant que la vague déferle et que la lame monte
    cadence() { return this.tau >= 5 || this.tau < 1 ? 60 : 30; }
    fin() {}
    pas(dt, fige) {
      this.t += dt;
      if (!(this.ventT > 0)) {
        const deco = this.cv.closest(".phb-decor"), cs = deco && getComputedStyle(deco);
        this.vd = cs ? parseFloat(cs.getPropertyValue("--vd")) || 1 : 1; this.vf = cs ? parseFloat(cs.getPropertyValue("--vf")) || .3 : .3; this.ventT = 1;
        this.lame = deco && deco.querySelector(".phb-lame");
      }
      this.ventT -= dt;
      // l'horloge du ressac (animation CSS de la lame) : la vague déferle juste avant que la lame monte sur le sable
      let tau = null;
      if (this.lame && this.lame.getAnimations) { const a = this.lame.getAnimations()[0]; if (a && a.currentTime != null) tau = (a.currentTime / 1000) % CYCLE; }
      this.tau = fige ? 2 : tau != null ? tau : (this.t % CYCLE);
      // cycles écoulés : chaque crête garde son dessin d'un cycle à l'autre (pas de saut quand le ressac recommence)
      if (this.tau < this.tauPrec - CYCLE / 2) this.cycles++;
      this.tauPrec = this.tau;
      // taille du calque (pixels de l'écran, au plus 1,5 par pixel CSS)
      const r = this.cv.getBoundingClientRect(), dpr = Math.min(1.5, devicePixelRatio || 1), w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
      if (w + "x" + h !== this.taille) { this.cv.width = w; this.cv.height = h; this.taille = w + "x" + h; }
    }
    dessiner() {
      const c = this.ctx, W = this.cv.width, Hh = this.cv.height;
      if (!W || !Hh) return;
      c.setTransform(W / 1000, 0, 0, Hh / 500, 0, 0);
      c.clearRect(0, 0, 1000, 500);
      c.lineCap = "butt";                                   // (pas de perles aux jointures)
      const tau = this.tau, vf = this.vf, vd = this.vd, K = this.k, derive = this.t * vd * (2 + 6 * vf);
      if (this.nuit && this.rides) this.dessinerNuit(c);
      // ---- les crêtes de houle ----
      // avancée d'une crête : 0 à l'horizon, 1 au bord de la scène ; elle atteint le lagon (≈ 0,55) quand le ressac
      // déferle. Chaque crête a son numéro n (qui ne change pas tant qu'elle est visible) : son dessin en dépend.
      const s = this.cycles + (tau - 5.2) / CYCLE, n0 = Math.ceil(-.55 * VAGUES - s - 1e-9);
      for (let n = n0; n < n0 + VAGUES; n++) {
        const u = (n + s) / VAGUES + .55;
        if (u < 0 || u >= 1) continue;
        const y0 = HORIZON + 249 * Math.pow(u, 2.1), pres = (y0 - HORIZON) / 249;
        const ep = .5 + pres * 4, haut = .4 + pres * 4 * (.6 + vf), entree = borne(u / .08, 0, 1);
        const pasX = 6 + pres * 10;
        let prec = null;
        for (let x = -10; x <= 1010; x += pasX) {
          const g = bruit((x + derive * 3) * .006 + n * 13.1), g2 = bruit((x - derive) * .02 + n * 5.7);
          const y = y0 - haut * (g - .5) * 2.6 + Math.sin(x * .017 + n * 2 + this.t * .3) * pres * 3.2 + (g2 - .5) * pres * 1.6;
          // dans le lagon (eau peu profonde), la crête s'efface
          const el = Math.hypot((x - 500) / 490, (y - 522) / 200), lagon = borne((el - .62) / .3, 0, 1);
          const a = entree * lagon * borne((g - .34) * 2.6, 0, 1) * (.55 + .45 * g2) * (.45 + .55 * pres) * K;
          if (prec && a > .02) {
            // le dos de la vague (le ciel s'y reflète), sa face vers nous (sombre), et la crête éclairée
            c.strokeStyle = rgba(this.crete, a * .1); c.lineWidth = ep * 5;
            c.beginPath(); c.moveTo(prec[0], prec[1] - ep * 2.6); c.lineTo(x, y - ep * 2.6); c.stroke();
            c.strokeStyle = rgba(this.creux, a * .32); c.lineWidth = ep * 4;
            c.beginPath(); c.moveTo(prec[0], prec[1] + ep * 2.2); c.lineTo(x, y + ep * 2.2); c.stroke();
            c.strokeStyle = rgba(this.creux, a * .4); c.lineWidth = ep * 1.4;
            c.beginPath(); c.moveTo(prec[0], prec[1] + ep); c.lineTo(x, y + ep); c.stroke();
            c.strokeStyle = rgba(this.crete, a * (.55 + .35 * vf)); c.lineWidth = ep * .75;
            c.beginPath(); c.moveTo(prec[0], prec[1]); c.lineTo(x, y); c.stroke();
          }
          prec = [x, y];
        }
      }
      // ---- la vague qui déferle autour de l'île, puis passe la main au ressac ----
      // de 5,2 s à la fin du cycle elle se resserre sur la plage ; elle s'efface pendant que la lame monte (0 à 0,9 s)
      let v = null;
      if (tau >= 5.2) v = (tau - 5.2) / (CYCLE - 5.2); else if (tau < .9) v = 1 + tau / .9;
      if (v != null) {
        const idB = tau >= 5.2 ? this.cycles : this.cycles - 1;   // (une même vague de part et d'autre du recommencement)
        const k = lisse(Math.min(1, v)), sx = lerp(1.06, 1.022, k), sy = lerp(1.2, 1.022, k);
        const fort = (v < 1 ? lisse(v) : 1 - lisse(v - 1)) * K;
        const P = CONTOUR.map(p => [500 + (p[0] - 500) * sx, 500 + (p[1] - 500) * sy]);
        // eau qui se soulève (bande claire) puis la ligne d'écume, frangée
        c.lineCap = "round"; c.strokeStyle = rgba(this.creux, fort * .3); c.lineWidth = 7; c.lineJoin = "round";       // le creux devant la lame
        c.beginPath(); P.forEach((p, i) => (i ? c.lineTo(p[0], p[1] - 5) : c.moveTo(p[0], p[1] - 5))); c.stroke();
        c.strokeStyle = rgba(this.ecume, fort * .3); c.lineWidth = 10;
        c.beginPath(); P.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke();
        for (let i = 1; i < P.length; i++) {
          const g = bruit(i * .35 + idB * 17.3), a = fort * borne((g - .2) * 1.6, 0, 1);
          if (a < .03 || P[i][1] > 498) continue;
          c.strokeStyle = rgba(this.ecume, a); c.lineWidth = 1.6 + 3.6 * g * (v < 1 ? .4 + .6 * v : 1);
          c.beginPath(); c.moveTo(P[i - 1][0], P[i - 1][1]); c.lineTo(P[i][0], P[i][1]); c.stroke();
        }
        // embruns : poussés vers le haut et dans le sens du vent
        if (v > .5 && v < 1.6) {
          const e = v < 1 ? (v - .5) / .5 : 1 - (v - 1) / .6;
          c.fillStyle = rgba(this.ecume, e * .6 * K);
          for (let i = 2; i < P.length - 2; i += 3) {
            if (bruit(i * 1.7 + 40) < .55) continue;
            const h = (bruit(i * 3.1) * 4 + 2) * (.6 + vf) * Math.min(1, v), dx = vd * vf * h * 1.5;
            c.beginPath(); c.ellipse(P[i][0] + dx, P[i][1] - h, .9 + bruit(i) * 1.2, .6, 0, 0, Math.PI * 2); c.fill();
          }
        }
      }
    }
  }

  // La nuit (d'après le comportement réel de la lumière sur l'eau) :
  // - les rides ondulent, chaque rangée à son rythme ; plus claires vers l'horizon (l'eau y reflète davantage le ciel) ;
  // - le chemin de lune n'est pas une image de la lune : ce sont des éclats posés sur les rides (chaque facette qui a la
  //   bonne pente renvoie la lune), répartis autour de la verticale de la lune, continus près de l'horizon, plus larges
  //   et séparés vers nous, plus étroits quand la lune est basse ; ils scintillent (tirage renouvelé ~10 fois par
  //   seconde) ; les plus vifs ont une petite lueur ; une lueur douce en éventail éclaire l'eau sous la lune ;
  // - la lanterne du phare se reflète en une longue traînée dorée, étroite et cassée, qui s'allume quand le faisceau
  //   passe face à nous (même horloge que l'animation CSS du faisceau).
  Houle.prototype.dessinerNuit = function (c) {
    const K = this.k, t = this.t;
    c.lineCap = "round";
    for (const R of this.rides) {
      const off = Math.sin(t * R.v + R.p) * R.a, clair = (.16 - R.zz * .1) * 1.15 * K, sombre = (.12 + R.zz * .22) * 1.6 * K;
      c.beginPath(); c.lineWidth = .5 + R.zz * 2;
      for (const [x, w, h, cl, dy] of R.R) if (cl) { const X = x + off; c.moveTo(X, R.y + dy); c.quadraticCurveTo(X + w / 2, R.y + dy - h, X + w, R.y + dy); }
      c.strokeStyle = rgba(this.crete, clair); c.stroke();
      c.beginPath();
      for (const [x, w, h, cl, dy] of R.R) if (!cl) { const X = x - off * .7; c.moveTo(X, R.y + dy + h * .5); c.quadraticCurveTo(X + w / 2, R.y + dy + h * 1.3, X + w, R.y + dy + h * .5); }
      c.strokeStyle = rgba(this.creux, sombre); c.stroke();
    }
    let g = 1 + Math.floor(t * 10); const al = () => ((g = (g * 16807 + 11) % 2147483647) / 2147483647);
    const gauss = () => (al() + al() + al() + al() - 2) / 1.15;
    if (this.lune && this.lune[2] > .05 && this.lune[1] < HORIZON) {
      const [mx, my, f] = this.lune, haut = borne((HORIZON - my) / 180, 0, 1), k = .14 + .42 * haut;
      // lueur douce en éventail sous la lune
      c.save(); c.translate(mx, HORIZON); c.scale(1, 2.4);
      const gr = c.createRadialGradient(0, 0, 0, 0, 0, 110); gr.addColorStop(0, `rgba(220,230,255,${(.16 * f).toFixed(3)})`); gr.addColorStop(1, "rgba(220,230,255,0)");
      c.fillStyle = gr; c.fillRect(-110, 0, 220, 110); c.restore();
      for (const R of this.rides) {
        const W = 3 + (R.y - HORIZON) * k, nb = Math.round((4 + R.zz * 20) * (.5 + f));
        if (R.y < HORIZON + 7) { c.strokeStyle = `rgba(236,242,255,${(.7 * f).toFixed(2)})`; c.lineWidth = .7 + R.zz * 2; c.beginPath(); c.moveTo(mx - W, R.y); c.lineTo(mx + W, R.y); c.stroke(); }
        for (let j = 0; j < nb; j++) {
          const q = gauss(), x = mx + q * W * .5, l = 1.2 + al() * (2.4 + R.zz * 22), b = Math.exp(-q * q * .55) * (.4 + al() * .6) * f;
          if (b < .1) continue;
          const y = R.y + (al() - .5) * R.zz * 4;
          c.strokeStyle = `rgba(236,242,255,${b.toFixed(2)})`; c.lineWidth = .6 + R.zz * 3;
          c.beginPath(); c.moveTo(x - l / 2, y); c.lineTo(x + l / 2, y); c.stroke();
          if (b > .8 && R.zz > .12) { c.fillStyle = `rgba(236,242,255,.16)`; c.beginPath(); c.ellipse(x, y, l * 1.3, 1.5 + R.zz * 3, 0, 0, Math.PI * 2); c.fill(); }
        }
      }
    }
    if (this.phare) {
      const [px, , py0] = this.phare;
      // éclair : quand le faisceau passe face à nous (même horloge que l'animation CSS .phb-fx-rot, période 8 s)
      if (!this.faisceau || !this.faisceau.isConnected) { const deco = this.cv.closest(".phb-decor"); this.faisceau = deco && deco.querySelector(".phb-fx-rot"); }
      let ph = (t % 8) / 8;
      if (this.faisceau && this.faisceau.getAnimations) { const a = this.faisceau.getAnimations()[0]; if (a && a.currentTime != null) ph = (a.currentTime / 8000) % 1; }
      const face = Math.pow(Math.max(0, 1 - Math.abs(Math.cos(ph * Math.PI * 2)) * 4), 2), fl = .45 + face * .55;
      for (const R of this.rides) {
        if (R.y < py0) continue;
        const Wp = 2.4 + (R.y - py0) * .1, nbp = Math.round(1 + R.zz * 6);
        for (let j = 0; j < nbp; j++) {
          const q = gauss(), x = px + q * Wp * .6, l = 1 + al() * (1.8 + R.zz * 7), b = Math.exp(-q * q * .5) * (.5 + al() * .5) * fl * (1 - (R.y - py0) / 200);
          if (b < .08) continue;
          c.strokeStyle = `rgba(255,212,138,${b.toFixed(2)})`; c.lineWidth = .6 + R.zz * 2.6;
          c.beginPath(); c.moveTo(x - l / 2, R.y + (al() - .5) * R.zz * 3); c.lineTo(x + l / 2, R.y + (al() - .5) * R.zz * 3); c.stroke();
        }
      }
    }
    c.lineCap = "butt";
  };

  function animer(racine) {
    for (const cv of racine.querySelectorAll("canvas[data-houle]:not([data-vu])")) {
      cv.setAttribute("data-vu", "");
      const h = new Houle(cv);
      Mo.ajouter(h);
      Mo.sur(h, () => { h.pas(0, Mo.fige()); h.dessiner(); });
    }
  }

  window.PhilibertVagues = { animer, Houle, CYCLE };
})();
