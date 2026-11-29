"use strict";
/* Textures de Philibert, générées par le code (aucune image à télécharger, aucun droit à gérer).

   Chaque texture est une carte de relief en gris neutre (128 = rien ne change), posée sur les couleurs du dessin en
   mode « incrustation » (mix-blend-mode: overlay) : les bosses éclairées éclaircissent la couleur, les joints et le
   côté à l'ombre la foncent. La couleur reste donc celle de Philibert (variantes, mutations, marques, froid).
   Écailles : cellules de Voronoï pavables (un point par case d'une grille, rangées décalées comme des écailles
   imbriquées) ; hauteur = dôme au centre de la cellule, joint au bord (distance au 2ᵉ point le plus proche moins
   distance au 1ᵉʳ) ; ombrage par la normale du relief, lumière d'en haut un peu à gauche ; un fin grain par-dessus.
   Générées une seule fois (environ 120 ms pour les 25, par petits morceaux quand le navigateur est libre), gardées en mémoire.
   Dans la page : motifs SVG partagés (un seul <defs> caché, référencé par url(#phbt-…)) ; dessin utilisé comme image
   (canevas des mini-jeux, sans accès au document) : motifs intégrés au dessin, en plus basse résolution. */
(() => {
  // nombre pseudo-aléatoire stable par (x, y, graine)
  function hasard(x, y, s) {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  // les textures : taille du motif dans le dessin (unités du viewBox 128 × 64) et forme des écailles
  //   nx, ny : écailles par motif ; allonge > 1 : plus longues que hautes ; bombe : dôme ; joint : largeur du joint ;
  //   relief : force de l'ombrage ; grain : fin bruit
  const MODELES = {
    flanc: { w: 6, h: 6, nx: 9, ny: 10, allonge: 1, bombe: 1, joint: .2, relief: 1.1, grain: .07, graine: 3 },        // fines écailles granuleuses
    dos: { w: 9, h: 7, nx: 6, ny: 6, allonge: 1.25, bombe: 1.1, joint: .16, relief: 1.3, grain: .06, graine: 11 },     // plus grosses, le long du dos
    ventre: { w: 8, h: 4, nx: 4, ny: 3, allonge: 2.2, bombe: .55, joint: .1, relief: .9, grain: .04, graine: 17 },     // plaques en travers du ventre
    tete: { w: 10, h: 8, nx: 4, ny: 4, allonge: 1.15, bombe: .45, joint: .1, relief: 1, grain: .05, graine: 23 },     // plaques plates du crâne
    queue: { w: 6, h: 5, nx: 6, ny: 5, allonge: 1.6, bombe: .9, joint: .14, relief: 1.2, grain: .05, graine: 31 },    // écailles carrées en anneaux
  };
  // textures de l'île (unités du décor, viewBox 1000 × 500) : bruit fractal pavable, rides, alvéoles, fibres, vaguelettes,
  // et les matières des décorations (bois, corde, sable moulé, céramique, verre)
  const MATIERES = {
    sable: { w: 48, h: 48, type: "sable", relief: .6, graine: 41 },       // grains fins et petites rides laissées par le vent
    roche: { w: 44, h: 44, type: "roche", relief: 1.05, graine: 43 },     // roche patinée : ondulations, fin grain, fissures, rares petits creux
    ecorce: { w: 14, h: 28, type: "ecorce", relief: 1.2, graine: 47 },    // fibres du stipe du cocotier
    eau: { w: 60, h: 10, type: "eau", relief: 1, graine: 53 },            // vaguelettes allongées (en perspective : deux tailles)
    nuage: { w: 60, h: 40, type: "nuage", relief: 1.6, graine: 59 },      // bourrelets des cumulus (repère des nuages : 240 × 100)
    grain: { w: 96, h: 96, type: "grain", relief: 0, graine: 61 },        // grain très fin (la nuit, sur toute la scène)
    // matières des décorations de l'île (unités du décor) : posées en incrustation légère sur leurs couleurs
    bois: { w: 18, h: 54, type: "bois", relief: .9, graine: 113 },        // veinage vertical ondulé, fibres, un nœud (tourner le motif pour des planches)
    corde: { w: 4, h: 4, type: "corde", relief: 1, graine: 127 },         // torons torsadés en diagonale
    sablemoule: { w: 26, h: 26, type: "sablemoule", relief: .8, graine: 131 },   // sable humide tassé au seau : strates et miettes
    ceramique: { w: 24, h: 24, type: "ceramique", relief: .45, graine: 137 },    // émail lisse et fine craquelure
    verre: { w: 30, h: 30, type: "verre", relief: .35, graine: 139 },     // verre soufflé : longues ondulations et rares bulles
    // matières des accessoires (unités du dessin de Philibert ; « mat » : aussi dans les images des mini-jeux)
    paille: { w: 2.4, h: 2.4, type: "tresse", n: 4, relief: 1.4, graine: 67, mat: true },   // paille tressée
    toile: { w: 1.2, h: 1.2, type: "tresse", n: 4, relief: .8, graine: 71, mat: true },     // toile tissée fine
    feutre: { w: 3, h: 3, type: "feutre", relief: .7, graine: 73, mat: true },              // feutre duveteux
    metal: { w: 4, h: 4, type: "brosse", relief: .7, graine: 79, mat: true },               // or brossé
    velours: { w: 3, h: 3, type: "velours", relief: .45, graine: 83, mat: true },
    nacre: { w: 3, h: 3, type: "nacre", relief: .5, graine: 89, mat: true },
    jade: { w: 3, h: 3, type: "jade", relief: .4, graine: 97, mat: true },
    corail: { w: 2.4, h: 2.4, type: "corail", relief: 1.2, graine: 101, mat: true },
    plumes: { w: 4, h: 3, nx: 5, ny: 6, allonge: .55, bombe: .45, joint: .07, relief: .8, grain: .03, graine: 107 },   // plumes imbriquées (goélands)
  };
  Object.assign(MODELES, MATIERES);
  const LUM = (() => { const v = [-.32, -.78, .54], n = Math.hypot(...v); return v.map(x => x / n); })();

  // bruit de valeur pavable : fx × fy cases par motif, interpolation douce
  function bruit(c, fx, fy, graine) {
    const H = new Float32Array(c * c), L = (i, j) => hasard(((i % fx) + fx) % fx, ((j % fy) + fy) % fy, graine);
    const s = t => t * t * (3 - 2 * t);
    for (let py = 0; py < c; py++) for (let px = 0; px < c; px++) {
      const u = px / c * fx, v = py / c * fy, i = Math.floor(u), j = Math.floor(v), a = s(u - i), b = s(v - j);
      H[py * c + px] = (L(i, j) * (1 - a) + L(i + 1, j) * a) * (1 - b) + (L(i, j + 1) * (1 - a) + L(i + 1, j + 1) * a) * b;
    }
    return H;
  }
  function fbm(c, fx, fy, oct, graine) {
    const H = new Float32Array(c * c);
    let amp = 1, tot = 0;
    for (let o = 0; o < oct; o++) {
      const B = bruit(c, fx << o, fy << o, graine + o * 101);
      for (let k = 0; k < H.length; k++) H[k] += B[k] * amp;
      tot += amp; amp *= .5;
    }
    for (let k = 0; k < H.length; k++) H[k] /= tot;
    return H;
  }
  // distance au point le plus proche d'une grille n × n de points (pour les alvéoles de la roche)
  function f1(c, n, graine, bords = false) {      // bords : distance au bord de la cellule (d2 − d1), pour une craquelure
    const pts = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) pts.push([(i + .15 + .7 * hasard(i, j, graine)) / n, (j + .15 + .7 * hasard(i, j, graine + 5)) / n]);
    const H = new Float32Array(c * c);
    for (let py = 0; py < c; py++) for (let px = 0; px < c; px++) {
      const u = (px + .5) / c, v = (py + .5) / c, ci = Math.floor(u * n), cj = Math.floor(v * n);
      let d1 = 9, d2 = 9;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const p = pts[((cj + dj + n) % n) * n + (ci + di + n) % n];
        let dx = p[0] - u, dy = p[1] - v; dx -= Math.round(dx); dy -= Math.round(dy);
        const d = Math.hypot(dx, dy) * n;
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
      }
      H[py * c + px] = bords ? d2 - d1 : d1;
    }
    return H;
  }
  // relief (0..1) selon la matière
  function relief(M, c) {
    const g = M.graine, H = new Float32Array(c * c);
    if (M.type === "sable") {
      const gros = fbm(c, 3, 3, 3, g), fin = fbm(c, 16, 16, 2, g + 9);
      for (let k = 0; k < H.length; k++) {
        const v = Math.floor(k / c) / c, ride = .5 + .5 * Math.sin(2 * Math.PI * (v * 4 + gros[k] * 2.6));
        H[k] = .22 * ride * (.4 + gros[k]) + .4 * fin[k] + .38 * hasard(k, 1, g);   // rides douces et irrégulières, surtout du grain
      }
    } else if (M.type === "roche") {
      // surface polie par l'eau et le vent : grandes ondulations, fin grain, quelques fissures fines (bruit « en arête »)
      // et seulement de rares petits creux peu profonds (pas de pierre ponce)
      const b = fbm(c, 3, 3, 4, g), fin = fbm(c, 12, 12, 2, g + 5), v = fbm(c, 3, 3, 3, g + 11), A = f1(c, 5, g + 3);
      for (let k = 0; k < H.length; k++) {
        const fissure = Math.pow(1 - Math.abs(2 * v[k] - 1), 22);
        H[k] = .74 * b[k] + .18 * fin[k] - .17 * fissure - .08 * Math.max(0, 1 - A[k] / .11) + .04 * hasard(k, 2, g);
      }
    } else if (M.type === "ecorce") {
      const fibres = fbm(c, 14, 2, 3, g), noeuds = fbm(c, 3, 6, 2, g + 7);
      for (let k = 0; k < H.length; k++) H[k] = .7 * fibres[k] + .3 * noeuds[k];
    } else if (M.type === "nuage") {
      // « bourrelets » : somme de |2 × bruit − 1| à plusieurs échelles, comme les choux-fleurs d'un cumulus
      let amp = 1, tot = 0;
      for (let o = 0; o < 4; o++) {
        const B = bruit(c, 3 << o, 2 << o, g + o * 13);
        for (let k = 0; k < H.length; k++) H[k] += (1 - Math.abs(2 * B[k] - 1)) * amp;
        tot += amp; amp *= .5;
      }
      for (let k = 0; k < H.length; k++) H[k] /= tot;
    } else if (M.type === "tresse") {
      // brins qui passent dessus-dessous : n brins dans chaque sens, bombés, avec leurs fibres
      const n = M.n, fib = fbm(c, 2, 24, 2, g), fib2 = fbm(c, 24, 2, 2, g + 1);
      for (let k = 0; k < H.length; k++) {
        const u = (k % c) / c * n, v = Math.floor(k / c) / c * n, i = Math.floor(u), j = Math.floor(v);
        const dessus = (i + j) % 2 === 0, fu = u - i, fv = v - j;
        H[k] = dessus ? .55 + .45 * Math.sin(Math.PI * fv) * (.8 + .2 * fib[k]) : .15 + .4 * Math.sin(Math.PI * fu) * (.8 + .2 * fib2[k]);
      }
    } else if (M.type === "feutre" || M.type === "velours") {
      const b = fbm(c, M.type === "feutre" ? 12 : 20, M.type === "feutre" ? 12 : 20, 3, g);
      for (let k = 0; k < H.length; k++) H[k] = .6 * b[k] + .4 * hasard(k, 3, g);
    } else if (M.type === "brosse") {
      const b = fbm(c, 2, 40, 3, g);                                          // longues stries horizontales
      for (let k = 0; k < H.length; k++) H[k] = .8 * b[k] + .2 * hasard(k, 4, g);
    } else if (M.type === "nacre") {
      const b = fbm(c, 3, 3, 3, g);
      for (let k = 0; k < H.length; k++) H[k] = .5 + .5 * Math.sin(2 * Math.PI * b[k] * 4);   // couches ondulées
    } else if (M.type === "jade") {
      const b = fbm(c, 4, 4, 4, g), v = fbm(c, 2, 2, 3, g + 5);
      for (let k = 0; k < H.length; k++) H[k] = .7 * b[k] + .3 * Math.pow(1 - Math.abs(2 * v[k] - 1), 6);    // nuages et fines veines
    } else if (M.type === "corail") {
      const b = fbm(c, 4, 4, 3, g), A = f1(c, 10, g + 2);
      for (let k = 0; k < H.length; k++) H[k] = .6 * b[k] - .6 * Math.max(0, 1 - A[k] / .3);
    } else if (M.type === "grain") {
      for (let k = 0; k < H.length; k++) H[k] = (hasard(k, 7, g) + hasard(k, 9, g) + hasard(k, 11, g)) / 3;   // presque gaussien
    } else if (M.type === "bois") {
      // veines : des lignes verticales qui ondulent (déformées par un bruit lent), fibres fines, un nœud autour duquel
      // les veines s'écartent
      const lent = fbm(c, 2, 1, 3, g), fib = fbm(c, 24, 2, 2, g + 3);
      for (let k = 0; k < H.length; k++) {
        const u = (k % c) / c, v = Math.floor(k / c) / c, du = u - .62, dv = (v - .35) * .33, r = Math.hypot(du, dv);
        const noeud = Math.exp(-r * r / .004);
        const veine = .5 + .5 * Math.sin(2 * Math.PI * (u * 5 + lent[k] * 1.3 + noeud * 1.8 * Math.sign(du || 1)));
        H[k] = .45 * Math.pow(veine, 1.6) + .4 * fib[k] - .35 * Math.exp(-r * r / .0009) + .05 * hasard(k, 5, g);
      }
    } else if (M.type === "corde") {
      const fib = fbm(c, 8, 8, 2, g);
      for (let k = 0; k < H.length; k++) {
        const u = (k % c) / c, v = Math.floor(k / c) / c, t = ((u + v) * 2) % 1;   // deux torons par motif, en biais
        H[k] = .75 * Math.sin(Math.PI * t) + .25 * fib[k];
      }
    } else if (M.type === "sablemoule") {
      const lent = fbm(c, 2, 2, 2, g), fin = fbm(c, 14, 14, 2, g + 2), A = f1(c, 6, g + 4);
      for (let k = 0; k < H.length; k++) {
        const v = Math.floor(k / c) / c, strate = .5 + .5 * Math.sin(2 * Math.PI * (v * 5 + lent[k] * .8));
        H[k] = .22 * strate + .33 * fin[k] + .3 * hasard(k, 6, g) + .25 * Math.max(0, 1 - A[k] / .16);   // + miettes en relief
      }
    } else if (M.type === "ceramique") {
      // émail lisse ; craquelure : bords de cellules (fines lignes), plus marquée par endroits
      const b = fbm(c, 2, 2, 2, g), E = f1(c, 7, g + 9, true), m = fbm(c, 2, 2, 2, g + 12);
      for (let k = 0; k < H.length; k++) H[k] = .8 * b[k] - .45 * Math.max(0, 1 - E[k] / .06) * (.4 + .6 * m[k]);
    } else if (M.type === "verre") {
      const b = fbm(c, 1, 3, 3, g), A = f1(c, 4, g + 6);
      for (let k = 0; k < H.length; k++) H[k] = .85 * b[k] + .3 * Math.max(0, 1 - A[k] / .07);
    } else if (M.type === "eau") {
      const b = fbm(c, 2, 4, 3, g), fin = fbm(c, 8, 16, 2, g + 4);
      for (let k = 0; k < H.length; k++) {
        const v = Math.floor(k / c) / c;
        H[k] = .55 * (.5 + .5 * Math.sin(2 * Math.PI * (v * 4 + b[k] * 1.6))) + .45 * fin[k];
      }
    }
    return H;
  }

  // carte de relief ombrée, en gris, de c × c pixels → PNG en data URL
  function generer(M, c) {
    if (M.type) return ombrer(relief(M, c), c, M.relief, .5);
    const { nx, ny } = M, pts = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++)
      pts.push([(i + (j % 2) * .5 + .2 + .6 * hasard(i, j, M.graine)) / nx, (j + .2 + .6 * hasard(i, j, M.graine + 7)) / ny]);
    const H = new Float32Array(c * c), sx = nx, sy = ny / M.allonge;
    for (let py = 0; py < c; py++) for (let px = 0; px < c; px++) {
      const u = (px + .5) / c, v = (py + .5) / c, ci = Math.floor(u * nx), cj = Math.floor(v * ny);
      let d1 = 9, d2 = 9;
      for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
        const i = ((ci + di) % nx + nx) % nx, j = ((cj + dj) % ny + ny) % ny, p = pts[j * nx + i];
        let dx = p[0] - u, dy = p[1] - v;
        dx -= Math.round(dx); dy -= Math.round(dy);                       // le motif se répète sans couture
        const d = Math.hypot(dx * sx, dy * sy);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
      }
      const bord = Math.min(1, (d2 - d1) / M.joint);
      H[py * c + px] = Math.pow(bord, .55) * (1 - Math.min(1, d1 * .8) * .5 * M.bombe) + (hasard(px, py, M.graine + 3) - .5) * M.grain;
    }
    return ombrer(H, c, M.relief, .62);
  }
  // ombrage du relief (normale, lumière d'en haut un peu à gauche) → gris neutre autour de 128 → PNG en data URL
  function ombrer(H, c, rel, moy) {
    const cv = document.createElement("canvas");
    cv.width = cv.height = c;
    const g = cv.getContext("2d"), im = g.createImageData(c, c), D = im.data, k = c / 40 * rel;
    for (let py = 0; py < c; py++) for (let px = 0; px < c; px++) {
      const h = H[py * c + px];
      const gx = (H[py * c + (px + 1) % c] - H[py * c + (px - 1 + c) % c]) * k, gy = (H[((py + 1) % c) * c + px] - H[((py - 1 + c) % c) * c + px]) * k;
      const n = Math.hypot(gx, gy, 1), dot = (-gx * LUM[0] - gy * LUM[1] + LUM[2]) / n;
      const val = Math.max(0, Math.min(255, 128 + (dot - LUM[2]) * 150 + (h - moy) * 70));
      const o = (py * c + px) * 4;
      D[o] = D[o + 1] = D[o + 2] = val; D[o + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    return cv.toDataURL("image/png");
  }

  const cache = {};
  function image(nom, c) {
    const k = nom + c;
    if (!(k in cache)) { try { cache[k] = generer(MODELES[nom], c); } catch (x) { cache[k] = null; } }
    return cache[k];
  }
  const motif = (id, nom, c) => {
    const M = MODELES[nom], src = image(nom, c);
    return src ? `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${M.w}" height="${M.h}"><image href="${src}" width="${M.w}" height="${M.h}" preserveAspectRatio="none"/></pattern>` : "";
  };

  // motifs partagés de la page : un <svg> caché, créé au premier besoin
  let partages = false;
  function installer() {
    if (partages || !document.body) return partages;
    const defs = Object.keys(MODELES).map(n => motif("phbt-" + n, n, 128)).join("");
    if (!defs) return false;
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("aria-hidden", "true"); s.setAttribute("width", "0"); s.setAttribute("height", "0");
    s.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
    s.innerHTML = `<defs>${defs}</defs>`;
    document.body.appendChild(s);
    return (partages = true);
  }

  // textures pour un dessin : { id(nom) → identifiant à utiliser dans url(#…), defs : motifs à mettre dans le dessin }
  // « integrees » : le dessin sera utilisé comme image (pas d'accès aux motifs de la page) : on les y met, en 64 px
  function pour(integrees, uid = "") {
    if (!integrees) return installer() ? { id: n => "phbt-" + n, defs: "" } : null;
    const noms = Object.keys(MODELES).filter(n => !MODELES[n].type || MODELES[n].mat), defs = noms.map(n => motif(`phbt-${uid}-${n}`, n, MODELES[n].mat ? 48 : 64)).join("");   // la peau et les accessoires
    return defs ? { id: n => `phbt-${uid}-${n}`, defs } : null;
  }

  window.PhilibertTextures = { pour, image, MODELES };
  // générées d'avance quand le navigateur n'a rien à faire, une ou quelques-unes par moment libre (25 textures ≈ 120 ms
  // en tout : jamais d'un seul bloc), puis posées dans la page ; pas d'à-coup à la première ouverture de l'île
  if (window.requestIdleCallback) {
    const noms = Object.keys(MODELES);
    let i = 0;
    const etape = d => {
      do image(noms[i++], 128); while (i < noms.length && d.timeRemaining() > 8);
      if (i < noms.length) requestIdleCallback(etape, { timeout: 8000 }); else installer();
    };
    requestIdleCallback(etape, { timeout: 8000 });
  }
})();
