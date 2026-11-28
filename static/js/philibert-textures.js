"use strict";
/* Textures de Philibert, générées par le code (aucune image à télécharger, aucun droit à gérer).

   Chaque texture est une carte de relief en gris neutre (128 = rien ne change), posée sur les couleurs du dessin en
   mode « incrustation » (mix-blend-mode: overlay) : les bosses éclairées éclaircissent la couleur, les joints et le
   côté à l'ombre la foncent. La couleur reste donc celle de Philibert (variantes, mutations, marques, froid).
   Écailles : cellules de Voronoï pavables (un point par case d'une grille, rangées décalées comme des écailles
   imbriquées) ; hauteur = dôme au centre de la cellule, joint au bord (distance au 2ᵉ point le plus proche moins
   distance au 1ᵉʳ) ; ombrage par la normale du relief, lumière d'en haut un peu à gauche ; un fin grain par-dessus.
   Générées une seule fois (environ 30 ms pour toutes), gardées en mémoire.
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
  const LUM = (() => { const v = [-.32, -.78, .54], n = Math.hypot(...v); return v.map(x => x / n); })();

  // carte de relief ombrée, en gris, de c × c pixels → PNG en data URL
  function generer(M, c) {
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
    const cv = document.createElement("canvas");
    cv.width = cv.height = c;
    const g = cv.getContext("2d"), im = g.createImageData(c, c), D = im.data, k = c / 40 * M.relief;
    for (let py = 0; py < c; py++) for (let px = 0; px < c; px++) {
      const h = H[py * c + px];
      const gx = (H[py * c + (px + 1) % c] - H[py * c + (px - 1 + c) % c]) * k, gy = (H[((py + 1) % c) * c + px] - H[((py - 1 + c) % c) * c + px]) * k;
      const n = Math.hypot(gx, gy, 1), dot = (-gx * LUM[0] - gy * LUM[1] + LUM[2]) / n;
      const val = Math.max(0, Math.min(255, 128 + (dot - LUM[2]) * 150 + (h - .62) * 70));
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
    const noms = Object.keys(MODELES), defs = noms.map(n => motif(`phbt-${uid}-${n}`, n, 64)).join("");
    return defs ? { id: n => `phbt-${uid}-${n}`, defs } : null;
  }

  window.PhilibertTextures = { pour, image, MODELES };
  // générées d'avance quand le navigateur n'a rien à faire (pas d'à-coup à la première ouverture de l'île)
  if (window.requestIdleCallback) requestIdleCallback(() => installer(), { timeout: 8000 });
})();
