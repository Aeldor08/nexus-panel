"use strict";
/* Les goélands de l'île (goéland argenté), animés par le moteur commun (js/philibert-moteur.js).

   En vol (de profil, tourné vers la droite, viewBox 80 × 44) : corps, tête, bec jaune à tache rouge, œil jaune pâle
   cerclé d'orange, queue blanche ; chaque aile a deux os (bras : épaule → poignet ; main : poignet → pointe), et sa
   forme est recalculée à chaque image : bord d'attaque le long des os, bord de fuite blanc, rémiges noires une à une
   (les deux dernières avec leur miroir blanc). Battement : en descendant l'aile est tendue, en remontant la main se
   replie au poignet ; le corps monte quand les ailes descendent. Plané : ailes figées, petits ajustements.
   Au sol (de profil, viewBox 56 × 48) : pattes roses palmées en deux articles (le « genou » visible est la cheville,
   pliée vers l'arrière), pieds posés qui ne glissent pas, hochement de tête des oiseaux (la tête reste fixe puis
   rattrape le corps), picore, regarde autour de lui, crie tête rejetée en arrière, bec ouvert.
   Cerveau : dans le ciel, battements et planés, plutôt face au vent (il avance moins vite), demi-tours en douceur ;
   au sol, il arrive, se pose (pattes sorties, ailes en frein), marche, picore, crie, repart en courant et en
   battant des ailes, s'envole aussi quand Philibert approche, et revient plus tard.
   Sur l'île : <div class="phb-mouette js" data-oiseau="vol"> et <div class="phb-goeland-sol js" data-oiseau="sol">,
   animés par PhilibertOiseaux.animer(décor). Positions en % de la scène (unités cqw : la scène fait 100 × 50 cqw). */
(() => {
  const Mo = window.PhilibertMoteur;
  if (!Mo) return;
  const { RAD, lerp, lerp2, lisse, borne, approche, cles, Cerveau } = Mo;
  const r1 = n => Math.round(n * 10) / 10;
  const pt = p => `${r1(p[0])} ${r1(p[1])}`;
  const tex = () => window.PhilibertTextures && window.PhilibertTextures.pour(false);

  // ---------------- l'aile en vol ----------------
  // Vue de profil, un peu d'en haut : chaque os est un vecteur (avant, haut, côté) projeté à l'écran (x = avant,
  // y = −haut + côté × K : l'aile proche, tendue à l'horizontale, passe devant le ventre ; l'aile lointaine, derrière le dos).
  // La corde de l'aile reste horizontale à l'écran : levée, l'aile est haute et large ; à plat, elle est raccourcie.
  // S : épaule ; th : élévation du bras (degrés, + = vers le haut) ; de : élévation de la main par rapport au bras ;
  // pli : 0 (tendue) … 1 (main repliée en arrière au poignet) ; cote : +1 aile proche, −1 aile lointaine.
  const K = .34;
  const os = (P, l, th, sweep, cote) => {
    const t = th * RAD, w = sweep * RAD, h = Math.sin(t) * Math.cos(w) * l, c = Math.cos(t) * Math.cos(w) * l * cote;
    return [P[0] - Math.sin(w) * l, P[1] - h + c * K];
  };
  function aile(S, th, de, pli, cote, lb, lm, cb) {
    const W = os(S, lb, th, 10 + 22 * pli, cote), T = os(W, lm * (1 - .35 * pli), th + de, 26 + 62 * pli, cote);
    const S2 = [S[0] - cb, S[1] + .8], W2 = [W[0] - cb * .95, W[1] + .8], H = lerp2(W, T, .55), H2 = [H[0] - cb * .55, H[1] + .6], T2 = [T[0] - cb * .12, T[1] + .3];
    const forme = `M${pt(S)} Q${pt([(S[0] + W[0]) / 2 + .8, (S[1] + W[1]) / 2 - .6])} ${pt(W)} Q${pt([(W[0] + T[0]) / 2 + .5, (W[1] + T[1]) / 2 - .3])} ${pt(T)} L${pt(T2)} Q${pt(lerp2(H2, T2, .4))} ${pt(H2)} L${pt(W2)} L${pt(S2)} Z`;
    const fuite = `M${pt(S2)} L${pt(W2)} L${pt(H2)}`;
    // le bout de l'aile noir, frangé par les rémiges, avec deux miroirs blancs
    const A = lerp2(W, T, .5), B = lerp2(W2, H2, .9);
    let frange = "";                                         // de la pointe vers l'intérieur : bout de rémige, puis encoche
    for (let k = 4; k >= 0; k--) { const q = lerp2(B, T2, (k + .5) / 5); frange += ` L${pt([q[0] - .8, q[1] + .5])} L${pt(lerp2(B, T2, k / 5))}`; }
    const remiges = `M${pt(A)} Q${pt([(A[0] + T[0]) / 2 + .4, (A[1] + T[1]) / 2 - .2])} ${pt(T)} L${pt(T2)}${frange} Z`;
    const m1 = lerp2(lerp2(A, B, .5), T, .72), m2 = lerp2(lerp2(A, B, .5), T, .5);
    const miroirs = `M${r1(m1[0] - .75)} ${r1(m1[1])} a.75 .5 0 1 0 1.5 0 a.75 .5 0 1 0 -1.5 0 Z M${r1(m2[0] - .55)} ${r1(m2[1] + .2)} a.55 .4 0 1 0 1.1 0 a.55 .4 0 1 0 -1.1 0 Z`;
    return { forme, fuite, remiges, miroirs, W, T };
  }
  function svgVol(id) {
    const T = tex();
    const partie = (cls, coul) => `<g class="${cls}"><path data-k="forme" fill="url(#${id}-${coul})" stroke="#8d99a5" stroke-width=".3"/>
        ${T ? `<path data-k="plumes" fill="url(#${id}-pl)" style="mix-blend-mode:overlay" opacity=".55"/>` : ""}
        <path data-k="fuite" stroke="#fff" stroke-width=".9" fill="none" opacity=".85" stroke-linecap="round"/>
        <path data-k="remiges" fill="#1d2024"/><path data-k="miroirs" fill="#fff"/></g>`;
    return `<svg viewBox="0 0 80 44" aria-hidden="true" class="go-vol"><defs>
      <linearGradient id="${id}-a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#cfd7de"/><stop offset="1" stop-color="#97a3af"/></linearGradient>
      <linearGradient id="${id}-l" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a3aeb9"/><stop offset="1" stop-color="#7d8995"/></linearGradient>
      <linearGradient id="${id}-c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".7" stop-color="#f1f4f6"/><stop offset="1" stop-color="#cfd7de"/></linearGradient>
      <linearGradient id="${id}-b" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f0c437"/><stop offset="1" stop-color="#e3ad1f"/></linearGradient>
      ${T ? `<pattern id="${id}-pl" href="#${T.id("plumes")}" patternTransform="scale(.7)"/>` : ""}</defs>
    <g class="go-tout">
      ${partie("go-loin", "l")}
      <path d="M18 22.6 C14 22.8 11 23.2 8.6 23.8 C8 24.6 8.3 25.4 9.2 25.8 C12 26.2 15 26.4 18 26.4 Z" fill="#f4f6f8" stroke="#c9d1d8" stroke-width=".4"/>
      <g class="go-pattes" opacity="0"><path d="M30 27.6 L28.4 35.6 M33.4 27.8 L33 35.8" stroke="#e9978f" stroke-width="1.3" stroke-linecap="round"/>
        <path d="M28.4 35.6 l-2.4 1.4 h4.6 Z M33 35.8 l-2.2 1.4 h4.6 Z" fill="#e9978f"/></g>
      <path d="M15 23.2 C22 19.8 37 18.6 47.6 19.8 C53 20.6 55.6 22.8 55.2 25.4 C54.6 28.6 47 30.8 37 30.8 C27 30.8 19 28.4 15 26.4 Z" fill="url(#${id}-c)"/>
      <path d="M18 22.6 C26 20.6 38 20 46 21 C40 22.6 28 23.4 18 24 Z" fill="#aab4be"/>
      ${T ? `<path d="M18 22.6 C26 20.6 38 20 46 21 C40 22.6 28 23.4 18 24 Z" fill="url(#${id}-pl)" style="mix-blend-mode:overlay" opacity=".6"/>` : ""}
      <path d="M17.6 27 l-3.4 .9 l3.6 .7 Z" fill="#ee9f97"/>
      <circle cx="54.4" cy="20.6" r="5.2" fill="url(#${id}-c)"/>
      <path d="M58.6 19.8 C62 19.4 66 19.8 69.4 20.6 C69.6 21.3 69 21.9 68 22.1 L66.8 22.4 C66.2 23.4 65 23.6 64 23.2 L58.8 22.4 Z" fill="url(#${id}-b)" stroke="#c8941a" stroke-width=".35"/>
      <path d="M59 21.3 L67.8 21.3" stroke="#a87a14" stroke-width=".35"/><circle cx="65.4" cy="22.6" r=".85" fill="#d9362a"/>
      <circle cx="56.4" cy="19.2" r="1.15" fill="#f3e9a8" stroke="#e2552f" stroke-width=".5"/><circle cx="56.6" cy="19.2" r=".45" fill="#111"/>
      ${partie("go-proche", "a")}
    </g></svg>`;
  }

  // ---------------- le goéland posé ----------------
  const HANCHES = [[24, 32], [28, 32]], PIEDS = [[23.2, 41.6], [28.8, 41.6]], L1 = 5.6, L2 = 5.4, SOL = 41.6, ECH = 56 / 6.2;   // ECH : unités du dessin par cqw (le goéland posé fait 6,2 % de la scène)
  function svgSol(id) {
    const T = tex();
    const jambe = k => `<g class="go-jambe" data-j="${k}"><path data-k="j" stroke="${k ? "#ee9f97" : "#e69790"}" stroke-width="1.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
        <path data-k="p" fill="${k ? "#ee9f97" : "#e69790"}"/></g>`;
    return `<svg viewBox="0 0 56 48" aria-hidden="true" class="go-sol"><defs>
      <linearGradient id="${id}-a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bcc6cf"/><stop offset="1" stop-color="#97a3af"/></linearGradient>
      <linearGradient id="${id}-c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".75" stop-color="#f1f4f6"/><stop offset="1" stop-color="#d3dae0"/></linearGradient>
      <radialGradient id="${id}-o"><stop offset="0" stop-color="#3b2a12" stop-opacity=".3"/><stop offset="1" stop-color="#3b2a12" stop-opacity="0"/></radialGradient>
      ${T ? `<pattern id="${id}-pl" href="#${T.id("plumes")}" patternTransform="scale(.55)"/>` : ""}</defs>
    <ellipse cx="27" cy="43.4" rx="15" ry="2.2" fill="url(#${id}-o)"/>
    ${jambe(0)}
    <g class="go-buste">
      <path d="M19 24.4 C13 25.4 7 27.2 2 29.4 C7 30.2 13 30 18.4 29 Z" fill="#1d2024"/><circle cx="5" cy="28.9" r=".7" fill="#fff"/><circle cx="8.4" cy="28.5" r=".6" fill="#fff"/>
      <path d="M18 27 L8.6 29 L9.4 30.4 L18 30 Z" fill="#f4f6f8"/>
      <path d="M14 26 C16 21 24 18.6 32 19 C38 19.4 41 22.6 40.6 27 C40 31.6 34 34 26 34 C20 34 15 31 14 26 Z" fill="url(#${id}-c)"/>
      <path d="M15 25.6 C18 21 26 19 33 19.6 C36 20 37.4 22.4 35.8 24.6 C32 28 24 29.4 17.6 28.6 C15.8 28.2 14.8 27 15 25.6 Z" fill="url(#${id}-a)"/>
      ${T ? `<path d="M15 25.6 C18 21 26 19 33 19.6 C36 20 37.4 22.4 35.8 24.6 C32 28 24 29.4 17.6 28.6 C15.8 28.2 14.8 27 15 25.6 Z" fill="url(#${id}-pl)" style="mix-blend-mode:overlay" opacity=".6"/>` : ""}
      <path d="M18 28.2 C24 28.8 30 27.6 34.6 24.8" stroke="#fff" stroke-width=".8" fill="none" opacity=".9"/>
      <path d="M20 23.4 C24 22 28 21.6 32 22" stroke="#d6dde3" stroke-width=".5" fill="none" opacity=".8"/>
      <g class="go-tete">
        <path d="M33 21 C34 16 36 12 40 11.6 C44 11.4 46 13.6 45.6 16.6 C45.2 19 42.6 20.6 40 21.4 C37 22.4 34.6 23 33 21 Z" fill="url(#${id}-c)"/>
        <g class="go-bec-bas"><path d="M45.4 15.2 L52.4 15 C52.6 15.6 52.2 16 51.6 15.9 C51.1 16.7 50.2 16.9 49.4 16.6 L45.2 16.2 Z" fill="#e3ad1f" stroke="#c8941a" stroke-width=".3"/><circle cx="50.5" cy="16" r=".7" fill="#d9362a"/></g>
        <path d="M45.2 13.8 C48 13.4 51 13.6 53.6 14.4 C53.8 15 53.3 15.4 52.5 15.2 L45.4 15.2 Z" fill="#eebf2f" stroke="#c8941a" stroke-width=".35"/>
        <circle cx="43" cy="13.6" r="1.05" fill="#f3e9a8" stroke="#e2552f" stroke-width=".45"/><circle cx="43.2" cy="13.6" r=".42" fill="#111"/></g>
    </g>
    ${jambe(1)}
    </svg>`;
  }
  // une patte au sol : hanche H, pied P ; la cheville (le « genou » des oiseaux) plie vers l'arrière
  function jambe(H, P) {
    const { G, P: Q } = Mo.ik2(H, P, L1, L2, false);
    const pied = `M${pt(Q)} l-2.8 1.6 l1.2 .3 l1.2 -.2 l1.3 .3 l2 -.4 Z`;
    return { j: `M${pt(H)} L${pt(G)} L${pt(Q)}`, p: pied };
  }

  // ---------------- un goéland qui vole dans le ciel ----------------
  class EnVol {
    constructor(el) {
      this.el = el; this.svg = el.querySelector("svg"); this.tout = this.svg.querySelector(".go-tout");
      this.ailes = [...this.svg.querySelectorAll(".go-loin, .go-proche")].map(g => {
        const o = {}; for (const p of g.querySelectorAll("[data-k]")) o[p.dataset.k] = p; return o; });
      this.x = parseFloat(el.dataset.x || 30); this.y = parseFloat(el.dataset.y || 20);
      this.dir = Math.random() < .5 ? -1 : 1; this.vire = 0; this.phase = Math.random(); this.t = Math.random() * 10;
      this.cerveau = new Cerveau({ battu: { duree: [1.5, 3.5], suite: { plane: .75, battu: .25 } }, plane: { duree: [2.5, 6], suite: { battu: 1 } } }, Math.random() < .5 ? "battu" : "plane");
      this.batt = 1; this.sale = true;
    }
    vivant() { return this.el.isConnected; }
    visible() { return this.el.getClientRects().length > 0; }
    cadence() { return this.batt > .3 ? 40 : 20; }
    fin() {}
    pas(dt, fige) {
      this.t += dt;
      if (fige) { this.batt = 0; this.phase = .3; return; }
      const etat = this.cerveau.pas(dt);
      if (!(this.ventT > 0)) {                                   // le vent de l'île (lu une fois par seconde)
        const deco = this.el.closest(".phb-decor"), cs = deco && getComputedStyle(deco);
        this.vd = cs ? parseFloat(cs.getPropertyValue("--vd")) || 1 : 1; this.vf = cs ? parseFloat(cs.getPropertyValue("--vf")) || .3 : .3; this.ventT = 1;
      }
      this.ventT -= dt;
      const vd = this.vd, vf = this.vf;
      this.batt = approche(this.batt, etat === "battu" ? 1 : 0, .35, dt);
      this.phase += dt * (1.9 + .5 * vf) * Math.max(.15, this.batt);       // ≈ 2 battements par seconde
      // face au vent, il avance moins vite ; dans le vent, plus vite
      const vit = 4.2 * (1 - .45 * vf * (this.dir === -vd ? 1 : -.6));
      if (!this.vire) this.x += this.dir * vit * dt;
      if ((this.x > 92 && this.dir > 0) || (this.x < 4 && this.dir < 0) || (!this.vire && Math.random() < dt * (this.dir === vd ? .07 : .012))) this.vire = .001;
      if (this.vire) { this.vire += dt / .9; if (this.vire >= 1) { this.vire = 0; this.dir = -this.dir; } }
      this.y = borne(this.y + Math.sin(this.t * .7) * dt * 1.2 - (this.batt - .4) * dt * .8, 25, 40);   // (le haut de la scène est rogné sur écran étroit)
    }
    dessiner() {
      const u = this.phase % 1, bas = u < .55, v = bas ? u / .55 : (u - .55) / .45, sv = Math.sin(Math.PI * v), b = this.batt;
      // battement : le bras descend de +64° à −26° main tendue (la main traîne un peu au-dessus), puis remonte, main
      // repliée au poignet (elle traîne en dessous) ; plané : bras un peu levé, main abaissée (ailes en « M »)
      const thB = bas ? lerp(64, -26, lisse(v)) : lerp(-26, 64, lisse(v)), deB = bas ? 14 * sv : -24 * sv, pliB = bas ? 0 : .85 * sv;
      const th = lerp(26 + 2.5 * Math.sin(this.t * 2.3), thB, b), de = lerp(-30 + 3 * Math.sin(this.t * 1.7), deB, b), pli = lerp(.12, pliB, b);
      const bob = b * (bas ? -1.2 * sv : .8 * sv);
      const loin = aile([41.5, 20.6], th + 4, de, pli, -1, 14, 23, 8.6), proche = aile([38, 22.6], th, de, pli, 1, 14.5, 24, 9.4);
      [loin, proche].forEach((A, k) => { const o = this.ailes[k]; o.forme.setAttribute("d", A.forme); if (o.plumes) o.plumes.setAttribute("d", A.forme); o.fuite.setAttribute("d", A.fuite); o.remiges.setAttribute("d", A.remiges); o.miroirs.setAttribute("d", A.miroirs); });
      this.tout.setAttribute("transform", `translate(0 ${r1(-bob)})`);
      // demi-tour : il s'aplatit (de profil vers de face) puis repart dans l'autre sens
      const sx = this.vire ? this.dir * Math.cos(Math.PI * this.vire) : this.dir;
      this.el.style.transform = `translate(${this.x.toFixed(2)}cqw, ${(this.y * .5).toFixed(2)}cqw) scaleX(${sx.toFixed(3)})`;
    }
  }

  // ---------------- le goéland qui se pose sur la plage ----------------
  class AuSol {
    constructor(el) {
      this.el = el; this.sol = el.querySelector(".gs-sol"); this.volEl = el.querySelector(".gs-vol");
      this.sSol = this.sol.querySelector("svg"); this.buste = this.sSol.querySelector(".go-buste"); this.tete = this.sSol.querySelector(".go-tete"); this.becBas = this.sSol.querySelector(".go-bec-bas");
      this.jEl = [...this.sSol.querySelectorAll(".go-jambe")].map(g => ({ j: g.querySelector('[data-k="j"]'), p: g.querySelector('[data-k="p"]') }));
      this.vol = new EnVol(this.volEl); this.vol.vivant = () => true;
      this.pattesVol = this.volEl.querySelector(".go-pattes");
      this.posX = parseFloat(el.dataset.x || 60); this.posY = parseFloat(el.dataset.y || 77);       // où il se pose (% de la scène)
      this.x = -12; this.y = 20; this.dir = 1; this.t = 0; this.phase = 0; this.sale = true;
      this.pieds = PIEDS.map(p => ({ p: p.slice(), plante: null, appui: true }));
      this.recul = 0;
      this.cerveau = new Cerveau({
        absent: { duree: [12, 30], suite: { arrive: 1 } },
        arrive: { duree: 3.2, suite: { pose: 1 } },
        pose: { duree: .7, suite: { repos: 1 } },
        repos: { duree: [1.5, 3.5], suite: { marche: .4, picore: .25, regarde: .2, crie: .1, part: .05 } },
        marche: { duree: [1, 2.4], suite: { repos: .5, picore: .3, part: .2 } },
        picore: { duree: [1.2, 2], suite: { repos: .7, marche: .3 } },
        regarde: { duree: [1.2, 2.2], suite: { repos: .6, marche: .4 } },
        crie: { duree: 1.6, suite: { repos: 1 } },
        part: { duree: 3, suite: { absent: 1 } },
      }, "absent");
      this.cerveau.fin = 2 + Math.random() * 6;
    }
    vivant() { return this.el.isConnected; }
    visible() { return this.el.getClientRects().length > 0; }
    cadence() { const e = this.cerveau.etat; return e === "absent" ? 4 : ["repos", "regarde"].includes(e) ? 20 : 40; }
    fin() {}
    pas(dt, fige) {
      this.t += dt;
      const C = this.cerveau;
      if (fige) { this.figer = true; return; }
      this.figer = false;
      // il s'envole quand Philibert approche (moins de 4,5 largeurs de goéland)
      if (["repos", "marche", "picore", "regarde", "crie"].includes(C.etat)) {
        const p = Mo.repere("philibert"), r = this.el.getBoundingClientRect();
        if (p && r.width && Math.hypot(r.left + r.width / 2 - p.x, r.top + r.height / 2 - p.y) < r.width * 4.5) { C.aller("part"); this.dir = (r.left + r.width / 2) > p.x ? 1 : -1; }
      }
      const etat = C.pas(dt), u = C.avance, nouveau = etat !== this.prec, x0 = this.x;
      this.prec = etat;
      if (nouveau && etat === "arrive") { this.dir = Math.random() < .5 ? -1 : 1; this.depart = [this.posX - this.dir * 40, 28]; }
      if (nouveau && etat === "marche") this.dir = Math.random() < .5 ? -1 : 1;
      if (nouveau && etat === "part") this.envol = [this.x, this.y];
      if (etat === "absent") { this.x = -30; this.auSol = false; return; }
      if (etat === "arrive") {                                  // il descend en planant, freine à la fin
        const k = lisse(u);
        this.x = lerp(this.depart[0], this.posX, k); this.y = lerp(this.depart[1], this.posY, k * k);
        this.vol.cerveau.aller(u > .7 ? "battu" : "plane"); this.vol.pas(dt, false);
      } else if (etat === "part") {                             // il court trois pas puis s'envole en battant fort
        const k = Math.max(0, (u - .15) / .85);
        this.x = this.envol[0] + this.dir * (u * 6 + k * k * 40); this.y = this.envol[1] - 4 * lisse(k) - k * k * 30;
        this.vol.cerveau.aller("battu"); this.vol.pas(dt * 1.4, false);
      } else if (etat === "marche") {
        this.x = borne(this.x + this.dir * 1.6 * dt, this.posX - 8, this.posX + 8);
      }
      this.auSol = ["pose", "repos", "marche", "picore", "regarde", "crie"].includes(etat) || (etat === "part" && u < .15);
      if (etat === "pose") { this.x = this.posX; this.y = this.posY; }
      if (this.auSol && etat !== "part") this.y = this.posY;
      this.marcheEtat = etat === "marche" || (etat === "part" && u < .15);     // (au départ, il court)
      // pieds posés : le corps avance de dx (cqw) ; en unités du dessin (56 pour 6,2 cqw), le pied posé recule d'autant
      const dxl = Math.abs(this.x - x0) * ECH;
      this.recul = this.marcheEtat ? dxl : 0;
      if (this.marcheEtat) this.phase += dxl / 7;               // une foulée = 7 unités
    }
    dessiner() {
      const C = this.cerveau, etat = C.etat, u = C.avance;
      this.el.style.transform = `translate(${this.x.toFixed(2)}cqw, ${(this.y * .5).toFixed(2)}cqw) scaleX(${this.dir})`;
      this.sol.style.opacity = this.auSol ? 1 : 0;
      this.volEl.style.opacity = this.auSol || etat === "absent" ? 0 : 1;
      if (!this.auSol) {                                        // en vol : pattes sorties à l'arrivée et au départ
        this.pattesVol.setAttribute("opacity", etat === "arrive" ? (u > .55 ? 1 : 0) : etat === "part" ? (u < .35 ? 1 : 0) : 0);
        this.vol.dessiner(); this.volEl.style.transform = "";
        this.vol.el.style.transform = "";                       // (sa position est celle du conteneur)
        return;
      }
      // pieds : posés quand il marche (ils reculent dans le dessin autant que le corps avance), puis levés et
      // reposés devant ; hochement de tête
      const M = this.marcheEtat && !this.figer, ph = this.phase % 1;
      this.pieds.forEach((pi, k) => {
        const uu = (ph + k * .5) % 1;
        if (M && uu < .55) { if (!pi.appui) pi.appui = true; pi.p = [pi.p[0] - this.recul, SOL]; }
        else if (M) { if (pi.appui) { pi.leve = pi.p.slice(); pi.appui = false; } const v = (uu - .55) / .45, cible = [PIEDS[k][0] + 3.5, SOL]; const q = lerp2(pi.leve || PIEDS[k], cible, lisse(v)); pi.p = [q[0], q[1] - 1.8 * Math.sin(Math.PI * v)]; }
        else { pi.appui = false; pi.p = lerp2(pi.p, PIEDS[k], .3); }
        const J = jambe(HANCHES[k], pi.p); this.jEl[k].j.setAttribute("d", J.j); this.jEl[k].p.setAttribute("d", J.p);
      });
      // la tête : fixe pendant le pas puis rattrape le corps (hochement des oiseaux) ; picore ; crie ; regarde
      let tx = 0, ty = 0, tr = 0, bec = 0, pench = 0;
      if (this.marcheEtat) { const s = (this.phase * 2) % 1; tx = s < .7 ? 1.6 - 3.2 * (s / .7) : -1.6 + 3.2 * lisse((s - .7) / .3); }
      if (etat === "picore") { const k = cles([[0, 0], [.2, 1], [.35, 0], [.55, 1], [.7, 0], [1, 0]], u); tr = 72 * k; pench = 9 * k; }
      if (etat === "crie") { const k = cles([[0, 0], [.25, 1], [.7, 1], [1, 0]], u); tr = -55 * k + 25 * Math.max(0, Math.sin(Math.PI * (u - .7) / .3)) * (u > .7 ? 1 : 0); bec = 22 * k; }
      if (etat === "regarde") tr = -10 * Math.sin(this.t * 2.4);
      if (etat === "pose") ty = -1 * Math.sin(Math.PI * u);
      this.tete.setAttribute("transform", `translate(${r1(tx)} ${r1(ty)}) rotate(${r1(tr)} 34 24)`);
      this.becBas.setAttribute("transform", `rotate(${r1(bec)} 45.4 15.2)`);
      this.buste.setAttribute("transform", `translate(0 ${r1(this.marcheEtat ? -.6 * Math.abs(Math.sin(this.phase * Math.PI * 2)) : 0)}) rotate(${r1(pench)} 26 32)`);
    }
  }

  function animer(racine) {
    for (const el of racine.querySelectorAll("[data-oiseau]:not([data-vu])")) {
      el.setAttribute("data-vu", "");
      const o = el.dataset.oiseau === "sol" ? new AuSol(el) : new EnVol(el);
      Mo.ajouter(o);
      Mo.sur(o, () => { o.pas(0, Mo.fige()); o.dessiner(); });
    }
  }

  window.PhilibertOiseaux = { svgVol, svgSol, animer, EnVol, AuSol };
})();
