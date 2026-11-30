"use strict";
/* Dessin de Philibert, l'iguane vert de NEXUS (SVG original, vu de profil, tourné vers la droite).
   PhilibertDessin.svg({ stade, variante, humeur, pose, portes, mue, ventre, malade, froid, jambes, fendu, label, uid, leger })
   → chaîne SVG (viewBox 128 × 64, le sol à y ≈ 56).
   Dessin « naturaliste », d'après l'anatomie de l'iguane vert (Iguana iguana) :
   - tête haute aux joues fortes, grande écaille ronde et pâle sous l'oreille (écaille subtympanique), tympan,
     arcade au-dessus de l'œil, iris doré à pupille ronde, narine près du bout du museau, rangées d'écailles des lèvres,
     « troisième œil » (œil pariétal) sur le dessus du crâne, petites écailles coniques sur le cou ;
   - fanon sous la gorge, bordé de petites épines sur son bord avant (plus grand chez l'adulte et le vieux sage) ;
   - crête d'épines fines, penchées vers l'arrière, plus hautes sur la nuque, qui se prolonge sur la base de la queue ;
   - queue très longue, effilée, annelée de bandes sombres ; quelques bandes discrètes sur les flancs de l'adulte ;
   - pattes musclées en deux segments (genou vers l'avant, coude vers l'arrière, comme chez les lézards) et longs
     doigts griffus (le 4ᵉ orteil de la patte arrière est le plus long) ;
   - couleurs naturelles : dos plus sombre, flancs verts, ventre pâle ; le froid l'assombrit (un lézard fonce pour
     capter la chaleur), la maladie le pâlit ; le Royal prend les couleurs orangées de la parade des mâles.
   Le volume vient de dégradés (une source de lumière en haut) et d'une fine texture d'écailles (motif SVG),
   omise en version « leger » (le petit Philibert du haut, dessiné souvent).
   « uid » préfixe les identifiants des dégradés : un préfixe par endroit de la page (haut, île, médaillon…),
   pour qu'un dessin caché ne prive jamais un autre de ses dégradés.
   Les animations sont en CSS (philibert.css) sur .phb-patte, .phb-genou, .phb-queue, .phb-queue-bout,
   .phb-corps, .phb-paupiere, .phb-tete, .phb-fanon. « jambes » donne une pose fixe (images du mini-jeu de course) :
   { av, ar, avl, arl } en degrés pour les hanches et { gav, gar, gavl, garl } pour les genoux (négatif = patte levée). */
(() => {
  const r2 = n => Math.round(n * 100) / 100;
  const pt = p => `${r2(p[0])} ${r2(p[1])}`;
  const bz = (s, t) => { const u = 1 - t; return [0, 1].map(k => u * u * u * s[0][k] + 3 * u * u * t * s[1][k] + 3 * u * t * t * s[2][k] + t * t * t * s[3][k]); };
  const bzd = (s, t) => { const u = 1 - t; return [0, 1].map(k => 3 * u * u * (s[1][k] - s[0][k]) + 6 * u * t * (s[2][k] - s[1][k]) + 3 * t * t * (s[3][k] - s[2][k])); };
  const unit = d => { const L = Math.hypot(d[0], d[1]) || 1; return [d[0] / L, d[1] / L]; };

  // dos (sombre) · corps · clair (flancs) · ventre · crête · fanon · bandes · joue (écaille ronde) · membre (bas des pattes)
  const PALETTES = {
    insulaire: { dos: "#3b7633", corps: "#5aa443", clair: "#86c05a", ventre: "#c6da92", crete: "#8fbd5c", fanon: "#9dc66b", bande: "#263321", joue: "#d5e2ae", membre: "#468a37" },
    royal: { dos: "#46702f", corps: "#679f44", clair: "#9db452", ventre: "#d8d394", crete: "#e1892e", fanon: "#e4a248", bande: "#3a3521", joue: "#ecd59c", membre: "#a07f34" },
    gourmand: { dos: "#447a30", corps: "#66a846", clair: "#93c35e", ventre: "#d3de98", crete: "#9cc463", fanon: "#aacd72", bande: "#2f3a1e", joue: "#dde4b4", membre: "#4f8f39" },
    nageur: { dos: "#2a6a5c", corps: "#3d9c84", clair: "#68bfa3", ventre: "#b6dcc5", crete: "#78c4b2", fanon: "#88c8b1", bande: "#1c3a40", joue: "#cfe6d8", membre: "#2f7f6a" },
    convalescent: { dos: "#557f44", corps: "#77ab5a", clair: "#9cc37d", ventre: "#d1e1ac", crete: "#a7c785", fanon: "#b4d190", bande: "#435437", joue: "#dde6c1", membre: "#5f9447" },
  };
  const MALADE = { dos: "#7c8a6f", corps: "#a1b192", clair: "#bac7ac", ventre: "#dde3cf", crete: "#b4bfa5", fanon: "#c4ceb5", bande: "#6d7862", joue: "#e4e8da", membre: "#8a9a7c" };
  const FROID = { dos: "#27452a", corps: "#3d6a39", clair: "#58864c", ventre: "#93aa7a", crete: "#5d8954", fanon: "#6c945f", bande: "#18241a", joue: "#b0c096", membre: "#2f5a2e" };
  const SAGE = { dos: "#596849", corps: "#7d9166", clair: "#9fae85", ventre: "#d0d4b1", fanon: "#b2b894", bande: "#44483a", joue: "#e0dfc6", membre: "#66764f" };

  // Mutations de couleur (acquises aux mues, voir philibert.py) : la palette glisse vers ces teintes selon le niveau (1 à 3)
  const MUTATIONS = {
    emeraude: { dos: "#1f6a32", corps: "#2fa04a", clair: "#5ccf6a", ventre: "#b8e6a0", crete: "#6ad07a", fanon: "#7cd88a", bande: "#17402a", joue: "#d6f2c8", membre: "#26843c" },
    orange: { dos: "#8a5a1e", corps: "#d98a2e", clair: "#f0b04a", ventre: "#f6dca0", crete: "#f08a2a", fanon: "#f2a44a", bande: "#4a2a10", joue: "#f8e2b4", membre: "#b86a22" },
    dore: { dos: "#7a6a24", corps: "#b8a03a", clair: "#dcc45a", ventre: "#efe2a8", crete: "#e0b040", fanon: "#e2c45c", bande: "#3e3414", joue: "#f4ebc4", membre: "#9a8430" },
    turquoise: { dos: "#1c5e6a", corps: "#2a9aa2", clair: "#5ccac8", ventre: "#b4e6de", crete: "#64d0d0", fanon: "#7ad6d2", bande: "#123a44", joue: "#d2f0ec", membre: "#22808a" },
    melanique: { dos: "#141a14", corps: "#263228", clair: "#3c4a3a", ventre: "#6a7660", crete: "#3a4a38", fanon: "#4a5a46", bande: "#0a0e0a", joue: "#8a9482", membre: "#1c241c" },
    cendre: { dos: "#5a6058", corps: "#8a9286", clair: "#aab2a6", ventre: "#d6dad0", crete: "#a2aa9c", fanon: "#b4baae", bande: "#4a5048", joue: "#e4e6e0", membre: "#737a70" },
    arlequin: { dos: "#6a4a22", corps: "#d08a3c", clair: "#ecc07a", ventre: "#f6e6c4", crete: "#e07a2a", fanon: "#f0b070", bande: "#2a1a0e", joue: "#f8ecd4", membre: "#b06a2a" },
    lunaire: { dos: "#2a3a5a", corps: "#5a76a0", clair: "#8aa6cc", ventre: "#d6e2f2", crete: "#9ab4dc", fanon: "#a8c0e2", bande: "#1a2440", joue: "#e6eef8", membre: "#48628a" },
    leucique: { dos: "#b4bcb4", corps: "#e2e8e0", clair: "#f4f6f2", ventre: "#ffffff", crete: "#eceee8", fanon: "#f2f4f0", bande: "#c4ccc4", joue: "#ffffff", membre: "#d0d6ce", iris: "blue" },
  };
  const FORCE_MUT = [0, .45, .72, 1];
  function couleurs(o) {
    let c = { ...(PALETTES[o.variante] || PALETTES.insulaire) };
    if (o.stade === "sage") c = { ...c, ...SAGE, crete: o.variante === "royal" ? "#d9923e" : o.variante === "nageur" ? "#8cbfb4" : "#a9b48e" };
    const mu = o.mutation && MUTATIONS[o.mutation.id];
    if (mu) {
      const k = FORCE_MUT[Math.max(1, Math.min(3, o.mutation.niveau || 1))];
      for (const [cle2, v] of Object.entries(mu)) if (cle2 !== "iris" && c[cle2]) c[cle2] = melange(c[cle2], v, k);
      if (mu.iris) c.iris = mu.iris;
    }
    const mq = new Set(o.marques || []);
    if (mq.has("fanon_orange")) c.fanon = melange(c.fanon, "#f08a2e", .85);
    if (mq.has("fanon_rouge")) c.fanon = melange(c.fanon, "#d0342a", .88);
    if (mq.has("fanon_bleu")) c.fanon = melange(c.fanon, "#3f86c8", .85);
    if (mq.has("fanon_raye")) c.fanon = melange(c.fanon, "#efb444", .85);
    if (mq.has("crete_orange")) c.crete = "#f27a1c";
    if (mq.has("yeux_rubis")) c.iris = "rubis";
    if (mq.has("yeux_azur")) c.iris = "blue";
    if (o.malade) c = { ...c, ...MALADE };
    else if (o.froid) c = { ...c, ...FROID };
    c.corps = c.corps || c.clair;
    c.fonce = c.dos;               // (nom d'origine, gardé pour les autres fichiers)
    return c;
  }
  // couleur plus claire (k > 0) ou plus foncée (k < 0)
  function teinte(hex, k) {
    const n = parseInt(hex.slice(1), 16), v = [n >> 16, (n >> 8) & 255, n & 255];
    return "#" + v.map(x => Math.round(k > 0 ? x + (255 - x) * k : x * (1 + k)).toString(16).padStart(2, "0")).join("");
  }
  function melange(a, b, k) {
    const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16);
    return "#" + [16, 8, 0].map(s => Math.round(((A >> s) & 255) * (1 - k) + ((B >> s) & 255) * k).toString(16).padStart(2, "0")).join("");
  }
  const cle = c => { let h = 7; for (const ch of Object.values(c).join("")) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h.toString(36); };

  // ---- lumière : d'où vient-elle ? (île : le soleil ou la lune ; ailleurs : d'en haut, un peu à gauche) ----
  // o.lumiere = { a : direction vers la source, en degrés à l'écran (0 = à droite, -90 = en haut), k : force 0..1, c : teinte }
  function lumiere(o) {
    const L = o.lumiere || { a: -115, k: .42, c: "#fffaf0" };
    const a = (L.a || 0) * Math.PI / 180;
    return { dx: Math.cos(a), dy: Math.sin(a), k: Math.max(0, Math.min(1, L.k == null ? .42 : L.k)), c: L.c || "#fffaf0" };
  }
  // dégradé de lumière : côté éclairé (teinte de la source) → côté à l'ombre ; « data-c » : centre et demi-longueur,
  // pour que le squelette le retourne quand Philibert change de sens
  const degradeLumiere = (id, L, cx, cy, r) => `<linearGradient id="${id}" class="phb-lum" data-c="${cx} ${cy} ${r}" gradientUnits="userSpaceOnUse"
        x1="${r2(cx + L.dx * r)}" y1="${r2(cy + L.dy * r)}" x2="${r2(cx - L.dx * r)}" y2="${r2(cy - L.dy * r)}">
        <stop offset="0" stop-color="${L.c}" stop-opacity="${r2(.32 * L.k)}"/><stop offset=".42" stop-color="${L.c}" stop-opacity="0"/>
        <stop offset=".58" stop-color="#08120a" stop-opacity="0"/><stop offset="1" stop-color="#08120a" stop-opacity="${r2(.26 * L.k)}"/></linearGradient>`;

  // ---- dégradés et motifs ----
  function defs(c, u, leger, L, forceBandes) {
    return `<defs>
      ${degradeLumiere(`${u}-lu`, L, 66, 40, 26)}${degradeLumiere(`${u}-lt`, L, 100, 33, 15)}${degradeLumiere(`${u}-lq`, L, 24, 46, 24)}${degradeLumiere(`${u}-lf`, L, 95, 45, 9)}
      <radialGradient id="${u}-tb" cx="${r2(.5 + .26 * L.dx)}" cy="${r2(.5 + .26 * L.dy)}" r=".72"><stop offset="0" stop-color="${teinte(c.clair, .38)}"/>
        <stop offset=".5" stop-color="${c.clair}"/><stop offset="1" stop-color="${teinte(c.dos, -.08)}"/></radialGradient>
      <linearGradient id="${u}-nc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".3" stop-color="#ffd8f0" stop-opacity=".34"/>
        <stop offset=".55" stop-color="#d0eaff" stop-opacity=".34"/><stop offset=".78" stop-color="#d8ffe4" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
      <linearGradient id="${u}-bd" gradientUnits="userSpaceOnUse" x1="0" y1="30" x2="0" y2="46"><stop offset="0" stop-color="${c.bande}" stop-opacity="${forceBandes}"/>
        <stop offset=".55" stop-color="${c.bande}" stop-opacity="${r2(forceBandes * .45)}"/><stop offset="1" stop-color="${c.bande}" stop-opacity="0"/></linearGradient>
      <linearGradient id="${u}-p" gradientUnits="userSpaceOnUse" x1="0" y1="29" x2="0" y2="48">
        <stop offset="0" stop-color="${c.dos}"/><stop offset=".3" stop-color="${c.corps}"/><stop offset=".64" stop-color="${c.clair}"/>
        <stop offset=".84" stop-color="${melange(c.clair, c.ventre, .55)}"/><stop offset="1" stop-color="${c.ventre}"/></linearGradient>
      <linearGradient id="${u}-q" gradientUnits="userSpaceOnUse" x1="22.6" y1="40.6" x2="26.2" y2="51.6">
        <stop offset="0" stop-color="${c.dos}"/><stop offset=".42" stop-color="${c.corps}"/><stop offset=".8" stop-color="${c.clair}"/><stop offset="1" stop-color="${melange(c.clair, c.ventre, .5)}"/></linearGradient>
      <linearGradient id="${u}-m" gradientUnits="userSpaceOnUse" x1="0" y1="41" x2="0" y2="56"><stop offset="0" stop-color="${c.clair}"/><stop offset=".42" stop-color="${c.corps}"/><stop offset="1" stop-color="${c.membre}"/></linearGradient>
      <linearGradient id="${u}-f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${teinte(c.fanon, -.12)}"/><stop offset=".55" stop-color="${c.fanon}"/><stop offset="1" stop-color="${teinte(c.fanon, .28)}"/></linearGradient>
      <radialGradient id="${u}-j" cx=".36" cy=".32" r=".8"><stop offset="0" stop-color="${teinte(c.joue, .32)}"/><stop offset=".55" stop-color="${c.joue}"/><stop offset="1" stop-color="${teinte(c.joue, -.2)}"/></radialGradient>
      <radialGradient id="${u}-i" cx=".42" cy=".38" r=".62">${c.iris === "blue"
        ? `<stop offset="0" stop-color="#cfe8ff"/><stop offset=".5" stop-color="#5a9ad8"/><stop offset=".82" stop-color="#2a5a9a"/><stop offset="1" stop-color="#14305a"/>`
        : c.iris === "rubis" ? `<stop offset="0" stop-color="#ffc4a0"/><stop offset=".5" stop-color="#e04a2a"/><stop offset=".82" stop-color="#9a1e14"/><stop offset="1" stop-color="#4a0c08"/>`
        : `<stop offset="0" stop-color="#f9de80"/><stop offset=".5" stop-color="#e0a030"/><stop offset=".82" stop-color="#a35d18"/><stop offset="1" stop-color="#5e330e"/>`}</radialGradient>
      <radialGradient id="${u}-o"><stop offset="0" stop-color="#2b2112" stop-opacity=".34"/><stop offset=".6" stop-color="#2b2112" stop-opacity=".16"/><stop offset="1" stop-color="#2b2112" stop-opacity="0"/></radialGradient>
      <radialGradient id="${u}-l" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
      ${leger ? "" : `<pattern id="${u}-e" width="1.5" height="1.3" patternUnits="userSpaceOnUse">
        <circle cx=".38" cy=".38" r=".34" fill="#0b1a08" fill-opacity=".16"/><circle cx="1.13" cy="1.03" r=".34" fill="#0b1a08" fill-opacity=".16"/>
        <circle cx=".3" cy=".28" r=".15" fill="#fff" fill-opacity=".14"/><circle cx="1.05" cy=".93" r=".15" fill="#fff" fill-opacity=".14"/></pattern>
      <pattern id="${u}-e2" width="2.6" height="2.2" patternUnits="userSpaceOnUse">
        ${[[1.3, .55], [0, 1.65], [2.6, 1.65]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="1.08" ry=".78" fill="#0b1a08" fill-opacity=".1" stroke="#0b1a08" stroke-opacity=".16" stroke-width=".12"/>
          <path d="M${x - .7} ${y - .2} q.7 -.55 1.4 0" stroke="#fff" stroke-opacity=".2" stroke-width=".16" fill="none"/>`).join("")}</pattern>`}
    </defs>`;
  }

  // ---- la queue : un tube le long de deux courbes (base et bout), avec ses anneaux sombres ----
  const Q_BASE = [[46, 39.4], [39, 39.8], [30.5, 42.4], [24, 46]];
  const Q_BOUT = [[24, 46], [17.6, 49.6], [9.6, 52.6], [1.2, 54]];
  const wBase = t => 9.6 - 4.6 * t, wBout = t => 5 * Math.pow(1 - t, 1.15) + .3 * t;
  function bord(s, w, t, cote) {
    const c = bz(s, t), d = unit(bzd(s, t)), e = w(t) / 2 * cote;
    return [c[0] - d[1] * e, c[1] + d[0] * e];             // cote = 1 : dessus (vers le haut)
  }
  function tube(s, w, t0 = 0, t1 = 1, n = 14) {
    const H = [], B = [];
    for (let i = 0; i <= n; i++) { const t = t0 + (t1 - t0) * i / n; H.push(bord(s, w, t, 1)); B.push(bord(s, w, t, -1)); }
    return { H, B, d: `M${H.map(pt).join(" L")} L${B.reverse().map(pt).join(" L")} Z`, haut: `M${H.map(pt).join(" L")}`, bas: `M${B.slice().reverse().map(pt).join(" L")}` };
  }
  function queue(c, u, o) {
    const taille = { bebe: .45, juvenile: .72, sage: 1.05 }[o.stade] || 1;
    const annelee = (o.marques || []).includes("queue_annelee");
    const opB = annelee ? .88 : { bebe: .22, juvenile: .38, sage: .42 }[o.stade] || .55;
    const bandeQ = annelee ? "#1d1b15" : c.bande;
    const base = tube(Q_BASE, wBase), bout = tube(Q_BOUT, wBout, 0, 1, 18);
    const anneaux = (s, w, L) => L.map(([a, b]) => tube(s, w, a, b, 4).d).join(" ");
    // épines de la crête sur la base de la queue (penchées vers le bout)
    let ep = "";
    for (const [t, h] of [[.06, 1.5], [.16, 1.3], [.27, 1.1], [.38, .9], [.5, .7], [.62, .55]]) {
      const b = bord(Q_BASE, wBase, t, .82), d = unit(bzd(Q_BASE, t)), up = [d[1], -d[0]], H = h * taille * (o.variante === "royal" ? 1.15 : 1);
      if (up[1] > 0) { up[0] = -up[0]; up[1] = -up[1]; }
      const tip = [b[0] + up[0] * H + d[0] * H * .45, b[1] + up[1] * H + d[1] * H * .45];
      ep += `M${pt([b[0] - d[0] * .7, b[1] - d[1] * .7])} L${pt(tip)} L${pt([b[0] + d[0] * .7, b[1] + d[1] * .7])} Z `;
    }
    const lum = (s, w, t0, t1) => { const P = []; for (let i = 0; i <= 8; i++) P.push(bord(s, w, t0 + (t1 - t0) * i / 8, .5)); return `M${P.map(pt).join(" L")}`; };
    const trait = `stroke="${teinte(c.dos, -.25)}" stroke-width=".5" stroke-opacity=".75" fill="none"`;
    return `<g class="phb-queue"><g transform="${o.queueEch}">
        <path d="${ep}" fill="${c.crete}" stroke="${teinte(c.dos, -.2)}" stroke-width=".3" stroke-linejoin="round"/>
        <path d="${base.d}" fill="url(#${u}-q)"/>${o.texQ ? `<path d="${base.d}" fill="url(#${o.texQ})"${o.texMel ? ' style="mix-blend-mode:overlay"' : ""}/>` : ""}
        <path d="${anneaux(Q_BASE, wBase, [[.44, .58], [.86, 1]])}" fill="${bandeQ}" opacity="${opB}"/>
        <path d="${base.d}" fill="url(#${u}-lq)"/>
        <path d="${lum(Q_BASE, wBase, .05, 1)}" stroke="#fff" stroke-opacity=".2" stroke-width=".9" fill="none" stroke-linecap="round"/>
        <path class="phb-mouille" opacity="0" d="${lum(Q_BASE, wBase, .05, 1)}" stroke="#fff" stroke-opacity=".75" stroke-width=".5" fill="none" stroke-linecap="round"/>
        <path d="${base.haut} ${base.bas}" ${trait}/>
        <g class="phb-queue-bout">
          <path d="${bout.d}" fill="url(#${u}-q)"/>${o.texQ ? `<path d="${bout.d}" fill="url(#${o.texQ})"${o.texMel ? ' style="mix-blend-mode:overlay"' : ""}/>` : ""}
          <path d="${anneaux(Q_BOUT, wBout, [[.1, .21], [.32, .42], [.53, .62], [.72, .8], [.88, .94]])}" fill="${bandeQ}" opacity="${opB}"/>
          <path d="${bout.d}" fill="url(#${u}-lq)"/>
          <path d="${lum(Q_BOUT, wBout, 0, .7)}" stroke="#fff" stroke-opacity=".18" stroke-width=".7" fill="none" stroke-linecap="round"/>
          <path class="phb-mouille" opacity="0" d="${lum(Q_BOUT, wBout, 0, .7)}" stroke="#fff" stroke-opacity=".7" stroke-width=".4" fill="none" stroke-linecap="round"/>
          <path d="${bout.haut} ${bout.bas}" ${trait}/>
        </g>
      </g></g>`;
  }

  // ---- crête dorsale : épines fines, plus hautes sur la nuque, penchées vers l'arrière ----
  const DOS = [[[41.6, 37], [49, 31.8], [59, 30.4], [68, 30.6]], [[68, 30.6], [76, 30.8], [82.4, 29.6], [88.6, 30.6]]];
  function crete(c, o) {
    const taille = ({ bebe: .45, juvenile: .72, sage: 1.08 }[o.stade] || 1) * (o.variante === "royal" ? 1.15 : 1);
    let d = "", d2 = "", n = 0;
    const bicolore = (o.marques || []).includes("crete_annelee");
    const pas = [[0, .2, 1], [0, .32, 1], [0, .44, 1], [0, .56, 1], [0, .68, 1], [0, .8, 1], [0, .92, 1]];
    for (let i = 0; i <= 10; i++) pas.push([1, i / 10, 1]);
    for (const [k, t] of pas) {
      const b = bz(DOS[k], t), dd = unit(bzd(DOS[k], t)), up = [dd[1], -dd[0]];
      const h = (1.15 + 4.1 * Math.exp(-Math.pow((b[0] - 80) / 12.5, 2))) * taille;
      const base = [b[0] + dd[0] * .1 - up[0] * .7, b[1] - up[1] * .7];
      const tip = [b[0] + up[0] * h - dd[0] * h * .42, b[1] + up[1] * h - dd[1] * h * .42];
      const bl = [base[0] - dd[0] * .85, base[1] - dd[1] * .85], br = [base[0] + dd[0] * .85, base[1] + dd[1] * .85];
      const c1 = [bl[0] + up[0] * h * .5 + dd[0] * .2, bl[1] + up[1] * h * .5], c2 = [br[0] + up[0] * h * .45 - dd[0] * h * .25, br[1] + up[1] * h * .45];
      const e = `M${pt(bl)} Q${pt(c1)} ${pt(tip)} Q${pt(c2)} ${pt(br)} Z `;
      if (bicolore && n++ % 2) d2 += e; else d += e;
    }
    const trait = `stroke="${teinte(c.dos, -.22)}" stroke-width=".3" stroke-linejoin="round"`;
    return bicolore ? `<g class="phb-crete"><path d="${d}" fill="#f1e6c4" ${trait}/><path d="${d2}" fill="#2e2b22" ${trait}/></g>`
      : `<path class="phb-crete" d="${d}" fill="${c.crete}" ${trait}/>`;
  }

  // ---- pattes : cuisse/bras puis jambe/avant-bras (deux segments arrondis), pied à cinq doigts griffus ----
  function capsule(a, b, ra, rb) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    const P = (p, r, s) => pt([p[0] + nx * r * s, p[1] + ny * r * s]);
    return `M${P(a, ra, 1)} L${P(b, rb, 1)} A${r2(rb)} ${r2(rb)} 0 0 0 ${P(b, rb, -1)} L${P(a, ra, -1)} A${r2(ra)} ${r2(ra)} 0 0 0 ${P(a, ra, 1)} Z`;
  }
  const DOIGTS_AR = [[2.8, 1], [4.6, 1.2], [6.2, 1.1], [7.8, .8], [-2.8, 1.2]];
  const DOIGTS_AV = [[2.2, 1], [3.4, 1.2], [4.2, 1], [3.8, .5], [-2, 1.1]];
  function patte(cls, H, G, P, o) {
    const k = o.k || 1, flex = o.arriere ? -(o.g || 0) : (o.g || 0);
    const doigts = (o.arriere ? DOIGTS_AR : DOIGTS_AV).map(([x, y]) => [x * k, y]);
    let dg = "", gr = "";
    for (const [x, y] of doigts) {
      const fin = [P[0] + x, P[1] + y], m = [P[0] + x * .5, P[1] + y * .5 - .35], dd = unit([x, y - .2]);
      dg += `M${pt(P)} Q${pt(m)} ${pt(fin)} `;
      gr += `M${pt(fin)} l${r2(dd[0] * .75)} ${r2(dd[1] * .75 + .25)} `;
    }
    const ligne = `stroke="${o.trait}" stroke-width=".35" stroke-opacity=".45"`;
    const tex = o.tex ? d => `<path d="${d}" fill="url(#${o.tex})"${o.texMel ? ' style="mix-blend-mode:overlay"' : ""}/>` : () => "";
    return `<g class="phb-patte ${cls}"><g transform="rotate(${o.a || 0} ${pt(H)})">
      <g class="phb-genou"><g transform="rotate(${flex} ${pt(G)})">
        <path d="${capsule(G, P, o.w[1] / 2, o.w[2] / 2)}" fill="${o.fill}" ${ligne}/>${tex(capsule(G, P, o.w[1] / 2, o.w[2] / 2))}
        <ellipse cx="${r2(P[0] + .5)}" cy="${r2(P[1] + .45)}" rx="${r2(1.5 * k)}" ry=".95" fill="${o.doigt}"/>
        <path d="${dg}" stroke="${o.doigt}" stroke-width="${r2(.95 * k)}" stroke-linecap="round" fill="none"/>
        <path d="${gr}" stroke="${o.ongle}" stroke-width=".55" stroke-linecap="round" fill="none"/>
      </g></g>
      <path d="${capsule(H, G, o.w[0] / 2, o.w[1] / 2)}" fill="${o.fill}"/>${tex(capsule(H, G, o.w[0] / 2, o.w[1] / 2))}
      ${o.lum ? `<path d="M${pt([H[0] - 1, H[1] - .6])} Q${pt([(H[0] + G[0]) / 2, (H[1] + G[1]) / 2 - 1.6])} ${pt([G[0], G[1] - 1.2])}" stroke="#fff" stroke-opacity=".2" stroke-width=".8" fill="none" stroke-linecap="round"/>` : ""}
    </g></g>`;
  }

  // ---- accessoires (dessinés comme de vrais objets : paille tressée, feutre, or ciselé, nacre, verres, perles, velours) ----
  // tete et yeux suivent la tête (hochements) ; cou est autour du cou ; dos (cape) se pose sur le dos, sous les pattes de devant.
  // Chaque pièce est placée d'après les repères de la tête : dessus du crâne y ≈ 26,4 vers x = 99, œil (101,4 ; 30,6),
  // tympan (89,8 ; 31,6), nuque x ≈ 85-89, gorge et haut du fanon x ≈ 96-103, y ≈ 40.
  // le tour de cou fait une vraie boucle autour du cou et du fanon : le brin avant part de la nuque, passe SUR le fanon
  // (pendentif à son point le plus bas), contourne le bord avant du fanon, et le brin arrière repasse DERRIÈRE lui :
  // on ne le voit plus qu'à peine, plus sombre, juste sous le bord du fanon. Une boucle par taille de fanon.
  const TOUR = {
    adulte: { av: [[86.4, 29.6], [85.4, 34], [86.4, 41.4], [90.4, 45.6], [93.4, 48.6], [98.6, 47.6], [101.7, 43.8]],
      ar: [[101.7, 43.8], [102.8, 46.8], [100.2, 51.8], [95, 51.7], [90.8, 51.7], [87.8, 49], [87.2, 45.2]], bas: [1.5, 1] },
    bebe: { av: [[86.4, 29.6], [85.6, 33.4], [86.8, 38.6], [89.8, 41.8], [92.2, 44.2], [97.2, 44.2], [100.2, 42.5]],
      ar: [[100.2, 42.5], [101.2, 44.8], [99, 47.6], [95, 47.6], [91.4, 47.6], [89.2, 46.2], [88.6, 43.6]], bas: [1, -2.7] },
    sage: { av: [[86.4, 29.6], [85.4, 34.4], [86.2, 42], [90.2, 46.2], [93.4, 49.4], [98.8, 48.8], [101.9, 44.1]],   // (avant le décalage dyCou)
      ar: [[101.9, 44.1], [103.2, 47.4], [100.6, 53], [95, 53], [90.6, 53], [87.4, 50.2], [86.8, 46]], bas: [1.5, 1.8] },
  };
  const chemin = P => `M${P[0]} C${P[1]} ${P[2]} ${P[3]} C${P[4]} ${P[5]} ${P[6]}`;
  const surBrin = (P, n) => {           // n points répartis le long d'un brin (deux courbes de Bézier)
    const A = P.slice(0, 4), B = P.slice(3, 7), R = [];
    for (let i = 0; i < n; i++) { const t = i / (n - 1) * 2; R.push(t <= 1 ? bz(A, t) : bz(B, t - 1)); }
    return R;
  };
  const etincelle = (x, y, k = 1) => `<path d="M${x} ${y - 1.2 * k} L${x + .3 * k} ${y - .3 * k} L${x + 1.2 * k} ${y} L${x + .3 * k} ${y + .3 * k} L${x} ${y + 1.2 * k} L${x - .3 * k} ${y + .3 * k} L${x - 1.2 * k} ${y} L${x - .3 * k} ${y - .3 * k} Z" fill="#fff" opacity=".9"/>`;
  function accessoires(portes, u, stade, T = null) {
    // matière (texture générée) posée en incrustation sur une forme de l'accessoire
    const mt = (d, n, op = .75) => T ? `<path d="${d}" fill="url(#${T.id(n)})" style="mix-blend-mode:overlay" opacity="${op}"/>` : "";
    const p = portes || {};
    let tete = "", yeux = "", cou = "", dos = "";
    const dyCou = stade === "sage" ? 1.2 : 0;        // grosses bajoues du vieux sage : le tour de cou est un peu plus bas
    const TC = TOUR[stade] || TOUR.adulte, tourCou = chemin(TC.av), surCollier = n => surBrin(TC.av, n);
    const BAS = `translate(${TC.bas[0]} ${TC.bas[1]})`;   // des anciens pendentifs (92,6 ; 46,6) au point le plus bas du brin avant
    const or = k => `<linearGradient id="${u}-${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff4b8"/><stop offset=".35" stop-color="#f1c84a"/><stop offset=".7" stop-color="#c8901f"/><stop offset="1" stop-color="#8a5a12"/></linearGradient>`;
    // ----- tête -----
    if (p.tete === "chapeau") tete = `<g class="phb-acc">
      <defs><linearGradient id="${u}-ch" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3dc98"/><stop offset=".6" stop-color="#d9b866"/><stop offset="1" stop-color="#b38f43"/></linearGradient></defs>
      <path d="M94.6 26.6 C94.4 21.6 97.4 19.6 101 19.6 C104.6 19.6 107.6 21.6 107.4 26.6 Z" fill="url(#${u}-ch)" stroke="#9a7634" stroke-width=".4"/>${mt("M94.6 26.6 C94.4 21.6 97.4 19.6 101 19.6 C104.6 19.6 107.6 21.6 107.4 26.6 Z", "paille", .85)}
      <path d="M95.2 22.8 q5.8 -1.2 11.6 0 M94.8 24.6 q6.2 -1.2 12.4 0" stroke="#a8843c" stroke-width=".3" fill="none" stroke-dasharray=".7 .5"/>
      <path d="M94.7 24.9 q6.3 -1.1 12.6 0 l0 1.4 q-6.3 -1.1 -12.6 0 Z" fill="#b83a3f"/><path d="M94.8 25 q6.2 -1 12.4 0" stroke="#e06b6f" stroke-width=".3" fill="none"/>
      <ellipse cx="101" cy="26.9" rx="11" ry="2.2" fill="url(#${u}-ch)" stroke="#9a7634" stroke-width=".4"/>${mt("M90 26.9 a11 2.2 0 1 0 22 0 a11 2.2 0 1 0 -22 0 Z", "paille", .85)}
      <ellipse cx="101" cy="26.9" rx="8.6" ry="1.3" fill="none" stroke="#a8843c" stroke-width=".3" stroke-dasharray=".8 .5"/>
      <path d="M91 27.4 q10 2.2 20 0" stroke="#8a6a2e" stroke-width=".35" fill="none" opacity=".6"/></g>`;
    if (p.tete === "couronne") tete = `<g class="phb-acc">
      <defs><radialGradient id="${u}-hb" cx=".5" cy=".5" r=".55"><stop offset="0" stop-color="#8e1230"/><stop offset=".3" stop-color="#d8344f"/><stop offset="1" stop-color="#ff7a8a"/></radialGradient></defs>
      <path d="M92.6 27.9 q8.4 -3.6 16.4 -.4" stroke="#4f7d34" stroke-width="1" fill="none"/>
      ${[[93.4, 27.3, .55], [97, 25.6, .6], [101, 25, .7], [105, 25.6, .6], [108.4, 27.3, .5]].map(([x, y, k], i) => `<g transform="translate(${x} ${y}) scale(${k})">
        ${i % 2 ? [0, 72, 144, 216, 288].map(a => `<path d="M0 0 C-2.4 -1.2 -2.2 -4.6 0 -4.8 C2.2 -4.6 2.4 -1.2 0 0 Z" transform="rotate(${a})" fill="url(#${u}-hb)" stroke="#a51f3a" stroke-width=".25"/>`).join("")
        : `<ellipse rx="2.4" ry="1.4" fill="#5d9a3e"/><path d="M-2 0 h4" stroke="#3f6e2a" stroke-width=".3"/>`}
        ${i % 2 ? `<path d="M0 0 l2.4 -2.6" stroke="#f4d24a" stroke-width=".5"/><circle cx="2.5" cy="-2.7" r=".55" fill="#ffe36a"/>` : ""}</g>`).join("")}</g>`;
    if (p.tete === "bob") tete = `<g class="phb-acc">
      <defs><linearGradient id="${u}-bo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9d2a6"/><stop offset=".6" stop-color="#b3aa78"/><stop offset="1" stop-color="#8a8054"/></linearGradient></defs>
      <path d="M93.6 28.6 C94.2 31.6 95.6 35.4 97.4 38.8" stroke="#6b5a3a" stroke-width=".35" fill="none"/>
      <path d="M95 26.4 C95 21.8 97.8 20.2 101 20.2 C104.2 20.2 107 21.8 107 26.4 Z" fill="url(#${u}-bo)" stroke="#7a7048" stroke-width=".4"/>${mt("M95 26.4 C95 21.8 97.8 20.2 101 20.2 C104.2 20.2 107 21.8 107 26.4 Z", "toile", .8)}
      <path d="M95.4 23.4 q5.6 -1.4 11.2 0" stroke="#8a8054" stroke-width=".3" fill="none" stroke-dasharray=".6 .45"/>
      <path d="M92 27.6 C93.6 25.4 108.4 25.4 110 27.6 C109.2 29.4 92.8 29.4 92 27.6 Z" fill="url(#${u}-bo)" stroke="#7a7048" stroke-width=".4"/>${mt("M92 27.6 C93.6 25.4 108.4 25.4 110 27.6 C109.2 29.4 92.8 29.4 92 27.6 Z", "toile", .8)}
      <path d="M93.4 27.9 C96 26.6 106 26.6 108.6 27.9" stroke="#8a8054" stroke-width=".3" fill="none" stroke-dasharray=".6 .45"/>
      <circle cx="104.6" cy="22.6" r=".45" fill="#6b6440"/><path d="M97 21.6 q2 -1 4 -.8" stroke="#fff" stroke-width=".5" fill="none" opacity=".35"/></g>`;
    if (p.tete === "tricorne") tete = `<g class="phb-acc">
      <defs><linearGradient id="${u}-tr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a4a55"/><stop offset=".5" stop-color="#22222a"/><stop offset="1" stop-color="#0e0e12"/></linearGradient>${or("tro")}</defs>
      <path d="M95.4 23.8 C93.4 19.6 89.6 18.4 87 19.2 C89.4 19.8 91.6 21.4 93 24.4 Z" fill="#c4283a" stroke="#7d1220" stroke-width=".3"/>
      <path d="M88.4 19.4 l1.6 1.8 M89.8 19.6 l1.4 2.2 M91.2 20.2 l1.2 2.4" stroke="#ff8a96" stroke-width=".3" opacity=".8"/>
      <path d="M96.6 25.6 C96.2 21 98.6 19.8 101 19.8 C103.4 19.8 105.8 21 105.4 25.6 Z" fill="url(#${u}-tr)"/>${mt("M96.6 25.6 C96.2 21 98.6 19.8 101 19.8 C103.4 19.8 105.8 21 105.4 25.6 Z", "feutre", .7)}
      <path d="M90.8 26.8 C92.4 22.6 95.6 23.2 97.4 24.6 C99.4 23.8 102.6 23.8 104.6 24.6 C106.4 23.2 109.6 22.6 111.2 26.8 C106.4 28.6 95.6 28.6 90.8 26.8 Z" fill="url(#${u}-tr)" stroke="#08080a" stroke-width=".35"/>
      <path d="M90.8 26.8 C92.4 22.6 95.6 23.2 97.4 24.6 M104.6 24.6 C106.4 23.2 109.6 22.6 111.2 26.8" stroke="url(#${u}-tro)" stroke-width=".75" fill="none" stroke-linecap="round"/>
      <circle cx="101" cy="25.4" r="1.2" fill="url(#${u}-tro)" stroke="#8a5a12" stroke-width=".2"/><path d="M98.4 21.4 q2.2 -1 4.4 -.6" stroke="#fff" stroke-width=".4" fill="none" opacity=".25"/></g>`;
    if (p.tete === "couronne_or") tete = `<g class="phb-acc">
      <defs>${or("co")}<radialGradient id="${u}-cr" cx=".35" cy=".3" r=".7"><stop offset="0" stop-color="#ffb3be"/><stop offset=".5" stop-color="#d8143a"/><stop offset="1" stop-color="#6e0418"/></radialGradient>
        <radialGradient id="${u}-cs" cx=".35" cy=".3" r=".7"><stop offset="0" stop-color="#b7d4ff"/><stop offset=".5" stop-color="#2456c8"/><stop offset="1" stop-color="#0d2466"/></radialGradient>
        <radialGradient id="${u}-ce" cx=".35" cy=".3" r=".7"><stop offset="0" stop-color="#b8f5cc"/><stop offset=".5" stop-color="#16a04a"/><stop offset="1" stop-color="#05501f"/></radialGradient></defs>
      <g transform="rotate(5 101 26)">
        <path d="M95 25.6 L95.2 20.8 L97.6 23.4 L99.4 19.2 L101 22.6 L102.6 19.2 L104.4 23.4 L106.8 20.8 L107 25.6 Z" fill="#8e1c2c"/>
        <path d="M94.4 26.6 L94.4 21.4 L97.4 24 L99.2 19.6 L101 23 L102.8 19.6 L104.6 24 L107.6 21.4 L107.6 26.6 Z" fill="url(#${u}-co)" stroke="#7a4e10" stroke-width=".35" stroke-linejoin="round" fill-opacity=".92"/>${mt("M94.4 26.6 L94.4 21.4 L97.4 24 L99.2 19.6 L101 23 L102.8 19.6 L104.6 24 L107.6 21.4 L107.6 26.6 Z", "metal", .8)}
        <rect x="94.2" y="24.4" width="13.6" height="2.6" rx=".6" fill="url(#${u}-co)" stroke="#7a4e10" stroke-width=".35"/>${mt("M94.2 24.4 h13.6 v2.6 h-13.6 Z", "metal", .8)}
        ${[[94.4, 21.1], [99.2, 19.3], [102.8, 19.3], [107.6, 21.1]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".75" fill="#fffaf0" stroke="#c9b890" stroke-width=".15"/>`).join("")}
        <ellipse cx="101" cy="25.7" rx="1.25" ry=".95" fill="url(#${u}-cr)"/><ellipse cx="97.6" cy="25.7" rx=".9" ry=".75" fill="url(#${u}-cs)"/><ellipse cx="104.4" cy="25.7" rx=".9" ry=".75" fill="url(#${u}-ce)"/>
        <path d="M94.6 24.9 h13" stroke="#fff6c8" stroke-width=".3" opacity=".7"/>${etincelle(99.2, 19.3, .9)}${etincelle(105.6, 24.6, .6)}</g></g>`;
    if (p.tete === "diademe") tete = `<g class="phb-acc">
      <defs><linearGradient id="${u}-na" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fdf7ff"/><stop offset=".3" stop-color="#d8efff"/><stop offset=".55" stop-color="#f7d8ff"/><stop offset=".8" stop-color="#dcfff0"/><stop offset="1" stop-color="#fff3d8"/></linearGradient>
        <linearGradient id="${u}-ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#c9d2dc"/><stop offset="1" stop-color="#8a96a4"/></linearGradient>
        <radialGradient id="${u}-pr" cx=".35" cy=".3" r=".7"><stop offset="0" stop-color="#ffffff"/><stop offset=".6" stop-color="#f4eef6"/><stop offset="1" stop-color="#c8bcd0"/></radialGradient></defs>
      <path d="M92.8 27.9 C95.6 25 106.4 25 109.2 27.9" stroke="url(#${u}-ag)" stroke-width="1.1" fill="none" stroke-linecap="round"/>
      <path d="M101 25.8 C98.4 25.6 97.4 23.6 97.8 22 C98.4 20.2 100 19.2 101 18.8 C102 19.2 103.6 20.2 104.2 22 C104.6 23.6 103.6 25.6 101 25.8 Z" fill="url(#${u}-na)" stroke="#a9a0c0" stroke-width=".3"/>${mt("M101 25.8 C98.4 25.6 97.4 23.6 97.8 22 C98.4 20.2 100 19.2 101 18.8 C102 19.2 103.6 20.2 104.2 22 C104.6 23.6 103.6 25.6 101 25.8 Z", "nacre", .7)}
      <path d="M101 25.6 V19.4 M101 25.6 L98.6 21.4 M101 25.6 L103.4 21.4 M101 25.6 L98 23.6 M101 25.6 L104 23.6" stroke="#b9aed0" stroke-width=".25" opacity=".8"/>
      ${[[94.6, 26.6], [96.6, 25.9], [105.4, 25.9], [107.4, 26.6]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".8" fill="url(#${u}-pr)"/>`).join("")}
      <circle cx="101" cy="18.4" r="1" fill="url(#${u}-pr)"/><path d="M101 26 v1.4" stroke="#c9d2dc" stroke-width=".3"/><ellipse cx="101" cy="28.3" rx=".7" ry=".95" fill="url(#${u}-pr)"/>
      ${etincelle(99.2, 20.4, .8)}${etincelle(103.8, 24, .55)}${etincelle(95.6, 25, .5)}</g>`;
    if (p.tete === "melon") tete = `<g class="phb-acc">
      <defs><linearGradient id="${u}-ml" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6a5444"/><stop offset=".5" stop-color="#3a2c22"/><stop offset="1" stop-color="#1a120d"/></linearGradient></defs>
      <path d="M95.4 26.4 C95 21 97.8 18.8 101 18.8 C104.2 18.8 107 21 106.6 26.4 Z" fill="url(#${u}-ml)" stroke="#120c08" stroke-width=".35"/>${mt("M95.4 26.4 C95 21 97.8 18.8 101 18.8 C104.2 18.8 107 21 106.6 26.4 Z", "feutre", .75)}
      <path d="M95.5 24.3 C99 23.5 103 23.5 106.5 24.3 L106.6 26.2 C103 25.4 99 25.4 95.4 26.2 Z" fill="#1c1410"/><path d="M95.6 24.4 C99 23.6 103 23.6 106.4 24.4" stroke="#7a6656" stroke-width=".25" fill="none"/>
      <path d="M92.2 25.8 C93.4 27.5 97 27.9 101 27.9 C105 27.9 108.6 27.5 109.8 25.8 C109.8 27.6 106 29 101 29 C96 29 92.2 27.6 92.2 25.8 Z" fill="url(#${u}-ml)" stroke="#120c08" stroke-width=".35"/>
      <path d="M97.2 21.4 q2.4 -1.7 5.4 -1.3" stroke="#fff" stroke-width=".5" fill="none" opacity=".28"/></g>`;
    if (p.tete === "haut_de_forme") tete = `<g class="phb-acc">
      <defs><linearGradient id="${u}-hf" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0c0c10"/><stop offset=".3" stop-color="#40404c"/><stop offset=".55" stop-color="#1a1a20"/><stop offset="1" stop-color="#050507"/></linearGradient>
        <linearGradient id="${u}-hs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a8344a"/><stop offset=".5" stop-color="#6e1424"/><stop offset="1" stop-color="#3e0812"/></linearGradient></defs>
      <path d="M96 26.4 L95.4 15.2 C99 14.4 103 14.4 106.6 15.2 L106 26.4 Z" fill="url(#${u}-hf)" stroke="#000" stroke-width=".35"/>${mt("M96 26.4 L95.4 15.2 C99 14.4 103 14.4 106.6 15.2 L106 26.4 Z", "feutre", .3)}
      <ellipse cx="101" cy="15.1" rx="5.6" ry="1.05" fill="#2c2c34" stroke="#000" stroke-width=".3"/><path d="M97 14.8 q4 -.8 8 0" stroke="#fff" stroke-width=".3" fill="none" opacity=".25"/>
      <path d="M95.85 23 C99 22.6 103 22.6 106.15 23 L106.05 25.4 C103 25 99 25 95.95 25.4 Z" fill="url(#${u}-hs)"/><path d="M96 23.2 C99 22.8 103 22.8 106 23.2" stroke="#e07890" stroke-width=".25" fill="none" opacity=".7"/>
      <path d="M91.6 25.6 C92.8 27.4 97 27.9 101 27.9 C105 27.9 109.2 27.4 110.4 25.6 C110.4 27.6 106 28.9 101 28.9 C96 28.9 91.6 27.6 91.6 25.6 Z" fill="#141418" stroke="#000" stroke-width=".35"/>
      <path d="M97.7 16.2 L98 22.4" stroke="#fff" stroke-width=".7" opacity=".16" stroke-linecap="round"/></g>`;
    if (p.tete === "frangipanier") tete = `<g class="phb-acc">
      <defs><radialGradient id="${u}-fp" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="5.6"><stop offset="0" stop-color="#ffc21e"/><stop offset=".4" stop-color="#ffe7a0"/><stop offset=".75" stop-color="#fffaf0"/><stop offset="1" stop-color="#fffdf8"/></radialGradient></defs>
      <g transform="translate(95 25.4) rotate(-18) scale(.62)">
        <path d="M-1 1 C-4 2.6 -7.6 2.4 -8.4 .6 C-6.6 -.4 -3.6 -.6 -1 1 Z" fill="#4f8a38" stroke="#2f5c22" stroke-width=".3"/>
        ${[0, 72, 144, 216, 288].map(a => `<path d="M0 0 C-2.2 -1.2 -3 -4.6 -1 -5.8 C1 -6.4 2.4 -3.8 0 0 Z" transform="rotate(${a})" fill="url(#${u}-fp)" stroke="#d9c8a4" stroke-width=".3"/>`).join("")}
        <circle r=".7" fill="#f0a800"/></g></g>`;
    if (p.tete === "couronne_corail") tete = `<g class="phb-acc">
      <defs><linearGradient id="${u}-cc" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#8e1c14"/><stop offset=".45" stop-color="#d8402a"/><stop offset="1" stop-color="#ff9a78"/></linearGradient>
        <radialGradient id="${u}-cp" cx=".35" cy=".3" r=".72"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#f6eef0"/><stop offset="1" stop-color="#c8b4c4"/></radialGradient></defs>
      ${[["M95.8 26.2 C95.6 24.4 94.4 23.4 93.8 21.6", "M94.8 23.6 C93.6 23.2 93 22.4 92.6 21.6"],
         ["M98.2 25.8 C98 23.4 97 21.4 97.4 19.4", "M97.6 22.6 C98.8 21.8 99.2 20.8 99.2 19.8"],
         ["M101 25.6 C101.2 23 100.6 20.6 101 18", "M100.9 21.8 C102.2 21 102.6 20 102.8 19", "M100.8 23.4 C99.8 22.8 99.4 22 99.6 21.2"],
         ["M103.8 25.8 C104 23.4 105 21.4 104.6 19.4", "M104.4 22.6 C103.2 21.8 102.8 20.8 102.8 19.8"],
         ["M106.2 26.2 C106.4 24.4 107.6 23.4 108.2 21.6", "M107.2 23.6 C108.4 23.2 109 22.4 109.4 21.6"]]
        .map(br => br.map((d, i) => `<path d="${d}" stroke="url(#${u}-cc)" stroke-width="${i ? .55 : .85}" fill="none" stroke-linecap="round"/>`).join("")).join("")}
      <path d="M94.2 26.9 C96 25.4 106 25.4 107.8 26.9 C106 28 96 28 94.2 26.9 Z" fill="url(#${u}-cc)" stroke="#6e140e" stroke-width=".3"/>${mt("M94.2 26.9 C96 25.4 106 25.4 107.8 26.9 C106 28 96 28 94.2 26.9 Z", "corail", .85)}
      ${[[96.2, 26.5], [98.6, 26.1], [101, 26], [103.4, 26.1], [105.8, 26.5]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".62" fill="url(#${u}-cp)"/>`).join("")}
      ${[[93.8, 21.4], [97.4, 19.2], [101, 17.8], [104.6, 19.2], [108.2, 21.4]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".55" fill="url(#${u}-cp)"/>`).join("")}
      ${etincelle(101, 17.6, .8)}${etincelle(95.4, 25.6, .5)}${etincelle(107.2, 22.6, .55)}</g>`;
    // ----- yeux -----
    if (p.yeux === "lunettes") yeux = `<g class="phb-acc">
      <defs><linearGradient id="${u}-lu" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3b5676"/><stop offset=".55" stop-color="#16202e"/><stop offset="1" stop-color="#0a0f16"/></linearGradient></defs>
      <path d="M90.2 31.2 L97.6 30.2" stroke="#1d1f24" stroke-width=".9" stroke-linecap="round"/>
      <path d="M97.4 28.2 C99.4 27 104 27 105.8 28.6 C106.6 31.6 105.2 34.2 101.6 34.4 C98.6 34.4 97 32.2 97.4 28.2 Z" fill="url(#${u}-lu)" stroke="#111318" stroke-width=".7"/>
      <path d="M98.8 29 q2 -1 4.6 -.4" stroke="#9fc4ef" stroke-width=".55" fill="none" opacity=".8"/><path d="M103.8 32.4 l1 -1.4" stroke="#fff" stroke-width=".4" opacity=".35"/></g>`;
    if (p.yeux === "lunettes_coeur") yeux = `<g class="phb-acc">
      <defs><linearGradient id="${u}-lc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffb0cc"/><stop offset=".6" stop-color="#f0548a"/><stop offset="1" stop-color="#b8285c"/></linearGradient></defs>
      <path d="M90.2 31.4 L97.2 30.4" stroke="#f6f0f2" stroke-width=".9" stroke-linecap="round"/><path d="M90.2 31.4 L97.2 30.4" stroke="#d24a7c" stroke-width=".35" stroke-linecap="round"/>
      <path d="M101.6 34.6 C96.4 31.6 96.6 27.2 99.4 27.2 C100.8 27.2 101.4 28.1 101.6 28.8 C101.8 28.1 102.4 27.2 103.8 27.2 C106.6 27.2 106.8 31.6 101.6 34.6 Z" fill="url(#${u}-lc)" fill-opacity=".88" stroke="#fff" stroke-width=".7"/>
      <path d="M101.6 34.6 C96.4 31.6 96.6 27.2 99.4 27.2 C100.8 27.2 101.4 28.1 101.6 28.8 C101.8 28.1 102.4 27.2 103.8 27.2 C106.6 27.2 106.8 31.6 101.6 34.6 Z" fill="none" stroke="#c2366a" stroke-width=".3"/>
      <path d="M98.4 29 q1 -1 2.2 -.4" stroke="#fff" stroke-width=".55" fill="none" opacity=".85"/></g>`;
    if (p.yeux === "monocle") yeux = `<g class="phb-acc">
      <defs>${or("mo")}</defs>
      <path d="M101.6 34 C100 38 95.6 41 90.4 41.6 C88.6 41.8 87.4 41.2 86.8 40.2" stroke="url(#${u}-mo)" stroke-width=".45" fill="none" stroke-dasharray=".7 .35" stroke-linecap="round"/>
      <circle cx="101.5" cy="30.6" r="3.7" fill="#e8f4ff" fill-opacity=".14" stroke="url(#${u}-mo)" stroke-width=".8"/>
      <circle cx="101.5" cy="30.6" r="3.7" fill="none" stroke="#7a4e10" stroke-width=".2"/>
      <path d="M99.2 28.8 q1.4 -1.2 3.2 -.9" stroke="#fff" stroke-width=".5" fill="none" opacity=".75"/>${etincelle(104.3, 28.3, .6)}</g>`;
    if (p.yeux === "lunettes_rondes") yeux = `<g class="phb-acc">
      <defs><linearGradient id="${u}-ec" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c58a4a"/><stop offset=".35" stop-color="#6e3e1a"/><stop offset=".6" stop-color="#a8682e"/><stop offset="1" stop-color="#3e2008"/></linearGradient></defs>
      <path d="M90.2 31.2 L98 30.4" stroke="url(#${u}-ec)" stroke-width=".75" stroke-linecap="round"/>
      <circle cx="101.5" cy="30.6" r="3.4" fill="#e8f4ff" fill-opacity=".16" stroke="url(#${u}-ec)" stroke-width=".8"/>
      <path d="M99.4 29 q1.3 -1.1 3 -.8" stroke="#fff" stroke-width=".45" fill="none" opacity=".7"/></g>`;
    if (p.yeux === "lunettes_or") yeux = `<g class="phb-acc">
      <defs>${or("lo")}<radialGradient id="${u}-am" cx=".4" cy=".35" r=".75"><stop offset="0" stop-color="#ffe2a0"/><stop offset=".6" stop-color="#e8a040"/><stop offset="1" stop-color="#a85e14"/></radialGradient></defs>
      <path d="M90.2 31.2 L97.6 30.3" stroke="url(#${u}-lo)" stroke-width=".7" stroke-linecap="round"/>
      <ellipse cx="101.5" cy="30.6" rx="3.9" ry="3.2" fill="url(#${u}-am)" fill-opacity=".55" stroke="url(#${u}-lo)" stroke-width=".85"/>
      <ellipse cx="101.5" cy="30.6" rx="3.9" ry="3.2" fill="none" stroke="#7a4e10" stroke-width=".2"/><ellipse cx="101.5" cy="30.6" rx="3.3" ry="2.6" fill="none" stroke="#fff2b0" stroke-width=".2" opacity=".7"/>
      <path d="M99.2 29 q1.4 -1.2 3.2 -.9" stroke="#fff" stroke-width=".5" fill="none" opacity=".75"/>${etincelle(104.8, 28, .6)}</g>`;
    // ----- cou -----
    if (p.cou === "collier") cou = `<g class="phb-acc">
      <defs><radialGradient id="${u}-pe" cx=".35" cy=".3" r=".7"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#f3e6cf"/><stop offset="1" stop-color="#c7ad86"/></radialGradient></defs>
      <path d="${tourCou}" stroke="#6b5435" stroke-width=".35" fill="none"/>
      ${surCollier(8).map(([x, y], i) => [x, y, 1.05 + Math.sin(i / 7 * Math.PI) * .25]).map(([x, y, r], i) => i % 3 === 1
        ? `<path d="M${x - r} ${y + .3} C${x - r} ${y - r * 1.2} ${x + r} ${y - r * 1.2} ${x + r} ${y + .3} Z" fill="#f2c7a8" stroke="#b9846a" stroke-width=".25"/><path d="M${x} ${y + .2} v${-r * .8} M${x - r * .5} ${y + .2} l.2 ${-r * .7} M${x + r * .5} ${y + .2} l-.2 ${-r * .7}" stroke="#b9846a" stroke-width=".2"/>`
        : `<circle cx="${x}" cy="${y}" r="${r * .85}" fill="url(#${u}-pe)" stroke="#a88f6a" stroke-width=".2"/>`).join("")}</g>`;
    if (p.cou === "foulard") cou = `<g class="phb-acc">
      <defs><linearGradient id="${u}-fo" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d8404a"/><stop offset="1" stop-color="#93212b"/></linearGradient></defs>
      <path d="M84.6 33.6 C85.4 37.6 88.6 40.6 92 41.8 C93.6 42.4 95 42.8 96 43 C94 45.6 91.2 48.4 88 50.2 C86.4 46.4 84.8 40.4 84.6 33.6 Z" fill="url(#${u}-fo)" stroke="#7d1a22" stroke-width=".4"/>${mt("M84.6 33.6 C85.4 37.6 88.6 40.6 92 41.8 C93.6 42.4 95 42.8 96 43 C94 45.6 91.2 48.4 88 50.2 C86.4 46.4 84.8 40.4 84.6 33.6 Z", "toile", .7)}
      <path d="M85.6 37.4 C87 41 89.4 43.4 92.6 44.2 M86.4 42 C87.6 44.4 88.8 46.4 90.4 47.6" stroke="#7d1a22" stroke-width=".35" fill="none" opacity=".55"/>
      ${[[86.4, 38.8], [89.4, 41.8], [86.8, 43.6], [89.8, 45.6], [92.8, 43.6], [87.8, 47.8]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".55" fill="#fff4ee" opacity=".9"/>`).join("")}
      <path d="M84.4 32.6 c-1.6 -.6 -2.6 .6 -2 1.8 c.8 1.4 2.4 .8 2.6 -.2 Z" fill="#b5303a" stroke="#7d1a22" stroke-width=".3"/></g>`;
    if (p.cou === "noeud") cou = `<g class="phb-acc" transform="translate(98 41.4) scale(.82) translate(-98 -41.4)">
      <defs><linearGradient id="${u}-nd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff5a64"/><stop offset=".55" stop-color="#d0202e"/><stop offset="1" stop-color="#86101a"/></linearGradient></defs>
      <path d="M98 41.4 L93.8 38.8 C93.2 40.2 93.2 42.6 93.8 44 Z M98 41.4 L102.2 38.8 C102.8 40.2 102.8 42.6 102.2 44 Z" fill="url(#${u}-nd)" stroke="#6e0c14" stroke-width=".35" stroke-linejoin="round"/>
      <path d="M94.6 40 l2.4 1.2 M94.6 42.8 l2.4 -1 M101.4 40 l-2.4 1.2 M101.4 42.8 l-2.4 -1" stroke="#6e0c14" stroke-width=".25" opacity=".6"/>
      <rect x="96.9" y="40.2" width="2.2" height="2.4" rx=".7" fill="url(#${u}-nd)" stroke="#6e0c14" stroke-width=".3"/><path d="M94.4 39.6 l1.6 .9" stroke="#fff" stroke-width=".35" opacity=".45"/></g>`;
    if (p.cou === "dent_requin") cou = `<g class="phb-acc">
      <defs><linearGradient id="${u}-dr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fffdf4"/><stop offset=".6" stop-color="#ece2c8"/><stop offset="1" stop-color="#b8a882"/></linearGradient></defs>
      <path d="${tourCou}" stroke="#6b4a2a" stroke-width=".55" fill="none"/><path d="${tourCou}" stroke="#9a7048" stroke-width=".2" fill="none" stroke-dasharray=".5 .6"/>
      <g transform="${BAS}"><g transform="${stade === "bebe" ? "translate(92.6 46.6) scale(.75) translate(-92.6 -46.6)" : ""}">
      <path d="M92.6 46.3 v.9" stroke="#6b4a2a" stroke-width=".5"/><ellipse cx="92.6" cy="47.3" rx="1.1" ry=".45" fill="#5a3c20"/>
      <path d="M91 47.4 C91.6 47.1 93.6 47.1 94.2 47.4 C93.8 48.8 93.2 50.4 92.6 52 C92 50.4 91.4 48.8 91 47.4 Z" fill="url(#${u}-dr)" stroke="#a09070" stroke-width=".25"/>
      <path d="M91.4 48.4 l.3 .1 M91.7 49.3 l.3 .1 M92 50.2 l.3 .1 M93.8 48.4 l-.3 .1 M93.5 49.3 l-.3 .1 M93.2 50.2 l-.3 .1" stroke="#a09070" stroke-width=".2"/>
      <path d="M91.9 47.9 q.3 1.6 .6 2.6" stroke="#fff" stroke-width=".3" fill="none" opacity=".8"/></g></g></g>`;
    if (p.cou === "jade") cou = `<g class="phb-acc">
      <defs><radialGradient id="${u}-ja" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#d8ffe6"/><stop offset=".45" stop-color="#3fbf78"/><stop offset=".85" stop-color="#16804a"/><stop offset="1" stop-color="#0a4a2a"/></radialGradient>${or("jo")}</defs>
      <path d="${tourCou}" stroke="#3a5a40" stroke-width=".3" fill="none"/>
      ${surCollier(10).map(([x, y]) => `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r=".85" fill="url(#${u}-ja)"/>`).join("")}
      <g transform="${BAS}"><g transform="${stade === "bebe" ? "translate(92.6 46.6) scale(.75) translate(-92.6 -46.6)" : ""}">
      <rect x="91.9" y="46.5" width="1.4" height=".9" rx=".3" fill="url(#${u}-jo)"/>
      <path d="M92.6 47.4 m-2.4 2.3 a2.4 2.3 0 1 0 4.8 0 a2.4 2.3 0 1 0 -4.8 0 Z M92.6 49.7 m-.75 0 a.75 .75 0 1 1 1.5 0 a.75 .75 0 1 1 -1.5 0 Z" transform="translate(0 0)" fill="url(#${u}-ja)" fill-rule="evenodd" stroke="#0e5a32" stroke-width=".2"/>${T ? `<path d="M92.6 47.4 m-2.4 2.3 a2.4 2.3 0 1 0 4.8 0 a2.4 2.3 0 1 0 -4.8 0 Z M92.6 49.7 m-.75 0 a.75 .75 0 1 1 1.5 0 a.75 .75 0 1 1 -1.5 0 Z" fill="url(#${T.id("jade")})" fill-rule="evenodd" style="mix-blend-mode:overlay" opacity=".8"/>` : ""}
      <path d="M90.9 49 q.6 -1 1.6 -1.2" stroke="#fff" stroke-width=".3" fill="none" opacity=".7"/>${etincelle(94, 48.4, .5)}</g></g></g>`;
    if (p.cou === "perles") cou = `<g class="phb-acc">
      <defs><radialGradient id="${u}-pl" cx=".35" cy=".3" r=".72"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#f6eef0"/><stop offset=".85" stop-color="#dcc8d4"/><stop offset="1" stop-color="#b8a2b4"/></radialGradient></defs>
      ${surCollier(12).map(([x, y]) => `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r=".95" fill="url(#${u}-pl)"/>`).join("")}
      <g transform="${BAS}"><path d="M92.6 47.2 v.6" stroke="#c9bcc6" stroke-width=".25"/><ellipse cx="92.6" cy="48.8" rx=".95" ry="1.2" fill="url(#${u}-pl)"/></g>${etincelle(88.8, 42.2, .5)}</g>`;
    if (p.cou === "medaille") cou = `<g class="phb-acc">
      <defs>${or("me")}</defs>
      <path d="${tourCou}" stroke="url(#${u}-me)" stroke-width=".55" fill="none" stroke-dasharray=".8 .3"/>
      <g transform="${BAS}"><path d="M92.6 46.3 L92.6 46.9" stroke="url(#${u}-me)" stroke-width=".6"/>
      <g transform="${stade === "bebe" ? "translate(92.6 46.6) scale(.72) translate(-92.6 -46.6)" : ""}">
      <circle cx="92.6" cy="49.2" r="2.7" fill="url(#${u}-me)" stroke="#7a4e10" stroke-width=".35"/>${mt("M89.89999999999999 49.2 a2.7 2.7 0 1 0 5.4 0 a2.7 2.7 0 1 0 -5.4 0 Z", "metal", .8)}<circle cx="92.6" cy="49.2" r="2.05" fill="none" stroke="#fff2b0" stroke-width=".3" opacity=".8"/>
      <path d="M90.9 50.3 C90.9 48 94.3 48 94.3 50.3 Z M92.6 50.3 V48.3 M92.6 50.3 L91.5 48.7 M92.6 50.3 L93.7 48.7" fill="#e9b938" stroke="#8a5a12" stroke-width=".25"/>${etincelle(91.4, 47.9, .7)}</g></g></g>`;
    if (p.cou === "cape") {
      // la cape royale : nouée au cou (col d'hermine, agrafe d'or), elle passe sur les épaules puis flotte derrière lui,
      // soulevée par le vent (le bas ondule, l'envers plus sombre se voit sous le pan qui se relève)
      const capeD = "M89 30.4 C84 27.2 77 25 70 24.6 C64 24.2 59 25 55.6 26.8 C56.6 29 57 31.6 56.8 34.4 C59.4 33.6 61.4 36.4 64.2 35.8 C67 35.2 68.8 38.4 72 37.8 C75.2 37.2 77.2 40.4 80.6 39.8 C83.4 39.4 85.8 41.4 88 41.2 C88.8 40.8 89.4 40.2 89.6 39.6 Z";
      // col d'hermine bien gonflé (le « froufrou ») : une collerette ronde faite de petites boules de fourrure
      const col = "M84 27.2 C89.8 25.6 93.4 29.4 92.6 34.6 C92 39 90.4 42.4 87.8 44.6 C85 42.6 83.4 38 83.2 33 C83.1 30.4 83.4 28.4 84 27.2 Z";
      const touffes = [[84.4, 27.4], [86.6, 26.4], [89.2, 26.6], [91.4, 28.2], [92.6, 30.8], [92.8, 33.8], [92.2, 36.8], [91.2, 39.6], [89.8, 42], [88, 44.2], [85.8, 42.8], [84.4, 40.2], [83.6, 37.2], [83.2, 34], [83.2, 30.8]];
      dos = `<g class="phb-acc phb-cape">
        <defs><linearGradient id="${u}-ve" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e8343f"/><stop offset=".55" stop-color="#a8101e"/><stop offset="1" stop-color="#6a0612"/></linearGradient>${or("ga")}
          <radialGradient id="${u}-he" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#ffffff"/><stop offset=".7" stop-color="#f4efe4"/><stop offset="1" stop-color="#d6cdbb"/></radialGradient></defs>
        <g class="phb-cape-vent">
          <path d="M55.6 26.8 C56.6 29 57 31.6 56.8 34.4 C59.4 33.6 61.4 36.4 64.2 35.8 C63 37.4 59.6 37.4 57.6 36.6 C56.4 34 56.2 30 55.6 26.8 Z" fill="#4a0410" opacity=".85"/>
          <path d="${capeD}" fill="url(#${u}-ve)" stroke="#5e0610" stroke-width=".4" stroke-linejoin="round"/>${mt(capeD, "velours", .55)}
          <path d="M80 28 C74 26.6 66 26.4 60 27.8 M82 33 C76 31 68 30.6 61 31.4 M84 37 C79 35.4 72 34.8 66 35.4" stroke="#5e0610" stroke-width="1" fill="none" opacity=".3" stroke-linecap="round"/>
          <path d="M86 29 C78 26.2 68 25.4 58 26.6" stroke="#ff8a90" stroke-width=".6" fill="none" opacity=".45"/>
          <path d="M56.8 34.4 C59.4 33.6 61.4 36.4 64.2 35.8 C67 35.2 68.8 38.4 72 37.8 C75.2 37.2 77.2 40.4 80.6 39.8 C83.4 39.4 85.8 41.4 88 41.2" stroke="url(#${u}-ga)" stroke-width=".8" fill="none" stroke-linecap="round"/></g>
        <path d="${col}" fill="url(#${u}-he)" stroke="#d9d2c4" stroke-width=".3"/>
        ${touffes.map(([x, y], k) => `<circle cx="${x}" cy="${y}" r="${(1.15 + (k % 3) * .2).toFixed(2)}" fill="url(#${u}-he)" stroke="#e2dccf" stroke-width=".2"/>`).join("")}
        ${[[86.4, 30], [89.2, 31.6], [86.6, 34.6], [89.4, 36.2], [87, 39.4], [89.6, 39.8]].map(([x, y]) => `<path d="M${x} ${y} l.4 1.2 l-.4 -.28 l-.4 .28 Z" fill="#1a1a1a"/>`).join("")}
        <circle cx="88.6" cy="42.6" r="1.05" fill="url(#${u}-ga)" stroke="#7a4e10" stroke-width=".2"/></g>`;
    }
    // brin arrière (dessiné derrière le fanon) : même matière que le brin avant, un peu plus fine et dans l'ombre
    const dA = chemin(TC.ar), OMB = `fill="#0c1a0a" fill-opacity=".34"`;
    const grains = (n, r, f) => surBrin(TC.ar, n).map(([x, y]) => `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${r}" fill="${f}"/><circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${r}" ${OMB}/>`).join("");
    const fil = (w, st, extra = "") => `<path d="${dA}" stroke="${st}" stroke-width="${w}" fill="none"${extra}/><path d="${dA}" stroke="#0c1a0a" stroke-opacity=".34" stroke-width="${w}" fill="none"${extra}/>`;
    const brin = {
      collier: fil(.3, "#6b5435") + grains(6, .8, `url(#${u}-pe)`),
      jade: fil(.28, "#3a5a40") + grains(8, .75, `url(#${u}-ja)`),
      perles: grains(10, .85, `url(#${u}-pl)`),
      dent_requin: fil(.5, "#6b4a2a"),
      medaille: fil(.5, `url(#${u}-me)`, ` stroke-dasharray=".8 .3"`),
    }[p.cou];
    let couDos = brin ? `<g class="phb-acc">${brin}</g>` : "";
    if (dyCou && couDos) couDos = `<g transform="translate(0 ${dyCou})">${couDos}</g>`;
    if (dyCou && cou) cou = `<g transform="translate(0 ${dyCou})">${cou}</g>`;
    // chapeaux, couronnes, diadème : posés sur le crâne, derrière les yeux (jamais sur l'œil), un peu inclinés comme le front
    // les couronnes et le diadème reposent sur le crâne (sans espace dessous), juste derrière l'œil
    const posee = { couronne_or: [-3.8, 1.1], couronne_corail: [-3, .9], diademe: [-2, .9] }[p.tete];
    if (tete && posee) tete = `<g transform="translate(${posee[0]} ${posee[1]})">${tete}</g>`;
    if (tete) tete = `<g transform="translate(-4.2 -.5) rotate(-4 97 26)">${tete}</g>`;
    return { tete, yeux, cou, dos, couDos };
  }

  // ---- l'œuf : coquille souple et un peu cabossée d'œuf de reptile, à moitié enfoui dans son nid de sable ----
  const GRAINS = [[30, 57.2], [36, 55.4], [41, 56.8], [47, 54.2], [52, 56.6], [57, 53.6], [70, 53.8], [75, 56.4], [80, 54.4], [86, 56.6], [91, 55.2], [97, 57], [44, 57.6], [66, 57.4], [83, 57.6], [61, 56.2]];
  function oeuf(o) {
    const u = (o.uid || "x") + "-oe";
    const fendu = o.fendu ? `<g fill="none" stroke="#6b5d44" stroke-width=".55" stroke-linejoin="round" stroke-linecap="round">
        <path d="M58.4 37.6 l2.2 1.8 l1.8 -2.2 l2 2.4 l2.2 -1.8 l1.6 1.4"/><path d="M62.4 37.2 l.5 -2.2 M65.4 39.8 l1.2 1.6 M59.6 39.4 l-.8 1.6"/></g>
        <path d="M60.6 39.4 l2 -2.2 l2 2.4 l-2 .6 Z" fill="#2f271c" opacity=".6"/>` : "";
    return `<svg class="phb-svg phb-oeuf" viewBox="0 0 128 64" role="img" aria-label="${o.label || "L'œuf de Philibert"}">
      <defs><radialGradient id="${u}-c" cx=".36" cy=".3" r=".85"><stop offset="0" stop-color="#fffef8"/><stop offset=".5" stop-color="#f3ebd8"/><stop offset=".84" stop-color="#ddd0b0"/><stop offset="1" stop-color="#c3b38c"/></radialGradient>
        <linearGradient id="${u}-s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1dfb6"/><stop offset="1" stop-color="#d3b682"/></linearGradient>
        <radialGradient id="${u}-o"><stop offset="0" stop-color="#5a4320" stop-opacity=".3"/><stop offset="1" stop-color="#5a4320" stop-opacity="0"/></radialGradient></defs>
      <ellipse cx="64" cy="57.4" rx="44" ry="4.6" fill="url(#${u}-o)"/>
      <path d="M22 58.4 C32 50.8 47 48.4 64 48.4 C81 48.4 96 50.8 106 58.4 Z" fill="url(#${u}-s)"/>
      <ellipse cx="64" cy="51.8" rx="16" ry="3.2" fill="#a98b58" opacity=".5"/>
      <g class="phb-oeuf-corps"><g transform="rotate(-9 64 44)">
        <ellipse cx="64" cy="42.6" rx="9.2" ry="12.4" fill="url(#${u}-c)" stroke="#b9a77e" stroke-width=".45"/>
        <path d="M58.2 45.4 q2.8 1.6 5.6 .5 M66.2 36 q1.8 1.2 3.2 .4 M67.4 47.6 q1.2 -.4 1.8 -1.6" stroke="#c9ba95" stroke-width=".7" fill="none" opacity=".75" stroke-linecap="round"/>
        <g fill="#cdbf9c" opacity=".35"><ellipse cx="66.6" cy="41" rx="1.2" ry=".8"/><ellipse cx="61.4" cy="48.2" rx="1" ry=".6"/><ellipse cx="68.4" cy="33.8" rx=".7" ry=".5"/></g>
        <ellipse cx="60.6" cy="37" rx="2.4" ry="3.8" fill="#fff" opacity=".5" transform="rotate(-12 60.6 37)"/>
        ${fendu}</g></g>
      <path d="M43 58.4 C49 52.8 56 51.4 64 51.6 C72 51.4 79 52.8 85 58.4 Z" fill="url(#${u}-s)"/>
      <path d="M50 54 C56 52.4 72 52.4 78 54" stroke="#fff6dc" stroke-width=".6" fill="none" opacity=".7"/>
      <g fill="#a88a5a" opacity=".55">${GRAINS.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? .35 : .5}"/>`).join("")}</g>
      <g fill="#fff8e6" opacity=".7">${GRAINS.map(([x, y], i) => i % 2 ? `<circle cx="${x + 1.6}" cy="${y - .5}" r=".3"/>` : "").join("")}</g></svg>`;
  }

  // nombre pseudo-aléatoire stable (même dessin à chaque fois)
  const hasard = (a, b = 0) => { const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return x - Math.floor(x); };
  // bandes sombres des flancs : irrégulières, un peu penchées vers l'arrière, plus marquées en haut et qui s'estompent
  // vers le ventre (comme chez l'iguane vert) ; quelques mouchetures sombres chez l'adulte
  function bandesPeau(u, corpsD, c, stade, leger, T, ventreY) {
    let d = "";
    [[53, 3.4], [61, 3.9], [69, 3.6], [77, 3]].forEach(([x, w], i) => {
      const G = [], R = [];
      for (let k = 0; k <= 6; k++) {
        const y = 29.4 + k * 2.8, j = (hasard(i, k) - .5) * 1.1, ef = 1 - k / 10;
        G.push([x - w / 2 * ef + j - k * .28, y]); R.push([x + w / 2 * ef + j * .7 - k * .28, y]);
      }
      d += `M${G.map(pt).join(" L")} L${R.reverse().map(pt).join(" L")} Z `;
    });
    let m = "";
    if (!leger && (stade === "adulte" || stade === "sage")) for (let i = 0; i < 16; i++) {
      m += `<ellipse cx="${r2(46 + hasard(i, 3) * 40)}" cy="${r2(33 + hasard(i, 7) * 10)}" rx="${r2(.3 + hasard(i, 9) * .35)}" ry="${r2(.22 + hasard(i, 5) * .2)}"/>`;
    }
    return `<defs><clipPath id="${u}-cb"><path d="${corpsD}"/></clipPath></defs><g clip-path="url(#${u}-cb)">
        <path d="${d}" fill="url(#${u}-bd)"/>${m ? `<g fill="${teinte(c.dos, -.5)}" opacity=".3">${m}</g>` : ""}</g>
        ${leger ? "" : `<path d="M41.6 37 C49 31.8 59 30.4 68 30.6 C76 30.8 82.4 29.6 88.6 30.6 L88.6 35.4 C82 34.4 76 35.2 68 35.4 C59 35.2 50 36.2 43 40.4 Z" fill="url(#${T ? T.id("dos") : `${u}-e2`})" clip-path="url(#${u}-cb)"${T ? ' style="mix-blend-mode:overlay"' : ""}/>`}
        ${T ? `<path clip-path="url(#${u}-cb)" d="M40 ${ventreY} C56 ${ventreY + 1.2} 76 ${ventreY + 1} 90 ${ventreY - 2.4} V54 H40 Z" fill="url(#${T.id("ventre")})" style="mix-blend-mode:overlay" opacity=".85"/>` : ""}`;
  }
  // mue : lambeaux de vieille peau, translucides et ternes, aux bords irréguliers qui se soulèvent (un liseré clair
  // sur le bord qui rebique, une fine ombre dessous)
  function lambeaux(L, graine) {
    return L.map(([cx, cy, r], n) => {
      const P = [];
      for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, k = r * (.62 + .5 * hasard(graine + n, i)); P.push([cx + Math.cos(a) * k, cy + Math.sin(a) * k * .72]); }
      const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      let d = `M${pt(mid(P[8], P[0]))}`;
      for (let i = 0; i < 9; i++) d += ` Q${pt(P[i])} ${pt(mid(P[i], P[(i + 1) % 9]))}`;
      const bord = `M${pt(P[5])} Q${pt(P[6])} ${pt(mid(P[6], P[7]))} T${pt(P[8])}`;             // bord supérieur qui se soulève
      return `<path d="${d} Z" fill="#f3f0e6" fill-opacity=".74" stroke="#d6cfba" stroke-width=".25"/>
        <path d="${bord}" stroke="#fff" stroke-width=".45" fill="none" stroke-linecap="round" opacity=".9"/>
        <path d="${bord}" transform="translate(.25 .35)" stroke="#3a3424" stroke-width=".3" fill="none" opacity=".25"/>`;
    }).join("");
  }

  // taches de couleur des mutations Arlequin (orange, crème, noir, vert) et Cendré (gris pâle), découpées dans le corps
  function taches(o, u, corpsD) {
    const m = o.mutation;
    if (!m || !["arlequin", "cendre"].includes(m.id) || o.malade) return "";
    const k = FORCE_MUT[Math.max(1, Math.min(3, m.niveau || 1))];
    const T = m.id === "arlequin"
      ? [[51, 37, 4.2, 3, "#1c140c"], [59.5, 42, 3.4, 2.4, "#4f9a3e"], [67, 34.6, 4, 2.8, "#f6ead0"], [74.5, 40.4, 3, 2.3, "#1c140c"], [82, 35.4, 2.8, 2.1, "#4f9a3e"], [56, 33.6, 2.2, 1.6, "#f6ead0"], [78, 44, 2.4, 1.5, "#f6ead0"]]
      : [[50, 38, 3.8, 2.3, "#eceee6"], [62.5, 35, 4.2, 2.5, "#e2e6dc"], [71.5, 42, 3.2, 2.1, "#eceee6"], [80, 33.6, 2.8, 1.9, "#e2e6dc"], [57, 43.6, 2.4, 1.4, "#eceee6"]];
    return `<defs><clipPath id="${u}-cp"><path d="${corpsD}"/></clipPath></defs><g clip-path="url(#${u}-cp)" opacity="${(m.id === "arlequin" ? .9 : .6) * k}">
      ${T.map(([x, y, rx, ry, f], i) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${f}" transform="rotate(${(i * 37) % 50 - 25} ${x} ${y})"/>`).join("")}</g>`;
  }

  // motifs des marques : moucheté (petites taches sombres), rayé (larges bandes en travers), dégradé (tête et épaules
  // pâles qui foncent vers la queue)
  function motifs(o, u, corpsD, c) {
    const mq = o.marques || [];
    if (mq.includes("motif_taches")) {
      const r = (() => { let g = 91; return () => ((g = (g * 16807) % 2147483647) / 2147483647); })();
      let t = "";
      for (let i = 0; i < 26; i++) { const x = 44 + r() * 44, y = 32 + r() * 13; t += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${(.55 + r() * .6).toFixed(2)}" ry="${(.45 + r() * .4).toFixed(2)}"/>`; }
      return `<defs><clipPath id="${u}-cm"><path d="${corpsD}"/></clipPath></defs><g clip-path="url(#${u}-cm)" fill="${teinte(c.dos, -.45)}" opacity=".7">${t}</g>`;
    }
    if (mq.includes("motif_rayures")) {
      return `<defs><clipPath id="${u}-cm"><path d="${corpsD}"/></clipPath></defs><g clip-path="url(#${u}-cm)" fill="none" stroke="${teinte(c.dos, -.42)}" stroke-width="3.2" opacity=".62" stroke-linecap="round">
        <path d="M50 30 C48.6 35 49 40 50.6 46 M59.6 29.6 C58.4 35 58.8 41 60.4 47 M69.2 29.6 C68 35 68.4 41 70 47 M78.4 29.6 C77.4 34.6 77.8 40 79.2 45.6"/></g>`;
    }
    if (mq.includes("motif_degrade")) {
      return `<defs><linearGradient id="${u}-dg" gradientUnits="userSpaceOnUse" x1="44" y1="0" x2="92" y2="0"><stop offset="0" stop-color="${teinte(c.dos, -.3)}" stop-opacity=".35"/>
        <stop offset=".45" stop-color="#fff6dc" stop-opacity="0"/><stop offset="1" stop-color="#fff6dc" stop-opacity=".5"/></linearGradient></defs><path d="${corpsD}" fill="url(#${u}-dg)"/>`;
    }
    return "";
  }

  // ---- Philibert ----
  // Les morceaux du dessin (partagés par le dessin classique ci-dessous et par le squelette, js/philibert-squelette.js).
  // « cls » renomme la paupière et le fanon (le squelette les anime lui-même, sans les animations CSS classiques).
  function morceaux(o = {}, cls = {}) {
    const c = couleurs(o);
    const u = (o.uid || "x") + cle(c) + (o.ventre ? "v" : "") + (o.mutation ? o.mutation.id[0] + (o.mutation.niveau || 1) : "") + (o.marques || []).map(m => m.slice(0, 2) + m.slice(-2)).join("");
    const h = o.humeur || "calme", leger = !!o.leger;
    const gourmand = o.variante === "gourmand" || o.ventre;
    const sage = o.stade === "sage", bebe = o.stade === "bebe";
    const J = o.jambes || {};
    const echelle = { bebe: "translate(64 57) scale(.66) translate(-64 -57)", juvenile: "translate(64 57) scale(.84) translate(-64 -57)" }[o.stade] || "";
    const teteEch = { bebe: "translate(86 36) scale(1.24) translate(-86 -36)", juvenile: "translate(86 36) scale(1.1) translate(-86 -36)" }[o.stade] || "";
    const queueEch = { bebe: "translate(45 40.4) scale(.78 1) translate(-45 -40.4)", juvenile: "translate(45 40.4) scale(.9 1) translate(-45 -40.4)" }[o.stade] || "";
    const TX0 = !leger && window.PhilibertTextures ? window.PhilibertTextures.pour(!!o.texturesIntegrees, u) : null;
    const acc = accessoires(o.portes, u, o.stade, TX0);
    const dort = h === "dort";
    const pose = o.pose || "debout";
    const dosF = teinte(c.dos, -.22);
    const L = lumiere(o);
    // peau : textures générées (js/philibert-textures.js) ; version allégée : rien (le petit Philibert du haut)
    const T = TX0;
    const texPeau = T ? T.id("flanc") : leger ? "" : `${u}-e`, texQ = T ? T.id("queue") : leger ? "" : `${u}-e`, texMel = !!T;

    // corps
    const ventreB = gourmand ? "C85 47.8 78 50.2 67 50.4 C56 50.6 47 48.8 43 44.6" : "C85 45.4 78 46.4 67 46.6 C56 46.8 47.4 46 43 43.8";
    const corpsD = `M41.6 37 C49 31.8 59 30.4 68 30.6 C76 30.8 82.4 29.6 88.6 30.6 L88.8 41.2 ${ventreB} C40.6 42.4 39.8 39.2 41.6 37 Z`;
    const forceBandes = { bebe: .1, juvenile: .18, sage: .28 }[o.stade] || .32;
    const ecaillesVentre = (() => {
      let d = "";
      const S = gourmand ? [[[88.8, 41.2], [85, 47.8], [78, 50.2], [67, 50.4]], [[67, 50.4], [56, 50.6], [47, 48.8], [43, 44.6]]]
        : [[[88.8, 41.2], [85, 45.4], [78, 46.4], [67, 46.6]], [[67, 46.6], [56, 46.8], [47.4, 46], [43, 43.8]]];
      for (const s of S) for (let i = 1; i < 9; i++) { const p = bz(s, i / 9); d += `M${pt([p[0], p[1] - .5])} l0 -2.2 `; }
      return d;
    })();

    // tête
    const basTete = sage ? "C106 38.4 100 39.6 96 40.8 C93 42.6 89.4 43.6 86.2 42.4" : "C106 38.4 100 39.4 96 40.4 C93 41.4 89.6 42 86.6 41.4";
    const profil = `M85 30.6 C89 27.8 94 26.4 99 26.4 C104 26.4 108.6 27.6 112.4 29.6 C115 31 116.4 32.8 116 34.6 C115.6 36.2 114 37 111.6 37.4 ${basTete}`;
    const teteD = `${profil} C85.2 41 84.4 39 84.4 37 Z`;
    const fanonD = sage ? [[103, 39.2], [103, 46.6], [98.6, 52.4], [92.6, 52.6], [88.4, 52.8], [86, 48.6], [85.2, 42.6]]
      : bebe ? [[101, 39.6], [100.8, 43], [98, 46], [94.4, 46.2], [91.4, 46.4], [88.8, 44.4], [87.6, 41.8]]
        : [[103, 39.2], [102.6, 44.6], [98.6, 49.6], [93.2, 50], [89.4, 50.2], [86.8, 47.2], [85.6, 42.6]];
    const fanonPath = `M${pt(fanonD[0])} C${fanonD.slice(1, 4).map(pt).join(" ")} C${fanonD.slice(4, 7).map(pt).join(" ")} Z`;
    const avantFanon = [fanonD[0], fanonD[1], fanonD[2], fanonD[3]];
    let epines = "";
    for (let i = 1; i <= 9; i++) {
      const t = .06 + i * .085, b = bz(avantFanon, t), d = unit(bzd(avantFanon, t)), nn = [d[1], -d[0]];   // vers l'avant / le bas
      const hh = (bebe ? .7 : 1.15) * (1 - Math.abs(t - .5) * .6);
      epines += `M${pt([b[0] - d[0] * .55, b[1] - d[1] * .55])} L${pt([b[0] + nn[0] * hh + d[0] * .25, b[1] + nn[1] * hh + d[1] * .25])} L${pt([b[0] + d[0] * .55, b[1] + d[1] * .55])} Z `;
    }
    const rayures = (o.marques || []).includes("fanon_raye") ? `<path d="M100.6 40.6 q-.6 4.8 -3.4 8.4 M97.4 40.4 q-.4 5.2 -2.8 9.2 M94 40.8 q-.2 4.8 -1.8 8.8 M90.6 42 q0 3.4 -.8 6.4" stroke="#2a1c10" stroke-width="1.15" fill="none" opacity=".78" stroke-linecap="round"/>`
      : sage || o.variante === "royal" ? `<path d="M99.6 41 q-.6 4.4 -3.2 7.6 M95.8 40.8 q-.4 4.8 -2.6 8.4 M92 41.6 q-.2 3.6 -1.4 6.4" stroke="${teinte(c.fanon, -.3)}" stroke-width=".55" fill="none" opacity=".4" stroke-linecap="round"/>` : "";

    // œil, paupières, arcade
    const lid = teinte(c.dos, .05);
    const yeux = dort
      ? `<ellipse cx="101.4" cy="30.6" rx="3.55" ry="3.25" fill="${lid}"/>
         <path d="M98.2 30.6 Q101.4 32.8 104.6 30.6" fill="none" stroke="${dosF}" stroke-width=".85" stroke-linecap="round"/>
         <path d="M99.2 31.5 l-.3 .8 M101.4 32.1 v.8 M103.6 31.5 l.3 .8" stroke="${dosF}" stroke-width=".4" stroke-linecap="round"/>`
      : `<ellipse cx="101.4" cy="30.6" rx="3.8" ry="3.55" fill="${lid}"/>
         <circle cx="101.5" cy="30.6" r="3.32" fill="none" stroke="${c.clair}" stroke-width=".5" stroke-dasharray=".55 .45" opacity=".55"/>
         <circle cx="101.5" cy="30.6" r="2.74" fill="url(#${u}-i)"/>
         <circle cx="101.5" cy="30.6" r="2.74" fill="none" stroke="#4a2a0a" stroke-width=".32"/>
         <path d="M99.6 29.4 q1.9 -1.4 3.9 0" stroke="#fff3c0" stroke-width=".25" fill="none" opacity=".5"/>
         <circle${cls.pupille ? ` class="${cls.pupille}"` : ""} cx="101.65" cy="30.6" r="1.14" fill="#0c0a07"/>
         <ellipse data-reflet="1" cx="${r2(101.5 + 1.05 * L.dx)}" cy="${r2(30.6 + 1.05 * L.dy)}" rx=".82" ry=".64" fill="#fff" opacity=".95"/><circle data-reflet="-1" cx="${r2(101.5 - .95 * L.dx)}" cy="${r2(30.6 - .95 * L.dy)}" r=".36" fill="#fff" opacity=".6"/>
         ${h === "malade" || h === "froid" ? `<path d="M97.6 30.6 A3.8 3.55 0 0 1 105.2 30.6 Q101.4 32 97.6 30.6 Z" fill="${lid}"/><path d="M97.9 30.7 Q101.4 32 104.9 30.7" stroke="${dosF}" stroke-width=".45" fill="none"/>` : ""}
         <ellipse class="${cls.paupiere || "phb-paupiere"}"${cls.paupiere ? "" : ' transform="translate(101.4 27.3) scale(1 0) translate(-101.4 -27.3)"'} cx="101.4" cy="30.6" rx="3.9" ry="3.65" fill="${lid}"/>`;
    const arcade = h === "grognon" ? `<path d="M97.2 27.5 Q101.4 27.1 105.8 29.7 Q101.4 28.9 97.2 27.5 Z" fill="${dosF}" stroke="${dosF}" stroke-width=".5" stroke-linejoin="round"/>`
      : sage ? `<path d="M97.2 28.3 Q101.2 25.6 105.6 27.9 Q101.4 27 97.2 28.3 Z" fill="#ecebdc" stroke="#c9c8b2" stroke-width=".3"/>`
        : `<path d="M97.4 28.3 Q101.2 25.9 105.4 27.9 Q101.4 27.2 97.4 28.3 Z" fill="${teinte(c.clair, .12)}" opacity=".85"/>`;
    const fin = h === "joyeux" ? "Q96.6 37.3 96.1 36.4" : (h === "grognon" || h === "malade") ? "Q96.8 38.3 96.2 38.8" : "Q96.8 37.8 96.2 37.3";
    const bouche = `M115.6 35.6 C110.6 36.6 103.6 37.4 97.8 37.8 ${fin}`;

    const mue = o.mue ? `<g class="phb-mue" stroke-linejoin="round">${lambeaux([[55, 33.8, 2.7], [63.4, 40.6, 2.2], [72, 35.2, 2.9], [80.4, 39.4, 1.9], [48.6, 39.4, 1.7], [67.6, 44.2, 1.4]], 3)}</g>` : "";
    const mueTete = o.mue ? `<g class="phb-mue">${lambeaux([[94.4, 30.4, 1.3], [88.4, 34.8, 1.1]], 11)}</g>` : "";
    const pansement = o.variante === "convalescent" ? `<g transform="rotate(-14 99 25.5)"><rect x="94.4" y="23.8" width="9.4" height="3.4" rx="1.2" fill="#efd3ac" stroke="#c09c70" stroke-width=".35"/>
      <rect x="97.4" y="24.2" width="3.4" height="2.6" rx=".4" fill="#f8ead4"/>
      <circle cx="95.6" cy="25.5" r=".3" fill="#c09c70"/><circle cx="102.6" cy="25.5" r=".3" fill="#c09c70"/></g>` : "";
    const rides = sage ? `<path d="M88 41.6 q3.2 1.6 6.6 .4 M86.8 39.8 q2.6 1.4 5.4 .8 M106 34.4 q1.6 .6 3.4 .2" stroke="${dosF}" stroke-width=".4" fill="none" opacity=".45" stroke-linecap="round"/>` : "";

    const loin = teinte(c.dos, .06), doigtLoin = teinte(c.dos, -.06), ongle = "#2e2a22";
    const PA = { trait: dosF, ongle };
    const ombre = `<ellipse class="phb-ombre" cx="60" cy="56.6" rx="${pose === "nage" ? 0 : 50}" ry="3.2" fill="url(#${u}-o)"/>`;
    const corps = `<path d="${corpsD}" fill="url(#${u}-p)"/>
        ${texPeau ? `<path d="${corpsD}" fill="url(#${texPeau})"${texMel ? ' style="mix-blend-mode:overlay" opacity=".9"' : ""}/>` : ""}
        ${bandesPeau(u, corpsD, c, o.stade, leger, T, gourmand ? 44.2 : 42.4)}
        ${T ? "" : `<path d="${ecaillesVentre}" stroke="${teinte(c.ventre, -.3)}" stroke-width=".3" opacity=".45"/>`}
        ${taches(o, u, corpsD)}${motifs(o, u, corpsD, c)}
        <ellipse cx="64" cy="34.6" rx="22" ry="3.4" fill="url(#${u}-l)"/>
        <path d="M47.6 33.4 C57 31 71 30.9 84.6 31.3" stroke="#fff" stroke-opacity=".22" stroke-width="1.1" fill="none" stroke-linecap="round"/>
        <path d="M86.6 33.6 C85 36.8 84.6 40.4 85.4 43.6" stroke="${dosF}" stroke-width=".5" fill="none" opacity=".35"/>
        <path d="${corpsD}" fill="url(#${u}-lu)"/>
        <path d="M41.6 37 C49 31.8 59 30.4 68 30.6 C76 30.8 82.4 29.6 88.6 30.6 M88.8 41.2 ${ventreB}" stroke="${dosF}" stroke-width=".5" stroke-opacity=".8" fill="none"/>
        ${mue}
        <g class="phb-mouille" opacity="0"><path d="M47.6 33.1 C57 30.7 71 30.6 84.6 31" stroke="#fff" stroke-opacity=".8" stroke-width=".6" fill="none" stroke-linecap="round"/>
          <path d="M50 41.4 C60 43.6 74 43.4 84 41.7" stroke="#fff" stroke-opacity=".35" stroke-width=".45" fill="none" stroke-linecap="round"/>
          ${[[52, 36, .45], [58.5, 38.6, .35], [63, 34.4, .5], [69, 39.6, .4], [74.5, 36.2, .45], [79, 40.6, .35], [56, 43.2, .3], [71.5, 43.6, .32]].map(([x, y, r]) =>
            `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity=".85"/><circle cx="${r2(x + r * .3)}" cy="${r2(y + r * .35)}" r="${r2(r * .45)}" fill="#0b2a1a" opacity=".18"/>`).join("")}</g>`;
    const fanon = `<g class="${cls.fanon || "phb-fanon"}"><path d="${fanonPath}" fill="url(#${u}-f)"/>${rayures}
            <path d="M${pt(fanonD[0])} C${fanonD.slice(1, 4).map(pt).join(" ")} C${fanonD.slice(4, 7).map(pt).join(" ")}" stroke="${dosF}" stroke-width=".45" fill="none" stroke-opacity=".7"/>
            <path d="${epines}" fill="${teinte(c.fanon, .2)}" stroke="${dosF}" stroke-width=".25" stroke-linejoin="round"/>
            <path d="${fanonPath}" fill="url(#${u}-lf)"/></g>`;
    const tete = `<path d="${teteD}" fill="url(#${u}-p)"/>
          ${T ? `<path d="${teteD}" fill="url(#${T.id("tete")})" style="mix-blend-mode:overlay" opacity=".85"/>` : leger ? "" : `<path d="${teteD}" fill="url(#${u}-e)" opacity=".7"/>`}
          ${(o.marques || []).includes("motif_degrade") ? `<path d="${teteD}" fill="#fff6dc" opacity=".42"/>` : ""}
          <path d="M91 28.6 C96 26.6 103 26.6 109 28.6" stroke="#fff" stroke-opacity=".26" stroke-width=".9" fill="none" stroke-linecap="round"/>
          <path d="M91.6 28.8 L94.6 27.6 L97.8 27.2 M104.6 27.2 L107.8 28 L110.6 29.2 M95 27.6 l.4 1.4 M98.6 27.2 l-.2 1.2 M106.4 27.6 l-.2 1.1 M109 28.6 l-.3 1" stroke="${dosF}" stroke-width=".3" fill="none" opacity=".4"/>
          <circle cx="95.8" cy="27.6" r=".55" fill="#d3ddc8" opacity=".85"/>
          <path d="M106.8 28.3 l1.8 .4 l.4 1 l-1.6 .4 l-.9 -.8 Z M109.4 29.2 l1.5 .6 l.1 .9 l-1.3 .2 l-.6 -.8 Z M92.2 28.6 l1.7 -.5 l.8 .9 l-1.4 .6 l-1.1 -.3 Z M94.6 27.8 l1.5 -.3 l.5 .9 l-1.3 .5 Z" stroke="${dosF}" stroke-width=".2" fill="${teinte(c.clair, .1)}" fill-opacity=".25" stroke-opacity=".4"/>
          <ellipse cx="89.8" cy="31.6" rx="1.75" ry="2.3" fill="${teinte(c.dos, -.3)}" opacity=".5"/><path d="M88.6 30.4 q1 -1 2.2 -.2" stroke="#fff" stroke-width=".3" fill="none" opacity=".35"/>
          <g fill="url(#${u}-tb)" stroke="${dosF}" stroke-width=".16" stroke-opacity=".55">
            ${[[85.9, 33.2, .62], [87.4, 35, .5], [85.6, 36.8, .7], [87.3, 38.4, .48], [86, 40, .55], [84.6, 34.6, .45], [84.4, 38.3, .5], [88.6, 40.6, .38], [88.4, 36.6, .36]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${bebe ? r2(r * .7) : r}"/>`).join("")}</g>
          <ellipse cx="91.6" cy="36.4" rx="3.2" ry="2.9" fill="url(#${u}-j)" stroke="${dosF}" stroke-width=".35" stroke-opacity=".7"/>
          <ellipse cx="91.6" cy="36.4" rx="3.2" ry="2.9" fill="url(#${u}-nc)"/>
          <path d="M89.4 35 q1.6 -1.5 3.6 -.9" stroke="#fff" stroke-width=".35" fill="none" opacity=".55" stroke-linecap="round"/>
          <ellipse cx="90.7" cy="35.3" rx=".9" ry=".55" fill="#fff" opacity=".28"/>
          <path d="M87.4 39.8 Q91 42 95.6 40.6" stroke="${dosF}" stroke-width=".45" fill="none" opacity=".3"/>
          ${rides}
          <ellipse cx="113.4" cy="31.4" rx="1.35" ry="1.05" fill="${teinte(c.clair, .15)}" opacity=".6"/><ellipse cx="113.6" cy="31.45" rx=".68" ry=".5" fill="#18200f"/>
          <path d="M114.6 35 C110 35.9 103.6 36.6 98.4 37" stroke="#fff" stroke-opacity=".3" stroke-width=".85" stroke-dasharray="1.1 .45" fill="none"/>
          <path d="M114 36.9 C110 37.6 104 38.4 98.6 38.8" stroke="#fff" stroke-opacity=".2" stroke-width=".8" stroke-dasharray="1.1 .45" fill="none"/>
          <path d="${bouche}" fill="none" stroke="${dosF}" stroke-width=".8" stroke-linecap="round"/>
          <path d="${teteD}" fill="url(#${u}-lt)"/>
          <path d="${profil}" fill="none" stroke="${dosF}" stroke-width=".5" stroke-opacity=".8"/>
          ${mueTete}
          <g class="phb-mouille" opacity="0"><path d="M90.6 28.4 C96 26.2 103.4 26.2 110 28.6" stroke="#fff" stroke-opacity=".8" stroke-width=".55" fill="none" stroke-linecap="round"/>
            <path d="M110.6 29.4 C113 30.2 114.8 31.6 115.2 33.2" stroke="#fff" stroke-opacity=".6" stroke-width=".42" fill="none" stroke-linecap="round"/>
            <circle cx="96.2" cy="32" r=".34" fill="#fff" opacity=".85"/><circle cx="107" cy="32.8" r=".3" fill="#fff" opacity=".8"/><circle cx="88.6" cy="37.8" r=".3" fill="#fff" opacity=".8"/></g>
          `;
    const teteYeux = `${yeux}${arcade}${pansement}${acc.yeux}${acc.tete}`;
    return { c, u, h, leger, pose, dort, J, PA, loin, doigtLoin, echelle, teteEch, queueEch, acc, dosF, corpsD,
      attrs: `class="phb-svg phb-${o.stade || "bebe"} phb-h-${h} phb-pose-${pose}" viewBox="0 0 128 64" role="img" aria-label="${o.label || "Philibert"}"`,
      defs: defs(c, u, leger, L, forceBandes) + (T && T.defs ? `<defs>${T.defs}</defs>` : ""), ombre, texPeau, texQ, texMel, lumiere: L, crete: crete(c, o), corps, fanon, tete: tete + teteYeux, teteBas: tete, teteYeux, sage, bebe,
      queue: () => queue(c, u, { stade: o.stade, variante: o.variante, queueEch, leger, marques: o.marques, texQ, texMel }) };
  }

  function svg(o = {}) {
    if (o.stade === "oeuf") return oeuf(o);
    const S = window.PhilibertSquelette;
    if (S && S.pour(o)) return S.svg(o);
    const m = morceaux(o), { c, u, J, PA, loin, doigtLoin, leger } = m;
    return `<svg ${m.attrs}>
      ${m.defs}
      ${m.ombre}
      <g transform="${m.echelle}"><g class="phb-corps-tout"><g class="phb-corps">
        ${m.queue()}
        ${patte("phb-p-ar-loin", [46.8, 41.8], [51.6, 47], [48.2, 53.6], { ...PA, w: [4.8, 3, 2.1], fill: loin, doigt: doigtLoin, arriere: true, k: .9, a: J.arl, g: J.garl })}
        ${patte("phb-p-av-loin", [75.2, 41.6], [72.2, 46.8], [75.8, 53.4], { ...PA, w: [3.6, 2.6, 1.9], fill: loin, doigt: doigtLoin, k: .9, a: J.avl, g: J.gavl })}
        ${m.crete}
        ${m.corps}
        ${m.acc.dos}
        ${patte("phb-p-ar", [51, 43.4], [56.4, 48.6], [52.4, 54.8], { ...PA, w: [5.8, 3.4, 2.3], fill: `url(#${u}-m)`, doigt: teinte(c.membre, -.08), arriere: true, lum: true, tex: m.texPeau, texMel: m.texMel, a: J.ar, g: J.gar })}
        ${patte("phb-p-av", [80, 43], [76.6, 48.4], [80.6, 54.8], { ...PA, w: [4.4, 3, 2.1], fill: `url(#${u}-m)`, doigt: teinte(c.membre, -.08), lum: true, tex: m.texPeau, texMel: m.texMel, a: J.av, g: J.gav })}
        <g class="phb-tete"><g transform="${m.teteEch}">
          ${m.acc.couDos}${m.fanon}
          ${m.tete}
        </g></g>
        <g transform="${m.teteEch}">${m.acc.cou}</g>
      </g></g></g></svg>`;
  }

  // pour le squelette (js/philibert-squelette.js) : géométrie et dessins de base
  const interne = { morceaux, lumiere, patte, capsule, tube, bord, bz, bzd, unit, pt, r2, Q_BASE, Q_BOUT, wBase, wBout, DOIGTS_AR, DOIGTS_AV, DOS };

  window.PhilibertDessin = { svg, couleurs, teinte, melange, interne };
})();
