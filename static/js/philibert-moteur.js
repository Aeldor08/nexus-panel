"use strict";
/* Moteur d'animation commun de l'île : Philibert (js/philibert-squelette.js), et bientôt les crabes, les goélands et
   les palmes du cocotier. Rien n'y est propre à une créature :

   - outils de calcul : interpolations douces, matrices affines (comme SVG), images clés, ressorts ;
   - cinématique inverse à deux os (cuisse + jambe, bras + avant-bras…) : depuis l'attache et le bout visé, le coude
     du bon côté ;
   - position à l'écran d'un élément SVG (getScreenCTM) pour poser un pied et l'y laisser sans glisser ;
   - une seule boucle (60 images/s au plus, via nxImage) pour toutes les créatures : chacune dit sa cadence (images/s) ; toutes
     les lectures (position à l'écran) avant toutes les écritures (une seule mise en page par image) ; rien quand
     l'onglet est caché, en mode repos de NEXUS ou la créature invisible ; en mode jeu et avec « réduire les animations », pose fixe, mise à
     jour seulement quand son état change (« sale ») ; une erreur sur une créature ne fige jamais les autres ;
   - un petit cerveau (états qui s'enchaînent au hasard, avec des durées, et qu'un évènement peut interrompre) ;
   - des repères partagés : la souris, et ce que les créatures publient (où est Philibert sur l'île…).

   Une créature pour la boucle : { vivant(), visible(), cadence() → images/s, pas(dt, fige), dessiner(), fin(), sale }. */
(() => {
  // ---------------- calcul ----------------
  const RAD = Math.PI / 180;
  const r3 = n => Math.round(n * 1000) / 1000;
  const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const lerp = (a, b, t) => a + (b - a) * t;
  const lerp2 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
  const lisse = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
  const borne = (x, a, b) => Math.max(a, Math.min(b, x));
  const rot = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c]; };
  // matrices affines [a b c d e f] (comme SVG) : x' = a x + c y + e, y' = b x + d y + f
  const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
  const app = (m, p) => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
  const tr = (x, y) => [1, 0, 0, 1, x, y];
  const rotM = (deg, cx, cy) => { const a = deg * RAD, c = Math.cos(a), s = Math.sin(a); return [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy]; };
  const echM = (sx, sy, cx, cy) => [sx, 0, 0, sy, cx - sx * cx, cy - sy * cy];
  const txt = m => `matrix(${m.map(r3).join(" ")})`;
  // images clés à courbes douces : K = [[instant 0..1, valeur], …]
  function cles(K, u) {
    for (let i = 1; i < K.length; i++) if (u <= K[i][0]) { const [t0, v0] = K[i - 1], [t1, v1] = K[i]; return lerp(v0, v1, lisse((u - t0) / ((t1 - t0) || 1))); }
    return K[K.length - 1][1];
  }
  // rapprochement exponentiel (constante de temps tau, en s)
  const approche = (x, cible, tau, dt) => x + (cible - x) * (1 - Math.exp(-dt / tau));
  // ressort : s = { x, v } ; amortissement 1 = critique (sans rebond), moins = il oscille un peu
  const ressort = (s, cible, w, dt, amort = 1) => {
    const a = w * w * (cible - s.x) - 2 * amort * w * s.v;
    s.v += a * dt; s.x += s.v * dt;
  };

  // ---------------- cinématique inverse à deux os ----------------
  // attache H, bout visé P, longueurs l1 et l2 → coude G et bout atteignable P. « coteNeg » choisit le coude :
  // true → celui pour lequel (P − H) × (G − H) < 0 (pour un membre vertical, coude vers +x, l'avant).
  function ik2(H, P, l1, l2, coteNeg) {
    let dx = P[0] - H[0], dy = P[1] - H[1], d = Math.hypot(dx, dy) || 1e-6;
    const dmax = l1 + l2 - .02, dmin = Math.abs(l1 - l2) + .2;
    if (d > dmax || d < dmin) { const k = (d > dmax ? dmax : dmin) / d; dx *= k; dy *= k; d = Math.hypot(dx, dy); P = [H[0] + dx, H[1] + dy]; }
    const a = Math.atan2(dy, dx), b = Math.acos(borne((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
    const K1 = [H[0] + l1 * Math.cos(a + b), H[1] + l1 * Math.sin(a + b)], K2 = [H[0] + l1 * Math.cos(a - b), H[1] + l1 * Math.sin(a - b)];
    const cote = K => dx * (K[1] - H[1]) - dy * (K[0] - H[0]);
    return { G: (cote(K1) < 0) === coteNeg ? K1 : K2, P };
  }

  // ---------------- position à l'écran ----------------
  // matrice de l'élément vers l'écran (coordonnées de la fenêtre), son inverse, et son sens (-1 : dessin en miroir)
  function ecran(el) {
    let M = null;
    try { M = el.getScreenCTM(); } catch (x) { M = null; }
    if (!M) return null;
    const det = M.a * M.d - M.b * M.c;
    if (Math.abs(det) < 1e-4) return { M: null, Mi: null, signe: 0, det };    // demi-tour en cours (dessin aplati)
    return { M, Mi: M.inverse(), signe: Math.sign(det), det };
  }
  const versEcran = (M, p) => new DOMPoint(p[0], p[1]).matrixTransform(M);
  const versLocal = (Mi, w) => { const l = w.matrixTransform(Mi); return [l.x, l.y]; };

  // ---------------- repères partagés ----------------
  const pointeur = { x: 0, y: 0, t: -1e9 };
  addEventListener("pointermove", ev => { pointeur.x = ev.clientX; pointeur.y = ev.clientY; pointeur.t = performance.now(); }, { passive: true });
  const reperes = new Map();                              // nom → { x, y (écran), t (performance.now) }
  const publier = (nom, x, y) => reperes.set(nom, { x, y, t: performance.now() });
  const repere = (nom, ageMax = 1500) => { const r = reperes.get(nom); return r && performance.now() - r.t < ageMax ? r : null; };

  // ---------------- petit cerveau ----------------
  // etats = { nom: { duree: s ou [min, max], suite: { autre: poids, … } } } ; aller() interrompt (fuite, réaction…)
  class Cerveau {
    constructor(etats, depart) { this.E = etats; this.aller(depart); }
    duree(nom) { const d = this.E[nom].duree; return Array.isArray(d) ? d[0] + Math.random() * (d[1] - d[0]) : d; }
    aller(nom) { this.etat = nom; this.t = 0; this.fin = this.duree(nom); this.nouveau = true; }
    choisir() {
      const s = this.E[this.etat].suite || {}, L = Object.entries(s), tot = L.reduce((a, [, p]) => a + p, 0);
      let r = Math.random() * tot;
      for (const [nom, p] of L) { r -= p; if (r <= 0) return nom; }
      return L.length ? L[L.length - 1][0] : this.etat;
    }
    pas(dt) { this.nouveau = false; this.t += dt; if (this.t >= this.fin) this.aller(this.choisir()); return this.etat; }
    get avance() { return this.fin ? borne(this.t / this.fin, 0, 1) : 1; }
  }

  // ---------------- une seule boucle pour toutes les créatures ----------------
  const reduit = matchMedia("(prefers-reduced-motion: reduce)");
  // mode jeu de NEXUS : l'île se fige, sauf si « Garder l'île animée pendant le mode jeu » est coché dans ses réglages
  // (html.phb-anim-jeu, posé par js/philibert.js et js/philibert-ile.js d'après e.reglages.anim_mode_jeu)
  const gm = () => document.body.classList.contains("gamemode") && !document.documentElement.classList.contains("phb-anim-jeu");
  const fige = () => reduit.matches || gm();
  // mode repos de NEXUS (js/repos.js : fenêtre plus au premier plan) : la boucle s'arrête tout à fait, comme les
  // animations CSS, et repart au retour (évènement « nexus:repos ») ; onglet caché : pareil (visibilitychange)
  const repos = () => document.documentElement.classList.contains("nx-repos");
  const creatures = new Set();
  // une créature est visible si son élément est affiché et n'est pas dans une zone en pause (la scène de l'île
  // pendant un mini-jeu : attribut data-phb-pause)
  // ; pendant un mini-jeu (html.nx-jeu), le Philibert qui se promène en haut de la page attend aussi
  const visible = el => el.getClientRects().length > 0 && !el.closest("[data-phb-pause]")
    && !(document.documentElement.classList.contains("nx-jeu") && el.closest(".phb-lane"));
  // 60 images/s au plus : la boucle passe par nxImage (index.html, bridé à 60) quand il existe, sinon par
  // requestAnimationFrame (pages de test) ; sur un écran 144/165 Hz, inutile de réveiller la boucle plus souvent
  const prochaine = window.nxImage ? cb => (window.nxImage(cb), 1) : cb => requestAnimationFrame(cb);
  let raf = 0, avant = 0;
  function retirer(c) { try { if (c.fin) c.fin(); } catch (x) { /* rien */ } creatures.delete(c); }
  // une erreur sur une créature ne doit jamais arrêter les autres : elle est retirée (elle garde sa dernière pose)
  const sur = (c, f) => { try { f(); return true; } catch (x) { console.error("Animation de l'île :", x); retirer(c); return false; } };
  function demarrer() { if (!raf && creatures.size && !document.hidden && !repos()) { avant = performance.now(); raf = prochaine(image); } }
  function ajouter(c) { creatures.add(c); demarrer(); }
  // visibilité relue 4 fois par seconde, pas à chaque image : la lire oblige le navigateur à finir sa mise en page
  const visibleRecent = (c, t) => {
    if (!c.vuT || t - c.vuT > 250 || t < c.vuT) { c.vuT = t; c.vu = c.visible(); }
    return c.vu;
  };
  function image(maintenant) {
    raf = 0;
    if (repos()) return;
    const dt = Math.min(.1, Math.max(0, (maintenant - avant) / 1000));
    avant = maintenant;
    const f = fige(), aFaire = [];
    for (const c of creatures) {
      if (!c.vivant()) { retirer(c); continue; }
      c.attente = (c.attente || 0) + dt;
      if (document.hidden || !visibleRecent(c, maintenant)) continue;
      if (f ? !c.sale : c.attente < 1 / c.cadence() - .004) continue;
      aFaire.push(c);
    }
    // d'abord toutes les lectures (position à l'écran), puis toutes les écritures : une seule mise en page par image
    const prets = aFaire.filter(c => sur(c, () => { c.pas(f ? 1 : Math.min(c.attente, .1), f); c.attente = 0; c.sale = false; }));
    for (const c of prets) sur(c, () => c.dessiner());
    if (creatures.size) raf = prochaine(image);
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) demarrer(); });
  addEventListener("nexus:repos", ev => { if (!ev.detail) demarrer(); });

  window.PhilibertMoteur = {
    RAD, dist, lerp, lerp2, lisse, borne, rot, mul, app, tr, rotM, echM, txt, cles, approche, ressort, ik2,
    ecran, versEcran, versLocal, pointeur, publier, repere, Cerveau,
    ajouter, retirer, sur, fige, gm, creatures, visible,
  };
})();
