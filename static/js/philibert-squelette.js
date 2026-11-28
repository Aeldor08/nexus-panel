"use strict";
/* Squelette de Philibert : le même dessin (js/philibert-dessin.js), mais animé par des os au lieu de règles CSS.

   Os (dans le repère du dessin, viewBox 128 × 64, avant l'échelle du stade) :
   - tronc (pivot 62,48) : il porte la crête, le corps, la cape ; il respire, ondule à la marche, se pose à plat ;
   - cou et tête (pivot 86,37) : hochements, regard, repas, refus, toux ; la tête reste stable quand le corps ondule ;
   - fanon (pivot 94,40.4) : il se déploie ; paupière (101.4,27.3) : un vrai clignement ;
   - queue : une chaîne de 8 os ; le dessin de la queue suit la chaîne (chaque point de la forme d'origine est porté
     par ses deux os les plus proches), elle ondule à la marche et à la nage avec un léger retard (ressorts) ;
   - quatre pattes : hanche ou épaule sur le tronc, cuisse et jambe (ou bras et avant-bras) placées par cinématique
     inverse à deux os depuis la position du pied (genou des pattes arrière vers l'avant, coude des pattes avant vers
     l'arrière, comme chez les vrais lézards), puis le pied et ses cinq doigts.
   Marche : pattes en diagonale (avant proche + arrière lointain, puis l'inverse). Un pied posé reste à sa place à
   l'écran pendant que le corps avance (sa position est retenue en coordonnées d'écran avec getScreenCTM) : il ne
   glisse jamais, que Philibert marche, grimpe au palmier ou soit retourné. Le rythme des pas suit la distance
   réellement parcourue (une foulée = FOULEE unités du dessin).
   Les comportements viennent des classes de son conteneur (.phb-anim : marche, hoche, fanon, mange, refus, triste,
   regarde, plat, dort, nage, grimpe, malade, cligne…), comme pour le dessin classique : l'île, le haut de la page et
   les mini-jeux n'ont rien à changer. Ce qui bouge tout le dessin (saut, plongeon, frisson, nage) reste en CSS.
   Une seule boucle requestAnimationFrame pour tous les Philibert visibles : 60 images/s au plus (30 pour le petit
   Philibert du haut, 20 au repos) ; rien quand l'onglet est caché, en mode jeu ou avec « réduire les animations »
   (pose fixe, mise à jour seulement quand son état change).
   Interrupteur : Réglages de l'île, « Animations naturelles » (localStorage « nexus-philibert-squelette » = "1" ou "0") ;
   par défaut, le squelette. Décoché : le dessin classique animé en CSS (toujours là, en secours). */
(() => {
  const D = window.PhilibertDessin;
  if (!D || !D.interne) return;
  const { morceaux, capsule, bz, bzd, unit, pt, r2, Q_BASE, Q_BOUT, wBase, wBout, DOIGTS_AR, DOIGTS_AV } = D.interne;
  const { teinte } = D;

  // ---------------- interrupteur (Réglages de l'île : « Animations naturelles ») ----------------
  const PAR_DEFAUT = true;
  const CLE = "nexus-philibert-squelette";
  function actif() {
    try {
      const v = localStorage.getItem(CLE);
      if (v === "1") return true;
      if (v === "0") return false;
    } catch (x) { /* stockage indisponible : réglage par défaut */ }
    return PAR_DEFAUT;
  }
  function choisir(on) {
    try { localStorage.setItem(CLE, on ? "1" : "0"); } catch (x) { /* stockage indisponible : le choix vaut jusqu'au rechargement */ }
    force = on;
  }
  let force = null;
  const actifOuForce = () => force === null ? actif() : force;
  const pour = o => actifOuForce() && o.stade !== "oeuf" && !o.jambes;     // la course (images fixes « jambes ») garde le dessin classique

  // ---------------- petite géométrie ----------------
  const RAD = Math.PI / 180;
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
  const txt = m => `matrix(${m.map(v => r2(v * 1000) / 1000).join(" ")})`;
  // images clés à courbes douces : K = [[instant 0..1, valeur], …]
  function cles(K, u) {
    for (let i = 1; i < K.length; i++) if (u <= K[i][0]) { const [t0, v0] = K[i - 1], [t1, v1] = K[i]; return lerp(v0, v1, lisse((u - t0) / ((t1 - t0) || 1))); }
    return K[K.length - 1][1];
  }

  // ---------------- le squelette au repos (dessin d'origine) ----------------
  // la paupière monte d'en bas (comme chez les iguanes, c'est surtout la paupière inférieure qui ferme l'œil)
  const PIVOT_TRONC = [62, 48], PIVOT_COU = [86, 37], PIVOT_FANON = [94, 40.4], PIVOT_PAUP = [101.4, 34.25];
  // mâchoire : elle pivote à la commissure ; la lèvre du haut suit la ligne de la bouche du dessin
  const CHARNIERE = [97.2, 38];
  const LEVRE = [[115.6, 35.6], [110.6, 36.6], [103.6, 37.4], [97.8, 37.8]];
  const MACHOIRE = sage => `M115.6 35.6 C110.6 36.6 103.6 37.4 97.8 37.8 L96.8 38.3 L96.6 ${sage ? "40.7" : "40.3"} C100 ${sage ? "39.7" : "39.5"} 106 38.4 111.6 37.4 C113.7 37 115.1 36.4 115.6 35.6 Z`;
  const MENTON = sage => `M96.6 ${sage ? "40.7" : "40.3"} C100 ${sage ? "39.7" : "39.5"} 106 38.4 111.6 37.4 C113.7 37 115.1 36.4 115.6 35.6`;
  // ordre de dessin : les deux pattes lointaines derrière le corps, les deux proches devant ; « phase » : paires diagonales
  const PATTES = [
    { id: "ar_loin", H: [46.8, 41.8], G: [51.6, 47], P: [48.2, 53.6], arriere: true, loin: true, w: [4.8, 3, 2.1], k: .9, phase: 0 },
    { id: "av_loin", H: [75.2, 41.6], G: [72.2, 46.8], P: [75.8, 53.4], arriere: false, loin: true, w: [3.6, 2.6, 1.9], k: .9, phase: .5 },
    { id: "ar", H: [51, 43.4], G: [56.4, 48.6], P: [52.4, 54.8], arriere: true, w: [5.8, 3.4, 2.3], k: 1, phase: .5 },
    { id: "av", H: [80, 43], G: [76.6, 48.4], P: [80.6, 54.8], arriere: false, w: [4.4, 3, 2.1], k: 1, phase: 0 },
  ];
  for (const L of PATTES) {
    L.l1 = dist(L.H, L.G); L.l2 = dist(L.G, L.P);
    // à plat (bain de soleil, sommeil), le corps abaissé de 5,5 : pattes avant écartées, coude vers l'arrière et pied
    // à plat sur le sable ; pattes arrière étirées vers l'arrière le long de la queue, presque tendues, plante vers le ciel
    if (L.arriere) {
      const portee = (L.l1 + L.l2) * .8 * .95, dy = L.P[1] - (L.H[1] + 5.5);
      L.plat = [L.H[0] - Math.sqrt(Math.max(1, portee * portee - dy * dy)), L.P[1]];
    } else L.plat = [L.H[0] - .5, L.P[1]];
    // nage : pattes presque tendues vers l'arrière le long du ventre (elles traînent), doigts vers l'arrière
    const n = (L.l1 + L.l2) * .7 * .93;
    L.nage = [L.H[0] - n * Math.cos(12 * RAD), L.H[1] + n * Math.sin(12 * RAD)];
  }
  const raccourci = (plat, nage) => 1 - .2 * plat - .3 * nage;
  const DOIGTS_NAGE = 165;                               // à la nage, les doigts pointent vers l'arrière
  const DOIGTS_PLAT_AR = 160;                            // pattes arrière étirées au soleil : doigts vers l'arrière
  const doigtsRepos = (L, plat, nage) => DOIGTS_NAGE * nage + (L.arriere ? DOIGTS_PLAT_AR * plat * (1 - nage) : 0);
  const FOULEE = 13, APPUI = .62, LEVER = 1.8;          // unités du dessin ; part du cycle pied posé ; hauteur du pas

  // queue : la forme d'origine (deux courbes de Bézier) échantillonnée, et 9 articulations (8 os) le long d'elle
  const NQ = 48, NOS = 8;
  const posQ = s => s < .5 ? bz(Q_BASE, s * 2) : bz(Q_BOUT, Math.min(1, s * 2 - 1));
  const largQ = s => s < .5 ? wBase(s * 2) : wBout(Math.min(1, s * 2 - 1));
  const REPOS_Q = Array.from({ length: NQ + 1 }, (_, k) => posQ(k / NQ));
  const LARG_Q = Array.from({ length: NQ + 1 }, (_, k) => largQ(k / NQ));
  const REPOS_J = Array.from({ length: NOS + 1 }, (_, j) => posQ(j / NOS));
  // anneaux sombres et reflets (mêmes places que le dessin classique, ramenées sur toute la queue : base = s 0..0,5)
  const ANNEAUX = [[.22, .29], [.43, .5], [.55, .605], [.66, .71], [.765, .81], [.86, .9], [.94, .97]];
  const EPINES_Q = [[.03, 1.5], [.08, 1.3], [.135, 1.1], [.19, .9], [.25, .7], [.31, .55]];

  function queueGeo(dth) {
    // os j : rotation cumulée et articulation déplacée
    const TH = [], J = [REPOS_J[0]];
    let cum = 0;
    for (let j = 0; j < NOS; j++) {
      cum += dth[j] || 0;
      TH.push(cum);
      const v = rot([REPOS_J[j + 1][0] - REPOS_J[j][0], REPOS_J[j + 1][1] - REPOS_J[j][1]], cum);
      J.push([J[j][0] + v[0], J[j][1] + v[1]]);
    }
    const T = (j, p) => { const v = rot([p[0] - REPOS_J[j][0], p[1] - REPOS_J[j][1]], TH[j]); return [J[j][0] + v[0], J[j][1] + v[1]]; };
    const P = REPOS_Q.map((p, k) => {
      const x = k / NQ * NOS - .5, j0 = borne(Math.floor(x), 0, NOS - 1), j1 = Math.min(NOS - 1, j0 + 1), t = borne(x - j0, 0, 1);
      return j0 === j1 ? T(j0, p) : lerp2(T(j0, p), T(j1, p), t);
    });
    const Dt = P.map((p, k) => unit([P[Math.min(NQ, k + 1)][0] - P[Math.max(0, k - 1)][0], P[Math.min(NQ, k + 1)][1] - P[Math.max(0, k - 1)][1]]));
    return { P, Dt };
  }
  // point, direction et largeur à l'abscisse s (0 = base, 1 = bout)
  function surQ(g, s) {
    const x = borne(s, 0, 1) * NQ, k = Math.min(NQ - 1, Math.floor(x)), t = x - k;
    return { p: lerp2(g.P[k], g.P[k + 1], t), d: unit(lerp2(g.Dt[k], g.Dt[k + 1], t)), w: lerp(LARG_Q[k], LARG_Q[k + 1], t) };
  }
  const bordQ = (g, s, cote) => { const { p, d, w } = surQ(g, s), e = w / 2 * cote; return [p[0] - d[1] * e, p[1] + d[0] * e]; };
  function bandeQ(g, a, b, n) {
    const H = [], B = [];
    for (let i = 0; i <= n; i++) { const s = a + (b - a) * i / n; H.push(bordQ(g, s, 1)); B.push(bordQ(g, s, -1)); }
    return { H, B, d: `M${H.map(pt).join(" L")} L${B.slice().reverse().map(pt).join(" L")} Z` };
  }
  function queueChemins(g, taille, royal) {
    const tube = bandeQ(g, 0, 1, NQ);
    let ep = "";
    for (const [s, h] of EPINES_Q) {
      const b = bordQ(g, s, .82), { d } = surQ(g, s), up = [d[1], -d[0]], H = h * taille * (royal ? 1.15 : 1);
      if (up[1] > 0) { up[0] = -up[0]; up[1] = -up[1]; }
      const tip = [b[0] + up[0] * H + d[0] * H * .45, b[1] + up[1] * H + d[1] * H * .45];
      ep += `M${pt([b[0] - d[0] * .7, b[1] - d[1] * .7])} L${pt(tip)} L${pt([b[0] + d[0] * .7, b[1] + d[1] * .7])} Z `;
    }
    const lum = (a, b) => { const L = []; for (let i = 0; i <= 8; i++) L.push(bordQ(g, a + (b - a) * i / 8, .5)); return `M${L.map(pt).join(" L")}`; };
    return {
      ep, tube: tube.d, anneaux: ANNEAUX.map(([a, b]) => bandeQ(g, a, b, 4).d).join(" "),
      lum1: lum(.025, .5), lum2: lum(.5, .85),
      trait: `M${tube.H.map(pt).join(" L")} M${tube.B.map(pt).join(" L")}`,
    };
  }

  // ---------------- les pattes ----------------
  // cinématique inverse à deux os : hanche H, pied visé P → genou G (du bon côté) et pied atteignable.
  // « f » raccourcit les os : une patte écartée sur le côté (à plat) ou plaquée le long du corps (nage) se voit de
  // profil en perspective, donc plus courte.
  function ik(L, H, P, f = 1, inverse = false) {
    const l1 = L.l1 * f, l2 = L.l2 * f;
    let dx = P[0] - H[0], dy = P[1] - H[1], d = Math.hypot(dx, dy) || 1e-6;
    const dmax = l1 + l2 - .02, dmin = Math.abs(l1 - l2) + .2;
    if (d > dmax || d < dmin) { const k = (d > dmax ? dmax : dmin) / d; dx *= k; dy *= k; d = Math.hypot(dx, dy); P = [H[0] + dx, H[1] + dy]; }
    const a = Math.atan2(dy, dx), b = Math.acos(borne((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
    const K1 = [H[0] + l1 * Math.cos(a + b), H[1] + l1 * Math.sin(a + b)], K2 = [H[0] + l1 * Math.cos(a - b), H[1] + l1 * Math.sin(a - b)];
    const cote = K => dx * (K[1] - H[1]) - dy * (K[0] - H[0]);            // < 0 : genou vers l'avant (+x) pour une patte verticale
    return { G: ((cote(K1) < 0) === L.arriere) !== inverse ? K1 : K2, P };
  }
  function patteChemins(L, H, G, P, phi) {
    const k = L.k, doigts = (L.arriere ? DOIGTS_AR : DOIGTS_AV).map(([x, y]) => [x * k, y]);
    const R = v => rot(v, phi * RAD), plus = (p, v) => [p[0] + v[0], p[1] + v[1]];
    let dg = "", gr = "";
    for (const [x, y] of doigts) {
      const fin = plus(P, R([x, y])), m = plus(P, R([x * .5, y * .5 - .35])), dd = unit([x, y - .2]), gv = R([dd[0] * .75, dd[1] * .75 + .25]);
      dg += `M${pt(P)} Q${pt(m)} ${pt(fin)} `;
      gr += `M${pt(fin)} l${r2(gv[0])} ${r2(gv[1])} `;
    }
    const c = plus(P, R([.5, .45]));
    return {
      haut: capsule(H, G, L.w[0] / 2, L.w[1] / 2), bas: capsule(G, P, L.w[1] / 2, L.w[2] / 2), dg, gr,
      pied: { cx: r2(c[0]), cy: r2(c[1]), transform: phi ? `rotate(${r2(phi)} ${pt(c)})` : "" },
      lum: `M${pt([H[0] - 1, H[1] - .6])} Q${pt([(H[0] + G[0]) / 2, (H[1] + G[1]) / 2 - 1.6])} ${pt([G[0], G[1] - 1.2])}`,
    };
  }

  // ---------------- la bouche ----------------
  // mâchoire tournée de « deg » autour de la commissure ; langue sortie de « L » unités (0 : dans la bouche)
  function boucheGeo(deg, L) {
    if (deg < .3 && L < .05) return null;
    const a = deg * RAD, autour = p => { const v = rot([p[0] - CHARNIERE[0], p[1] - CHARNIERE[1]], a); return [CHARNIERE[0] + v[0], CHARNIERE[1] + v[1]]; };
    const haut = Array.from({ length: 9 }, (_, i) => bz(LEVRE, i / 8)), bas = haut.map(autour);
    const gorge = `M${haut.map(pt).join(" L")} L${bas.slice().reverse().map(pt).join(" L")} Z`;
    // langue charnue (non fourchue), rouge, qui sort entre les mâchoires vers l'avant et le bas
    const b = rot([110.8 - CHARNIERE[0], 37 - CHARNIERE[1]], a / 2), base = [CHARNIERE[0] + b[0], CHARNIERE[1] + b[1]];
    const d = unit(rot([1, .42], a / 2)), bout = [base[0] + d[0] * (1.2 + L), base[1] + d[1] * (1.2 + L)];
    return { gorge, langue: L > .05 ? capsule(base, bout, .82, .62) : "", machoire: `rotate(${r2(deg)} ${pt(CHARNIERE)})` };
  }

  // ---------------- pose : tout ce qui bouge, calculé à partir de l'état ----------------
  // e = { tronc: {x, y, r, sy}, tete: {x, y, r}, fanon: 0..1, paupiere: 0..1, queue: [8 angles en rad], pieds: {id: [x,y]}, doigts: {id: deg} }
  function poseRepos(plat, nage) {
    const pieds = {}, doigts = {};
    for (const L of PATTES) { pieds[L.id] = (nage ? L.nage : plat ? L.plat : L.P).slice(); doigts[L.id] = doigtsRepos(L, plat ? 1 : 0, nage ? 1 : 0); }
    return { tronc: { x: 0, y: plat ? 5.5 : nage ? .6 : 0, r: 0, sy: 1 }, tete: { x: 0, y: 0, r: 0 }, fanon: 0, fanonRot: 0, paupiere: 0,
      bouche: 0, langue: 0, pupille: [0, 0], plat: plat ? 1 : 0, nage: nage ? 1 : 0,
      queue: new Array(NOS).fill(0), pieds, doigts, raccourci: raccourci(plat ? 1 : 0, nage ? 1 : 0) };
  }
  function geometrie(e) {
    const t = e.tronc;
    const M = mul(mul(tr(t.x, t.y), rotM(t.r, PIVOT_TRONC[0], PIVOT_TRONC[1])), echM(1, t.sy, PIVOT_TRONC[0], PIVOT_TRONC[1]));
    const MH = mul(tr(t.x, t.y), rotM(t.r, PIVOT_TRONC[0], PIVOT_TRONC[1]));       // les hanches ne « respirent » pas
    const pattes = {};
    for (const L of PATTES) {
      const H = app(MH, L.H), r = ik(L, H, e.pieds[L.id], e.raccourci || 1, L.arriere && (e.plat || 0) > .5);
      pattes[L.id] = patteChemins(L, H, r.G, r.P, e.doigts[L.id] || 0);
      // ombre de contact sous le pied : nette quand il est posé, elle pâlit quand la patte se lève (rien à la nage)
      const sol = L.P[1] + .9, haut = Math.max(0, sol - .9 - r.P[1]);
      pattes[L.id].ombre = { cx: r2(r.P[0] + .6), cy: r2(sol), o: r2((L.loin ? .14 : .24) * Math.max(0, 1 - haut / 3) * (1 - (e.nage || 0))) };
    }
    const tete = mul(tr(e.tete.x, e.tete.y), rotM(e.tete.r, PIVOT_COU[0], PIVOT_COU[1]));
    const cou = mul(tr(e.tete.x * .5, e.tete.y * .5), rotM(e.tete.r * .5, PIVOT_COU[0], PIVOT_COU[1]));
    // fanon : il se déploie vers le bas et un peu vers l'avant (l'os hyoïde le tire), et ballotte avec un léger retard
    const f = e.fanon, fr = (e.fanonRot || 0) - 5 * f;
    const fanon = Math.abs(f) > .001 || Math.abs(fr) > .02
      ? txt(mul(rotM(fr, PIVOT_FANON[0], PIVOT_FANON[1]), echM(1 + .08 * f, 1 + .5 * f, PIVOT_FANON[0], PIVOT_FANON[1]))) : "";
    return {
      tronc: txt(M), troncFixe: txt(MH), tete: txt(tete), cou: txt(cou), fanon,
      paupiere: txt(echM(1, Math.max(0, Math.min(1, e.paupiere)), PIVOT_PAUP[0], PIVOT_PAUP[1])),
      bouche: boucheGeo(e.bouche || 0, e.langue || 0), pupille: e.pupille || [0, 0], ventre: r2(.9 * (e.plat || 0) * (1 - (e.nage || 0))),
      pattes, queue: e.queue,
    };
  }

  // ---------------- le dessin (SVG) ----------------
  const SPECS = new Map();                               // clé du dessin → ce qu'il faut pour le redessiner en mouvement
  const hacher = s => { let h = 2166136261; for (let k = 0; k < s.length; k++) { h ^= s.charCodeAt(k); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); };

  // « figee » : une pose déjà calculée (images fixes des mini-jeux) ; le dessin n'est alors pas animé
  function svg(o = {}, figee = null) {
    const m = morceaux(o, { fanon: "phb-r-fanon", paupiere: "phb-r-paupiere", pupille: "phb-r-pupille" });
    const { c, u, PA, loin, doigtLoin, leger } = m;
    const cle = hacher(JSON.stringify(o));
    const taille = { bebe: .45, juvenile: .72, sage: 1.05 }[o.stade] || 1;
    const annelee = (o.marques || []).includes("queue_annelee");
    const spec = {
      leger, taille, royal: o.variante === "royal", pose: m.pose, lum: m.lumiere, teteK: { bebe: 1.24, juvenile: 1.1 }[o.stade] || 1,
      styles: {
        ar_loin: { fill: loin, doigt: doigtLoin }, av_loin: { fill: loin, doigt: doigtLoin },
        ar: { fill: `url(#${u}-m)`, doigt: teinte(c.membre, -.08), tex: m.texPeau, lum: true },
        av: { fill: `url(#${u}-m)`, doigt: teinte(c.membre, -.08), tex: m.texPeau, lum: true },
      },
    };
    if (!figee) {
      SPECS.set(cle, spec);
      if (SPECS.size > 80) SPECS.delete(SPECS.keys().next().value);
      planifier();
    }

    const plat = m.pose === "plat" || m.pose === "dort", nage = m.pose === "nage";
    const g = geometrie(figee || poseRepos(plat, nage));
    const q = queueChemins(queueGeo(g.queue), taille, spec.royal);
    const opB = annelee ? .88 : { bebe: .22, juvenile: .38, sage: .42 }[o.stade] || .55;
    const trait = `stroke="${teinte(c.dos, -.25)}" stroke-width=".5" stroke-opacity=".75" fill="none"`;
    const mel = m.texMel ? ' style="mix-blend-mode:overlay"' : "";                // textures générées : posées en incrustation
    const patteSvg = L => {
      const st = spec.styles[L.id], p = g.pattes[L.id];
      const ligne = `stroke="${PA.trait}" stroke-width=".35" stroke-opacity=".45"`;
      return `<g class="phb-r-patte" data-p="${L.id}">
        <ellipse data-k="ombre" cx="${p.ombre.cx}" cy="${p.ombre.cy}" rx="${r2(2.4 * L.k)}" ry=".62" fill="#2b2112" opacity="${p.ombre.o}"/>
        <path data-k="bas" d="${p.bas}" fill="${st.fill}" ${ligne}/>${st.tex ? `<path data-k="basT" d="${p.bas}" fill="url(#${st.tex})"${mel}/>` : ""}
        <ellipse data-k="pied" cx="${p.pied.cx}" cy="${p.pied.cy}" rx="${r2(1.5 * L.k)}" ry=".95" fill="${st.doigt}"${p.pied.transform ? ` transform="${p.pied.transform}"` : ""}/>
        <path data-k="dg" d="${p.dg}" stroke="${st.doigt}" stroke-width="${r2(.95 * L.k)}" stroke-linecap="round" fill="none"/>
        <path data-k="gr" d="${p.gr}" stroke="${PA.ongle}" stroke-width=".55" stroke-linecap="round" fill="none"/>
        <path data-k="haut" d="${p.haut}" fill="${st.fill}"/>${st.tex ? `<path data-k="hautT" d="${p.haut}" fill="url(#${st.tex})"${mel}/>` : ""}
        ${st.lum ? `<path data-k="lum" d="${p.lum}" stroke="#fff" stroke-opacity=".2" stroke-width=".8" fill="none" stroke-linecap="round"/>` : ""}</g>`;
    };
    const P = id => patteSvg(PATTES.find(L => L.id === id));
    const yeux = m.teteYeux.replace('<ellipse class="phb-r-paupiere"', `<ellipse class="phb-r-paupiere" transform="${g.paupiere}"`);
    // bouche (cachée tant qu'elle est fermée) : entre la tête et les yeux, pour que la gorge passe sur la lèvre du bas
    const bouche = `<g class="phb-r-bouche" display="none">
            <path data-k="gorge" fill="#4a1a1e"/>
            <path data-k="langue" fill="#d4505a" stroke="#8e2630" stroke-width=".22"/>
            <g data-k="machoire"><path d="${MACHOIRE(m.sage)}" fill="url(#${u}-p)"/>
              <path d="M114 36.9 C110 37.6 104 38.4 98.6 38.8" stroke="#fff" stroke-opacity=".2" stroke-width=".8" stroke-dasharray="1.1 .45" fill="none"/>
              <path d="${MENTON(m.sage)}" stroke="${m.dosF}" stroke-width=".5" stroke-opacity=".8" fill="none"/>
              <path d="M115.6 35.6 C110.6 36.6 103.6 37.4 97.8 37.8" stroke="${m.dosF}" stroke-width=".6" fill="none" stroke-linecap="round"/></g></g>`;
    return `<svg ${m.attrs.replace('class="phb-svg ', 'class="phb-svg phb-rig ')} data-phb-rig="${cle}">
      ${m.defs}
      ${m.ombre}
      <g class="phb-r-racine" transform="${m.echelle}">
        <ellipse class="phb-r-ventre" cx="64" cy="55.3" rx="22" ry="1.5" fill="url(#${u}-o)" opacity="${g.ventre}"/>
        <g class="phb-r-queue" transform="${g.troncFixe}"><g transform="${m.queueEch}">
          <path data-k="ep" d="${q.ep}" fill="${c.crete}" stroke="${teinte(c.dos, -.2)}" stroke-width=".3" stroke-linejoin="round"/>
          <path data-k="tube" d="${q.tube}" fill="url(#${u}-q)"/>${m.texQ ? `<path data-k="tubeT" d="${q.tube}" fill="url(#${m.texQ})"${mel}/>` : ""}
          <path data-k="anneaux" d="${q.anneaux}" fill="${annelee ? "#1d1b15" : c.bande}" opacity="${opB}"/>
          <path data-k="tubeL" d="${q.tube}" fill="url(#${u}-lq)"/>
          <path data-k="lum1" d="${q.lum1}" stroke="#fff" stroke-opacity=".2" stroke-width=".9" fill="none" stroke-linecap="round"/>
          <path data-k="lum2" d="${q.lum2}" stroke="#fff" stroke-opacity=".18" stroke-width=".7" fill="none" stroke-linecap="round"/>
          <path data-k="mouille" class="phb-mouille" opacity="0" d="${q.lum1} ${q.lum2}" stroke="#fff" stroke-opacity=".75" stroke-width=".5" fill="none" stroke-linecap="round"/>
          <path data-k="trait" d="${q.trait}" ${trait}/>
        </g></g>
        ${P("ar_loin")}${P("av_loin")}
        <g class="phb-r-tronc" transform="${g.tronc}">
          ${m.crete}
          ${m.corps}
          ${m.acc.dos}
        </g>
        ${P("ar")}${P("av")}
        <g class="phb-r-tronc" transform="${g.troncFixe}"><g class="phb-r-tete" transform="${g.tete}"><g transform="${m.teteEch}">
          ${m.fanon}
          ${m.teteBas}${bouche}${yeux}
        </g></g></g>
        <g class="phb-r-tronc" transform="${g.troncFixe}"><g class="phb-r-cou" transform="${g.cou}"><g transform="${m.teteEch}">${m.acc.cou}</g></g></g>
      </g></svg>`;
  }

  // ---------------- images fixes (mini-jeux : course, pluie de feuilles) ----------------
  // la même marche que le squelette animé, mais à une phase donnée (le sol défile sous lui), et le saut
  function poseFigee(phase, saut) {
    const e = poseRepos(false, false);
    if (saut) {                                          // en l'air : pattes repliées sous lui, museau levé, queue un peu basse
      for (const L of PATTES) { e.pieds[L.id] = [L.H[0] + (L.arriere ? 3.4 : -1.2), L.H[1] + 6.2]; e.doigts[L.id] = L.arriere ? 25 : 15; }
      e.tronc.r = -5; e.tete.r = 4;
      e.queue = [-2, -2, -1.5, -1, -.5, 0, .5, 1].map(d => d * RAD);
      return e;
    }
    const ph = phase * Math.PI * 2, s = FOULEE * APPUI / 2;
    for (const L of PATTES) {
      const u = ((phase + L.phase) % 1 + 1) % 1;
      if (u < APPUI) { e.pieds[L.id] = [L.P[0] + s - u / APPUI * 2 * s, L.P[1]]; e.doigts[L.id] = 0; }
      else {
        const v = (u - APPUI) / (1 - APPUI);
        e.pieds[L.id] = [lerp(L.P[0] - s, L.P[0] + s, lisse(v)), L.P[1] - LEVER * 1.3 * Math.sin(Math.PI * v)];
        e.doigts[L.id] = (L.arriere ? 18 : 12) * Math.sin(Math.PI * Math.min(1, v * 1.4)) * (v < .5 ? 1 : .4);
      }
    }
    const bob = -.4 * (1 - Math.cos(2 * ph)), tang = .8 * Math.sin(ph);
    e.tronc = { x: 0, y: bob, r: tang, sy: 1 }; e.tete = { x: 0, y: -bob * .6, r: -tang * .7 };
    e.queue = Array.from({ length: NOS }, (_, j) => 1.1 * Math.sin(ph - .8 * j) * (.4 + j / (NOS - 1)) * RAD);
    return e;
  }
  // n images d'un cycle de marche, et le saut (chaînes SVG)
  function images(o, n = 8) {
    return { marche: Array.from({ length: n }, (_, i) => svg(o, poseFigee(i / n, false))), saut: svg(o, poseFigee(0, true)) };
  }

  // ---------------- un Philibert animé ----------------
  const ressort = (s, cible, w, dt) => {                 // ressort amorti critique : s = {x, v}
    const a = w * w * (cible - s.x) - 2 * w * s.v;
    s.v += a * dt; s.x += s.v * dt;
  };
  const approche = (x, cible, tau, dt) => x + (cible - x) * (1 - Math.exp(-dt / tau));
  const reduit = matchMedia("(prefers-reduced-motion: reduce)");
  // gestes : déclenchés quand leur classe apparaît sur le conteneur (mêmes durées que le dessin classique), ou lancés
  // par Philibert lui-même (noms en « _ » : coups de langue, regard, fanon, queue, bouche ouverte quand il a chaud).
  // f(u, i, n, hors, p) → { x, y, r : tête ; fanon ; bouche (degrés) ; langue (unités) ; tangage (tronc) ; queue (bout) }
  // « hors » : pas dans un mini-jeu (le jeu « En rythme » garde des gestes purs, pour qu'on les reconnaisse).
  const bosse = u => cles([[0, 0], [.5, 1], [1, 0]], u);
  const UNE_FOIS = {
    hoche: { d: .34, n: 4, f: (u, i, n, hors) => {
      const k = bosse(u), o = { y: 2.6 * k, r: 5 * k };
      if (hors) { const env = Math.sin(Math.PI * Math.min(1, (i + u) / n)); o.fanon = .45 * env; o.tangage = -1.6 * env; }  // parade : fanon et avant du corps relevé
      return o;
    } },
    "hoche-petit": { d: .26, devin: .42, n: 2, f: u => { const k = bosse(u); return { y: 2.6 * k, r: 5 * k }; } },
    "hoche-grand": { d: .8, devin: 1.2, n: 1, f: u => { const k = cles([[0, 0], [.4, 1], [1, 0]], u); return { y: 6 * k, r: 11 * k }; } },
    fanon: { d: .22, devin: .35, n: 6, nDevin: 4, f: (u, i) => ({ fanon: lisse(i % 2 ? 1 - u : u) }) },
    // repas : la tête descend, la bouche s'ouvre en approchant et se referme d'un coup (il croque)
    mange: { d: .3, delai: .35, n: 4, f: (u, i, n, hors) => {
      const k = bosse(u);
      return { y: 3.4 * k, r: 8 * k, bouche: hors ? 13 * cles([[0, 0], [.3, 1], [.5, 1], [.62, 0], [1, 0]], u) : 0 };
    } },
    refus: { d: .3, n: 4, f: u => ({ r: cles([[0, 0], [.25, -7], [.75, 5], [1, 0]], u) }) },
    // coup de langue : il « goûte » l'air ou le sable (langue charnue et rouge des iguanes)
    _langue: { d: .42, n: 2, f: u => ({ y: .8 * bosse(u), r: 3 * bosse(u), bouche: 5 * cles([[0, 0], [.15, 1], [.85, 1], [1, 0]], u),
      langue: 3.4 * cles([[0, 0], [.2, 0], [.45, 1], [.62, 1], [.88, 0], [1, 0]], u) }) },
    // trop chaud : il garde la bouche grande ouverte un moment pour se rafraîchir (comme les vrais iguanes)
    _baille: { d: 2.4, n: 1, f: u => { const k = cles([[0, 0], [.18, 1], [.82, 1], [1, 0]], u); return { bouche: 21 * k, r: -7 * k, y: -.6 * k }; } },
    _regard: { d: 1.8, n: 1, f: (u, i, n, hors, p) => { const k = cles([[0, 0], [.25, 1], [.75, 1], [1, 0]], u); return { r: p.r * k }; } },
    _fanon: { d: .7, n: 1, f: u => ({ fanon: .55 * bosse(u) }) },
    _queue: { d: 2, n: 1, f: u => ({ queue: -5 * cles([[0, 0], [.3, 1], [.7, 1], [1, 0]], u) }) },
  };
  const VIGILE = new Set(Object.keys(UNE_FOIS).filter(c => c[0] !== "_"));
  const rigs = new Set();
  const MEMOIRE = new WeakMap();                         // conteneur → son dernier Philibert animé
  // ce qu'il peut suivre des yeux : la souris (si elle a bougé récemment) et la petite faune de l'île
  const POINTEUR = { x: 0, y: 0, t: -1e9 };
  addEventListener("pointermove", ev => { POINTEUR.x = ev.clientX; POINTEUR.y = ev.clientY; POINTEUR.t = performance.now(); }, { passive: true });
  const FAUNE = ".phb-crabe, .phb-violon, .phb-mouette, .phb-goeland-sol, .phb-papillon";

  class Rig {
    constructor(el, spec) {
      this.el = el; this.spec = spec;
      this.cont = el.closest(".phb-anim");
      this.racine = el.querySelector(".phb-r-racine");
      const q = el.querySelector(".phb-r-queue");
      this.qEl = { g: q }; for (const p of q.querySelectorAll("[data-k]")) this.qEl[p.dataset.k] = p;
      this.troncs = [...el.querySelectorAll(".phb-r-tronc")];
      this.teteEl = el.querySelector(".phb-r-tete"); this.couEl = el.querySelector(".phb-r-cou");
      this.fanonEl = el.querySelector(".phb-r-fanon"); this.paupEl = el.querySelector(".phb-r-paupiere");
      this.pupEl = el.querySelector(".phb-r-pupille");
      this.ventreEl = el.querySelector(".phb-r-ventre");
      this.lumEls = [...el.querySelectorAll(".phb-lum")]; this.refletEls = [...el.querySelectorAll("[data-reflet]")]; this.lumSigne = 1;
      const b = el.querySelector(".phb-r-bouche");
      this.bEl = b ? { g: b, gorge: b.querySelector('[data-k="gorge"]'), langue: b.querySelector('[data-k="langue"]'), machoire: b.querySelector('[data-k="machoire"]'), vu: false } : null;
      this.pEl = {};
      for (const g of el.querySelectorAll(".phb-r-patte")) { const o = {}; for (const p of g.querySelectorAll("[data-k]")) o[p.dataset.k] = p; this.pEl[g.dataset.p] = o; }
      const plat = spec.pose === "plat" || spec.pose === "dort", nage = spec.pose === "nage";
      this.e = poseRepos(plat, nage);
      this.qs = Array.from({ length: NOS }, () => ({ x: 0, v: 0 }));
      this.tete = { x: 0, y: 0, r: 0 }; this.plat = plat ? 1 : 0; this.nage = nage ? 1 : 0;
      this.phase = 0; this.marche = 0; this.cm = null; this.signe = 0;
      this.pieds = {}; for (const L of PATTES) this.pieds[L.id] = { plante: null, leve: null, appui: false };
      this.actions = new Map();                                     // geste → { t0 : instant de départ, p : paramètres }
      this.cligne = { prochain: 1 + Math.random() * 4, debut: -1 };
      this.regard = { r: 0, px: 0, py: 0, cible: null, prochain: 0 };
      this.fanRot = { x: 0, v: 0 }; this.teteYPrec = null;
      this.spont = 4 + Math.random() * 6;                            // prochain petit geste spontané
      this.t = 0; this.dernier = 0; this.sale = true;
      // le conteneur a déjà eu un Philibert (dessin remplacé : il change de pose, d'humeur, d'accessoire…) : on reprend
      // là où il en était (marche, pieds, queue, tête, gestes), et il passe en douceur à sa nouvelle pose
      const avant = this.cont && MEMOIRE.get(this.cont);
      if (avant && avant !== this) {
        const copie = v => JSON.parse(JSON.stringify(v));
        this.e = { ...copie(avant.e), raccourci: avant.e.raccourci };
        for (const k of ["plat", "nage", "phase", "marche", "signe", "t", "spont", "teteYPrec"]) this[k] = avant[k];
        this.qs = copie(avant.qs); this.tete = { ...avant.tete }; this.cligne = { ...avant.cligne };
        this.regard = { ...avant.regard }; this.fanRot = { ...avant.fanRot };
        this.cm = avant.cm; this.actions = new Map(avant.actions);
        for (const L of PATTES) this.pieds[L.id] = { ...avant.pieds[L.id] };
      }
      if (this.cont) MEMOIRE.set(this.cont, this);
      this.devin = !!(this.cont && this.cont.classList.contains("phb-devin-perso"));
      this.obs = this.cont ? new MutationObserver(rec => this.classes(rec)) : null;
      if (this.obs) this.obs.observe(this.cont, { attributes: true, attributeFilter: ["class"], attributeOldValue: true });
    }
    lancer(c, p = {}) { this.actions.set(c, { t0: this.t, p }); }
    classes(recs) {
      // chaque changement de classe, même retiré puis remis aussitôt (relance d'une animation), redémarre le geste
      const vals = recs.map(r => r.oldValue || "").concat(this.cont.getAttribute("class") || "");
      for (let i = 1; i < vals.length; i++) {
        const avant = new Set(vals[i - 1].split(/\s+/)), apres = new Set(vals[i].split(/\s+/));
        for (const c of apres) if (VIGILE.has(c) && !avant.has(c)) {
          this.lancer(c);
          if (c === "mange" && !this.devin) this.lancer("_langue", { n: 1 });   // un coup de langue sur l'aliment avant de croquer
        }
        for (const c of avant) if (VIGILE.has(c) && !apres.has(c)) this.actions.delete(c);
      }
      this.sale = true;
    }
    a(c) { return !!(this.cont && this.cont.classList.contains(c)); }
    signaler(nom, detail) { if (this.cont) this.cont.dispatchEvent(new CustomEvent(nom, { detail })); }
    vivant() { return this.el.isConnected; }
    visible() { return this.el.getClientRects().length > 0; }
    // ce qu'il regarde : la souris si elle a bougé récemment, sinon la bête la plus proche devant lui (île)
    chercherCible(Mi) {
      const k = this.spec.teteK || 1, E = [86 + 15.4 * k, 36 - 5.4 * k];       // l'œil, dans le repère du dessin
      let best = null;
      const essai = (x, y, portee, poids) => {
        const l = new DOMPoint(x, y).matrixTransform(Mi), dx = l.x - E[0], dy = l.y - E[1], d = Math.hypot(dx, dy);
        if (dx < -4 || d > portee || d < 3) return;                       // derrière lui, trop loin, ou sur lui
        if (!best || d * poids < best.s) best = { dx, dy, s: d * poids };
      };
      if (performance.now() - POINTEUR.t < 2500) essai(POINTEUR.x, POINTEUR.y, 220, .6);
      const scene = this.el.closest(".phb-scene");
      if (scene) for (const b of scene.querySelectorAll(FAUNE)) {
        const r = b.getBoundingClientRect();
        if (r.width) essai(r.left + r.width / 2, r.top + r.height / 2, 170, 1);
      }
      return best;
    }
    // un pas de temps : lit l'état (classes, mouvement à l'écran) et calcule la nouvelle pose
    pas(dt, fige) {
      this.t += dt;
      const e = this.e, t = this.t;
      const sp = this.spec.pose;
      const dort = this.a("dort") || sp === "dort";
      const plat = this.a("plat") || dort || sp === "plat";
      const nage = this.a("nage") || sp === "nage";
      const marche = this.a("marche") && !fige;
      const tau = fige ? 1e-4 : .14;
      if (fige) this.actions.clear();                                  // pas de gestes en mode figé
      this.plat = approche(this.plat, plat ? 1 : 0, tau, dt);
      this.nage = approche(this.nage, nage ? 1 : 0, tau, dt);
      e.plat = this.plat; e.nage = this.nage;

      // --- mouvement réel à l'écran (pour poser les pieds sans glisser) ---
      let avance = 0, M = null, Mi = null;
      // la position à l'écran oblige le navigateur à refaire la mise en page : on ne la lit qu'en marchant, pour le regard
      // (3 fois par seconde) et deux fois par seconde au repos (demi-tours, lumière)
      const lire = !fige && (marche || this.marche > .01 || t >= (this.lecture || 0) || t >= this.regard.prochain);
      if (lire) {
        this.lecture = t + .5;
        try { M = this.racine.getScreenCTM(); } catch (x) { M = null; }
        const det = M ? M.a * M.d - M.b * M.c : 0;
        const signe = Math.sign(det);
        if (!M || Math.abs(det) < 1e-4 || (this.signe && signe !== this.signe)) {   // demi-tour en cours : on repart des pieds au repos
          if (M && Math.abs(det) >= 1e-4) this.signe = signe;                        // nouveau sens retenu : la marche reprend à l'image suivante
          M = null;
          for (const L of PATTES) Object.assign(this.pieds[L.id], { plante: null, leve: null, appui: false });
        } else {
          Mi = M.inverse();
          if (this.cm) {
            const w = new DOMPoint(64, 50).matrixTransform(this.cm), l = w.matrixTransform(Mi);
            avance = -(l.x - 64);
            if (Math.abs(avance) > FOULEE * .8) {                              // téléporté : on repose les pieds
              avance = 0;
              for (const L of PATTES) Object.assign(this.pieds[L.id], { plante: null, leve: null, appui: false });
            }
          }
          this.signe = signe;
        }
        this.cm = M;
      }
      this.marche = approche(this.marche, marche ? 1 : 0, .12, dt);
      if (marche && M) this.phase += Math.max(0, avance) / FOULEE;

      // --- pieds ---
      for (const L of PATTES) {
        const pi = this.pieds[L.id];
        const repos = lerp2(lerp2(L.P, L.plat, this.plat), L.nage, this.nage);
        if (marche && M) {
          const u = ((this.phase + L.phase) % 1 + 1) % 1;
          const pose = [L.P[0] + FOULEE * APPUI / 2, L.P[1]];
          if (u < APPUI) {
            if (!pi.appui || !pi.plante) {                                     // le pied se pose là où il est : on retient sa place à l'écran
              const p = e.pieds[L.id];
              pi.plante = new DOMPoint(p[0], p[1]).matrixTransform(M);
              // le pied touche le sol : l'île peut y laisser une empreinte (évènement « phb-pas », coordonnées d'écran)
              if (!this.a("grimpe") && this.nage < .1) this.signaler("phb-pas", { x: pi.plante.x, y: pi.plante.y, loin: !!L.loin });
              pi.appui = true;
            }
            const l = pi.plante.matrixTransform(Mi);
            e.pieds[L.id] = [l.x, l.y];
            e.doigts[L.id] = 0;
          } else {
            if (pi.appui) {
              pi.leve = e.pieds[L.id].slice(); pi.appui = false; pi.plante = null;
              // le pied repart : parfois un peu de sable projeté vers l'arrière (évènement « phb-sable »)
              if (!L.loin && !this.a("grimpe") && Math.random() < .35) {
                const a = new DOMPoint(pi.leve[0], pi.leve[1]).matrixTransform(M), b = new DOMPoint(pi.leve[0] - 1, pi.leve[1]).matrixTransform(M);
                const n = Math.hypot(b.x - a.x, b.y - a.y) || 1;
                this.signaler("phb-sable", { x: a.x, y: a.y, dx: (b.x - a.x) / n });
              }
            }
            const v = (u - APPUI) / (1 - APPUI), de = pi.leve || L.P;
            const p = lerp2(de, pose, lisse(v));
            e.pieds[L.id] = [p[0], p[1] - LEVER * Math.sin(Math.PI * v)];
            e.doigts[L.id] = (L.arriere ? 18 : 12) * Math.sin(Math.PI * Math.min(1, v * 1.4)) * (v < .5 ? 1 : .4);
          }
        } else {
          if (pi.appui || pi.leve) Object.assign(pi, { plante: null, leve: null, appui: false });
          const p = e.pieds[L.id];
          e.pieds[L.id] = [approche(p[0], repos[0], tau * 1.4, dt), approche(p[1], repos[1], tau * 1.4, dt)];
          e.doigts[L.id] = approche(e.doigts[L.id] || 0, doigtsRepos(L, this.plat, this.nage), tau, dt);
        }
      }

      // --- petits gestes spontanés (jamais dans un mini-jeu, ni endormi, ni en marchant, ni à la nage) ---
      if (!fige && !this.devin && this.cont && t >= this.spont) {
        this.spont = t + 7 + Math.random() * 10;
        if (!marche && !dort && !nage && this.actions.size === 0) {
          const r = Math.random();
          if (this.a("chaud") && r < .7) this.lancer("_baille");
          else if (r < .45) this.lancer("_langue", { n: Math.random() < .5 ? 1 : 2 });
          else if (r < .7) this.lancer("_regard", { r: (Math.random() < .5 ? -1 : 1) * (4 + Math.random() * 5) });
          else if (r < .85) this.lancer("_fanon");
          else this.lancer("_queue");
        }
      }

      // --- gestes en cours ---
      let hx = 0, hy = 0, hr = 0, fanon = 0, bouche = 0, langue = 0, tangage = 0, queueBout = 0;
      let tdev = .78;
      if (this.devin) { const v = parseFloat(getComputedStyle(this.cont).getPropertyValue("--phb-t")); if (v > 0) tdev = v; }
      for (const [c, { t0, p }] of this.actions) {
        const A = UNE_FOIS[c];
        const d = this.devin && A.devin ? tdev * A.devin : A.d, n = p.n || (this.devin && A.nDevin ? A.nDevin : A.n);
        const tt = t - t0 - (A.delai || 0);
        if (tt < 0) continue;
        if (tt >= d * n) { this.actions.delete(c); continue; }
        const i = Math.floor(tt / d), u = (tt - i * d) / d;
        const o = A.f(u, i, n, !this.devin, p);
        hx += o.x || 0; hy += o.y || 0; hr += o.r || 0; tangage += o.tangage || 0; queueBout += o.queue || 0;
        fanon = Math.max(fanon, o.fanon || 0); bouche = Math.max(bouche, o.bouche || 0); langue = Math.max(langue, o.langue || 0);
      }

      // --- tronc : ondulation de la marche, respiration, posé à plat, parade ---
      const ph = this.phase * Math.PI * 2, mk = this.marche;
      const bob = -.4 * (1 - Math.cos(2 * ph)) * mk;
      const tang = .8 * Math.sin(ph) * mk;
      const respire = fige || marche || nage ? 0 : (1 - Math.cos(t * Math.PI * 2 / (dort ? 5 : 3.4))) / 2;
      e.tronc = { x: 0, y: 5.5 * this.plat + bob + .6 * this.nage, r: tang + tangage, sy: 1 + .02 * respire };
      e.raccourci = raccourci(this.plat, this.nage);

      // --- tête : gestes + humeur (triste, regarde) + toux + regard vers ce qui bouge, stable pendant la marche ---
      const triste = this.a("triste") ? 1 : 0, regarde = this.a("regarde") ? 1 : 0;
      const cy = 2.4 * triste - 1 * regarde, cr = 7 * triste - 9 * regarde;
      this.tete.y = approche(this.tete.y, cy, triste ? .1 : .16, dt);
      this.tete.r = approche(this.tete.r, cr, triste ? .1 : .16, dt);
      this.teteBouge = Math.abs(this.tete.y - cy) + Math.abs(this.tete.r - cr) > .03;
      if (this.a("malade") && !fige) {
        const u = (t % 4.5) / 4.5, kk = cles([[0, 0], [.86, 0], [.89, 1], [.92, 0], [.95, 1], [1, 0]], u);
        hy += 1.4 * kk; hr += 6 * kk;
      }
      // regard : tête un peu tournée vers la cible (vers le haut ou le bas : on le voit de profil) et pupille qui la suit
      const R = this.regard;
      if (fige || this.devin || dort) R.cible = null;
      else if (Mi && t >= R.prochain) { R.prochain = t + .35; R.cible = this.chercherCible(Mi); }   // sinon : il garde sa cible
      let cibleR = 0, cpx = 0, cpy = 0;
      if (R.cible) {
        const ang = Math.atan2(R.cible.dy, R.cible.dx) / RAD;
        cibleR = borne(ang * .4, -12, 9) * (marche ? .4 : 1);
        const v = unit(rot([R.cible.dx, R.cible.dy], -(cibleR + hr) * RAD));
        cpx = .5 * v[0]; cpy = .42 * v[1];
      }
      R.r = approche(R.r, cibleR, .3, dt); R.px = approche(R.px, cpx, .12, dt); R.py = approche(R.py, cpy, .12, dt);
      this.teteBouge = this.teteBouge || Math.abs(R.r - cibleR) > .05;
      e.tete = { x: hx, y: hy + this.tete.y - bob * .6, r: hr + this.tete.r + R.r - tang * .7 };
      e.pupille = [R.px, R.py];
      e.fanon = fanon; e.bouche = bouche; e.langue = langue;
      // le fanon ballotte : il suit la tête avec un léger retard (ressort un peu souple)
      const yTete = e.tete.y + e.tronc.y;
      const vy = this.teteYPrec === null || !dt ? 0 : (yTete - this.teteYPrec) / dt;
      this.teteYPrec = yTete;
      if (fige) { this.fanRot.x = 0; this.fanRot.v = 0; } else {
        const w = 11, cible = borne(-1.1 * vy, -6, 6), s = this.fanRot, h = Math.min(dt, .05);
        s.v += (w * w * (cible - s.x) - 1.1 * w * s.v) * h; s.x += s.v * h;
      }
      e.fanonRot = this.fanRot.x;

      // --- paupière (celle du bas) : clignements de temps en temps (et classe « cligne ») ---
      let paup = this.a("cligne") ? 1 : 0;
      if (!fige && !this.a("dort")) {
        if (t >= this.cligne.prochain) { this.cligne.debut = t; this.cligne.prochain = t + 3.5 + Math.random() * 4.5; }
        const tc = t - this.cligne.debut;
        if (tc >= 0 && tc < .2) paup = Math.max(paup, cles([[0, 0], [.4, 1], [.6, 1], [1, 0]], tc / .2));
      }
      e.paupiere = paup;

      // --- queue : ondulation (marche, nage, repos) avec un léger retard (ressorts), bout qui se relève parfois ---
      for (let j = 0; j < NOS; j++) {
        const f = j / (NOS - 1);
        const marcheQ = 1.1 * Math.sin(ph - .8 * j) * (.4 + f) * mk;
        const nageQ = 2.4 * Math.sin(t * Math.PI * 2 / .9 - .7 * j) * (.3 + f) * this.nage;
        const reposQ = .35 * Math.sin(t * Math.PI * 2 / 5.5 - .5 * j) * (1 - mk) * (1 - this.nage) * (fige ? 0 : 1);
        const bout = j >= 5 ? queueBout * (j - 4) / 3 : 0;
        const cible = (marcheQ + nageQ + reposQ + bout - 1.4 * this.plat * (j === 0 ? 1 : 0)) * RAD;
        if (fige) { this.qs[j].x = cible; this.qs[j].v = 0; } else ressort(this.qs[j], cible, 16, Math.min(dt, .05));
        e.queue[j] = this.qs[j].x;
      }
    }
    // écrit la pose dans le SVG
    dessiner() {
      const g = geometrie(this.e);
      this.troncs[0].setAttribute("transform", g.tronc);
      for (let i = 1; i < this.troncs.length; i++) this.troncs[i].setAttribute("transform", g.troncFixe);
      this.qEl.g.setAttribute("transform", g.troncFixe);
      this.teteEl.setAttribute("transform", g.tete);
      if (this.couEl) this.couEl.setAttribute("transform", g.cou);
      if (this.fanonEl) { if (g.fanon) this.fanonEl.setAttribute("transform", g.fanon); else this.fanonEl.removeAttribute("transform"); }
      if (this.paupEl) this.paupEl.setAttribute("transform", g.paupiere);
      if (this.pupEl) this.pupEl.setAttribute("transform", `translate(${r2(g.pupille[0])} ${r2(g.pupille[1])})`);
      const B = this.bEl;
      if (B) {
        if (g.bouche) {
          B.gorge.setAttribute("d", g.bouche.gorge); B.langue.setAttribute("d", g.bouche.langue); B.machoire.setAttribute("transform", g.bouche.machoire);
          if (!B.vu) { B.g.removeAttribute("display"); B.vu = true; }
        } else if (B.vu) { B.g.setAttribute("display", "none"); B.vu = false; }
      }
      const q = queueChemins(queueGeo(g.queue), this.spec.taille, this.spec.royal), Q = this.qEl;
      Q.ep.setAttribute("d", q.ep); Q.tube.setAttribute("d", q.tube); if (Q.tubeT) Q.tubeT.setAttribute("d", q.tube); if (Q.tubeL) Q.tubeL.setAttribute("d", q.tube);
      Q.anneaux.setAttribute("d", q.anneaux); Q.lum1.setAttribute("d", q.lum1); Q.lum2.setAttribute("d", q.lum2); Q.trait.setAttribute("d", q.trait);
      if (Q.mouille) Q.mouille.setAttribute("d", `${q.lum1} ${q.lum2}`);
      if (this.ventreEl) this.ventreEl.setAttribute("opacity", g.ventre);
      this.orienterLumiere();
      for (const L of PATTES) {
        const p = g.pattes[L.id], o = this.pEl[L.id];
        if (!o) continue;
        o.bas.setAttribute("d", p.bas); if (o.basT) o.basT.setAttribute("d", p.bas);
        o.haut.setAttribute("d", p.haut); if (o.hautT) o.hautT.setAttribute("d", p.haut);
        o.dg.setAttribute("d", p.dg); o.gr.setAttribute("d", p.gr);
        o.pied.setAttribute("cx", p.pied.cx); o.pied.setAttribute("cy", p.pied.cy);
        if (p.pied.transform) o.pied.setAttribute("transform", p.pied.transform); else o.pied.removeAttribute("transform");
        if (o.lum) o.lum.setAttribute("d", p.lum);
        if (o.ombre) { o.ombre.setAttribute("cx", p.ombre.cx); o.ombre.setAttribute("cy", p.ombre.cy); o.ombre.setAttribute("opacity", p.ombre.o); }
      }
    }
    // la lumière vient toujours du même côté de l'écran : quand Philibert se retourne (dessin en miroir), on retourne
    // l'éclairage et le reflet de l'œil
    orienterLumiere() {
      let s = this.signe;
      if (!s) { try { const M = this.racine.getScreenCTM(); s = M && M.a * M.d - M.b * M.c < 0 ? -1 : 1; } catch (x) { s = 1; } }
      if (s === this.lumSigne || !this.spec.lum) return;
      this.lumSigne = s;
      const { dx, dy } = this.spec.lum, sx = dx * s;
      for (const g of this.lumEls) {
        const [cx, cy, r] = g.dataset.c.split(" ").map(Number);
        g.setAttribute("x1", r2(cx + sx * r)); g.setAttribute("y1", r2(cy + dy * r)); g.setAttribute("x2", r2(cx - sx * r)); g.setAttribute("y2", r2(cy - dy * r));
      }
      for (const el of this.refletEls) {
        const k = el.dataset.reflet === "1" ? 1.05 : -.95;
        el.setAttribute("cx", r2(101.5 + k * sx)); el.setAttribute("cy", r2(30.6 + k * dy));
      }
    }
    occupe() {                                                         // en mouvement : cadence pleine ; sinon, cadence de repos
      return this.a("marche") || this.a("nage") || this.actions.size > 0 || !!this.teteBouge || this.marche > .01
        || Math.abs(this.plat - Math.round(this.plat)) > .01 || Math.abs(this.nage - Math.round(this.nage)) > .01;
    }
    fin() { if (this.obs) this.obs.disconnect(); }
  }

  // ---------------- une seule boucle pour tous ----------------
  let rafPlanifie = 0, boucle = 0, avant = 0;
  function planifier() {
    if (rafPlanifie) return;
    rafPlanifie = requestAnimationFrame(() => { rafPlanifie = 0; chercher(); });
  }
  function chercher() {
    for (const el of document.querySelectorAll("svg[data-phb-rig]:not([data-phb-vu])")) {
      el.setAttribute("data-phb-vu", "");
      const spec = SPECS.get(el.dataset.phbRig);
      if (!spec || !el.closest(".phb-anim")) continue;                   // portrait, médaillon, garde-robe : pose fixe
      const r = new Rig(el, spec);
      rigs.add(r);
      sur(r, () => r.dessiner());                                        // avant la première peinture : pas d'à-coup s'il reprend une pose
    }
    if (rigs.size && !boucle) { avant = performance.now(); boucle = requestAnimationFrame(image); }
  }
  const gm = () => document.body.classList.contains("gamemode");
  // une erreur sur un Philibert ne doit jamais arrêter les autres : il est retiré (il garde sa dernière pose)
  const sur = (r, f) => { try { f(); return true; } catch (x) { console.error("Philibert (squelette) :", x); r.fin(); rigs.delete(r); return false; } };
  function image(maintenant) {
    boucle = 0;
    const dt = Math.min(.1, Math.max(0, (maintenant - avant) / 1000));
    avant = maintenant;
    const fige = reduit.matches || gm();
    const aFaire = [];
    for (const r of rigs) {
      if (!r.vivant()) { r.fin(); rigs.delete(r); continue; }
      r.attente = (r.attente || 0) + dt;
      if (document.hidden || !r.visible()) continue;
      const fps = fige ? 0 : r.spec.leger ? (r.occupe() ? 30 : 15) : r.occupe() ? 60 : 24;
      if (fige ? !r.sale : r.attente < 1 / fps - .004) continue;
      aFaire.push(r);
    }
    // d'abord toutes les lectures (position à l'écran), puis toutes les écritures : une seule mise en page par image
    const prets = aFaire.filter(r => sur(r, () => { r.pas(fige ? 1 : Math.min(r.attente, .1), fige); r.attente = 0; r.sale = false; }));
    for (const r of prets) sur(r, () => r.dessiner());
    if (rigs.size) boucle = requestAnimationFrame(image);
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && rigs.size && !boucle) { avant = performance.now(); boucle = requestAnimationFrame(image); } });

  window.PhilibertSquelette = { pour, svg, images, actif: actifOuForce, choisir, PATTES, FOULEE, _rigs: rigs };
})();
