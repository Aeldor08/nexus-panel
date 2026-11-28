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
  const PIVOT_TRONC = [62, 48], PIVOT_COU = [86, 37], PIVOT_FANON = [94, 40.4], PIVOT_PAUP = [101.4, 27.3];
  // ordre de dessin : les deux pattes lointaines derrière le corps, les deux proches devant ; « phase » : paires diagonales
  const PATTES = [
    { id: "ar_loin", H: [46.8, 41.8], G: [51.6, 47], P: [48.2, 53.6], arriere: true, loin: true, w: [4.8, 3, 2.1], k: .9, phase: 0 },
    { id: "av_loin", H: [75.2, 41.6], G: [72.2, 46.8], P: [75.8, 53.4], arriere: false, loin: true, w: [3.6, 2.6, 1.9], k: .9, phase: .5 },
    { id: "ar", H: [51, 43.4], G: [56.4, 48.6], P: [52.4, 54.8], arriere: true, w: [5.8, 3.4, 2.3], k: 1, phase: .5 },
    { id: "av", H: [80, 43], G: [76.6, 48.4], P: [80.6, 54.8], arriere: false, w: [4.4, 3, 2.1], k: 1, phase: 0 },
  ];
  for (const L of PATTES) {
    L.l1 = dist(L.H, L.G); L.l2 = dist(L.G, L.P);
    // à plat (soleil, sommeil) : corps posé, pattes écartées sur le côté : genou à hauteur de hanche vers l'avant,
    // coude vers l'arrière, pieds à plat sur le sable (y du repos) ; le corps est abaissé de 5,5
    L.plat = [L.H[0] + (L.arriere ? 4 : -.5), L.P[1]];
    // nage : pattes presque tendues vers l'arrière le long du ventre (elles traînent), doigts vers l'arrière
    const n = (L.l1 + L.l2) * .7 * .93;
    L.nage = [L.H[0] - n * Math.cos(12 * RAD), L.H[1] + n * Math.sin(12 * RAD)];
  }
  const raccourci = (plat, nage) => 1 - .2 * plat - .3 * nage;
  const DOIGTS_NAGE = 165;                               // à la nage, les doigts pointent vers l'arrière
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
  function ik(L, H, P, f = 1) {
    const l1 = L.l1 * f, l2 = L.l2 * f;
    let dx = P[0] - H[0], dy = P[1] - H[1], d = Math.hypot(dx, dy) || 1e-6;
    const dmax = l1 + l2 - .02, dmin = Math.abs(l1 - l2) + .2;
    if (d > dmax || d < dmin) { const k = (d > dmax ? dmax : dmin) / d; dx *= k; dy *= k; d = Math.hypot(dx, dy); P = [H[0] + dx, H[1] + dy]; }
    const a = Math.atan2(dy, dx), b = Math.acos(borne((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
    const K1 = [H[0] + l1 * Math.cos(a + b), H[1] + l1 * Math.sin(a + b)], K2 = [H[0] + l1 * Math.cos(a - b), H[1] + l1 * Math.sin(a - b)];
    const cote = K => dx * (K[1] - H[1]) - dy * (K[0] - H[0]);            // < 0 : genou vers l'avant (+x) pour une patte verticale
    return { G: (cote(K1) < 0) === L.arriere ? K1 : K2, P };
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

  // ---------------- pose : tout ce qui bouge, calculé à partir de l'état ----------------
  // e = { tronc: {x, y, r, sy}, tete: {x, y, r}, fanon: 0..1, paupiere: 0..1, queue: [8 angles en rad], pieds: {id: [x,y]}, doigts: {id: deg} }
  function poseRepos(plat, nage) {
    const pieds = {}, doigts = {};
    for (const L of PATTES) { pieds[L.id] = (nage ? L.nage : plat ? L.plat : L.P).slice(); doigts[L.id] = nage ? DOIGTS_NAGE : 0; }
    return { tronc: { x: 0, y: plat ? 5.5 : nage ? .6 : 0, r: 0, sy: 1 }, tete: { x: 0, y: 0, r: 0 }, fanon: 0, paupiere: 0,
      queue: new Array(NOS).fill(0), pieds, doigts, raccourci: raccourci(plat ? 1 : 0, nage ? 1 : 0) };
  }
  function geometrie(e) {
    const t = e.tronc;
    const M = mul(mul(tr(t.x, t.y), rotM(t.r, PIVOT_TRONC[0], PIVOT_TRONC[1])), echM(1, t.sy, PIVOT_TRONC[0], PIVOT_TRONC[1]));
    const MH = mul(tr(t.x, t.y), rotM(t.r, PIVOT_TRONC[0], PIVOT_TRONC[1]));       // les hanches ne « respirent » pas
    const pattes = {};
    for (const L of PATTES) {
      const H = app(MH, L.H), r = ik(L, H, e.pieds[L.id], e.raccourci || 1);
      pattes[L.id] = patteChemins(L, H, r.G, r.P, e.doigts[L.id] || 0);
    }
    const tete = mul(tr(e.tete.x, e.tete.y), rotM(e.tete.r, PIVOT_COU[0], PIVOT_COU[1]));
    const cou = mul(tr(e.tete.x * .5, e.tete.y * .5), rotM(e.tete.r * .5, PIVOT_COU[0], PIVOT_COU[1]));
    const f = e.fanon;
    return {
      tronc: txt(M), troncFixe: txt(MH), tete: txt(tete), cou: txt(cou),
      fanon: f > .001 ? txt(echM(1 + .08 * f, 1 + .5 * f, PIVOT_FANON[0], PIVOT_FANON[1])) : "",
      paupiere: txt(echM(1, Math.max(0, Math.min(1, e.paupiere)), PIVOT_PAUP[0], PIVOT_PAUP[1])),
      pattes, queue: e.queue,
    };
  }

  // ---------------- le dessin (SVG) ----------------
  const SPECS = new Map();                               // clé du dessin → ce qu'il faut pour le redessiner en mouvement
  const hacher = s => { let h = 2166136261; for (let k = 0; k < s.length; k++) { h ^= s.charCodeAt(k); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); };

  function svg(o = {}) {
    const m = morceaux(o, { fanon: "phb-r-fanon", paupiere: "phb-r-paupiere" });
    const { c, u, PA, loin, doigtLoin, leger } = m;
    const cle = hacher(JSON.stringify(o));
    const taille = { bebe: .45, juvenile: .72, sage: 1.05 }[o.stade] || 1;
    const annelee = (o.marques || []).includes("queue_annelee");
    const spec = {
      leger, taille, royal: o.variante === "royal", pose: m.pose,
      styles: {
        ar_loin: { fill: loin, doigt: doigtLoin }, av_loin: { fill: loin, doigt: doigtLoin },
        ar: { fill: `url(#${u}-m)`, doigt: teinte(c.membre, -.08), tex: leger ? "" : `${u}-e`, lum: true },
        av: { fill: `url(#${u}-m)`, doigt: teinte(c.membre, -.08), tex: leger ? "" : `${u}-e`, lum: true },
      },
    };
    SPECS.set(cle, spec);
    if (SPECS.size > 80) SPECS.delete(SPECS.keys().next().value);
    planifier();

    const plat = m.pose === "plat" || m.pose === "dort", nage = m.pose === "nage";
    const g = geometrie(poseRepos(plat, nage));
    const q = queueChemins(queueGeo(g.queue), taille, spec.royal);
    const opB = annelee ? .88 : { bebe: .22, juvenile: .38, sage: .42 }[o.stade] || .55;
    const trait = `stroke="${teinte(c.dos, -.25)}" stroke-width=".5" stroke-opacity=".75" fill="none"`;
    const patteSvg = L => {
      const st = spec.styles[L.id], p = g.pattes[L.id];
      const ligne = `stroke="${PA.trait}" stroke-width=".35" stroke-opacity=".45"`;
      return `<g class="phb-r-patte" data-p="${L.id}">
        <path data-k="bas" d="${p.bas}" fill="${st.fill}" ${ligne}/>${st.tex ? `<path data-k="basT" d="${p.bas}" fill="url(#${st.tex})"/>` : ""}
        <ellipse data-k="pied" cx="${p.pied.cx}" cy="${p.pied.cy}" rx="${r2(1.5 * L.k)}" ry=".95" fill="${st.doigt}"${p.pied.transform ? ` transform="${p.pied.transform}"` : ""}/>
        <path data-k="dg" d="${p.dg}" stroke="${st.doigt}" stroke-width="${r2(.95 * L.k)}" stroke-linecap="round" fill="none"/>
        <path data-k="gr" d="${p.gr}" stroke="${PA.ongle}" stroke-width=".55" stroke-linecap="round" fill="none"/>
        <path data-k="haut" d="${p.haut}" fill="${st.fill}"/>${st.tex ? `<path data-k="hautT" d="${p.haut}" fill="url(#${st.tex})"/>` : ""}
        ${st.lum ? `<path data-k="lum" d="${p.lum}" stroke="#fff" stroke-opacity=".2" stroke-width=".8" fill="none" stroke-linecap="round"/>` : ""}</g>`;
    };
    const P = id => patteSvg(PATTES.find(L => L.id === id));
    const tete = m.tete.replace('<ellipse class="phb-r-paupiere"', `<ellipse class="phb-r-paupiere" transform="${g.paupiere}"`);
    return `<svg ${m.attrs.replace('class="phb-svg ', 'class="phb-svg phb-rig ')} data-phb-rig="${cle}">
      ${m.defs}
      ${m.ombre}
      <g class="phb-r-racine" transform="${m.echelle}">
        <g class="phb-r-queue" transform="${g.troncFixe}"><g transform="${m.queueEch}">
          <path data-k="ep" d="${q.ep}" fill="${c.crete}" stroke="${teinte(c.dos, -.2)}" stroke-width=".3" stroke-linejoin="round"/>
          <path data-k="tube" d="${q.tube}" fill="url(#${u}-q)"/>${leger ? "" : `<path data-k="tubeT" d="${q.tube}" fill="url(#${u}-e)"/>`}
          <path data-k="anneaux" d="${q.anneaux}" fill="${annelee ? "#1d1b15" : c.bande}" opacity="${opB}"/>
          <path data-k="lum1" d="${q.lum1}" stroke="#fff" stroke-opacity=".2" stroke-width=".9" fill="none" stroke-linecap="round"/>
          <path data-k="lum2" d="${q.lum2}" stroke="#fff" stroke-opacity=".18" stroke-width=".7" fill="none" stroke-linecap="round"/>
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
          ${tete}
        </g></g></g>
        <g class="phb-r-tronc" transform="${g.troncFixe}"><g class="phb-r-cou" transform="${g.cou}"><g transform="${m.teteEch}">${m.acc.cou}</g></g></g>
      </g></svg>`;
  }

  // ---------------- un Philibert animé ----------------
  const ressort = (s, cible, w, dt) => {                 // ressort amorti critique : s = {x, v}
    const a = w * w * (cible - s.x) - 2 * w * s.v;
    s.v += a * dt; s.x += s.v * dt;
  };
  const approche = (x, cible, tau, dt) => x + (cible - x) * (1 - Math.exp(-dt / tau));
  const reduit = matchMedia("(prefers-reduced-motion: reduce)");
  // animations ponctuelles (déclenchées quand la classe apparaît sur le conteneur), mêmes durées que le dessin classique
  const UNE_FOIS = {
    hoche: { d: .34, n: 4, tete: u => { const k = cles([[0, 0], [.5, 1], [1, 0]], u); return [0, 2.6 * k, 5 * k]; } },
    "hoche-petit": { d: .26, devin: .42, n: 2, tete: u => { const k = cles([[0, 0], [.5, 1], [1, 0]], u); return [0, 2.6 * k, 5 * k]; } },
    "hoche-grand": { d: .8, devin: 1.2, n: 1, tete: u => { const k = cles([[0, 0], [.4, 1], [1, 0]], u); return [0, 6 * k, 11 * k]; } },
    fanon: { d: .22, devin: .35, n: 6, nDevin: 4, alterne: true, fanon: u => lisse(u) },
    mange: { d: .3, delai: .35, n: 4, tete: u => { const k = cles([[0, 0], [.5, 1], [1, 0]], u); return [0, 3.4 * k, 8 * k]; } },
    refus: { d: .3, n: 4, tete: u => [0, 0, cles([[0, 0], [.25, -7], [.75, 5], [1, 0]], u)] },
  };
  const VIGILE = new Set(Object.keys(UNE_FOIS));
  const rigs = new Set();
  const MEMOIRE = new WeakMap();                         // conteneur → son dernier Philibert animé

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
      this.pEl = {};
      for (const g of el.querySelectorAll(".phb-r-patte")) { const o = {}; for (const p of g.querySelectorAll("[data-k]")) o[p.dataset.k] = p; this.pEl[g.dataset.p] = o; }
      const plat = spec.pose === "plat" || spec.pose === "dort", nage = spec.pose === "nage";
      this.e = poseRepos(plat, nage);
      this.qs = Array.from({ length: NOS }, () => ({ x: 0, v: 0 }));
      this.tete = { x: 0, y: 0, r: 0 }; this.plat = plat ? 1 : 0; this.nage = nage ? 1 : 0;
      this.phase = 0; this.marche = 0; this.cm = null; this.signe = 0;
      this.pieds = {}; for (const L of PATTES) this.pieds[L.id] = { plante: null, leve: null, appui: false };
      this.actions = new Map();                                     // classe ponctuelle → instant de départ
      this.cligne = { prochain: 1 + Math.random() * 4, debut: -1 };
      this.t = 0; this.dernier = 0; this.sale = true;
      // le conteneur a déjà eu un Philibert (dessin remplacé : il change de pose, d'humeur, d'accessoire…) : on reprend
      // là où il en était (marche, pieds, queue, tête), et il passe en douceur à sa nouvelle pose
      const avant = this.cont && MEMOIRE.get(this.cont);
      if (avant && avant !== this) {
        const copie = v => JSON.parse(JSON.stringify(v));
        this.e = { ...copie(avant.e), raccourci: avant.e.raccourci };
        for (const k of ["plat", "nage", "phase", "marche", "signe", "t"]) this[k] = avant[k];
        this.qs = copie(avant.qs); this.tete = { ...avant.tete }; this.cligne = { ...avant.cligne };
        this.cm = avant.cm; this.actions = new Map(avant.actions);
        for (const L of PATTES) this.pieds[L.id] = { ...avant.pieds[L.id] };
      }
      if (this.cont) MEMOIRE.set(this.cont, this);
      this.obs = this.cont ? new MutationObserver(rec => this.classes(rec)) : null;
      if (this.obs) this.obs.observe(this.cont, { attributes: true, attributeFilter: ["class"], attributeOldValue: true });
    }
    classes(recs) {
      // chaque changement de classe, même retiré puis remis aussitôt (relance d'une animation), redémarre l'action
      const vals = recs.map(r => r.oldValue || "").concat(this.cont.getAttribute("class") || "");
      for (let i = 1; i < vals.length; i++) {
        const avant = new Set(vals[i - 1].split(/\s+/)), apres = new Set(vals[i].split(/\s+/));
        for (const c of apres) if (VIGILE.has(c) && !avant.has(c)) this.actions.set(c, this.t);
        for (const c of avant) if (VIGILE.has(c) && !apres.has(c)) this.actions.delete(c);
      }
      this.sale = true;
    }
    a(c) { return !!(this.cont && this.cont.classList.contains(c)); }
    vivant() { return this.el.isConnected; }
    visible() { return this.el.getClientRects().length > 0; }
    // un pas de temps : lit l'état (classes, mouvement à l'écran) et calcule la nouvelle pose
    pas(dt, fige) {
      this.t += dt;
      const e = this.e, t = this.t;
      const sp = this.spec.pose;
      const plat = this.a("plat") || this.a("dort") || sp === "plat" || sp === "dort";
      const nage = this.a("nage") || sp === "nage";
      const marche = this.a("marche") && !fige;
      const tau = fige ? 1e-4 : .14;
      if (fige) this.actions.clear();                                  // pas d'animations ponctuelles en mode figé
      this.plat = approche(this.plat, plat ? 1 : 0, tau, dt);
      this.nage = approche(this.nage, nage ? 1 : 0, tau, dt);

      // --- mouvement réel à l'écran (pour poser les pieds sans glisser) ---
      let avance = 0, M = null, Mi = null;
      if (!fige) {
        try { M = this.racine.getScreenCTM(); } catch (x) { M = null; }
        const det = M ? M.a * M.d - M.b * M.c : 0;
        const signe = Math.sign(det);
        if (!M || Math.abs(det) < 1e-4 || (this.signe && signe !== this.signe)) {   // demi-tour en cours : on repart des pieds au repos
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
              pi.appui = true;
            }
            const l = pi.plante.matrixTransform(Mi);
            e.pieds[L.id] = [l.x, l.y];
            e.doigts[L.id] = 0;
          } else {
            if (pi.appui) { pi.leve = e.pieds[L.id].slice(); pi.appui = false; pi.plante = null; }
            const v = (u - APPUI) / (1 - APPUI), de = pi.leve || L.P;
            const p = lerp2(de, pose, lisse(v));
            e.pieds[L.id] = [p[0], p[1] - LEVER * Math.sin(Math.PI * v)];
            e.doigts[L.id] = (L.arriere ? 18 : 12) * Math.sin(Math.PI * Math.min(1, v * 1.4)) * (v < .5 ? 1 : .4);
          }
        } else {
          if (pi.appui || pi.leve) Object.assign(pi, { plante: null, leve: null, appui: false });
          const p = e.pieds[L.id];
          e.pieds[L.id] = [approche(p[0], repos[0], tau * 1.4, dt), approche(p[1], repos[1], tau * 1.4, dt)];
          e.doigts[L.id] = approche(e.doigts[L.id] || 0, DOIGTS_NAGE * this.nage, tau, dt);
        }
      }

      // --- tronc : ondulation de la marche, respiration, posé à plat ---
      const ph = this.phase * Math.PI * 2, mk = this.marche;
      const bob = -.4 * (1 - Math.cos(2 * ph)) * mk;
      const tang = .8 * Math.sin(ph) * mk;
      const respire = fige || marche || nage ? 0 : (1 - Math.cos(t * Math.PI * 2 / (this.a("dort") || sp === "dort" ? 5 : 3.4))) / 2;
      e.tronc = { x: 0, y: 5.5 * this.plat + bob + .6 * this.nage, r: tang, sy: 1 + .02 * respire };
      e.raccourci = raccourci(this.plat, this.nage);

      // --- tête : actions ponctuelles + humeur (triste, regarde) + toux, stabilisée pendant la marche ---
      let hx = 0, hy = 0, hr = 0, fanon = 0;
      const devin = !!(this.cont && this.cont.classList.contains("phb-devin-perso"));
      let tdev = .78;
      if (devin) { const v = parseFloat(getComputedStyle(this.cont).getPropertyValue("--phb-t")); if (v > 0) tdev = v; }
      for (const [c, t0] of this.actions) {
        const A = UNE_FOIS[c];
        const d = devin && A.devin ? tdev * A.devin : A.d, n = devin && A.nDevin ? A.nDevin : A.n;
        const tt = t - t0 - (A.delai || 0);
        if (tt < 0) continue;
        if (tt >= d * n) { this.actions.delete(c); continue; }
        const i = Math.floor(tt / d), u = (tt - i * d) / d;
        if (A.tete) { const [x, y, r] = A.tete(u); hx += x; hy += y; hr += r; }
        if (A.fanon) fanon = Math.max(fanon, A.alterne && i % 2 ? A.fanon(1 - u) : A.fanon(u));
      }
      const triste = this.a("triste") ? 1 : 0, regarde = this.a("regarde") ? 1 : 0;
      const cy = 2.4 * triste - 1 * regarde, cr = 7 * triste - 9 * regarde;
      this.tete.y = approche(this.tete.y, cy, triste ? .1 : .16, dt);
      this.tete.r = approche(this.tete.r, cr, triste ? .1 : .16, dt);
      this.teteBouge = Math.abs(this.tete.y - cy) + Math.abs(this.tete.r - cr) > .03;
      if (this.a("malade") && !fige) {
        const u = (t % 4.5) / 4.5, kk = cles([[0, 0], [.86, 0], [.89, 1], [.92, 0], [.95, 1], [1, 0]], u);
        hy += 1.4 * kk; hr += 6 * kk;
      }
      e.tete = { x: hx, y: hy + this.tete.y - bob * .6, r: hr + this.tete.r - tang * .7 };
      e.fanon = fanon;

      // --- paupière : clignements de temps en temps (et classe « cligne ») ---
      let paup = this.a("cligne") ? 1 : 0;
      if (!fige && !this.a("dort")) {
        if (t >= this.cligne.prochain) { this.cligne.debut = t; this.cligne.prochain = t + 3.5 + Math.random() * 4.5; }
        const tc = t - this.cligne.debut;
        if (tc >= 0 && tc < .18) paup = Math.max(paup, cles([[0, 0], [.4, 1], [.6, 1], [1, 0]], tc / .18));
      }
      e.paupiere = paup;

      // --- queue : ondulation (marche, nage, repos) avec un léger retard (ressorts) ---
      for (let j = 0; j < NOS; j++) {
        const f = j / (NOS - 1);
        const marcheQ = 1.1 * Math.sin(ph - .8 * j) * (.4 + f) * mk;
        const nageQ = 2.4 * Math.sin(t * Math.PI * 2 / .9 - .7 * j) * (.3 + f) * this.nage;
        const reposQ = .35 * Math.sin(t * Math.PI * 2 / 5.5 - .5 * j) * (1 - mk) * (1 - this.nage) * (fige ? 0 : 1);
        const cible = (marcheQ + nageQ + reposQ - 1.4 * this.plat * (j === 0 ? 1 : 0)) * RAD;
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
      const q = queueChemins(queueGeo(g.queue), this.spec.taille, this.spec.royal), Q = this.qEl;
      Q.ep.setAttribute("d", q.ep); Q.tube.setAttribute("d", q.tube); if (Q.tubeT) Q.tubeT.setAttribute("d", q.tube);
      Q.anneaux.setAttribute("d", q.anneaux); Q.lum1.setAttribute("d", q.lum1); Q.lum2.setAttribute("d", q.lum2); Q.trait.setAttribute("d", q.trait);
      for (const L of PATTES) {
        const p = g.pattes[L.id], o = this.pEl[L.id];
        if (!o) continue;
        o.bas.setAttribute("d", p.bas); if (o.basT) o.basT.setAttribute("d", p.bas);
        o.haut.setAttribute("d", p.haut); if (o.hautT) o.hautT.setAttribute("d", p.haut);
        o.dg.setAttribute("d", p.dg); o.gr.setAttribute("d", p.gr);
        o.pied.setAttribute("cx", p.pied.cx); o.pied.setAttribute("cy", p.pied.cy);
        if (p.pied.transform) o.pied.setAttribute("transform", p.pied.transform); else o.pied.removeAttribute("transform");
        if (o.lum) o.lum.setAttribute("d", p.lum);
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

  window.PhilibertSquelette = { pour, svg, actif: actifOuForce, choisir, PATTES, FOULEE, _rigs: rigs };
})();
