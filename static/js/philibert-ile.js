"use strict";
/* L'île de Philibert (fenêtre ouverte par un clic sur l'iguane du haut, la tuile du sommaire ou ⚙ Réglages).
   Une île au milieu de la mer, en couches : ciel à l'heure réelle (aube, jour, coucher, nuit étoilée), soleil et
   ses rayons, lune, nuages, mouettes, mer et reflets, vagues, écume autour de l'île, palmier dont les palmes
   ondulent (il y dort), rocher chaud, flaque, lanterne, lampe chauffante, déco, crabes, papillons, lucioles,
   pluie et arc-en-ciel ; et les SAISONS de l'île (printemps, été, saison des pluies,
   saison fraîche) qui changent les couleurs et le décor.
   En dessous : ses jauges, ce qu'il dit, ce qui ne va pas, et les soins. Panneaux : nourrir, bain, jouer,
   boutique, garde-robe, carnet (album compris), réglages ; carte postale de la tortue vétérinaire.
   Tout est calculé par le serveur (philibert.py) : la page n'envoie que des intentions.
   Seules les couches animées bougent, par transform/opacity (aucune boucle JavaScript) ; coupées en mode jeu,
   en pause onglet caché, et figées avec « réduire les animations ». */
(() => {
  const D = window.PhilibertDessin, I = window.PhilibertIcones, N = window.PhilibertNature;
  if (!D || !I || !N || !["localhost", "127.0.0.1", "::1", "[::1]"].includes(location.hostname)) return;      // (sur le PC seulement)
  const ico = I.ico;
  const dlg = document.createElement("dialog");
  dlg.className = "phb-dlg";
  dlg.setAttribute("aria-labelledby", "phb-titre");
  document.body.appendChild(dlg);
  let e = null, cat = null, cleScene = "", feuille = null, message = "", messageT = 0, reaction = "", reactionT = 0, pollT = 0, flanerT = 0, flaneX = 50;
  let carnetOnglet = "historique", boutiqueOnglet = "nourriture", carnetDonnees = null, dernierAliment = "";
  const reduit = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  // mode jeu de NEXUS : l'île se fige, sauf si le réglage « garder l'île animée pendant le mode jeu » est coché
  const gm = () => document.body.classList.contains("gamemode") && !document.documentElement.classList.contains("phb-anim-jeu");

  const JAUGES = [
    ["faim", "Faim", "nourrir", "#3a9e4a"], ["bonheur", "Bonheur", "coeur", "#e0507a"], ["energie", "Énergie", "eclair", "#d69a0b"],
    ["proprete", "Propreté", "bulles", "#2a86cc"], ["sante", "Santé", "soin", "#d4483b"], ["chaleur", "Chaleur", "thermo", "#e8731a"],
  ];
  const ICO_BESOIN = { malade: "soin", froid: "thermo", faim: "nourrir", fatigue: "lune", proprete: "bulles", ennui: "coeur", mue: "etoile",
    soleil: "soleil", ventre: "nourrir", lumiere: "ampoule" };
  const ICO_METEO = { soleil: "soleil", nuages: "nuage", pluie: "pluie", arc: "arc", orage: "eclair", brume: "nuage", vent: "vent" };
  // noms des météos (puce du ciel et prévision) : le jour, et la nuit quand ils changent
  const NOM_METEO = { soleil: "soleil", nuages: "nuageux", pluie: "pluie", orage: "orage", brume: "brume", vent: "grand vent", arc: "arc-en-ciel" };
  const NOM_METEO_NUIT = { soleil: "étoilée", nuages: "nuageuse", arc: "arc-en-ciel de lune" };
  // la météo du serveur → le ciel à dessiner (js/philibert-meteo.js : e.ciel.temps, meteo, teinte, decor)
  const ciel = nv => (window.PhilibertMeteo ? window.PhilibertMeteo.ciel(nv) : nv);
  const ICO_SAISON = { printemps: "fleur", ete: "soleil", automne: "goutte", hiver: "vent" };
  const fmtH = s => { const h = Math.floor(s / 3600), m = Math.round(s % 3600 / 60); return h ? `${h} h ${String(m).padStart(2, "0")}` : `${m} min`; };
  const age = j => j < 1 ? `${Math.max(0, Math.round(j * 24))} h` : `${j.toFixed(j < 10 ? 1 : 0).replace(".", ",")} jour${j >= 2 ? "s" : ""}`;
  const poids = g => g >= 1000 ? `${(g / 1000).toFixed(2).replace(".", ",")} kg` : `${g} g`;
  const date = t => new Date(t * 1000).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
  const nuitHeure = () => e.ciel.heure >= 21 || e.ciel.heure < 7;
  const absent = () => ["veto", "pension"].includes(e.niveau);

  // ---- couleurs de l'interface : réglage « clair », « sombre » ou « automatique » ----
  // Automatique : sombre si le panel l'est (couleur de fond du profil choisi, mesurée) ou s'il fait nuit sur l'île.
  function panelSombre() {
    for (const el of [document.body, document.documentElement]) {
      const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g);
      if (!m || (m.length > 3 && +m[3] === 0)) continue;              // fond transparent : on regarde le parent
      const [r, g, b] = m.slice(0, 3).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); });
      return .2126 * r + .7152 * g + .0722 * b < .25;
    }
    return matchMedia("(prefers-color-scheme: dark)").matches;
  }
  function interfaceSombre() {
    const t = (e && e.reglages && e.reglages.theme) || "auto";
    return t === "sombre" || (t !== "clair" && ((e && e.ciel.phase === "nuit") || panelSombre()));
  }

  // ---- sons (synthèse très courte, seulement après un geste, si les sons sont activés) ----
  let ctxAudio = null;
  const volume = k => { const v = e && e.reglages ? e.reglages[k] : null; return (v == null ? 60 : v) / 60; };   // 60 = volume d'origine
  function son(type) {
    if (!e || !e.reglages.sons || volume("volume_jeux") <= 0) return;
    try {
      ctxAudio = ctxAudio || new (window.AudioContext || window.webkitAudioContext)();
      const t = ctxAudio.currentTime, o = ctxAudio.createOscillator(), g = ctxAudio.createGain();
      const n = { croc: [520, 380, "square", .05], plouf: [420, 140, "sine", .25], ding: [880, 1320, "sine", .18], pop: [600, 700, "triangle", .06],
        non: [300, 220, "sawtooth", .12], joie: [660, 990, "sine", .2], saut: [380, 620, "triangle", .1] }[type] || [600, 600, "sine", .05];
      o.type = n[2];
      o.frequency.setValueAtTime(n[0], t);
      o.frequency.exponentialRampToValueAtTime(n[1], t + n[3]);
      g.gain.setValueAtTime(.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(.0002, .08 * volume("volume_jeux")), t + .01);
      g.gain.exponentialRampToValueAtTime(.0001, t + n[3] + .05);
      o.connect(g).connect(ctxAudio.destination);
      o.start(t); o.stop(t + n[3] + .08);
    } catch (x) { /* pas de son : tant pis */ }
  }
  window.PhilibertSon = son;

  // ---- bruits de l'île selon la météo ----
  // Vagues toujours (houle lente), pluie et orage (vrais enregistrements libres de droit, CC0, dans static/sons : voir
  // docs/PHILIBERT.md), vent (ciel couvert, saison fraîche),
  // goélands le jour au soleil, grillons et petites grenouilles (« co-kî ») la nuit. Très discret ; seulement fenêtre de
  // l'île ouverte, onglet visible, hors mode jeu, avec les petits sons ET les bruits de l'île activés.
  const Ambiance = (() => {
    let maitre = null, noeuds = [], minut = [], cle = "", bruitBuf = null;
    const C = () => (ctxAudio = ctxAudio || new (window.AudioContext || window.webkitAudioContext)());
    const SONS = {};                                                    // enregistrements décodés (une fois)
    const FICHIERS = { pluie: "pluie.mp3", orage: "orage.ogg" };
    const charge = nom => (SONS[nom] = SONS[nom] || fetch(`/static/sons/${FICHIERS[nom]}`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(b => C().decodeAudioData(b)).then(buf => (nom === "pluie" ? boucle(buf, 2.5) : buf)).catch(() => { delete SONS[nom]; return null; }));
    // boucle sans couture : la fin de l'enregistrement se fond dans son début (fondu à puissance constante de x secondes)
    function boucle(buf, x) {
      const sr = buf.sampleRate, X = Math.floor(x * sr), L = buf.length - X;
      const out = C().createBuffer(buf.numberOfChannels, L, sr);
      for (let c = 0; c < buf.numberOfChannels; c++) {
        const a = buf.getChannelData(c), o = out.getChannelData(c);
        o.set(a.subarray(0, L));
        for (let i = 0; i < X; i++) { const k = i / X; o[i] = a[i] * Math.sqrt(k) + a[L + i] * Math.sqrt(1 - k); }
      }
      return out;
    }
    const niveau = () => .9 * volume("volume_ambiance");
    const voulu = () => !!(e && e.reglages.sons && e.reglages.ambiance !== false && volume("volume_ambiance") > 0 && dlg.open && !document.hidden
      && !gm() && !absent() && !reduit());
    function bruit() {
      if (bruitBuf) return bruitBuf;
      const c = C(), n = c.sampleRate * 2, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
      let rose = 0;
      for (let i = 0; i < n; i++) { rose = rose * .97 + (Math.random() * 2 - 1) * .03; d[i] = (Math.random() * 2 - 1) * .5 + rose * 6; }
      return (bruitBuf = b);
    }
    function source() { const s = C().createBufferSource(); s.buffer = bruit(); s.loop = true; s.start(0, Math.random() * 2); noeuds.push(s); return s; }
    function filtre(type, f, q = .7) { const x = C().createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; noeuds.push(x); return x; }
    function gain(v) { const g = C().createGain(); g.gain.value = v; noeuds.push(g); return g; }
    function lfo(freq, ampl, cible) { const o = C().createOscillator(), g = gain(ampl); o.frequency.value = freq; o.connect(g).connect(cible); o.start(); noeuds.push(o); }
    function chaine(...n) { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[n.length - 1]; }
    function plus_tard(fn, min, max) { const t = setTimeout(() => { if (maitre) { fn(); plus_tard(fn, min, max); } }, (min + Math.random() * (max - min)) * 1000); minut.push(t); }
    // un son bref : une note qui glisse de f0 à f1 avec une enveloppe douce
    function note(type, f0, f1, duree, vol, depart = 0, vibrato = 0) {
      const c = C(), t = c.currentTime + depart, o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + duree);
      if (vibrato) { const v = c.createOscillator(), vg = c.createGain(); v.frequency.value = vibrato; vg.gain.value = f0 * .04; v.connect(vg).connect(o.frequency); v.start(t); v.stop(t + duree + .05); }
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(.04, duree / 3)); g.gain.exponentialRampToValueAtTime(.0001, t + duree);
      o.connect(g).connect(maitre); o.start(t); o.stop(t + duree + .05);
    }
    function demarrer() {
      const c = C();
      if (c.state === "suspended") c.resume().catch(() => {});
      const ph = e.ciel.phase, met = e.ciel.meteo, sa = e.ciel.saison, nuit = ph === "nuit", orage = e.ciel.temps === "orage";
      maitre = c.createGain(); maitre.gain.value = .0001; maitre.connect(c.destination);
      maitre.gain.exponentialRampToValueAtTime(niveau(), c.currentTime + 2);
      const m0 = maitre;
      // houle : bruit grave dont le volume monte et descend lentement (une vague toutes les ~10 s), et l'écume plus aiguë
      const houle = gain(.025); chaine(source(), filtre("lowpass", 420), houle, maitre); lfo(.1, .018, houle.gain);
      const ecume = gain(.008); chaine(source(), filtre("bandpass", 1500, .5), ecume, maitre); lfo(.1, .007, ecume.gain);
      if (met === "pluie") {
        // pluie : une vraie averse enregistrée en plein air au bord de l'océan, en boucle sans couture, qui monte doucement
        charge("pluie").then(buf => {
          if (!buf || maitre !== m0) return;
          const s = c.createBufferSource(), g = gain(.0001);
          s.buffer = buf; s.loop = true; s.start(0, Math.random() * buf.duration); noeuds.push(s);
          s.connect(g).connect(maitre);
          g.gain.exponentialRampToValueAtTime(nuit ? 1.4 : 1.6, c.currentTime + 3);   // enregistrement doux : on le remonte
        });
        // orage (et parfois sous les averses de la saison des pluies) : un vrai coup de tonnerre enregistré, qui roule
        // et s'éteint ; hauteur et force un peu différentes à chaque fois
        if (orage || sa === "automne") plus_tard(() => {
          charge("orage").then(buf => {
            if (!buf || maitre !== m0) return;
            const t = c.currentTime, s = c.createBufferSource(), g = c.createGain(), dur = Math.min(22, buf.duration - 20);
            s.buffer = buf; s.playbackRate.value = .86 + Math.random() * .2;
            const v = (.18 + Math.random() * .16) * (orage ? 1.25 : 1);
            g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .08);
            g.gain.setValueAtTime(v, t + dur * .55); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
            s.connect(g).connect(maitre); s.start(t, 20.2, dur); s.stop(t + dur + .1); noeuds.push(s, g);
          });
        }, orage ? 16 : 26, orage ? 38 : 60);
      }
      if (met === "nuages" || met === "pluie" || sa === "hiver" || e.ciel.temps === "vent") {    // vent : souffle filtré qui va et vient
        const f = filtre("bandpass", 480, 1.1), g = gain(met === "pluie" ? .012 : e.ciel.temps === "vent" ? .03 : .018);
        chaine(source(), f, g, maitre); lfo(.05, 260, f.frequency); lfo(.08, .008, g.gain);
      }
      if (!nuit && (met === "soleil" || met === "arc")) plus_tard(() => {  // goéland au loin : « kéé-ow » deux ou trois fois
        const n = 2 + Math.floor(Math.random() * 2);
        for (let i = 0; i < n; i++) note("triangle", 1500 + Math.random() * 200, 820, .32, .012, i * .42, 9);
      }, 7, 16);
      if (nuit && met !== "pluie" && sa !== "hiver") {
        plus_tard(() => { for (let i = 0; i < 3; i++) note("sine", 4300, 4250, .05, .0035, i * .09); }, .7, 1.4);   // grillons
        plus_tard(() => { note("sine", 1150, 1180, .09, .009); note("sine", 1750, 2050, .16, .009, .12); }, 3, 8);    // grenouille « co-kî »
      }
    }
    function arreter() {
      minut.forEach(clearTimeout); minut = [];
      if (!maitre) return;
      const m = maitre, n = noeuds, c = C();
      maitre = null; noeuds = [];
      try { m.gain.cancelScheduledValues(c.currentTime); m.gain.setValueAtTime(Math.max(.0001, m.gain.value), c.currentTime); m.gain.exponentialRampToValueAtTime(.0001, c.currentTime + .2); } catch (x) { /* déjà fermé */ }
      setTimeout(() => { n.forEach(x => { try { x.stop && x.stop(); } catch (y) { /* déjà arrêté */ } try { x.disconnect(); } catch (y) { /* rien */ } }); try { m.disconnect(); } catch (y) { /* rien */ } }, 350);
    }
    function maj() {
      let k = "";
      try { k = voulu() ? [e.ciel.phase, e.ciel.meteo, e.ciel.saison].join("|") : ""; } catch (x) { k = ""; }
      if (k === cle) return;
      cle = k;
      arreter();
      if (k) try { demarrer(); } catch (x) { arreter(); }                 // pas de son possible : tant pis
    }
    // volume changé dans les réglages : appliqué tout de suite, sans tout relancer
    function volumeChange() {
      if (!maitre) { maj(); return; }
      if (!voulu()) { maj(); return; }
      try { maitre.gain.cancelScheduledValues(C().currentTime); maitre.gain.setTargetAtTime(niveau(), C().currentTime, .08); } catch (x) { /* rien */ }
    }
    document.addEventListener("visibilitychange", maj);
    dlg.addEventListener("pointerdown", () => { if (ctxAudio && ctxAudio.state === "suspended") ctxAudio.resume().catch(() => {}); });
    return { maj, volumeChange, actif: () => !!maitre };
  })();

  // ---- aliments et objets, dessinés d'après nature (volume par dégradés, une lumière en haut à gauche) ----
  let nIco = 0;
  function icone(id) {
    const u = "phbi" + (++nIco);
    const G = (k, stops, x2 = 0, y2 = 1, x1 = 0, y1 = 0) => `<linearGradient id="${u}${k}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ""}/>`).join("")}</linearGradient>`;
    const R = (k, stops, cx = .36, cy = .3, r = .78) => `<radialGradient id="${u}${k}" cx="${cx}" cy="${cy}" r="${r}">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ""}/>`).join("")}</radialGradient>`;
    const f = k => `url(#${u}${k})`;
    const ombre = (rx = 10, cy = 29.2) => `<ellipse cx="16" cy="${cy}" rx="${rx}" ry="1.5" fill="#3b2a12" opacity=".16"/>`;
    const S = (defs, corps) => `<svg viewBox="0 0 32 32" aria-hidden="true"><defs>${defs}</defs>${corps}</svg>`;
    // bord denté d'une feuille : contour échantillonné, une dent sur deux poussée vers l'extérieur
    const dente = (pts, amp) => pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
      const k = i % 2 ? amp : 0;
      return `${(p[0] + dy / L * k).toFixed(1)} ${(p[1] - dx / L * k).toFixed(1)}`;
    }).join(" L");
    const contour = (n, fx, fy) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n * Math.PI * 2; return [fx(t), fy(t)]; });
    const feuilleCoeur = (cx, cy, w, h, rot) => contour(36, t => cx + Math.sin(t) * w * (1 - .25 * Math.cos(t)), t => cy - Math.cos(t) * h * .55 - (Math.abs(Math.sin(t)) * h * .12) + h * .1)
      .map(([x, y]) => { const a = rot * Math.PI / 180, dx = x - cx, dy = y - cy; return [cx + dx * Math.cos(a) - dy * Math.sin(a), cy + dx * Math.sin(a) + dy * Math.cos(a)]; });
    const fruitRond = (k, c1, c2, c3) => R(k, [[0, c1], [.55, c2], [1, c3]]);
    const M = {
      trefle: () => S(G("f", [[0, "#7fc95a"], [1, "#3f8a2e"]]),
        `${ombre(6)}<path d="M16 16 C16.4 21 17 25 17.6 29" stroke="#4f8a32" stroke-width="1.4" fill="none" stroke-linecap="round"/>
        ${[0, 120, 240].map(a => `<g transform="rotate(${a} 16 15)"><path d="M16 15 C12.4 13.4 10 8 12.6 5.2 C14.2 3.8 15.8 4.8 16 6.4 C16.2 4.8 17.8 3.8 19.4 5.2 C22 8 19.6 13.4 16 15 Z" fill="${f("f")}" stroke="#336f26" stroke-width=".6"/>
          <path d="M13.4 9.4 L16 11.6 L18.6 9.4" stroke="#e4f2cf" stroke-width="1" fill="none" opacity=".85"/><path d="M16 14.6 V6.8" stroke="#336f26" stroke-width=".45" opacity=".6"/></g>`).join("")}`),
      feuilles_pissenlit: () => S(G("f", [[0, "#8fcf62"], [1, "#3f8630"]], 1, 1),
        `${ombre(9)}<path d="M5 29 C8 24.4 9.2 22 8.2 19 L12.2 20 C11.2 17 11.2 15 12.2 12.8 L16.2 14 C15.4 11.2 16 9.2 17.4 7.6 L20.4 9 C20.6 6.8 22.6 4.8 26.6 3 C24.6 7 24.4 9.2 23.4 11.2 L20.4 11.2 C21.2 13.4 20.4 15.4 19.2 17.2 L15.4 16.2 C16.2 18.4 15.4 21 13.4 23.2 L10.4 22.2 C10.2 25 8.6 27.2 5 29 Z" fill="${f("f")}" stroke="#2f6d26" stroke-width=".6" stroke-linejoin="round"/>
        <path d="M5 29 C11 21 17 13 25.4 4.2" stroke="#e8f4c8" stroke-width="1" fill="none" opacity=".8"/><path d="M4.6 29.4 l-1.6 1.6" stroke="#b8d48a" stroke-width="1.6" stroke-linecap="round"/>`),
      feuilles_murier: () => S(G("f", [[0, "#6fbd52"], [1, "#2f7a33"]], 1, 1),
        `${ombre(9)}<path d="M${dente(feuilleCoeur(16, 15, 11, 24, 0), .9)} Z" fill="${f("f")}" stroke="#2a6a2c" stroke-width=".5" stroke-linejoin="round"/>
        <path d="M16 26 V6 M16 22 L9 16 M16 22 L23 16 M16 17 L10.4 11.4 M16 17 L21.6 11.4 M16 12 L12.6 8.6 M16 12 L19.4 8.6" stroke="#d4ebb8" stroke-width=".8" fill="none" opacity=".75" stroke-linecap="round"/>
        <path d="M16 26 v3.4" stroke="#5a8a3a" stroke-width="1.4" stroke-linecap="round"/>`),
      chou_vert: () => S(G("f", [[0, "#9cc88c"], [.6, "#6a9e6a"], [1, "#4a7c58"]], 1, 1),
        `${ombre(10)}<path d="M16 29 C8 27 3.6 21 4.4 13.6 C5 7.6 9.6 3.4 15.4 3.2 C21.8 3 27.2 7.4 27.6 13.6 C28 21 23.6 27 16 29 Z" fill="${f("f")}" stroke="#3f6e4a" stroke-width=".6"/>
        <path d="M5.6 11 q1.6 -1 2.4 .6 q1.4 -1.2 2.4 .4 M22 6.4 q1.4 -.6 2 .8 q1.4 -.4 1.6 1.2" stroke="#3f6e4a" stroke-width=".5" fill="none"/>
        <path d="M16 29 C15.4 20 15.6 11 16.4 4.4" stroke="#e8f2dc" stroke-width="1.8" fill="none" stroke-linecap="round"/>
        <path d="M15.6 22 C12 20 9 17.6 7 14 M15.6 16.4 C12.6 14.6 10.4 12 9.2 9 M16.2 22 C19.6 20 22.6 17.6 24.8 14 M16.2 16.4 C19 14.6 21.2 12 22.4 9" stroke="#dcebd0" stroke-width=".9" fill="none" opacity=".8"/>`),
      courge: () => S(fruitRond("f", "#f6d49a", "#e3a85a", "#b9782e"),
        `${ombre(9)}<path d="M16 5.6 C19.4 5.6 20.4 9 20.2 12 C20 14.6 25.6 16.6 25.6 22.4 C25.6 27 21 29.2 16 29.2 C11 29.2 6.4 27 6.4 22.4 C6.4 16.6 12 14.6 11.8 12 C11.6 9 12.6 5.6 16 5.6 Z" fill="${f("f")}" stroke="#a8692a" stroke-width=".5"/>
        <path d="M16 6 V29 M12.6 13 C10 17 9.6 24 11 28.4 M19.4 13 C22 17 22.4 24 21 28.4" stroke="#c48a42" stroke-width=".55" fill="none" opacity=".6"/>
        <path d="M15.4 6 C15.2 4.4 15.8 3 17.4 2.4" stroke="#6b5a2a" stroke-width="1.8" fill="none" stroke-linecap="round"/>
        <ellipse cx="12.4" cy="20" rx="2" ry="4" fill="#fff" opacity=".28" transform="rotate(12 12.4 20)"/>`),
      haricots: () => S(G("f", [[0, "#9bd16e"], [1, "#4f9a3a"]], 0, 1),
        `${ombre(10)}${[[0, 0], [2.8, 2.6], [-2.6, 3]].map(([dx, dy], i) => `<g transform="translate(${dx} ${dy}) rotate(${-6 + i * 7} 16 16)">
          <path d="M6.4 24 C9 14 15.6 7.2 25.4 5 C26.6 4.8 27 5.8 26 6.4 C17.6 10 11.6 16 8.4 24.6 C8 25.8 6.2 25.4 6.4 24 Z" fill="${f("f")}" stroke="#3f7f2e" stroke-width=".5"/>
          <path d="M8.6 21.6 q1 -1.6 2.4 -1.2 M11 17.4 q1.2 -1.6 2.6 -1 M14 13.6 q1.4 -1.4 2.8 -.8 M17.4 10.6 q1.4 -1.2 2.8 -.4" stroke="#d6f0b4" stroke-width=".6" fill="none" opacity=".7"/>
          <path d="M26 5.6 l2 -1.2" stroke="#7aa84a" stroke-width="1" stroke-linecap="round"/></g>`).join("")}`),
      hibiscus: () => S(R("p", [[0, "#7d0f2a"], [.28, "#c8243f"], [.8, "#ee4a5c"], [1, "#ff8f8f"]], .5, .5, .55),
        `${ombre(10)}${[0, 72, 144, 216, 288].map(a => `<path d="M16 16 C9.6 13.6 8 4.8 12.8 2.8 C15.2 1.8 16.8 1.8 19.2 2.8 C24 4.8 22.4 13.6 16 16 Z" transform="rotate(${a} 16 16)" fill="${f("p")}" stroke="#a3162f" stroke-width=".5"/>
          <path d="M16 15.2 C15.2 10.4 15.2 6.4 16 4" transform="rotate(${a} 16 16)" stroke="#8d1028" stroke-width=".45" fill="none" opacity=".5"/>`).join("")}
        <path d="M16 16 L24 7.2" stroke="#f3c94a" stroke-width="1.2" stroke-linecap="round"/>${[[24, 7.2], [22.8, 6.4], [24.8, 8.4], [23.6, 8.8]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".8" fill="#ffd54a"/>`).join("")}<circle cx="25.1" cy="6.7" r="1" fill="#e8483f"/>`),
      fleur_pissenlit: () => S(R("c", [[0, "#ffe35a"], [.6, "#f7c21a"], [1, "#e09a00"]], .5, .5, .55),
        `${ombre(7)}<path d="M16 22 C16.4 25 16.6 27 17 29.4" stroke="#5f9a3a" stroke-width="1.6" fill="none" stroke-linecap="round"/>
        <path d="M11.6 19.6 L16 22.4 L20.4 19.6 L18.6 22.6 L16 23.6 L13.4 22.6 Z" fill="#4f8a32"/>
        ${Array.from({ length: 30 }, (_, i) => { const a = i / 30 * Math.PI * 2, l = 9 + (i % 3) * .8; return `<path d="M${(16 + Math.cos(a) * 2).toFixed(1)} ${(14 + Math.sin(a) * 2).toFixed(1)} L${(16 + Math.cos(a) * l).toFixed(1)} ${(14 + Math.sin(a) * l).toFixed(1)}" stroke="${i % 2 ? "#ffd21f" : "#ffe75c"}" stroke-width="1.5" stroke-linecap="round"/>`; }).join("")}
        <circle cx="16" cy="14" r="4.2" fill="${f("c")}"/>${Array.from({ length: 14 }, (_, i) => { const a = i / 14 * Math.PI * 2; return `<path d="M${(16 + Math.cos(a) * 1.2).toFixed(1)} ${(14 + Math.sin(a) * 1.2).toFixed(1)} L${(16 + Math.cos(a) * 4).toFixed(1)} ${(14 + Math.sin(a) * 4).toFixed(1)}" stroke="#e8a800" stroke-width=".7"/>`; }).join("")}`),
      mangue: () => S(R("f", [[0, "#ffe28a"], [.35, "#ffb23e"], [.7, "#f07a2a"], [1, "#c0392b"]], .62, .62, .8) + G("v", [[0, "#7fae3a", .95], [.45, "#9cc04a", .5], [1, "#9cc04a", 0]], 1, 1),
        `${ombre(10)}<path d="M8.4 9.6 C12.6 4.4 22.6 4.6 26 11 C28.6 16 26.6 24.6 19.6 27.6 C13.4 30.2 6.4 27 5.2 20.6 C4.6 16.4 6 12.4 8.4 9.6 Z" fill="${f("f")}" stroke="#a8462a" stroke-width=".5"/>
        <path d="M8.4 9.6 C12.6 4.4 22.6 4.6 26 11 C22 9 15 9.4 10.4 13.6 C8.4 15.4 7 13 8.4 9.6 Z" fill="${f("v")}"/>
        <path d="M17.4 5.6 C17.6 4 18.6 3 20 2.6" stroke="#5a4020" stroke-width="1.5" fill="none" stroke-linecap="round"/>
        <ellipse cx="12" cy="13" rx="3" ry="1.6" fill="#fff" opacity=".4" transform="rotate(-30 12 13)"/>${[[20, 18], [16, 22], [22, 23], [13, 18]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".35" fill="#ffe9a8" opacity=".8"/>`).join("")}`),
      papaye: () => S(G("p", [[0, "#ffb07a"], [.6, "#ff7f45"], [1, "#e85a2a"]], 1, 1) + G("s", [[0, "#cfe07a"], [1, "#7fa83a"]], 1, 1),
        `${ombre(11)}<path d="M4 18 C4 10 10 4.4 17.6 4.4 C24.6 4.4 28.6 9.6 28.6 15.6 C28.6 23 22.6 28.4 15.4 28.4 C8.6 28.4 4 24.4 4 18 Z" fill="${f("s")}" stroke="#6a8a2e" stroke-width=".5"/>
        <path d="M5.8 18 C5.8 11 11 6.2 17.6 6.2 C23.6 6.2 26.8 10.4 26.8 15.6 C26.8 22 21.6 26.6 15.4 26.6 C9.6 26.6 5.8 23.4 5.8 18 Z" fill="${f("p")}"/>
        <path d="M10.4 17.6 C10.4 13 13.6 10.4 17.4 10.4 C20.8 10.4 22.6 12.8 22.6 15.6 C22.6 19.4 19.6 22 16 22 C12.6 22 10.4 20.4 10.4 17.6 Z" fill="#e8642e"/>
        ${[[13, 15], [15.4, 13], [18.2, 12.8], [20.6, 14.6], [21, 17.4], [19.2, 19.8], [16.4, 20.8], [13.4, 19.6], [12.4, 17.2], [15.4, 16.2], [18, 15.6], [17.4, 18.4], [14.8, 18.6]].map(([x, y]) =>
          `<circle cx="${x}" cy="${y}" r="1.05" fill="#1d1a18"/><circle cx="${x - .3}" cy="${y - .35}" r=".3" fill="#fff" opacity=".5"/>`).join("")}`),
      figue: () => S(R("f", [[0, "#b77ab0"], [.5, "#7e3c78"], [1, "#4a1f4a"]]),
        `${ombre(8)}<path d="M16 5 C17.4 5 18 7 19.6 9.4 C22.4 13 25.2 15.6 25.2 20.2 C25.2 25.6 21 28.8 16 28.8 C11 28.8 6.8 25.6 6.8 20.2 C6.8 15.6 9.6 13 12.4 9.4 C14 7 14.6 5 16 5 Z" fill="${f("f")}" stroke="#3e1a3e" stroke-width=".5"/>
        <path d="M16 6 C14.6 12 14 20 15.2 28.6 M12.6 10 C10.6 15 10 22 11.6 28 M19.4 10 C21.4 15 22 22 20.4 28" stroke="#c9a0c4" stroke-width=".5" fill="none" opacity=".45"/>
        <path d="M15.4 5.4 C15.2 3.6 16 2.4 17.6 2" stroke="#6a7a3a" stroke-width="1.5" fill="none" stroke-linecap="round"/>
        <ellipse cx="12" cy="17" rx="1.8" ry="4" fill="#fff" opacity=".22" transform="rotate(14 12 17)"/>`),
      banane: () => S(G("f", [[0, "#fff09a"], [.5, "#ffd84a"], [1, "#e0a91a"]], 0, 1),
        `${ombre(11)}<path d="M4.4 9.6 C5 19 11 26.6 20.4 26.8 C24 26.8 27 25.4 28.4 23.4 C26 24 23.4 24 20.6 23.2 C13.2 21 8.2 15.6 7 8 Z" fill="${f("f")}" stroke="#b8891a" stroke-width=".55"/>
        <path d="M6 9.4 C7.8 17.6 13 22.6 21 24.4" stroke="#c99a1e" stroke-width=".6" fill="none" opacity=".6"/>
        <path d="M4.2 9.8 L4 7.4 L6.4 6.8 L7 8" fill="#6b5420" stroke="#4a3a14" stroke-width=".5"/><path d="M28.4 23.4 l.8 .4 l-.6 .8 l-.9 -.6 Z" fill="#3a2e14"/>
        <path d="M8.6 12 C10.4 16.6 13.8 19.8 18 21.4" stroke="#fff" stroke-width="1" fill="none" opacity=".45" stroke-linecap="round"/>`),
      remede: () => S(G("v", [[0, "#d98a3a"], [.5, "#a85a1a"], [1, "#7a3a0a"]], 1, 0) + G("b", [[0, "#f6f6f6"], [1, "#c9ced3"]], 1, 0),
        `${ombre(7)}<rect x="12.4" y="2.4" width="7.2" height="5" rx="1.2" fill="${f("b")}" stroke="#8a9096" stroke-width=".5"/><path d="M13.6 3.4 v3 M15.2 3.4 v3 M16.8 3.4 v3 M18.4 3.4 v3" stroke="#a0a6ac" stroke-width=".4"/>
        <path d="M11.8 9.6 C11.8 8 12.6 7.4 13.4 7.4 L18.6 7.4 C19.4 7.4 20.2 8 20.2 9.6 L21.6 11.6 C22.6 12.6 23 13.6 23 15 L23 26.4 C23 28 21.8 29 20.2 29 L11.8 29 C10.2 29 9 28 9 26.4 L9 15 C9 13.6 9.4 12.6 10.4 11.6 Z" fill="${f("v")}" stroke="#5a2a08" stroke-width=".5"/>
        <rect x="10.4" y="16" width="11.2" height="8.4" rx="1" fill="#f8f4e8"/><path d="M16 17.4 v5.6 M13.2 20.2 h5.6" stroke="#2e9a5a" stroke-width="2"/>
        <path d="M10.4 14 C10.4 12.8 11 12 11.8 11.6" stroke="#fff" stroke-width="1" opacity=".45" fill="none" stroke-linecap="round"/><path d="M11 25.4 v2" stroke="#fff" stroke-width="1" opacity=".3" stroke-linecap="round"/>`),
      lampe: () => S(G("m", [[0, "#eef1f4"], [.5, "#aeb6bd"], [1, "#6d757c"]], 1, 0) + R("l", [[0, "#ffe2b0"], [.5, "#ff8a3d"], [1, "#c4401a"]], .5, .5, .6),
        `${ombre(7)}<path d="M16 15.4 V28" stroke="#6d757c" stroke-width="1.6"/><ellipse cx="16" cy="28.4" rx="6" ry="1.5" fill="#5f666c"/>
        <path d="M5 13.6 C5 7.4 9.8 3.4 16 3.4 C22.2 3.4 27 7.4 27 13.6 Z" fill="${f("m")}" stroke="#5f666c" stroke-width=".6"/>
        <path d="M8 11 C8.6 7.6 11.6 5.4 15 5.2" stroke="#fff" stroke-width="1.1" fill="none" opacity=".7" stroke-linecap="round"/>
        <ellipse cx="16" cy="13.6" rx="11" ry="2" fill="#4d545a"/><ellipse cx="16" cy="13.8" rx="5.4" ry="2.6" fill="${f("l")}"/><ellipse cx="16" cy="18" rx="8" ry="3" fill="#ff8a3d" opacity=".18"/>`),
      chapeau: () => S(G("p", [[0, "#f6e2a6"], [.6, "#dcbc6c"], [1, "#b39246"]]),
        `${ombre(13, 28.4)}<ellipse cx="16" cy="21.4" rx="14.4" ry="4.6" fill="${f("p")}" stroke="#9a7634" stroke-width=".6"/>
        <ellipse cx="16" cy="21.2" rx="11" ry="2.8" fill="none" stroke="#a8843c" stroke-width=".5" stroke-dasharray="1 .7"/>
        <path d="M8.4 21 C8.2 12.8 11.4 9 16 9 C20.6 9 23.8 12.8 23.6 21 Z" fill="${f("p")}" stroke="#9a7634" stroke-width=".6"/>
        <path d="M9.2 14.6 q6.8 -1.8 13.6 0 M8.8 17.6 q7.2 -1.8 14.4 0" stroke="#a8843c" stroke-width=".5" fill="none" stroke-dasharray="1 .7"/>
        <path d="M8.5 18.4 q7.5 -1.8 15 0 l0 2.2 q-7.5 -1.8 -15 0 Z" fill="#b83a3f"/><path d="M10.6 11.6 C12 10.2 13.6 9.6 15.2 9.6" stroke="#fff" stroke-width=".9" opacity=".5" fill="none"/>`),
      couronne: () => S(R("p", [[0, "#8e1230"], [.3, "#d8344f"], [1, "#ff8090"]], .5, .5, .55),
        `${ombre(12)}<path d="M4 18 C6 26 26 26 28 18" stroke="#4f7d34" stroke-width="2" fill="none"/>
        ${[[7, 19, "#5d9a3e"], [25, 19, "#5d9a3e"], [16, 23.6, "#4f8a32"]].map(([x, y, k]) => `<ellipse cx="${x}" cy="${y}" rx="3.6" ry="1.8" fill="${k}" transform="rotate(${x < 16 ? 30 : x > 16 ? -30 : 0} ${x} ${y})"/>`).join("")}
        ${[[9, 14, .75], [16, 12, .95], [23, 14, .75]].map(([x, y, k]) => `<g transform="translate(${x} ${y}) scale(${k})">${[0, 72, 144, 216, 288].map(a => `<path d="M0 0 C-3.6 -1.6 -3.4 -6.6 0 -7 C3.4 -6.6 3.6 -1.6 0 0 Z" transform="rotate(${a})" fill="${f("p")}" stroke="#a51f3a" stroke-width=".4"/>`).join("")}
          <path d="M0 0 l3.4 -3.8" stroke="#f4d24a" stroke-width=".9"/><circle cx="3.6" cy="-4" r=".9" fill="#ffe36a"/></g>`).join("")}`),
      lunettes: () => S(G("l", [[0, "#4a6a8e"], [.5, "#1a2433"], [1, "#0a0f16"]], 1, 1),
        `${ombre(12, 26)}<path d="M2.4 13.4 L5 12.6 M29.6 13.4 L27 12.6" stroke="#2b2f36" stroke-width="1.4" stroke-linecap="round"/>
        ${[8.6, 23.4].map(x => `<path d="M${x - 6} 12.4 C${x - 6} 11 ${x + 6} 11 ${x + 6} 12.4 C${x + 6} 18 ${x + 3} 21 ${x} 21 C${x - 3} 21 ${x - 6} 18 ${x - 6} 12.4 Z" fill="${f("l")}" stroke="#111318" stroke-width=".9"/>
          <path d="M${x - 4} 13.4 q3 -1.4 6.6 -.4" stroke="#a8ccf2" stroke-width=".8" fill="none" opacity=".85"/><path d="M${x + 2.6} 18.6 l1.6 -2" stroke="#fff" stroke-width=".6" opacity=".4"/>`).join("")}
        <path d="M14.6 12.8 q1.4 -1.2 2.8 0" stroke="#2b2f36" stroke-width="1.2" fill="none"/>`),
      collier: () => S(R("p", [[0, "#ffffff"], [.5, "#f3e6cf"], [1, "#c7ad86"]]),
        `${ombre(11)}<path d="M5 9 C5 20 10 26 16 26 C22 26 27 20 27 9" stroke="#6b5435" stroke-width=".6" fill="none"/>
        ${[[5.2, 10.4], [5.8, 14.2], [7.2, 17.8], [9.4, 21], [12.4, 23.6], [16, 24.6], [19.6, 23.6], [22.6, 21], [24.8, 17.8], [26.2, 14.2], [26.8, 10.4]].map(([x, y], i) => i % 3 === 2
          ? `<path d="M${x - 1.8} ${y + .6} C${x - 1.8} ${y - 2.2} ${x + 1.8} ${y - 2.2} ${x + 1.8} ${y + .6} Z" fill="#f2c7a8" stroke="#b9846a" stroke-width=".4"/><path d="M${x} ${y + .4} v-1.6" stroke="#b9846a" stroke-width=".35"/>`
          : `<circle cx="${x}" cy="${y}" r="1.7" fill="${f("p")}" stroke="#a88f6a" stroke-width=".3"/>`).join("")}`),
      foulard: () => S(G("r", [[0, "#e24a52"], [1, "#9a2430"]], 1, 1),
        `${ombre(10)}<path d="M3.6 7 L28.4 7 L16 28.6 Z" fill="${f("r")}" stroke="#7d1a22" stroke-width=".6" stroke-linejoin="round"/>
        <path d="M6.6 9.6 L25.4 9.6 L16 26" fill="none" stroke="#fff" stroke-width=".5" stroke-dasharray="1.2 1" opacity=".7"/>
        ${[[11, 12.4], [16, 11.6], [21, 12.4], [13.6, 16.4], [18.4, 16.4], [16, 20.8]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.1" fill="#fff4ee"/><circle cx="${x}" cy="${y}" r=".4" fill="#e24a52"/>`).join("")}
        <path d="M3.6 7 C1.6 5.4 2 3 4.4 3.4 C6.4 3.8 6 6 5 7 Z M28.4 7 C30.4 5.4 30 3 27.6 3.4 C25.6 3.8 26 6 27 7 Z" fill="#b5303a" stroke="#7d1a22" stroke-width=".5"/>`),
      hamac: () => S(G("h", ["#d9653a", "#f1c27a", "#3f8aa8", "#f6ead2", "#d9653a", "#f1c27a"].flatMap((k, i) => [[i / 6, k], [(i + 1) / 6, k]]), 1, 0) + G("b", [[0, "#5a3d22"], [.5, "#a87a4a"], [1, "#5a3d22"]], 1, 0),
        `${ombre(13)}<rect x="2.2" y="5" width="2.6" height="24" rx="1" fill="${f("b")}"/><rect x="27.2" y="5" width="2.6" height="24" rx="1" fill="${f("b")}"/>
        <path d="M4.6 8 L8 10.4 M4.6 8 L7.6 12 M27.4 8 L24 10.4 M27.4 8 L24.4 12" stroke="#e8dcc0" stroke-width=".7"/>
        <path d="M7.6 10.6 C11 20 21 20 24.4 10.6 C22 23.6 10 23.6 7.6 10.6 Z" fill="${f("h")}"/><path d="M7.6 10.6 C11 20 21 20 24.4 10.6" stroke="#000" stroke-opacity=".2" stroke-width="1" fill="none"/>`),
      chateau: () => S(G("s", [[0, "#ecd5a0"], [1, "#bd9c5e"]], 1, 0),
        `${ombre(13)}<path d="M3 28.6 V15.4 h1.6 v-1.6 h1.6 v1.6 h1.6 v-1.6 h1.6 v1.6 h1 V28.6 Z M21.6 28.6 V15.4 h1.6 v-1.6 h1.6 v1.6 h1.6 v-1.6 h1.6 v1.6 h1 V28.6 Z" fill="${f("s")}"/>
        <path d="M9 28.6 V11 h1.8 v-2 h1.8 v2 h1.8 v-2 h1.8 v2 h1.8 v-2 h1.8 v2 h1.8 v-2 h1.8 v2 h.8 V28.6 Z" fill="${f("s")}"/>
        <path d="M13.8 28.6 v-5.4 q2.2 -3 4.4 0 v5.4 Z" fill="#8a6f42"/><rect x="5" y="19" width="2" height="2.6" fill="#9a7e50"/><rect x="24.6" y="19" width="2" height="2.6" fill="#9a7e50"/>
        <path d="M16 9 V2.6" stroke="#7a5a3a" stroke-width=".8"/><path d="M16 2.6 l6 1.8 l-6 2.2 Z" fill="#d9434a"/>
        ${[[11, 16], [20, 18], [6, 25], [26, 24], [15, 14]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".4" fill="#8a6f42" opacity=".5"/>`).join("")}`),
      coquillages_deco: () => S(R("a", [[0, "#ffe6d8"], [.6, "#f6b39a"], [1, "#d8826a"]], .5, .8, .9) + R("b", [[0, "#c9905a"], [.6, "#9a5a2a"], [1, "#6a3a1a"]]),
        `${ombre(13)}<path d="M2.4 26 C2 16 14 14.6 14.8 26 Z" fill="${f("a")}" stroke="#c97f68" stroke-width=".5"/>
        <path d="M8.6 26 V17.6 M8.6 26 L5 18.6 M8.6 26 L12.2 18.6 M8.6 26 L3.2 21.6 M8.6 26 L14 21.6" stroke="#c97f68" stroke-width=".55"/>
        <path d="M6.4 26.4 h4.4 l-.8 1.6 h-2.8 Z" fill="#e8a088"/>
        <ellipse cx="23" cy="23.4" rx="7" ry="4.4" fill="${f("b")}"/><ellipse cx="21.4" cy="21.6" rx="3.4" ry="1.3" fill="#fff" opacity=".45"/>
        ${[[19.6, 24.4], [23, 25.2], [26.2, 23.6], [24.6, 21.2]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".8" fill="#f2dcc0"/>`).join("")}
        <path d="M18 15.6 C17 11 20.4 7.6 24.6 8.6 C28.4 9.6 29 14 26.6 16 C24.6 17.6 20.4 17.6 18 15.6 Z" fill="#f2dcc0" stroke="#b9987a" stroke-width=".5"/><path d="M21 13.4 q2 -3.4 5 -2" stroke="#c9a888" fill="none" stroke-width=".6"/>`),
      parasol: () => S(G("o", [[0, "#fff", .25], [1, "#000", .22]], 1, 0),
        `${ombre(12)}<path d="M16 9 V29" stroke="#c9c2b6" stroke-width="1.4"/>
        ${Array.from({ length: 6 }, (_, i) => { const x0 = 2 + i * 4.67, x1 = x0 + 4.67; return `<path d="M16 4 L${x0.toFixed(1)} 15 Q${((x0 + x1) / 2).toFixed(1)} 17.4 ${x1.toFixed(1)} 15 Z" fill="${i % 2 ? "#f6f1e6" : "#d9434a"}"/>`; }).join("")}
        <path d="M16 4 L2 15 Q16 18 30 15 Z" fill="${f("o")}"/><circle cx="16" cy="3.6" r="1.3" fill="#c9c2b6"/>`),
      bouee: () => S(R("r", [[.45, "#000", .3], [.62, "#000", 0], [.82, "#fff", .3], [1, "#000", .25]], .5, .45, .55),
        `${ombre(12)}<path d="M3 16 a13 11 0 1 0 26 0 a13 11 0 1 0 -26 0 Z M10 16 a6 5 0 1 1 12 0 a6 5 0 1 1 -12 0 Z" fill="#e5484d" fill-rule="evenodd"/>
        <path d="M12.6 5.6 l-2 5.2 M19.4 5.6 l2 5.2 M12.6 26.4 l-2 -5.2 M19.4 26.4 l2 -5.2" stroke="#f6f1ea" stroke-width="4.4"/>
        <path d="M3 16 a13 11 0 1 0 26 0 a13 11 0 1 0 -26 0 Z M10 16 a6 5 0 1 1 12 0 a6 5 0 1 1 -12 0 Z" fill="${f("r")}" fill-rule="evenodd"/>
        <path d="M3.4 16 a12.6 10.6 0 0 0 25.2 0" stroke="#e8dcc0" stroke-width=".7" fill="none" stroke-dasharray="2 1.6"/>`),
      bob: () => S(G("b", [[0, "#ddd6aa"], [.6, "#b3aa78"], [1, "#857b50"]]),
        `${ombre(11)}<path d="M8.4 16.4 C8.4 8.6 12 5.6 16 5.6 C20 5.6 23.6 8.6 23.6 16.4 Z" fill="${f("b")}" stroke="#7a7048" stroke-width=".6"/>
        <path d="M9 11 q7 -2 14 0" stroke="#857b50" stroke-width=".5" fill="none" stroke-dasharray="1 .7"/>
        <path d="M3 19.6 C6 15 26 15 29 19.6 C27.6 22.4 4.4 22.4 3 19.6 Z" fill="${f("b")}" stroke="#7a7048" stroke-width=".6"/>
        <path d="M5.4 19.2 C9 17.2 23 17.2 26.6 19.2" stroke="#857b50" stroke-width=".5" fill="none" stroke-dasharray="1 .7"/>
        <path d="M9.4 21.4 C10 25 12 27.4 14 28.4" stroke="#6b5a3a" stroke-width=".7" fill="none"/><circle cx="20.4" cy="9" r=".7" fill="#6b6440"/>`),
      melon: () => S(G("m", [[0, "#6a5444"], [.5, "#3a2c22"], [1, "#1a120d"]]),
        `${ombre(12)}<path d="M8 19 C7.4 9.4 11.4 5.4 16 5.4 C20.6 5.4 24.6 9.4 24 19 Z" fill="${f("m")}" stroke="#120c08" stroke-width=".6"/>
        <path d="M8.1 15.4 C13 14.2 19 14.2 23.9 15.4 L24 18.6 C19 17.4 13 17.4 8 18.6 Z" fill="#1c1410"/>
        <path d="M2.6 18.4 C4.4 21.4 10 22.2 16 22.2 C22 22.2 27.6 21.4 29.4 18.4 C29.4 21.8 23.6 24.2 16 24.2 C8.4 24.2 2.6 21.8 2.6 18.4 Z" fill="${f("m")}" stroke="#120c08" stroke-width=".6"/>
        <path d="M11 9.6 q3.6 -2.8 8.2 -2.2" stroke="#fff" stroke-width=".9" fill="none" opacity=".3"/>`),
      haut_de_forme: () => S(G("h", [[0, "#0c0c10"], [.3, "#40404c"], [.55, "#1a1a20"], [1, "#050507"]], 1, 0) + G("s", [[0, "#a8344a"], [.5, "#6e1424"], [1, "#3e0812"]]),
        `${ombre(12)}<path d="M9.6 22 L8.8 4.4 C13.6 3.4 18.4 3.4 23.2 4.4 L22.4 22 Z" fill="${f("h")}" stroke="#000" stroke-width=".6"/>
        <ellipse cx="16" cy="4.3" rx="7.4" ry="1.5" fill="#2c2c34" stroke="#000" stroke-width=".5"/>
        <path d="M9.4 16.8 C13.6 16.2 18.4 16.2 22.6 16.8 L22.4 20.6 C18.4 20 13.6 20 9.6 20.6 Z" fill="${f("s")}"/>
        <path d="M2.4 20.6 C4.2 23.6 10 24.4 16 24.4 C22 24.4 27.8 23.6 29.6 20.6 C29.6 24 23.6 26.4 16 26.4 C8.4 26.4 2.4 24 2.4 20.6 Z" fill="#141418" stroke="#000" stroke-width=".6"/>
        <path d="M12 6 L12.4 15.4" stroke="#fff" stroke-width="1.1" opacity=".16" stroke-linecap="round"/>`),
      frangipanier: () => S(`<radialGradient id="${u}p" gradientUnits="userSpaceOnUse" cx="16" cy="16" r="12"><stop offset="0" stop-color="#ffc21e"/><stop offset=".4" stop-color="#ffe7a0"/><stop offset=".75" stop-color="#fffaf0"/><stop offset="1" stop-color="#fffdf8"/></radialGradient>`,
        `${ombre(10)}<path d="M15 18 C10 22 4 22.4 2.4 19.6 C5.4 17.4 10.4 16.6 15 18 Z" fill="#4f8a38" stroke="#2f5c22" stroke-width=".5"/>
        ${[0, 72, 144, 216, 288].map(a => `<path d="M16 16 C11.6 13.6 10.2 6.8 14 4.4 C18 3.2 20.8 8.4 16 16 Z" transform="rotate(${a} 16 16)" fill="${f("p")}" stroke="#d9c8a4" stroke-width=".5"/>`).join("")}
        <circle cx="16" cy="16" r="1.4" fill="#f0a800"/>`),
      couronne_corail: () => S(G("c", [[0, "#8e1c14"], [.45, "#d8402a"], [1, "#ff9a78"]], 0, 0, 0, 1) + R("p", [[0, "#ffffff"], [.55, "#f6eef0"], [1, "#c8b4c4"]]),
        `${ombre(12)}${[["M8 22 C7.6 18 5 15.6 4 12", "M6 17 C4 16.4 3 15 2.6 13.4"], ["M12 21 C11.6 16 9.6 12 10.4 8", "M10.8 14.6 C13 13 13.8 11.2 13.8 9.4"],
          ["M16 20.6 C16.4 15 15.2 10.4 16 4.6", "M15.8 12.4 C18.4 11 19.2 9 19.6 7"], ["M20 21 C20.4 16 22.4 12 21.6 8", "M21.2 14.6 C19 13 18.2 11.2 18.2 9.4"],
          ["M24 22 C24.4 18 27 15.6 28 12", "M26 17 C28 16.4 29 15 29.4 13.4"]].map(br => br.map((d, i) => `<path d="${d}" stroke="${f("c")}" stroke-width="${i ? 1.1 : 1.8}" fill="none" stroke-linecap="round"/>`).join("")).join("")}
        <path d="M4 23 C8 20 24 20 28 23 C24 26 8 26 4 23 Z" fill="${f("c")}" stroke="#6e140e" stroke-width=".5"/>
        ${[[8, 22.6], [12, 21.8], [16, 21.6], [20, 21.8], [24, 22.6], [4, 11.6], [10.4, 7.6], [16, 4.2], [21.6, 7.6], [28, 11.6]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i < 5 ? 1.2 : 1.05}" fill="${f("p")}"/>`).join("")}`),
      lunettes_rondes: () => S(G("e", [[0, "#c58a4a"], [.35, "#6e3e1a"], [.6, "#a8682e"], [1, "#3e2008"]], 1, 1),
        `${ombre(12, 26)}<path d="M13.6 15.4 q2.4 -2 4.8 0" stroke="${f("e")}" stroke-width="1.2" fill="none"/>
        ${[8.6, 23.4].map(x => `<circle cx="${x}" cy="16" r="5.4" fill="#e8f4ff" fill-opacity=".25" stroke="${f("e")}" stroke-width="1.5"/><path d="M${x - 3} 13.6 q1.8 -1.8 4.2 -1.2" stroke="#fff" stroke-width=".8" fill="none" opacity=".8"/>`).join("")}`),
      lunettes_or: () => S(G("o", [[0, "#fff4b8"], [.35, "#f1c84a"], [.7, "#c8901f"], [1, "#8a5a12"]]) + R("a", [[0, "#ffe2a0"], [.6, "#e8a040"], [1, "#a85e14"]], .4, .35, .75),
        `${ombre(12, 26)}<path d="M13.4 15 q2.6 -2 5.2 0" stroke="${f("o")}" stroke-width="1.2" fill="none"/>
        ${[8.4, 23.6].map(x => `<ellipse cx="${x}" cy="16" rx="6" ry="5" fill="${f("a")}" fill-opacity=".7" stroke="${f("o")}" stroke-width="1.6"/><path d="M${x - 3.4} 13.4 q2 -1.8 4.6 -1.2" stroke="#fff" stroke-width=".8" fill="none" opacity=".8"/>`).join("")}`),
      dent_requin: () => S(G("d", [[0, "#fffdf4"], [.6, "#ece2c8"], [1, "#b8a882"]], 1, 1),
        `${ombre(9)}<path d="M4 4 C4 11 9.6 15 16 15.4 C22.4 15 28 11 28 4" stroke="#6b4a2a" stroke-width="1.2" fill="none"/>
        <ellipse cx="16" cy="16.2" rx="2.4" ry="1" fill="#5a3c20"/>
        <path d="M12.4 16.6 C13.8 16 18.2 16 19.6 16.6 C18.8 20 17.4 24 16 28 C14.6 24 13.2 20 12.4 16.6 Z" fill="${f("d")}" stroke="#a09070" stroke-width=".5"/>
        <path d="M13.4 19 l.7 .2 M14.1 21.2 l.7 .2 M14.8 23.4 l.7 .2 M18.6 19 l-.7 .2 M17.9 21.2 l-.7 .2 M17.2 23.4 l-.7 .2" stroke="#a09070" stroke-width=".4"/>`),
      jade: () => S(R("j", [[0, "#d8ffe6"], [.45, "#3fbf78"], [.85, "#16804a"], [1, "#0a4a2a"]]),
        `${ombre(10)}${Array.from({ length: 11 }, (_, i) => { const a = Math.PI * (.08 + .84 * i / 10); return `<circle cx="${(16 - Math.cos(a) * 11.6).toFixed(1)}" cy="${(4 + Math.sin(a) * 11).toFixed(1)}" r="1.7" fill="${f("j")}"/>`; }).join("")}
        <path d="M10.6 22 a5.4 5.2 0 1 0 10.8 0 a5.4 5.2 0 1 0 -10.8 0 Z M14.4 22 a1.6 1.6 0 1 1 3.2 0 a1.6 1.6 0 1 1 -3.2 0 Z" fill="${f("j")}" fill-rule="evenodd" stroke="#0e5a32" stroke-width=".5"/>`),
      tricorne: () => S(G("t", [[0, "#4a4a55"], [.55, "#22222a"], [1, "#0e0e12"]]) + G("o", [[0, "#fff4b8"], [.4, "#f1c84a"], [1, "#a8741a"]]),
        `${ombre(13)}<path d="M9 12 C6.4 6.4 2.6 5.2 1 6 C3.6 7 6 9.4 7.2 13 Z" fill="#c4283a" stroke="#7d1220" stroke-width=".4"/>
        <path d="M11 17 C10.6 9.6 13.4 7.6 16 7.6 C18.6 7.6 21.4 9.6 21 17 Z" fill="${f("t")}"/>
        <path d="M2 20.6 C4.6 13.6 9.6 14.6 12.4 16.8 C15 15.6 17 15.6 19.6 16.8 C22.4 14.6 27.4 13.6 30 20.6 C22.6 23.6 9.4 23.6 2 20.6 Z" fill="${f("t")}" stroke="#08080a" stroke-width=".5"/>
        <path d="M2 20.6 C4.6 13.6 9.6 14.6 12.4 16.8 M19.6 16.8 C22.4 14.6 27.4 13.6 30 20.6" stroke="${f("o")}" stroke-width="1.2" fill="none" stroke-linecap="round"/><circle cx="16" cy="18.6" r="1.8" fill="${f("o")}"/>`),
      couronne_or: () => S(G("o", [[0, "#fff4b8"], [.35, "#f1c84a"], [.7, "#c8901f"], [1, "#8a5a12"]]) + R("r", [[0, "#ffb3be"], [.5, "#d8143a"], [1, "#6e0418"]]) + R("s", [[0, "#b7d4ff"], [.5, "#2456c8"], [1, "#0d2466"]]) + R("e", [[0, "#b8f5cc"], [.5, "#16a04a"], [1, "#05501f"]]),
        `${ombre(12)}<path d="M5.4 20 L5.6 9.6 L10.4 14.6 L13.4 6.4 L16 12.6 L18.6 6.4 L21.6 14.6 L26.4 9.6 L26.6 20 Z" fill="#8e1c2c"/>
        <path d="M4.4 22 L4.4 10.4 L10 15.6 L13 7 L16 13.4 L19 7 L22 15.6 L27.6 10.4 L27.6 22 Z" fill="${f("o")}" stroke="#7a4e10" stroke-width=".6" stroke-linejoin="round"/>
        <rect x="3.8" y="20" width="24.4" height="6" rx="1.4" fill="${f("o")}" stroke="#7a4e10" stroke-width=".6"/>
        ${[[4.4, 9.8], [13, 6.3], [19, 6.3], [27.6, 9.8]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.4" fill="#fffaf0" stroke="#c9b890" stroke-width=".3"/>`).join("")}
        <ellipse cx="16" cy="23" rx="2.4" ry="1.8" fill="${f("r")}"/><ellipse cx="9.6" cy="23" rx="1.7" ry="1.4" fill="${f("s")}"/><ellipse cx="22.4" cy="23" rx="1.7" ry="1.4" fill="${f("e")}"/>
        <path d="M4.4 21.2 h23.4" stroke="#fff6c8" stroke-width=".6" opacity=".7"/>`),
      diademe: () => S(G("n", [[0, "#fdf7ff"], [.3, "#d8efff"], [.55, "#f7d8ff"], [.8, "#dcfff0"], [1, "#fff3d8"]], 1, 1) + R("p", [[0, "#ffffff"], [.6, "#f4eef6"], [1, "#c8bcd0"]]),
        `${ombre(12)}<path d="M3 25 C8 17.6 24 17.6 29 25" stroke="#c9d2dc" stroke-width="2.2" fill="none" stroke-linecap="round"/>
        <path d="M16 20 C11.4 19.6 9.6 16 10.4 13 C11.4 9.6 14.2 7.6 16 6.8 C17.8 7.6 20.6 9.6 21.6 13 C22.4 16 20.6 19.6 16 20 Z" fill="${f("n")}" stroke="#a9a0c0" stroke-width=".5"/>
        <path d="M16 19.6 V8.2 M16 19.6 L11.8 11.8 M16 19.6 L20.2 11.8 M16 19.6 L10.8 15.6 M16 19.6 L21.2 15.6" stroke="#b9aed0" stroke-width=".45"/>
        ${[[5.6, 22.4], [9.4, 20.4], [22.6, 20.4], [26.4, 22.4]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.5" fill="${f("p")}"/>`).join("")}<circle cx="16" cy="6" r="1.8" fill="${f("p")}"/>`),
      lunettes_coeur: () => S(G("l", [[0, "#ffb0cc"], [.6, "#f0548a"], [1, "#b8285c"]], 1, 1),
        `${ombre(12, 26)}<path d="M14.6 13.4 q1.4 -1.2 2.8 0" stroke="#f6f0f2" stroke-width="1.4" fill="none"/>
        ${[8.4, 23.6].map(x => `<path d="M${x} 21.4 C${x - 7} 17.4 ${x - 6.6} 10.6 ${x - 3} 10.6 C${x - 1.2} 10.6 ${x - .3} 11.8 ${x} 12.8 C${x + .3} 11.8 ${x + 1.2} 10.6 ${x + 3} 10.6 C${x + 6.6} 10.6 ${x + 7} 17.4 ${x} 21.4 Z" fill="${f("l")}" stroke="#fff" stroke-width="1.1"/>
          <path d="M${x - 3.6} 13 q1.4 -1.4 3 -.6" stroke="#fff" stroke-width=".8" fill="none" opacity=".85"/>`).join("")}`),
      monocle: () => S(G("o", [[0, "#fff4b8"], [.4, "#f1c84a"], [1, "#a8741a"]]),
        `${ombre(9)}<path d="M18 21.6 C17 25 13 27.6 7 27.4" stroke="${f("o")}" stroke-width="1" fill="none" stroke-dasharray="1.4 .7" stroke-linecap="round"/>
        <circle cx="18" cy="13" r="8.4" fill="#e8f4ff" fill-opacity=".25" stroke="${f("o")}" stroke-width="2"/><circle cx="18" cy="13" r="8.4" fill="none" stroke="#7a4e10" stroke-width=".4"/>
        <path d="M12.6 9.4 q3 -2.8 7.2 -2" stroke="#fff" stroke-width="1.1" fill="none" opacity=".8"/>`),
      noeud: () => S(G("n", [[0, "#ff5a64"], [.55, "#d0202e"], [1, "#86101a"]]),
        `${ombre(11)}<path d="M16 16 L4.6 9 C3 12.6 3 19.4 4.6 23 Z M16 16 L27.4 9 C29 12.6 29 19.4 27.4 23 Z" fill="${f("n")}" stroke="#6e0c14" stroke-width=".6" stroke-linejoin="round"/>
        <path d="M6.6 12 l6.4 3.4 M6.6 20 l6.4 -3 M25.4 12 l-6.4 3.4 M25.4 20 l-6.4 -3" stroke="#6e0c14" stroke-width=".5" opacity=".6"/>
        <rect x="13.2" y="12.6" width="5.6" height="6.8" rx="1.8" fill="${f("n")}" stroke="#6e0c14" stroke-width=".6"/><path d="M5.6 11 l3.6 2" stroke="#fff" stroke-width=".7" opacity=".5"/>`),
      perles: () => S(R("p", [[0, "#ffffff"], [.55, "#f6eef0"], [.85, "#dcc8d4"], [1, "#b8a2b4"]]),
        `${ombre(11)}${Array.from({ length: 13 }, (_, i) => { const a = Math.PI * (.08 + .84 * i / 12); return `<circle cx="${(16 - Math.cos(a) * 11.6).toFixed(1)}" cy="${(8 + Math.sin(a) * 15).toFixed(1)}" r="1.9" fill="${f("p")}"/>`; }).join("")}
        <ellipse cx="16" cy="26.4" rx="1.9" ry="2.4" fill="${f("p")}"/>`),
      medaille: () => S(G("o", [[0, "#fff4b8"], [.35, "#f1c84a"], [.7, "#c8901f"], [1, "#8a5a12"]]),
        `${ombre(9)}<path d="M5 4 C5 12 10 16 16 16.6 C22 16 27 12 27 4" stroke="${f("o")}" stroke-width="1.2" fill="none" stroke-dasharray="1.6 .6"/>
        <circle cx="16" cy="22" r="7" fill="${f("o")}" stroke="#7a4e10" stroke-width=".7"/><circle cx="16" cy="22" r="5.4" fill="none" stroke="#fff2b0" stroke-width=".6" opacity=".8"/>
        <path d="M11.6 24.6 C11.6 18.6 20.4 18.6 20.4 24.6 Z M16 24.6 V19.4 M16 24.6 L13.2 20.4 M16 24.6 L18.8 20.4" fill="#e9b938" stroke="#8a5a12" stroke-width=".5"/>`),
      cape: () => S(G("v", [[0, "#e0303f"], [.55, "#a5101e"], [1, "#5e0610"]]) + G("o", [[0, "#fff4b8"], [.4, "#f1c84a"], [1, "#a8741a"]]),
        `${ombre(12)}<path d="M10 5 C6 12 4 20 3.4 27 C6 28.4 8 26.8 10 28.2 C12 29.4 14 27.6 16 28.6 C18 27.6 20 29.4 22 28.2 C24 26.8 26 28.4 28.6 27 C28 20 26 12 22 5 Z" fill="${f("v")}"/>
        <path d="M3.4 27 C6 28.4 8 26.8 10 28.2 C12 29.4 14 27.6 16 28.6 C18 27.6 20 29.4 22 28.2 C24 26.8 26 28.4 28.6 27" stroke="${f("o")}" stroke-width="1.3" fill="none"/>
        <path d="M11 9 C9.6 15 9.2 21 9.6 27.6 M16 8 V28.4 M21 9 C22.4 15 22.8 21 22.4 27.6" stroke="#5e0610" stroke-width="1" opacity=".4"/>
        <path d="M8 6.4 C11 3.4 21 3.4 24 6.4 C22 8.8 10 8.8 8 6.4 Z" fill="#fbf8f2" stroke="#d9d2c4" stroke-width=".5"/>
        ${[[11, 6.2], [15, 6.8], [19, 6.6], [22, 5.8]].map(([x, y]) => `<path d="M${x} ${y - .6} l.5 1.4 l-.5 -.3 l-.5 .3 Z" fill="#1a1a1a"/>`).join("")}`),
      tiki: () => S(G("w", [[0, "#5a3d22"], [.5, "#9a6a3a"], [1, "#4a3018"]], 1, 0),
        `${ombre(8)}<path d="M9 28.6 V6.4 C9 3.6 11.6 2.2 16 2.2 C20.4 2.2 23 3.6 23 6.4 V28.6 Z" fill="${f("w")}" stroke="#3a2412" stroke-width=".6"/>
        <path d="M10.6 9.4 h4 M17.4 9.4 h4" stroke="#2a1a0c" stroke-width="1.6" stroke-linecap="round"/><ellipse cx="12.6" cy="12.4" rx="2" ry="1.6" fill="#f2e2c0"/><ellipse cx="19.4" cy="12.4" rx="2" ry="1.6" fill="#f2e2c0"/>
        <circle cx="12.6" cy="12.4" r=".8" fill="#1a1008"/><circle cx="19.4" cy="12.4" r=".8" fill="#1a1008"/><path d="M15 14.6 l1 3 l1 -3" fill="none" stroke="#2a1a0c" stroke-width=".8"/>
        <rect x="11.4" y="19" width="9.2" height="3.6" rx="1.4" fill="#2a1a0c"/><path d="M12.4 20.8 h7.2" stroke="#f2e2c0" stroke-width=".9" stroke-dasharray="1.2 .6"/>
        <path d="M9 25 h14" stroke="#3a2412" stroke-width=".8"/>`),
      phare: () => S(G("p", [[0, "#ffffff"], [1, "#c9ccd0"]], 1, 0),
        `${ombre(10)}<path d="M5 29 C6 25 10 23.6 16 23.6 C22 23.6 26 25 27 29 Z" fill="#7a7068"/>
        <path d="M11.6 24 L13 8.6 H19 L20.4 24 Z" fill="${f("p")}" stroke="#8a9096" stroke-width=".5"/>
        <path d="M12.2 17.4 L12.6 13.4 H19.4 L19.8 17.4 Z M11.8 22 L12 20.4 H20 L20.2 22 Z" fill="#d9434a"/>
        <rect x="12.4" y="5" width="7.2" height="3.8" rx=".6" fill="#ffe9a0" stroke="#3a3f44" stroke-width=".6"/><path d="M11.6 5 L16 1.6 L20.4 5 Z" fill="#3a3f44"/>
        <path d="M20 6.4 L30 3.4 L30 9.6 Z" fill="#ffe9a0" opacity=".55"/>`),
      coffre: () => S(G("w", [[0, "#9a5e2a"], [1, "#5a3010"]]) + G("o", [[0, "#fff4b8"], [.4, "#f1c84a"], [1, "#a8741a"]]),
        `${ombre(13)}<path d="M4 15 C4 8.6 8 6.4 16 6.4 C24 6.4 28 8.6 28 15 Z" fill="${f("w")}" stroke="#3a1e08" stroke-width=".6"/>
        <rect x="4" y="15" width="24" height="13" rx="1" fill="${f("w")}" stroke="#3a1e08" stroke-width=".6"/>
        <path d="M4 15 H28 M10 6.8 V28 M22 6.8 V28" stroke="${f("o")}" stroke-width="1.4"/>
        ${[[8, 14], [12, 13], [16, 13.6], [20, 12.8], [24, 14]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.8" fill="${f("o")}" stroke="#8a5a12" stroke-width=".4"/>`).join("")}
        <rect x="14" y="17" width="4" height="4.4" rx=".8" fill="${f("o")}" stroke="#7a4e10" stroke-width=".4"/><path d="M16 18.6 v1.4" stroke="#3a1e08" stroke-width=".7"/>`),
      benitier: () => S(G("c", [[0, "#f6f2e8"], [.5, "#d9cfb8"], [1, "#9a8c70"]]) + R("p", [[0, "#ffffff"], [.55, "#f6eef0"], [.85, "#dcc8d4"], [1, "#b8a2b4"]]) + G("m", [[0, "#3fb6a8"], [.5, "#2a6fb0"], [1, "#6a3fa0"]], 1, 0),
        `${ombre(13)}<path d="M2.6 20 C3 12 9 7.6 16 7.6 C23 7.6 29 12 29.4 20 C25 18.4 21 18.4 16 19 C11 18.4 7 18.4 2.6 20 Z" fill="${f("c")}" stroke="#8a7c60" stroke-width=".5"/>
        <path d="M2.6 20 C7 18.4 11 18.4 16 19 C21 18.4 25 18.4 29.4 20 C28 25.6 22 28.6 16 28.6 C10 28.6 4 25.6 2.6 20 Z" fill="${f("c")}" stroke="#8a7c60" stroke-width=".5"/>
        <path d="M5 20.4 C9 19.6 23 19.6 27 20.4 C24 22.6 8 22.6 5 20.4 Z" fill="${f("m")}" opacity=".9"/>
        <path d="M6 14 q2 -1 3 1 q2 -2 4 0 q2 -2 4 0 q2 -2 4 0 q1 -2 3 -1 M5 24 q2 1 3 -1 q2 2 4 0 q2 2 4 0 q2 2 4 0 q1 2 3 1" stroke="#a89878" stroke-width=".6" fill="none"/>
        <circle cx="16" cy="18.4" r="3.4" fill="${f("p")}"/><circle cx="14.8" cy="17.2" r="1" fill="#fff"/>`),
      coquillage: () => S(R("s", [[0, "#fff1e6"], [.55, "#ffc2a0"], [1, "#e08a6a"]], .5, .85, .95),
        `<path d="M3.4 19.6 C3.4 10.6 9.4 4.4 16 4.4 C22.6 4.4 28.6 10.6 28.6 19.6 L22 25.6 H10 Z" fill="${f("s")}" stroke="#c47458" stroke-width=".8" stroke-linejoin="round"/>
        <path d="M16 25.4 V5.4 M16 25.4 L11.4 6.4 M16 25.4 L20.6 6.4 M16 25.4 L7.2 9.4 M16 25.4 L24.8 9.4 M16 25.4 L4.6 14.6 M16 25.4 L27.4 14.6" stroke="#d98a6e" stroke-width=".9" fill="none"/>
        <path d="M10 25.6 L8.6 28.6 H13.4 Z M22 25.6 L23.4 28.6 H18.6 Z" fill="#f2a888" stroke="#c47458" stroke-width=".6" stroke-linejoin="round"/><path d="M12 28.4 h8 l-1.2 -2.8 h-5.6 Z" fill="#f6b498"/>
        <path d="M8 11 C10 7.6 13 6.2 16 6.2" stroke="#fff" stroke-width="1.2" fill="none" opacity=".6" stroke-linecap="round"/>`),
    };
    return (M[id] || M.feuilles_pissenlit)();
  }

  // ---- couleurs : phase du jour, météo et saison (teintes relevées sur des photos de lagons et de plages tropicales) ----
  function palette(e) {
    const ph = e.ciel.phase, met = e.ciel.meteo, sa = e.ciel.saison || "printemps", nuit = ph === "nuit";
    const sp = e.ciel.teinte || null, decor = e.ciel.decor || null, temps = e.ciel.temps || met;
    const choix = (tab, def) => (sp && tab[sp]) || tab[sa] || def;     // l'orage, la brume (ou la saison) colorent l'île
    // ciel : [zénith, milieu, horizon] — l'horizon reste clair et un peu voilé (diffusion de la lumière)
    const CIELS = { aube: ["#38508e", "#c98aa0", "#fbd3a0"], jour: ["#2a6fc0", "#5aa3dd", "#cde6f2"], coucher: ["#252f66", "#b4577a", "#ff9a52"], nuit: ["#040a1c", "#0b1a3e", "#1a2f5a"] };
    let c = CIELS[ph];
    if (ph === "jour") c = choix({ ete: ["#1f68c2", "#4e9fe0", "#c9e8f5"], hiver: ["#4f82b8", "#86b0d6", "#dde8ef"], automne: ["#3a78b8", "#6ea6d6", "#d3e4ee"],
      floraison: ["#2a72c8", "#62aee2", "#d8ecf4"], tempetes: ["#3c5a7c", "#6a88a6", "#b6c4cf"], brumes: ["#7a98b4", "#aec4d4", "#e4ecf0"], tortues: ["#2470c4", "#58a8e0", "#d0ebf5"] }, c);
    if (met === "pluie") c = nuit ? ["#070d18", "#121c2b", "#1f2a3a"] : ["#58687a", "#7c8b9a", "#a9b4bd"];
    else if (met === "nuages" && ph === "jour") c = sp === "tempetes" ? ["#34506e", "#62809c", "#aebcc8"] : sp === "brumes" ? ["#7e98b0", "#b2c4d2", "#e6ecf0"] : ["#4f7fae", "#8fb4d2", "#d6e3ec"];
    // mer profonde : [à l'horizon, au premier plan] ; lagon (eau peu profonde sur le sable blanc) : [clair, turquoise, bleu-vert]
    const mer = nuit ? ["#10264a", "#061430"] : met === "pluie" ? ["#5a6e7a", "#2d4652"] : ph === "coucher" ? ["#7a5f78", "#1c3a5e"] : ph === "aube" ? ["#6e7fa6", "#1f4a72"]
      : choix({ ete: ["#2f7fb0", "#0a4f80"], hiver: ["#4a7fa0", "#1a4f70"], automne: ["#3f7aa2", "#11507a"], tempetes: ["#3a5f78", "#152f48"], brumes: ["#6a8ea2", "#2a5a74"] }, ["#3580ad", "#0c5282"]);
    const lagon = nuit ? ["#2c5a6e", "#1d4a62", "#143a56"] : met === "pluie" ? ["#9cc0ba", "#64a0a0", "#3f7a86"]
      : ph === "coucher" ? ["#a9cfc4", "#5aa3ac", "#2f7590"] : ph === "aube" ? ["#b1dcd6", "#62b4b8", "#2f7f98"]
        : choix({ ete: ["#aef2e6", "#3fd2cc", "#16a0b6"], hiver: ["#b0e2db", "#56bcbf", "#2a8aa4"], tempetes: ["#9cc8c4", "#4f9aa2", "#2a6a84"], brumes: ["#c2e4e0", "#7ab8bc", "#4a8aa0"] }, ["#a9ece2", "#47cbc8", "#1b98b0"]);
    const sable = nuit ? ["#7d735c", "#625a48", "#4d4639"] : met === "pluie" ? ["#dccba4", "#c4ad80", "#a8905f"]
      : ph === "coucher" ? ["#f4d9b4", "#ddb98a", "#bf9866"] : ph === "aube" ? ["#f0dcc0", "#dcc29a", "#c2a47a"]
        : choix({ ete: ["#f7eaca", "#ead29e", "#d2b47c"], hiver: ["#ede2c6", "#dccaa0", "#c2a97c"] }, ["#f3e6c3", "#e5cf9e", "#cdb07a"]);
    // palmes : [claire, foncée, nervure, palmes du fond, nervure du fond]
    const palmes = nuit ? ["#3a5a44", "#2b4638", "#66724c", "#1e3430", "#48553b"]
      : met === "pluie" ? ["#55804a", "#3c6238", "#8a9256", "#2a4a2c", "#687346"]
        : ph === "coucher" ? ["#6f8a3c", "#4c672c", "#a8984e", "#34482a", "#7d7440"] : ph === "aube" ? ["#6a9244", "#476c34", "#a8a058", "#324a30", "#7a7a48"]
          : choix({ floraison: ["#6fb046", "#4a8c36", "#b6ba56", "#356c2e", "#8e9e48"], tempetes: ["#4f7f42", "#36602e", "#949c50", "#284a26", "#6e7a40"], hiver: ["#7aa046", "#567f35", "#b4b45c", "#3d6430", "#8d9a4a"], automne: ["#5b9a3d", "#3f7a30", "#a6aa52", "#2c5a28", "#7f8c42"], ete: ["#6aac42", "#478a33", "#b2b552", "#336a2c", "#8a9a44"] }, ["#64a640", "#438532", "#adb050", "#30652b", "#879744"]);
    const stipe = nuit ? ["#262426", "#3d3a3a", "#57514c"] : met === "pluie" ? ["#4e443a", "#6f6253", "#93826c"] : ["#5e4f40", "#8c7862", "#bca684"];
    const herbe = nuit ? ["#3b4a35", "#2c3a2a"] : ph === "coucher" ? ["#a09048", "#76703a"] : met === "pluie" ? ["#76884a", "#55683a"] : sa === "hiver" ? ["#a3a25a", "#7f8442"] : ["#8fa44c", "#64803a"];
    const rocher = nuit ? ["#6a6662", "#55514e", "#3f3c3a", "#2c2a29"] : met === "pluie" ? ["#9c948c", "#7a7068", "#5a524c", "#3e3833"] : ["#c9beb2", "#9b8e81", "#6e635a", "#4b423b"];
    return { c, mer, lagon, sable, palmes, stipe, herbe, rocher, nuit, ph, met, sa, sp, decor, temps, sec: nuit ? ["#5a5040", "#433a2e"] : ["#b89c5c", "#8a6f3e"],
      noix: nuit ? ["#4a3a2a", "#2a2018", "#3e4a2c", "#28321c"] : ["#9a7344", "#5e4022", "#93a648", "#56702a"] };
  }
  const melange = D.melange;

  // Position du soleil (de 6 h à 21 h) ou de la lune (de 21 h à 6 h), dans les coordonnées 1000 × 500 de la scène
  function astrePos(e) {
    const h = e.ciel.heure;
    if (e.ciel.phase === "nuit") {
      const k = ((h + 24 - 21) % 24) / 9;
      return { x: (12 + k * 76) * 10, y: (46 - Math.sin(Math.PI * k) * 19) * 5, soleil: false, haut: Math.sin(Math.PI * k) };
    }
    const k = Math.min(1, Math.max(0, (h - 6) / 15));
    return { x: (9 + k * 82) * 10, y: (50 - Math.sin(Math.PI * k) * 23) * 5, soleil: true, haut: Math.sin(Math.PI * k) };
  }
  // Un seul vent pour toute l'île : sens (-1 vers la gauche, 1 vers la droite) et force (0 à 1) selon la météo
  // (plus fort sous la pluie et pendant la saison des tempêtes, plus calme la nuit) ; il tourne d'une heure à l'autre.
  // Palmes, herbes des dunes, pluie et nuages le suivent tous (variables CSS --vd et --vf sur .phb-decor).
  function vent(e) {
    let f = { soleil: .3, arc: .35, nuages: .5, pluie: .8 }[e.ciel.meteo] || .35;
    if (e.ciel.temps === "orage" || e.ciel.temps === "vent") f += .45;              // orage et grand vent : ça souffle fort
    if (e.ciel.phase === "nuit") f -= .1;
    const d = N.alea(Math.floor(Date.now() / 3.6e6) % 100000)() < .5 ? -1 : 1;
    return { d, f: Math.round(Math.max(.1, Math.min(1, f)) * 20) / 20 };
  }
  // D'où vient la lumière sur Philibert (en x, y % de la scène) : direction du soleil ou de la lune, force selon la
  // hauteur de l'astre et la météo, teinte chaude le jour, orangée à l'aube et au coucher, bleutée sous la lune.
  // Arrondie (10°, 0,05) pour ne pas redessiner Philibert à chaque petit pas.
  function lumierePerso(e, x, y) {
    const S = astrePos(e), met = e.ciel.meteo, ph = e.ciel.phase;
    // la nuit, lanterne allumée et Philibert tout près : c'est elle qui l'éclaire (lumière chaude, de côté)
    if (ph === "nuit" && e.lumiere && Math.abs(x - 31.4) < 18) {
      const a = Math.round(Math.atan2(75.2 - y, 31.4 - x) * 180 / Math.PI / 10) * 10;
      return { a, k: Math.round((.45 - Math.abs(x - 31.4) / 18 * .25) * 20) / 20, c: "#ffc27a" };
    }
    const a = Math.round(Math.atan2(S.y - y * 5, S.x - x * 10) * 180 / Math.PI / 10) * 10;
    let k = S.soleil ? .3 + .45 * S.haut : .26;
    k *= met === "pluie" ? .4 : met === "nuages" ? .6 : 1;
    const c = ph === "nuit" ? "#b8ccff" : ph === "coucher" || ph === "aube" ? "#ffb27a" : "#fff4d6";
    return { a, k: Math.round(k * 20) / 20, c };
  }
  // Phase réelle de la Lune (mois synodique de 29,53 jours depuis la nouvelle lune du 6 janvier 2000)
  function phaseLune() {
    const p = ((Date.now() / 86400000 - 10962.76) / 29.530589) % 1;
    return p < 0 ? p + 1 : p;
  }

  function etoiles() {
    let s = "";
    for (let i = 0; i < 64; i++) {
      const x = (i * 379 + 97) % 1000 / 10, y = (8 + (i * i * 53 + i * 29) % 215) / 5, g = i % 7 === 0, f = i % 3 === 0;
      s += `<i class="phb-etoile${g ? " g" : f ? " f" : ""}" style="left:${x}%;top:${y}%;animation-delay:-${(i * .37) % 4}s${i % 5 === 0 ? ";background:#ffe9c4" : i % 4 === 0 ? ";background:#d6e4ff" : ""}"></i>`;
    }
    for (let i = 0; i < 90; i++) {                    // poussière d'étoiles très fines (plus serrée le long de la Voie lactée)
      const x = (i * 613 + 53) % 1000 / 10, v = ((i * i * 31 + i * 17) % 100) / 100, y = 3 + (i % 3 ? v * 40 : 10 + v * 16);
      s += `<i class="phb-etoile m" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;animation-delay:-${(i * .53) % 6}s;animation-duration:${(3 + i % 5).toFixed(0)}s"></i>`;
    }
    return `<div class="phb-l phb-etoiles" aria-hidden="true"><i class="phb-voie"></i>${s}</div>`;
  }
  function astre(e, P, S) {
    if (!S.soleil) {
      const p = phaseLune(), k = Math.cos(2 * Math.PI * p), r = 15, cx = 30, cy = 30, rx = Math.abs(k) * r;
      const croit = p < .5;
      const eclaire = `M${cx} ${cy - r} A${r} ${r} 0 0 ${croit ? 1 : 0} ${cx} ${cy + r} A${rx.toFixed(2)} ${r} 0 0 ${croit ? (k > 0 ? 0 : 1) : (k > 0 ? 1 : 0)} ${cx} ${cy - r} Z`;
      const lum = (1 - k) / 2;
      return `<div class="phb-astre phb-lune" style="left:${S.x / 10}%;top:${S.y / 5}%" aria-hidden="true">
        <svg viewBox="0 0 60 60"><defs><radialGradient id="phbd-lh"><stop offset="0" stop-color="#f4f1d6" stop-opacity="${(.12 + lum * .3).toFixed(2)}"/><stop offset="1" stop-color="#f4f1d6" stop-opacity="0"/></radialGradient>
          <radialGradient id="phbd-ld" cx=".42" cy=".38" r=".7"><stop offset="0" stop-color="#fbf9ee"/><stop offset=".7" stop-color="#e8e3cc"/><stop offset="1" stop-color="#cfc8ae"/></radialGradient>
          <clipPath id="phbd-lc"><path d="${eclaire}"/></clipPath></defs>
          <circle cx="30" cy="30" r="30" fill="url(#phbd-lh)"/>
          <circle cx="${cx}" cy="${cy}" r="${r}" fill="#2a3552" opacity=".55"/>
          <g clip-path="url(#phbd-lc)"><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#phbd-ld)"/>
            <g fill="#b9b39c" opacity=".55"><ellipse cx="25" cy="25" rx="4.6" ry="3.6"/><ellipse cx="33" cy="23" rx="3.4" ry="2.6"/><ellipse cx="34.4" cy="31.6" rx="4" ry="3.2"/><ellipse cx="26.6" cy="34" rx="2.6" ry="2"/><circle cx="31" cy="40" r="1.4"/></g>
            <circle cx="29" cy="41.4" r="1" fill="#fff" opacity=".5"/></g></svg></div>`;
    }
    const bas = P.ph !== "jour";
    const coeur = bas ? ["#fff4dc", "#ffcf8a", "#ff9a52"] : ["#fffef8", "#fff6d2", "#ffe9a0"];
    return `<div class="phb-astre phb-soleil" style="left:${S.x / 10}%;top:${S.y / 5}%" aria-hidden="true">
      <svg viewBox="0 0 60 60"><defs><radialGradient id="phbd-sh"><stop offset="0" stop-color="${coeur[1]}" stop-opacity=".75"/><stop offset=".35" stop-color="${coeur[2]}" stop-opacity=".3"/><stop offset="1" stop-color="${coeur[2]}" stop-opacity="0"/></radialGradient>
        <radialGradient id="phbd-sd"><stop offset="0" stop-color="${coeur[0]}"/><stop offset=".75" stop-color="${coeur[1]}"/><stop offset="1" stop-color="${coeur[2]}"/></radialGradient></defs>
        <circle cx="30" cy="30" r="30" fill="url(#phbd-sh)"/><circle cx="30" cy="30" r="9.5" fill="url(#phbd-sd)"/></svg></div>`;
  }
  let gouttesHtml = "";
  function gouttes() {
    if (gouttesHtml) return gouttesHtml;
    let d = "", d2 = "";
    for (let i = 0; i < 190; i++) {
      const x = (i * 613 + 41) % 1000, y = (i * i * 37 + i * 11) % 500, l = 14 + (i * 7) % 16;
      for (const dy of [0, 500]) { const _s = `M${x} ${y + dy} l0 ${l} `; if (i % 3) d += _s; else d2 += _s; }
    }
    return (gouttesHtml = `<path d="${d}" stroke="#dfe8f2" stroke-opacity=".42" stroke-width="1.2" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
      <path d="${d2}" stroke="#ffffff" stroke-opacity=".6" stroke-width="1.6" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`);
  }
  const COUL_NUAGE = {
    jour: { haut: "#ffffff", milieu: "#eef2f7", bas: "#a9b8c9" }, nuages: { haut: "#f4f6f8", milieu: "#d6dde5", bas: "#8e9dad" },
    pluie: { haut: "#a3acb5", milieu: "#86909a", bas: "#5a6570", flou: 2.2 }, rose: { haut: "#ffe4cc", milieu: "#f2b8a6", bas: "#86698a" },
    nuit: { haut: "#53668a", milieu: "#35476a", bas: "#1b2742" },
  };

  // ---- la plage : forme de l'île, et les mêmes formes agrandies pour le sable mouillé, l'écume et le lagon ----
  const ILE = "M108 500 C138 404 262 352 470 342 C560 338 640 340 702 352 C800 372 868 418 894 500 Z";
  const PLAGE = "M108 500 C138 404 262 352 470 342 C560 338 640 340 702 352 C800 372 868 418 894 500";   // le bord seul (pour les traits)
  const autour = (sx, sy) => `transform="translate(500 500) scale(${sx} ${sy}) translate(-500 -500)"`;
  const ILE_S = [[[108, 500], [138, 404], [262, 352], [470, 342]], [[470, 342], [560, 338], [640, 340], [702, 352]], [[702, 352], [800, 372], [868, 418], [894, 500]]];
  // écume : petites taches irrégulières semées le long du contour agrandi (sx, sy), plus serrées là où la vague se brise
  function ecume(sx, sy, k, n) {
    const r = N.alea(Math.round(sx * 1000)), L = [];
    for (let i = 0; i < n; i++) {
      const u = i / n * 3, s = ILE_S[Math.min(2, Math.floor(u))], p = N.bz(s, u - Math.floor(u));
      const x = 500 + (p[0] - 500) * sx + (r() - .5) * 8, y = 500 + (p[1] - 500) * sy + (r() - .5) * 3;
      if (y > 498) continue;
      const rx = (2 + r() * 9) * k, ry = (.8 + r() * 1.8) * k;
      L.push(`M${(x - rx).toFixed(1)} ${y.toFixed(1)} a${rx.toFixed(1)} ${ry.toFixed(1)} 0 1 0 ${(2 * rx).toFixed(1)} 0 a${rx.toFixed(1)} ${ry.toFixed(1)} 0 1 0 ${(-2 * rx).toFixed(1)} 0 Z`);
    }
    return L.join(" ");
  }

  // touffes d'herbe des dunes (avec épis), liseron de mer (feuilles en cœur, fleurs roses) : plantes des vraies plages
  function herbes(P, x, y, n, graine) {
    const r = N.alea(graine);
    let d = "", d2 = "", epis = "";
    for (let i = 0; i < n; i++) {
      const bx = x + (r() - .5) * 26, h = 14 + r() * 22, pen = (r() - .5) * 20;
      const seg = `M${bx.toFixed(1)} ${y} q${(pen * .3).toFixed(1)} ${(-h * .6).toFixed(1)} ${pen.toFixed(1)} ${(-h).toFixed(1)} `;
      { const _s = seg; if (i % 2) d += _s; else d2 += _s; }
      if (i % 4 === 1) epis += `M${(bx + pen).toFixed(1)} ${(y - h).toFixed(1)} l${(pen * .1).toFixed(1)} -7 `;
    }
    return `<path d="${d2}" stroke="${P.herbe[1]}" stroke-width="2" fill="none" stroke-linecap="round"/><path d="${d}" stroke="${P.herbe[0]}" stroke-width="1.7" fill="none" stroke-linecap="round"/>
      <path d="${epis}" stroke="${P.nuit ? "#5a5640" : "#c9b46a"}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  }
  function liseron(P, x0, y0, x1, y1, graine) {
    const r = N.alea(graine);
    let tige = `M${x0} ${y0} C${(x0 * 2 + x1) / 3} ${y0 - 10} ${(x0 + x1 * 2) / 3} ${y1 + 10} ${x1} ${y1}`, f = "", fl = "";
    for (let i = 1; i < 9; i++) {
      const t = i / 9, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t + Math.sin(t * Math.PI * 2) * 4, s = 4 + r() * 3;
      f += `M${x.toFixed(1)} ${(y - 1).toFixed(1)} c${-s} ${-s * 1.2} ${-s * .4} ${-s * 2} 0 ${-s * 1.1} c${s * .4} ${-s * .9} ${s} ${-s * .1} 0 ${s * 1.1} Z `;
      if (i % 3 === 1 && !P.nuit) fl += `<g transform="translate(${(x + 6).toFixed(1)} ${(y - 2).toFixed(1)})"><path d="M0 0 l-4 -6 q4 -3 8 0 Z" fill="#c95aa8"/><ellipse cx="0" cy="-6" rx="4.6" ry="1.8" fill="#e27cc4"/><circle cx="0" cy="-6" r="1" fill="#fff4c0"/></g>`;
    }
    return `<path d="${tige}" stroke="${P.nuit ? "#3a3a2a" : "#7c6a3a"}" stroke-width="1.4" fill="none"/><path d="${f}" fill="${P.nuit ? "#2f4632" : "#5f9a3e"}" stroke="${P.nuit ? "#243626" : "#3f7a2c"}" stroke-width=".6"/>${fl}`;
  }

  // ---- décor de saison du calendrier (D5, choisis en quatre tours de propositions) ----
  // Dessins faits en unités locales (repère 160 × 100 des planches), placés sur l'île par translate + scale.
  // printemps : buisson d'hibiscus aux trois couleurs (rouge, rose, jaune au cœur rouge) ; été : la grande et la petite
  // étoile de mer en relief, dollar des sables, coquillages ; saison des pluies : sable criblé de gouttes, flaque (ronds
  // quand il pleut), noix de coco qui germe, laisse de mer ; saison fraîche : branche de bois flotté blanchie aux veines
  // adoucies. La nuit, le groupe est assombri (classe phb-s-nuit).
  const DecorSaison = (() => {
    const INC = 'style="mix-blend-mode:overlay"';
    let tx = () => "";
    const coqS = {
      st: (x, y, s = 1, k = "#f4b8a0", c = "#c97f68") => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-9 0 C-10 -12 10 -12 9 0 Z" fill="${k}"/>${[-8, -4, 0, 4, 8].map(a => `<path d="M0 0 L${a * .9} ${-10 + Math.abs(a) * .3}" stroke="${c}" stroke-width=".9"/>`).join("")}<path d="M-3 0 h6 l-1 2.4 h-4 Z" fill="${c}"/><path d="M-6 -6 q3 -3 6 -3.4" stroke="#fff" stroke-width=".8" opacity=".5" fill="none"/></g>`,
      rose: (x, y, s = 1, k = "#ffd6e0") => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-7 0 C-7 -9 7 -9 7 0 Z" fill="${k}" stroke="#d8a0b0" stroke-width=".6"/><path d="M-4 0 v-5 M0 0 v-6.4 M4 0 v-5" stroke="#e8b0c0" stroke-width=".7"/></g>`,
      galet: (x, y, s = 1, k = "#eae4da") => `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cx="0" cy="-2.4" rx="5" ry="3" fill="${k}"/><ellipse cx="-1.4" cy="-3.6" rx="2.2" ry=".9" fill="#fff" opacity=".6"/><ellipse cx="0" cy="-1" rx="4.6" ry="1.4" fill="#000" opacity=".08"/></g>`,
    };
    const DEFS_SAISON = `<linearGradient id="phbs-bf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e8e2d6"/><stop offset=".6" stop-color="#bdb3a2"/><stop offset="1" stop-color="#8a8070"/></linearGradient>
      <radialGradient id="phbs-co" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#9a6a3a"/><stop offset=".7" stop-color="#6a4020"/><stop offset="1" stop-color="#4a2a12"/></radialGradient>
      <radialGradient id="phbs-fl" cx=".5" cy=".5" r=".6"><stop offset="0" stop-color="#8ad0e0"/><stop offset="1" stop-color="#5aa8c0"/></radialGradient>
      <linearGradient id="phbs-fl1" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#2f6a30"/><stop offset="1" stop-color="#6aae52"/></linearGradient><linearGradient id="phbs-fl2" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#1f4a24"/><stop offset="1" stop-color="#3c7d3a"/></linearGradient>
      <radialGradient id="phbs-do" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#f8f0e0"/><stop offset="1" stop-color="#d8c8a8"/></radialGradient><radialGradient id="phbs-et" cx=".5" cy=".5" r=".6"><stop offset="0" stop-color="#c84a20"/><stop offset="1" stop-color="#f08a4a"/></radialGradient>`;
    function feuillesD(cx, cy, rx, ry, n, graine) {
      let r = graine; const al = () => ((r = (r * 16807) % 2147483647) / 2147483647);
      let fond = "", devant = "";
      for (let i = 0; i < n; i++) {
        const a = Math.PI * (.05 + .9 * al()), dd = .3 + .7 * al(), x = cx + Math.cos(a) * rx * dd, y = cy - Math.sin(a) * ry * dd, ang = (al() - .5) * 140 - 90 + (x - cx) * .8, L = 9.5 + al() * 5, loin = al() < .4;
        let dents = `M0 0`; for (let k = 1; k <= 6; k++) { const t = k / 6, w = Math.sin(Math.PI * t) * L * .38; dents += ` L${(w + (k % 2 ? .5 : 0)).toFixed(1)} ${(-L * t).toFixed(1)}`; }
        for (let k = 5; k >= 0; k--) { const t = k / 6, w = Math.sin(Math.PI * t) * L * .38; dents += ` L${(-w - (k % 2 ? .5 : 0)).toFixed(1)} ${(-L * t).toFixed(1)}`; }
        const g = `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${ang.toFixed(0)})"><path d="${dents} Z" fill="${loin ? "url(#phbs-fl2)" : "url(#phbs-fl1)"}" stroke-linejoin="round"/><path d="M0 0 V${-L * .9} M0 ${-L * .35} l${L * .2} ${-L * .18} M0 ${-L * .35} l${-L * .2} ${-L * .18} M0 ${-L * .6} l${L * .16} ${-L * .14} M0 ${-L * .6} l${-L * .16} ${-L * .14}" stroke="#2a5a2a" stroke-width=".35" fill="none"/></g>`;
        if (loin) fond += g; else devant += g;
      }
      return fond + devant;
    }
    function hibiscusD(x, y, s, r, k, k2, d = 0, kc = null) {
      const id = "h" + Math.round(x * 10 + y);
      const pet = [0, 72, 144, 216, 288].map(a => `<g transform="rotate(${a})"><path d="M0 0 C-6 -2 -8.4 -10 -4.4 -14 C-2.4 -15.6 -.8 -14.6 0 -15.4 C1.4 -16 3.6 -15 5 -12 C8 -8 6 -2 0 0 Z" fill="url(#phbs-${id})"/>
        <path d="M0 0 L-1 -12 M0 0 L-4 -10 M0 0 L3 -10 M0 -6 l-2 -4 M0 -6 l2 -4" stroke="${k2}" stroke-width=".35" opacity=".5"/></g>`).join("");
      return `<defs><radialGradient id="phbs-${id}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="15"><stop offset="0" stop-color="${kc || k2}"/><stop offset=".3" stop-color="${k}"/><stop offset="1" stop-color="${k}" stop-opacity=".9"/></radialGradient></defs>
        <g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><g class="phb-s-fleur" style="animation-delay:-${d}s">${pet}<circle r="2.6" fill="${k2}"/>
        <path d="M0 0 C3 -4 7 -8 11 -11" stroke="#f6e0e4" stroke-width="1" fill="none"/>${[[10, -10.6], [11.6, -11.6], [10.8, -12.2], [12, -10.4]].map(([u, v]) => `<circle cx="${u}" cy="${v}" r=".8" fill="#ffd23a"/>`).join("")}<circle cx="11.4" cy="-11" r="1" fill="#e0402a"/></g></g>`;
    }
    const buissonD = (cx, cy, rx, ry, n, g) => `<ellipse cx="${cx}" cy="${cy + 2}" rx="${rx + 6}" ry="5" fill="#3b2a12" opacity=".18"/><path d="M${cx - rx} ${cy} C${cx - rx} ${cy - ry * 1.1} ${cx + rx} ${cy - ry * 1.1} ${cx + rx} ${cy} Z" fill="#1f4f26"/><g class="phb-s-vent">${feuillesD(cx, cy, rx, ry, n, g)}</g>`;
    const COULS = [["#e2364f", "#9a1030", null], ["#f05a78", "#9a1030", null], ["#f6c83a", "#c8302a", "#c8302a"]];
    const fleurs3 = (pos) => pos.map(([x, y, sc, r, c], i) => { const [k, k2, kc] = COULS[c]; return hibiscusD(x, y, sc, r, k, k2, i * .7, kc); }).join("");
    const boutonK = (x, y, s, r, k) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><path d="M0 0 C-2 -4 -1.4 -9 0 -11 C1.4 -9 2 -4 0 0 Z" fill="${k}"/><path d="M0 0 C-2.4 -2 -2.6 -4 -2 -5 M0 0 C2.4 -2 2.6 -4 2 -5" stroke="#3c7d3a" stroke-width="1.2" fill="none"/></g>`;
    const fanee = (x, y, r, k = "#b8304a") => `<g transform="translate(${x} ${y}) rotate(${r}) scale(.5)" opacity=".8">${[0, 72, 144, 216, 288].map(a => `<path transform="rotate(${a})" d="M0 0 C-5 -2 -6 -8 -3 -10 C0 -11 3 -9 0 0 Z" fill="${k}"/>`).join("")}</g>`;
    const P3 = [[58, 58, .9, -20, 0], [84, 48, 1, 10, 2], [106, 62, .9, 30, 1], [70, 72, .8, -40, 2], [96, 76, .85, 20, 0], [46, 74, .7, -60, 1]];
    const reflets = (n, g) => { let r = g; const al = () => ((r = (r * 16807) % 2147483647) / 2147483647); return Array.from({ length: n }, () => { const x = 40 + al() * 80, y = 50 + al() * 34; return `<path d="M${x.toFixed(1)} ${y.toFixed(1)} q2 -1.4 4 -.6" stroke="#d8f0c0" stroke-width=".7" fill="none" opacity=".7"/>`; }).join(""); };
    const ombresFl = P3.map(([x, y, sc]) => `<ellipse cx="${x + 2}" cy="${y + 4}" rx="${10 * sc}" ry="${4 * sc}" fill="#0f2a14" opacity=".25"/>`).join("");
    const dollar = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cx=".6" cy="1" rx="10" ry="9" fill="#3b2a12" opacity=".15"/><ellipse rx="10" ry="9" fill="url(#phbs-do)" stroke="#c8b898" stroke-width=".5"/>
      ${[0, 72, 144, 216, 288].map(a => `<path transform="rotate(${a})" d="M0 -1.6 C-1.6 -4 -1.2 -6.6 0 -7.2 C1.2 -6.6 1.6 -4 0 -1.6 Z" fill="none" stroke="#a89878" stroke-width=".55" stroke-dasharray=".7 .5"/>`).join("")}
      ${[36, 108, 180, 252, 324].map(a => `<path transform="rotate(${a})" d="M0 -6 v1.6" stroke="#a89878" stroke-width=".6"/>`).join("")}<circle r=".8" fill="#a89878"/><path d="M-6 -5 q4 -3 9 -2" stroke="#fff" stroke-width=".7" opacity=".6" fill="none"/></g>`;
    const etoileR = (x, y, s, r) => { const L = 12, W = 4.6; let d = ""; for (let i = 0; i < 5; i++) { const a = (i * 72 - 90) * Math.PI / 180, b = a + 36 * Math.PI / 180; d += `${i ? "L" : "M"}${(Math.cos(a) * L).toFixed(1)} ${(Math.sin(a) * L).toFixed(1)} L${(Math.cos(b) * W).toFixed(1)} ${(Math.sin(b) * W).toFixed(1)} `; }
      const pts = [0, 1, 2, 3, 4].flatMap(i => [.25, .45, .65, .82].map(t => { const a = (i * 72 - 90) * Math.PI / 180, px = Math.cos(a) * L * t, py = Math.sin(a) * L * t, rr = 1.2 - t * .6; return `<circle cx="${(px + .25).toFixed(1)}" cy="${(py + .3).toFixed(1)}" r="${rr.toFixed(2)}" fill="#a8401a" opacity=".5"/><circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${rr.toFixed(2)}" fill="#f7b37a"/><circle cx="${(px - .2).toFixed(1)}" cy="${(py - .25).toFixed(1)}" r="${(rr * .4).toFixed(2)}" fill="#fff" opacity=".6"/>`; })).join("");
      return `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><g class="phb-s-bras"><path d="${d}Z" transform="translate(1 1.4)" fill="#3b2a12" opacity=".15" stroke="#3b2a12" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="${d}Z" fill="url(#phbs-et)" stroke="#e0703a" stroke-width="2.6" stroke-linejoin="round"/>${pts}<path d="M-3 -5 q2 -2 4 -1.4" stroke="#fff" stroke-width=".8" opacity=".5" fill="none"/></g></g>`; };
    const mouilleN = (cx, cy) => `<path d="M${cx - 58} ${cy} C${cx - 56} ${cy - 14} ${cx - 20} ${cy - 20} ${cx + 4} ${cy - 16} C${cx + 30} ${cy - 22} ${cx + 60} ${cy - 10} ${cx + 56} ${cy + 4} C${cx + 52} ${cy + 18} ${cx + 10} ${cy + 20} ${cx - 16} ${cy + 16} C${cx - 40} ${cy + 18} ${cx - 60} ${cy + 12} ${cx - 58} ${cy} Z" fill="#a08a5a" opacity=".18"/>
      <path class="phb-s-brille" d="M${cx - 36} ${cy - 4} q10 -2 18 0 M${cx + 10} ${cy + 6} q8 -1.6 14 0 M${cx + 30} ${cy - 8} q6 -1.4 10 0" stroke="#fff" stroke-width=".8" fill="none"/>`;
    const ombreE = (x, y, s) => `<ellipse cx="${x + 4}" cy="${y + 4}" rx="${16 * s}" ry="${6 * s}" fill="#3b2a12" opacity=".12"/>`;
    const reflE = (x, y, s) => `<path class="phb-s-brille" d="M${x - 6 * s} ${y - 6 * s} q${3 * s} -2 ${6 * s} -1" stroke="#fff" stroke-width="1" fill="none"/>`;
    const flaque = (cx, cy, rx, ry) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx + 2}" ry="${ry + 1.4}" fill="#c8a870" opacity=".5"/><ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#phbs-fl)" opacity=".85"/><path class="phb-s-brille" d="M${cx - rx * .5} ${cy - ry * .3} q${rx * .3} -2 ${rx * .6} 0" stroke="#fff" stroke-width="1" fill="none"/>`;
    const coco = (x, y, r, rot = 0) => `<g transform="translate(${x} ${y}) rotate(${rot})"><ellipse cx="1" cy="${r * .85}" rx="${r * 1.1}" ry="${r * .3}" fill="#3b2a12" opacity=".2"/><ellipse rx="${r * 1.1}" ry="${r}" fill="url(#phbs-co)"/>
      ${Array.from({ length: 10 }, (_, i) => { const a = i * .6; return `<path d="M${(Math.cos(a) * r * .8).toFixed(1)} ${(Math.sin(a) * r * .7).toFixed(1)} l${(Math.cos(a + 1) * 2).toFixed(1)} ${(Math.sin(a + 1) * 2).toFixed(1)}" stroke="#b8885a" stroke-width=".5" opacity=".6"/>`; }).join("")}
      <path d="M${-r * .5} ${-r * .6} q${r * .4} ${-r * .2} ${r * .8} 0" stroke="#fff" stroke-opacity=".25" stroke-width="1" fill="none"/></g>`;
    const laisse = (y) => `<g class="phb-s-laisse"><path d="M6 ${y} c10 -4 18 2 28 -2 c10 -4 20 2 30 -1 c12 -3 20 3 32 0 c10 -3 22 2 34 -1 c8 -2 16 1 24 0" stroke="#6a5a2a" stroke-width="3.4" fill="none" stroke-linecap="round" opacity=".8"/>
      <path d="M10 ${y + 1} c8 -2 14 1 22 -1 M70 ${y} c8 -2 16 1 24 -1 M120 ${y + 1} c6 -2 12 1 18 0" stroke="#4a6a2a" stroke-width="1.6" fill="none" opacity=".7"/>
      ${[[20, -1], [44, 0], [58, -2], [88, 1], [112, -1], [140, 0]].map(([x, d]) => `<circle cx="${x}" cy="${y + d}" r="1.6" fill="#b8842c"/>`).join("")}${[[30, 1], [100, -1]].map(([x, d]) => `<ellipse cx="${x}" cy="${y + d}" rx="2" ry="1" fill="#f4f0e8"/>`).join("")}</g>`;
    const rondsP = (pts) => pts.map(([x, y], i) => `<ellipse class="phb-s-rond" style="animation-delay:-${(i * .55).toFixed(2)}s" cx="${x}" cy="${y}" rx="4" ry="1.6" fill="none" stroke="#fff" stroke-width=".6"/>`).join("");
    const germe3 = (x, y) => `<g class="phb-s-pousse"><path d="M${x} ${y} C${x - 1} ${y - 10} ${x + 2} ${y - 18} ${x} ${y - 26}" stroke="#5a9a3a" stroke-width="1.8" fill="none"/>
      <path d="M${x} ${y - 16} C${x - 10} ${y - 21} ${x - 16} ${y - 18} ${x - 18} ${y - 13} C${x - 10} ${y - 15} ${x - 5} ${y - 15} ${x} ${y - 16} Z M${x} ${y - 22} C${x + 8} ${y - 30} ${x + 15} ${y - 28} ${x + 17} ${y - 23} C${x + 10} ${y - 24} ${x + 5} ${y - 23} ${x} ${y - 22} Z M${x} ${y - 26} C${x - 3} ${y - 32} ${x - 1} ${y - 36} ${x + 1} ${y - 38} C${x + 2} ${y - 33} ${x + 2} ${y - 29} ${x} ${y - 26} Z" fill="#6ab04a"/><path d="M${x - 4} ${y - 16.6} L${x - 14} ${y - 14} M${x + 4} ${y - 23} L${x + 13} ${y - 24}" stroke="#4a8a3a" stroke-width=".4"/></g>`;
    const creuxN = (n, g, anim = false) => { let r = g; const al = () => ((r = (r * 16807) % 2147483647) / 2147483647); let o = "";
      for (let i = 0; i < n; i++) { const x = 6 + al() * 148, y = 38 + al() * 58, k = .6 + al() * .8; if (x > 56 && x < 136 && y > 56 && y < 88) continue;
        o += `<g${anim ? ` class="phb-s-creuse" style="animation-delay:-${(al() * 2.4).toFixed(2)}s"` : ""}><ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${(1 * k).toFixed(2)}" ry="${(.55 * k).toFixed(2)}" fill="#7a5a2a" opacity=".35"/><path d="M${(x - k).toFixed(1)} ${(y + .3).toFixed(1)} q${k} ${(.6 * k).toFixed(2)} ${(2 * k).toFixed(1)} 0" stroke="#fff4d8" stroke-width=".35" fill="none" opacity=".6"/></g>`; }
      return o; };
    const boisT = (d, w, o = {}) => `<path d="${d}" stroke="#7a7062" stroke-width="${w + 1.4}" fill="none" stroke-linecap="round"/><path d="${d}" stroke="url(#phbs-bf)" stroke-width="${w}" fill="none" stroke-linecap="round"/>
      ${tx("bois") ? `<path d="${d}" stroke="url(#phbs-tb)" stroke-width="${w}" fill="none" stroke-linecap="round" ${INC} opacity="${o.tex || .7}"/>` : ""}`;
    const branche = `M22 70 C50 64 90 66 132 58`, fourche = `M96 64 C104 56 110 50 120 46`;
    const ombreB = `<path d="M24 74 C52 69 92 71 134 63 L136 66 C94 74 52 75 24 78 Z" fill="#3b2a12" opacity=".14"/>`;
    const noeuds = `<ellipse cx="70" cy="66.4" rx="2.4" ry="1.6" fill="#6a6052"/><path d="M68 66.4 q2 -1.6 4 0" stroke="#4a4438" stroke-width=".4" fill="none"/><ellipse cx="108" cy="61" rx="2" ry="1.4" fill="#6a6052"/>`;
    const veinesD = (pts, op) => pts.map(([x, y, l]) => `<path d="M${x} ${y} q${l / 2} -1 ${l} -.2" stroke="#fff" stroke-opacity="${(.55 * op).toFixed(2)}" stroke-width=".5" fill="none"/><path d="M${x + 2} ${y + 2.4} q${l / 2} -.8 ${l} -.4" stroke="#5a5244" stroke-opacity="${(.45 * op).toFixed(2)}" stroke-width=".4" fill="none"/>`).join("");
    const V = [[30, 68, 16], [52, 66, 18], [78, 66, 16], [104, 62, 18], [100, 60, 8]];
    function dessin(sa, nuit, pluieVraie, txf) {
      tx = txf || (() => "");
      const nu = (nuit ? ' class="phb-s-nuit"' : "") + `><defs>${DEFS_SAISON}${tx("bois") ? `<pattern id="phbs-tb" href="#${tx("bois")}" patternTransform="rotate(90) scale(.42)"/>` : ""}</defs`;
      if (sa === "printemps") return `<g${nu}><g transform="translate(726.4 362.7) scale(.92)">${buissonD(80, 84, 46, 40, 130, 41)}${ombresFl}${reflets(18, 7)}${fleurs3(P3)}${boutonK(62, 46, .8, -20, "#d8304a")}${boutonK(116, 70, .8, 40, "#f05a78")}${boutonK(92, 40, .7, 10, "#f6c83a")}${fanee(126, 92, 30)}${fanee(36, 93, -20, "#d8a82a")}</g></g>`;
      if (sa === "ete") return `<g${nu}><g transform="translate(622 432) scale(.62)">${mouilleN(80, 70)}${ombreE(74, 64, 1.7)}${etoileR(74, 64, 1.7, 8)}${reflE(74, 64, 1.7)}${ombreE(106, 74, .9)}${etoileR(106, 74, .9, -24)}${dollar(34, 74, 1)}${coqS.st(130, 86, .9)}${coqS.galet(120, 60, .9)}</g></g>`;
      if (sa === "automne") return `<g${nu}><g transform="translate(262 380) scale(.62)">${coco(40, 82, 9, -10)}${germe3(46, 75)}</g>
        <g transform="translate(486 420) scale(.62)">${laisse(30)}</g>
        <g transform="translate(560 412) scale(.62)"><ellipse cx="96" cy="72" rx="56" ry="20" fill="#8a6a3a" opacity=".16"/>${creuxN(46, 13)}${flaque(96, 72, 38, 13)}${pluieVraie ? rondsP([[78, 70], [90, 74], [104, 69], [116, 73], [100, 77], [84, 66], [110, 66]]) : ""}</g></g>`;
      return `<g${nu}><g transform="translate(196.8 436) scale(.6)">${ombreB}${boisT(branche, 8, { tex: .5 })}${boisT(fourche, 4, { tex: .5 })}${veinesD(V, .5)}${noeuds}${coqS.st(48, 80, .7)}${coqS.rose(100, 76, .7)}</g></g>`;
    }
    return { dessin, defs: () => DEFS_SAISON };
  })();

  // ---- décor des saisons de l'île (D5, choisis en quatre tours de propositions) ----
  // grande floraison : pétales (rose, rouge, blanc) et fleurs de frangipanier tombés, éparpillés sur toute la plage,
  // quelques pétales qui arrivent avec le vent ; saison des tempêtes : laisse de sargasses à flotteurs dorés, noix de
  // coco, coquillages rejetés, paquets d'écume ; saison des brumes : nappes de brume douces au ras du sable ; ponte des
  // tortues : traces creusées (effacées près de l'eau), nid de sable retourné fondu dans la plage, sable projeté, et la
  // nuit la tortue qui pond. Dessins des planches (repère 160 × 100) placés par translate + scale, ou tracés directement
  // en unités de l'île ; la nuit, assombris (phb-s-nuit).
  const DecorIle = (() => {
    const INC = 'style="mix-blend-mode:overlay"';
    let tx = () => "";
    const coqI = {
      st: (x, y, s = 1, k = "#f4b8a0", c = "#c97f68") => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-9 0 C-10 -12 10 -12 9 0 Z" fill="${k}"/>${[-8, -4, 0, 4, 8].map(a => `<path d="M0 0 L${a * .9} ${-10 + Math.abs(a) * .3}" stroke="${c}" stroke-width=".9"/>`).join("")}<path d="M-3 0 h6 l-1 2.4 h-4 Z" fill="${c}"/><path d="M-6 -6 q3 -3 6 -3.4" stroke="#fff" stroke-width=".8" opacity=".5" fill="none"/></g>`,
      rose: (x, y, s = 1, k = "#ffd6e0") => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-7 0 C-7 -9 7 -9 7 0 Z" fill="${k}" stroke="#d8a0b0" stroke-width=".6"/><path d="M-4 0 v-5 M0 0 v-6.4 M4 0 v-5" stroke="#e8b0c0" stroke-width=".7"/></g>`,
      bulot: (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-8 0 C-10 -8 0 -13 8 -7 C6 -2 2 1 -8 0 Z" fill="#f2dcc0" stroke="#b9987a" stroke-width=".6"/><path d="M-2 -3 q4 -6 8 -4 M-5 -2 q5 -7 11 -5" stroke="#c9a888" fill="none" stroke-width=".8"/></g>`,
      galet: (x, y, s = 1, k = "#eae4da") => `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cx="0" cy="-2.4" rx="5" ry="3" fill="${k}"/><ellipse cx="-1.4" cy="-3.6" rx="2.2" ry=".9" fill="#fff" opacity=".6"/><ellipse cx="0" cy="-1" rx="4.6" ry="1.4" fill="#000" opacity=".08"/></g>`,
    };
    const DEFS_ILE = `<radialGradient id="phbi-co" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#9a6a3a"/><stop offset=".7" stop-color="#6a4020"/><stop offset="1" stop-color="#4a2a12"/></radialGradient>
      <radialGradient id="phbi-br" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>`;
    const alea = (g) => { let r = g; return () => ((r = (r * 16807) % 2147483647) / 2147483647); };
    const frangi = (x, y, s, r) => `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${r.toFixed(0)}) scale(${s.toFixed(2)})">${[0, 72, 144, 216, 288].map(a => `<path transform="rotate(${a})" d="M0 0 C-1 -4 1 -9 5 -9 C6 -6 4 -2 0 0 Z" fill="#fbf8ee" stroke="#e8dcc0" stroke-width=".3"/>`).join("")}<circle r="2.4" fill="#f4c83a"/><circle r="1.2" fill="#f8a830"/></g>`;
    const petaleSol = (x, y, r, k) => `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${r.toFixed(0)})" d="M0 0 C-3 -1 -4 -5 -1.6 -6.4 C.8 -7 2.4 -4.6 0 0 Z" fill="${k}" opacity=".9"/>`;
    const hibTombe = (x, y, s, r) => `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${r.toFixed(0)}) scale(${s.toFixed(2)})"><ellipse cx=".6" cy="1" rx="7" ry="3" fill="#3b2a12" opacity=".12"/>${[0, 72, 144, 216, 288].map(a => `<path transform="rotate(${a}) scale(1 .6)" d="M0 0 C-4 -1.6 -5 -7 -2 -8.4 C0 -9 2.4 -7 0 0 Z" fill="#e2364f"/>`).join("")}<circle r="1.4" fill="#8d1028"/></g>`;
    const sargasse = (x0, y0, L, g) => { const r = alea(g); let o = ""; for (let i = 0; i < L / 3; i++) { const x = x0 + i * 3 + (r() - .5) * 2, y = y0 + Math.sin(i * .7) * 2 + (r() - .5) * 2;
      o += `<path d="M${x.toFixed(1)} ${y.toFixed(1)} c${(r() * 3).toFixed(1)} -2 ${(r() * 5).toFixed(1)} -1 ${(4 + r() * 3).toFixed(1)} ${(r() * 2 - 1).toFixed(1)}" stroke="${r() < .5 ? "#8a6a2a" : "#6a5220"}" stroke-width="${(1.6 + r() * 1.4).toFixed(1)}" fill="none" stroke-linecap="round"/>`; if (r() < .35) o += `<circle cx="${(x + 2).toFixed(1)}" cy="${(y - 1).toFixed(1)}" r=".9" fill="#c8a040"/>`; }
      return o; };
    const sargasseF = (x0, y0, L, g) => `<path d="M${x0} ${y0 + 2} q${L / 2} 3 ${L} 0" stroke="#3b2a12" stroke-width="6" opacity=".1" fill="none" stroke-linecap="round"/>` + sargasse(x0, y0, L, g) + sargasse(x0 + 2, y0 + 2, L - 6, g + 5) + (() => { const r = alea(g + 9); let o = ""; for (let i = 0; i < L / 4; i++) o += `<circle cx="${(x0 + r() * L).toFixed(1)}" cy="${(y0 - 1 + r() * 4).toFixed(1)}" r="${(.7 + r() * .6).toFixed(1)}" fill="#d8b04a"/>`; return o; })();
    const ecumeTas = (x, y, s) => `<g class="phb-i-ecume">${[[0, 0, 4], [5, 1, 3], [-4, 1.4, 2.6], [2, -2, 2.4], [8, -1, 2]].map(([u, v, rr]) => `<circle cx="${x + u * s}" cy="${y + v * s}" r="${rr * s}" fill="#fff" opacity=".85"/><circle cx="${x + u * s - .6}" cy="${y + v * s - .6}" r="${rr * s * .4}" fill="#fff"/>`).join("")}</g>`;
    const coco = (x, y, r, rot = 0) => `<g transform="translate(${x} ${y}) rotate(${rot})"><ellipse cx="1" cy="${r * .85}" rx="${r * 1.1}" ry="${r * .3}" fill="#3b2a12" opacity=".2"/><ellipse rx="${r * 1.1}" ry="${r}" fill="url(#phbi-co)"/><path d="M${-r * .5} ${-r * .6} q${r * .4} ${-r * .2} ${r * .8} 0" stroke="#fff" stroke-opacity=".25" stroke-width="1" fill="none"/></g>`;
    const nappeD = (y, w, d, op = .7, cls = "phb-i-brume") => `<g class="${cls}" style="animation-delay:-${d}s">${[[0, 0, 1, 7], [-.5, 2, .6, 5], [.55, -1, .5, 5], [.2, 3, .8, 6]].map(([u, v, k, h]) => `<ellipse cx="${80 + u * w}" cy="${y + v}" rx="${w * k}" ry="${h}" fill="url(#phbi-br)" opacity="${(op * (k > .7 ? 1 : .8)).toFixed(2)}"/>`).join("")}</g>`;
    function tracesC(x0, y0, x1, y1, n = 14, efface = false) {
      const pt = (t) => [x0 + (x1 - x0) * t + 16 * t * (1 - t), y0 + (y1 - y0) * t];
      let sillon = ""; for (let i = 0; i <= 20; i++) { const [x, y] = pt(i / 20); sillon += `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)} `; }
      let o = `<path d="${sillon}" stroke="#a88a52" stroke-width="5" fill="none" opacity=".22" stroke-linecap="round"/><path d="${sillon}" stroke="#fff4d8" stroke-width="1" fill="none" opacity=".35" transform="translate(-2.6 .6)"/>`;
      for (let i = 0; i < n; i++) { const t = i / (n - 1), [x, y] = pt(t), op = efface ? Math.min(1, t * 1.6) : 1;
        for (const sg of [-1, 1]) { const cx = x + sg * 7, cy = y - 1;
          o += `<g opacity="${op.toFixed(2)}"><path d="M${(cx - 2.4).toFixed(1)} ${(cy - 1).toFixed(1)} q2.4 2.6 4.8 0" stroke="#8a6a3a" stroke-width="1.5" fill="none" opacity=".5" stroke-linecap="round"/><path d="M${(cx - 2.4).toFixed(1)} ${(cy + .6).toFixed(1)} q2.4 2.6 4.8 0" stroke="#fff4d8" stroke-width=".9" fill="none" opacity=".55" stroke-linecap="round"/></g>`; } }
      return o;
    }
    const nidF = (x, y, o = {}) => `<defs><radialGradient id="phbi-nid" cx=".45" cy=".4" r=".6"><stop offset="0" stop-color="#f4e2b8"/><stop offset=".7" stop-color="#e2c690"/><stop offset="1" stop-color="#e2c690" stop-opacity="0"/></radialGradient></defs>
      <ellipse cx="${x + 2}" cy="${y + 3}" rx="22" ry="5" fill="#8a6a3a" opacity=".14"/><ellipse cx="${x}" cy="${y}" rx="22" ry="8" fill="url(#phbi-nid)"/>${tx("sable") ? `<ellipse cx="${x}" cy="${y}" rx="18" ry="6" fill="url(#${tx("sable")})" ${INC} opacity=".7"/>` : ""}
      <path d="M${x - 12} ${y - 2} q12 -5 24 0" stroke="#fff8e8" stroke-width="1" fill="none" opacity=".5"/>${(() => { const r = alea(5); let p = ""; for (let i = 0; i < (o.projete ? 26 : 10); i++) { const a = r() * Math.PI * 2, d = 14 + r() * (o.projete ? 16 : 6); p += `<circle cx="${(x + Math.cos(a) * d * 1.3).toFixed(1)}" cy="${(y + Math.sin(a) * d * .45).toFixed(1)}" r="${(.4 + r() * .7).toFixed(1)}" fill="${r() < .5 ? "#c8a870" : "#f4e2b8"}"/>`; } return p; })()}`;
    // fleurs tombées éparpillées sur la plage (grille lâche, hors de la flaque), en unités de l'île
    function fleursIle() {
      const r = alea(21); let o = ""; const cols = 12, rows = 4;
      for (let i = 0; i < cols * rows; i++) {
        const c = i % cols, l = Math.floor(i / cols), y = 392 + (l + .15 + r() * .7) * 22, x0 = y < 420 ? 230 : 170, x1 = y < 420 ? 790 : 840, x = x0 + (c + .15 + r() * .7) * ((x1 - x0) / cols), t = r();
        if (r() < .15 || (x > 326 && x < 514 && y > 414 && y < 466)) continue;
        o += t < .24 ? frangi(x, y, 1.15 + r() * .5, r() * 360) : t < .4 ? hibTombe(x, y, 1.8 + r() * .5, r() * 360) : `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(2.1)">${petaleSol(0, 0, r() * 360, r() < .5 ? "#e2364f" : r() < .5 ? "#f27aa8" : "#fbf8ee")}</g>`;
      }
      return o + [0, 1, 2].map(i => `<g class="phb-i-petale" style="animation-delay:-${(i * 3).toFixed(1)}s"><path transform="translate(${260 + i * 170} ${404 + i * 18}) scale(2.1)" d="M0 0 C-3 -1 -4 -5 -1.6 -6.4 C.8 -7 2.4 -4.6 0 0 Z" fill="${["#f27aa8", "#fbf8ee", "#e2364f"][i]}"/></g>`).join("");
    }
    function dessin(sp, nuit, txf) {
      tx = txf || (() => "");
      const g = (c) => `<g${nuit ? ' class="phb-s-nuit"' : ""}><defs>${DEFS_ILE}</defs>${c}</g>`;
      if (sp === "floraison") return g(fleursIle());
      if (sp === "tempetes") return g(`<g transform="translate(708.8 418) scale(.8)">${sargasseF(4, 40, 150, 3)}${sargasseF(20, 46, 110, 8)}${coco(104, 56, 6, 20)}${ecumeTas(18, 38, 1)}${ecumeTas(136, 42, 1)}${coqI.st(124, 78, .8)}${coqI.rose(40, 74, .7)}${coqI.bulot(92, 84, .7)}${coqI.galet(66, 70, .8)}</g>`);
      if (sp === "brumes") return `<g opacity="${nuit ? .45 : 1}"><defs>${DEFS_ILE}</defs><g transform="translate(100 330) scale(5 1.8)">${nappeD(40, 74, 0)}${nappeD(62, 64, 5)}${nappeD(84, 78, 9, .6)}</g></g>`;
      if (sp === "tortues") return g(`${tracesC(874, 494, 812, 458, 9, true)}${nidF(800, 452, { projete: true })}`);
      return "";
    }
    return { dessin };
  })();

  // décor au sol : celui de la saison (fleurs, laisses de mer, ponte des tortues…), et des nappes de brume par temps de brume
  function solSaison(P) { return solCalendrier(P) + solIle(P); }

  function solCalendrier(P) {
    const n = P.nuit;
    if (P.sa === "printemps") return DecorSaison.dessin("printemps", n, P.met === "pluie", P.tx);
    return solCalendrierSuite(P);
  }

  function solIle(P) {
    const n = P.nuit;
    const brume = P.temps === "brume" ? DecorIle.dessin("brumes", n, P.tx) : "";
    if (!["floraison", "tempetes", "tortues"].includes(P.decor)) return brume;
    // la nuit de la ponte, la tortue est sur son nid
    return brume + DecorIle.dessin(P.decor, n, P.tx) + (P.decor === "tortues" ? `${n ? `<g transform="translate(806 446)"><ellipse rx="22" ry="13" fill="#3a4a2a"/><path d="M-14 -6 l8 -4 l12 0 l8 5 M-6 -10 l2 18 M6 -10 l-2 18" stroke="#2a3420" stroke-width="1.4" fill="none"/>
          <ellipse cx="24" cy="-2" rx="7" ry="5" fill="#4a5a36"/><path d="M-10 10 l-10 6 M10 10 l12 6 M-14 -8 l-12 -6 M14 -8 l12 -6" stroke="#3a4a2a" stroke-width="4" stroke-linecap="round"/></g>` : ""}` : "");
  }


  function solCalendrierSuite(P) {
    const n = P.nuit;
    if (P.sa === "ete" || P.sa === "automne") return DecorSaison.dessin(P.sa, n, P.met === "pluie", P.tx);
    return DecorSaison.dessin("hiver", n, P.met === "pluie", P.tx);
  }

  // La lumière de la scène, par-dessus le décor (pas sur Philibert, qui a la sienne) :
  // - un dégradé dans le sens de la lumière (mélange « lumière douce ») : côté astre plus chaud et plus clair, côté
  //   opposé plus froid ; fort à l'aube et au coucher (lumière dorée rasante), discret à midi, bleuté sous la lune ;
  // - une lueur autour du soleil (mélange « écran »), large quand il est bas ;
  // - des rais de lumière quand le soleil est bas et dégagé : faisceaux flous qui partent du soleil et respirent.
  // Atténués par les nuages, presque rien sous la pluie.
  function lumiereScene(P, S) {
    const { ph, met, nuit } = P, bas = ph === "aube" || ph === "coucher";
    const voile = met === "pluie" ? .2 : met === "nuages" ? .5 : 1;
    const chaud = nuit ? "#c8d6ff" : bas ? (ph === "aube" ? "#ffc89a" : "#ffb070") : "#fff0c8";
    const froid = nuit ? "#020818" : bas ? "#3a3a7a" : "#3a5a8a";
    const k = (nuit ? .35 : bas ? .7 : .25 + .2 * (1 - S.haut)) * voile;
    const gauche = S.x < 500;
    const rais = !nuit && met !== "pluie" && met !== "nuages" && (bas || S.haut < .55);
    const faisceaux = ["", ""];
    if (rais) {
      for (let i = 0; i < 7; i++) {
        const a = (gauche ? 20 : 160) + (gauche ? 1 : -1) * (i * 11 - 4) + (i % 2 ? 3 : -2), r = 900, d = 2.4 + (i % 3) * 1.6;
        const A = [S.x + Math.cos((a - d) * Math.PI / 180) * r, S.y + Math.sin((a - d) * Math.PI / 180) * r];
        const B = [S.x + Math.cos((a + d) * Math.PI / 180) * r, S.y + Math.sin((a + d) * Math.PI / 180) * r];
        faisceaux[i % 2] += `<path d="M${S.x.toFixed(0)} ${S.y.toFixed(0)} L${A[0].toFixed(0)} ${A[1].toFixed(0)} L${B[0].toFixed(0)} ${B[1].toFixed(0)} Z"/>`;
      }
    }
    return `<svg class="phb-l phb-lumiere" viewBox="0 0 1000 500" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="phbd-lm-d" x1="${gauche ? 0 : 1}" y1="0" x2="${gauche ? 1 : 0}" y2=".35"><stop offset="0" stop-color="${chaud}"/><stop offset=".55" stop-color="${chaud}" stop-opacity=".25"/><stop offset="1" stop-color="${froid}"/></linearGradient>
        <radialGradient id="phbd-lm-g" gradientUnits="userSpaceOnUse" cx="${S.x.toFixed(0)}" cy="${S.y.toFixed(0)}" r="${bas ? 520 : 320}"><stop offset="0" stop-color="${chaud}" stop-opacity="${((nuit ? .12 : bas ? .5 : .22) * voile).toFixed(2)}"/><stop offset="1" stop-color="${chaud}" stop-opacity="0"/></radialGradient>
      </defs>
      <rect class="phb-lm-dir" width="1000" height="500" fill="url(#phbd-lm-d)" opacity="${k.toFixed(2)}"/>
      <rect class="phb-lm-lueur" width="1000" height="500" fill="url(#phbd-lm-g)"/>
    </svg>
    ${rais ? faisceaux.map((f, i) => `<svg class="phb-l phb-rais" viewBox="0 0 1000 500" preserveAspectRatio="none" style="animation-delay:-${i * 4.5}s" aria-hidden="true">
      <defs><radialGradient id="phbd-lm-r${i}" gradientUnits="userSpaceOnUse" cx="${S.x.toFixed(0)}" cy="${S.y.toFixed(0)}" r="760"><stop offset="0" stop-color="${chaud}" stop-opacity="${bas ? .34 : .2}"/><stop offset="1" stop-color="${chaud}" stop-opacity="0"/></radialGradient>
        <filter id="phbd-lm-f${i}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="7"/></filter></defs>
      <g fill="url(#phbd-lm-r${i})" filter="url(#phbd-lm-f${i})">${f}</g></svg>`).join("") : ""}`;
  }

  function decor(e) {
    const P = palette(e), { ph, met, nuit } = P;
    // matières de l'île (textures générées, js/philibert-textures.js), posées en incrustation sur les couleurs
    const TX = window.PhilibertTextures && window.PhilibertTextures.pour(false), tx = n => TX ? TX.id(n) : "";
    const CR = window.PhilibertCrabes && window.PhilibertSquelette && window.PhilibertSquelette.actif() ? window.PhilibertCrabes : null;
    const PC = window.PhilibertCocotier && window.PhilibertSquelette && window.PhilibertSquelette.actif() ? window.PhilibertCocotier : null;
    const HO = window.PhilibertVagues && window.PhilibertSquelette && window.PhilibertSquelette.actif();
    const OI = window.PhilibertOiseaux && window.PhilibertSquelette && window.PhilibertSquelette.actif() ? window.PhilibertOiseaux : null;
    const inc = 'style="mix-blend-mode:overlay"';
    const S = astrePos(e);
    const deco = new Set(e.deco || []);
    const lampe = e.lampe.possede;                  // lanterne et lampe allumées ou non : affichées par le CSS (data-lumiere, data-lampe)
    const jourSec = !nuit && met !== "pluie";
    const ombres = jourSec && met !== "nuages";                  // ombres portées nettes seulement au soleil
    const long = 40 + 140 * (1 - S.haut);
    const lumD = S.x > 500 ? 1 : -1;
    const lune = phaseLune(), luneVisible = nuit && (1 - Math.cos(2 * Math.PI * lune)) / 2 > .25;
    const scintille = met !== "pluie" && (!nuit || luneVisible);
    // la nuit, la lumière de la lune sur l'eau (selon sa phase et les nuages) : dessinée par le calque de houle
    const forceLune = nuit && luneVisible && met !== "pluie" ? +(((1 - Math.cos(2 * Math.PI * lune)) / 2) * (met === "nuages" ? .55 : 1)).toFixed(2) : 0;
    const nuitHoule = nuit && HO;
    const r = N.alea(17);
    // nuages : plus petits et plus plats vers l'horizon (perspective)
    const nbNuages = met === "pluie" ? 7 : met === "nuages" ? 6 : 3;
    const V = vent(e);
    // effets de météo (étoiles filantes, orage, coups de vent, brume du matin… : js/philibert-meteo.js)
    const MT = window.PhilibertMeteo ? window.PhilibertMeteo.calques({ ph, met, temps: P.temps, nuit, sa: P.sa, heure: e.ciel.heure, S, vf: V.f, vd: V.d }) : null;
    const mc = k => MT ? MT[k] : "";
    const cn = met === "pluie" ? COUL_NUAGE.pluie : nuit ? COUL_NUAGE.nuit : ph === "jour" ? (met === "nuages" ? COUL_NUAGE.nuages : COUL_NUAGE.jour) : COUL_NUAGE.rose;
    const nuages = Array.from({ length: nbNuages }, (_, i) => {
      const top = 9 + (i * 37) % 27, larg = 13 + (36 - top) * .5 + (i * 7) % 6;
      return `<div class="phb-nuage" style="top:${top}%;--d:${((80 + i * 27) * (1.3 - .7 * V.f)).toFixed(0)}s;--r:-${(i * 41) % 80}s;width:${larg.toFixed(1)}%;opacity:${nuit ? .7 : .96}">${N.nuage("phbd-n" + i, 101 + i * 13, { ...cn, plat: top > 22, texture: tx("nuage") })}</div>`;
    }).join("");
    // mer : texture de vagues en perspective (plus serrées et plus fines vers l'horizon)
    let crete = "", creux = "";
    for (let y = 255, k = 0; y < 500; k++, y += 3 + k * .55) {
      const ep = .5 + k * .07, len = 7 + k * 2.3;
      for (let x = -20 + r() * 30; x < 1000; x += len * (1.3 + r() * 1.7)) {
        crete += `M${x.toFixed(0)} ${y.toFixed(1)} q${(len / 2).toFixed(1)} ${(-ep * 1.3).toFixed(1)} ${len.toFixed(1)} 0 `;
        if (r() < .55) creux += `M${(x + len * .25).toFixed(0)} ${(y + ep * 1.7).toFixed(1)} h${(len * .75).toFixed(1)} `;
      }
    }
    let crete2 = "";
    for (let y = 257, k = 0; y < 500; k++, y += 3.4 + k * .6) {
      const ep = .5 + k * .07, len = 6 + k * 2;
      for (let x = r() * 60; x < 1000; x += len * (2 + r() * 2.4)) crete2 += `M${x.toFixed(0)} ${y.toFixed(1)} q${(len / 2).toFixed(1)} ${(-ep * 1.2).toFixed(1)} ${len.toFixed(1)} 0 `;
    }
    // reflets du soleil (ou de la lune) sur l'eau : une colonne de scintillements sous l'astre, plus large près de nous
    let glit = "";
    if (scintille && !nuitHoule) for (let i = 0; i < 110; i++) {
      const v = Math.pow(r(), 1.3), y = 254 + v * 236, l = 14 + v * 120, x = S.x + (r() - .5) * 2 * l * (.25 + r() * .75), w = 2 + v * 12 * r();
      glit += `M${x.toFixed(0)} ${y.toFixed(1)} h${w.toFixed(1)} `;
    }
    const coulGlit = nuit ? "#e2e8ff" : ph === "jour" ? "#fffbea" : "#ffd59a";
    const reflets = scintille && !nuitHoule ? `<div class="phb-l phb-reflets" aria-hidden="true">${Array.from({ length: 16 }, (_, i) => {
      const v = ((i * 37) % 100) / 100, x = S.x / 10 + ((i * 53) % 100 - 50) / 50 * (2 + v * 11);
      return `<i style="left:${x.toFixed(1)}%;top:${(51.5 + v * 45).toFixed(1)}%;animation-delay:-${(i * .7) % 3.4}s;${nuit ? "background:#e2e8ff;" : ""}"></i>`;
    }).join("")}</div>` : "";
    const grain = (() => {   // grains de sable (motif)
      const g = N.alea(5); let a = "", b = "";
      for (let i = 0; i < 14; i++) { const x = (g() * 23).toFixed(1), y = (g() * 17).toFixed(1); { const _s = `M${x} ${y} h.9 `; if (i % 2) a += _s; else b += _s; } }
      return `<pattern id="phbd-grain" width="23" height="17" patternUnits="userSpaceOnUse"><path d="${a}" stroke="#7a5f34" stroke-opacity=".28" stroke-width="1"/><path d="${b}" stroke="#fff" stroke-opacity=".35" stroke-width="1"/></pattern>`;
    })();
    const solFonce = melange(P.sable[2], P.lagon[2], .35);
    const ombre = (cx, cy, rx, ry, op = .2) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#3b2a12" opacity="${op}" filter="url(#phbd-flou)"/>`;
    // ombre portée à l'opposé du soleil : son sens et sa longueur dépendent de la position de l'objet par rapport au
    // soleil (courte quand il est juste au-dessus) ; plus sombre près du pied (deux couches : longue et pâle, courte et dense)
    const versOmbre = x => { const v = Math.max(-1.3, Math.min(1.3, (x - S.x) / 260)); return Math.abs(v) < .3 ? .3 * (v < 0 ? -1 : 1) : v; };
    const portee = (x, y, l, w, op = .2) => {
      if (!ombres) return "";
      const k = versOmbre(x) * l, q = (f, o) => `<path d="M${x - w} ${y} L${x + k * f - w * (1 - .3 * f)} ${y + 16 * f} L${x + k * f + w * (1 - .3 * f)} ${y + 19 * f} L${x + w} ${y + 2} Z" fill="#3b2a12" opacity="${o}" filter="url(#phbd-flou)"/>`;
      return q(1, op * .6) + q(.55, op * .7);
    };
    // ancrage des objets : une petite butte de sable qui recouvre leur pied, avec exactement le remplissage de la
    // plage (même dégradé en coordonnées de la scène, même grain, même texture) : seule son ombre et sa crête
    // éclairée la font voir ; dans l'eau, des ronds qui s'élargissent au rythme du ressac
    const butte = (x, y, r, h) => {
      const d = `M${x - r} ${y + 1} C${x - r * .55} ${y - h * 1.3} ${x + r * .55} ${y - h * 1.3} ${x + r} ${y + 1} Q${x} ${y + h * .7} ${x - r} ${y + 1} Z`;   // (dessus aplati : couvre tout le pied)
      return `<g><path d="${d}" fill="url(#phbd-sable-u)"/><path d="${d}" fill="url(#phbd-grain)"/>${tx("sable") ? `<path d="${d}" fill="url(#${tx("sable")})" ${inc} opacity="${nuit ? .35 : .5}"/>` : ""}
        <path d="M${x - r * .7} ${y - h * .45} C${x - r * .35} ${y - h * .98} ${x + r * .35} ${y - h * .98} ${x + r * .7} ${y - h * .45}" stroke="#fff" stroke-opacity="${nuit ? .06 : .2}" stroke-width=".9" fill="none"/>
        <path d="M${x - lumD * r * .9} ${y + 1} Q${x - lumD * r * .45} ${y - h * .9} ${x} ${y - h * .2} Q${x - lumD * r * .4} ${y + h * .5} ${x - lumD * r * .9} ${y + 1} Z" fill="#3b2a12" opacity=".1"/></g>`;
    };
    // matières des décorations (textures générées, js/philibert-textures.js) : un motif partagé, au besoin tourné ou
    // agrandi (motif local qui le reprend), posé en incrustation légère sur la couleur de l'objet
    const motifL = (id, nom, tr) => tx(nom) ? `<pattern id="${id}" href="#${tx(nom)}" patternTransform="${tr}"/>` : "";
    const matiere = (d, id, op = .5, attrs = "") => tx("bois") ? `<path d="${d}" fill="url(#${id})" ${inc} opacity="${(nuit ? op * .6 : op).toFixed(2)}"${attrs}/>` : "";
    const ronds = (x, y, rx, ry, k = 1) => `<g class="phb-deco-ronds">${[0, 1].map(i => `<ellipse class="phb-deco-rond" cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="none" stroke="#fff" stroke-opacity="${(nuit ? .25 : .5) * k}" stroke-width="1.2" style="animation-delay:-${(i * 3.25).toFixed(2)}s"/>`).join("")}</g>`;
    // chaque objet de déco (et la lampe) dans son groupe repéré : la boutique reprend exactement ce dessin
    const dk = (id, h) => h ? `<g data-deco="${id}">${h}</g>` : "";
    const bois = `<linearGradient id="phbd-bois" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${nuit ? "#2e241c" : "#6b4a2a"}"/><stop offset=".45" stop-color="${nuit ? "#4a3a2c" : "#a87a4a"}"/><stop offset="1" stop-color="${nuit ? "#2a2018" : "#5a3d22"}"/></linearGradient>`;
    return `
      <div class="phb-l phb-l-ciel" style="background:linear-gradient(${P.c[0]}, ${P.c[1]} 29%, ${P.c[2]} 48.5%, ${P.c[2]} 51%)"></div>
      ${nuit && met !== "pluie" ? etoiles() : ""}${forceLune ? `<div class="phb-l phb-aureole" style="--x:${(S.x / 10).toFixed(1)}%;--y:${(S.y / 5).toFixed(1)}%;--k:${forceLune}" aria-hidden="true"></div>` : ""}${met === "pluie" ? "" : astre(e, P, S)}${mc("ciel")}
      <svg class="phb-l" viewBox="0 0 1000 500" preserveAspectRatio="none" aria-hidden="true">${mc("mirage") ? `<defs>${mc("mirage")}</defs>` : ""}
        ${met === "arc" && !nuit ? `<defs><radialGradient id="phbd-arc" cx="500" cy="560" r="520" gradientUnits="userSpaceOnUse">
          <stop offset=".78" stop-color="#9b6bff" stop-opacity="0"/><stop offset=".8" stop-color="#8a5cff" stop-opacity=".35"/><stop offset=".83" stop-color="#4a8dff" stop-opacity=".4"/>
          <stop offset=".86" stop-color="#4fd06a" stop-opacity=".4"/><stop offset=".89" stop-color="#ffe45a" stop-opacity=".45"/><stop offset=".915" stop-color="#ff9a3a" stop-opacity=".42"/>
          <stop offset=".94" stop-color="#ff4a3a" stop-opacity=".38"/><stop offset=".97" stop-color="#ff4a3a" stop-opacity="0"/></radialGradient></defs>
          <rect x="0" y="0" width="1000" height="252" fill="url(#phbd-arc)"/>` : ""}
        <g${mc("mirage") ? ' filter="url(#phbm-mi)"' : ""}>
          <path d="M758 253 C786 238 816 231 842 232 C868 233 892 242 910 253 Z" fill="${melange(nuit ? "#1f3a2e" : ph === "coucher" ? "#343a30" : "#5f8a4a", P.c[2], ph === "coucher" ? .25 : .45)}"/>
          <path d="M766 253 C800 249 868 249 904 253 Z" fill="${melange(P.sable[1], P.c[2], .45)}"/>
          <g opacity=".8">${N.cocotierLoin(784, 247, 22, [melange(nuit ? "#1f3a2e" : ph === "coucher" ? "#2e3428" : "#4f7a3c", P.c[2], .4), melange(nuit ? "#2a2420" : ph === "coucher" ? "#2a2420" : "#6f5a44", P.c[2], .4)], -.15)}
            ${N.cocotierLoin(800, 244, 26, [melange(nuit ? "#1f3a2e" : ph === "coucher" ? "#2e3428" : "#4f7a3c", P.c[2], .4), melange(nuit ? "#2a2420" : ph === "coucher" ? "#2a2420" : "#6f5a44", P.c[2], .4)], .1)}
            ${N.cocotierLoin(880, 247, 20, [melange(nuit ? "#1f3a2e" : ph === "coucher" ? "#2e3428" : "#4f7a3c", P.c[2], .4), melange(nuit ? "#2a2420" : ph === "coucher" ? "#2a2420" : "#6f5a44", P.c[2], .4)], .18)}</g>
          <rect x="836" y="236" width="16" height="11" fill="${melange(nuit ? "#3b3326" : "#efe2c4", P.c[2], .35)}"/><path d="M832 237 L844 228 L856 237 Z" fill="${melange(nuit ? "#3a2420" : "#b5523c", P.c[2], .35)}"/>
          ${nuit ? `<rect x="840" y="239.5" width="4" height="4" fill="#ffd27a"/><circle cx="842" cy="241.5" r="7" fill="#ffd27a" opacity=".2"/>` : `<rect x="840" y="239.5" width="4" height="4" fill="${melange("#4a3a2a", P.c[2], .35)}"/>`}
        </g>
      </svg>
      <div class="phb-l phb-nuages" aria-hidden="true">${nuages}</div>${mc("nuages")}
      ${jourSec ? `<div class="phb-l phb-mouettes" aria-hidden="true">${[0, 1].map(i => OI
        ? `<div class="phb-mouette js" data-oiseau="vol" data-x="${[24, 66][i]}" data-y="${[28, 35][i]}">${OI.svgVol("phbd-go" + i)}</div>`
        : `<div class="phb-mouette" style="top:${22 + i * 8}%;--d:${30 + i * 9}s;--r:-${i * 11}s">${N.goeland("phbd-go" + i)}</div>`).join("")}
        <div class="phb-mouette plane" style="top:17%;--d:70s;--r:-20s">${N.fregate()}</div></div>` : ""}
      <svg class="phb-l" viewBox="0 0 1000 500" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="phbd-mer" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${melange(P.mer[0], P.c[2], .35)}"/><stop offset=".08" stop-color="${P.mer[0]}"/><stop offset="1" stop-color="${P.mer[1]}"/></linearGradient>
          <radialGradient id="phbd-lagon" cx=".5" cy=".5" r=".5"><stop offset=".62" stop-color="${P.lagon[0]}"/><stop offset=".74" stop-color="${P.lagon[1]}"/>
            <stop offset=".84" stop-color="${P.lagon[2]}" stop-opacity=".8"/><stop offset=".93" stop-color="${P.lagon[2]}" stop-opacity=".3"/><stop offset="1" stop-color="${P.lagon[2]}" stop-opacity="0"/></radialGradient>
          <filter id="phbd-caus" x="0" y="0" width="100%" height="100%"><feTurbulence type="turbulence" baseFrequency=".022 .07" numOctaves="2" seed="7" result="t"/>
            <feColorMatrix in="t" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  -7 0 0 0 1.55"/><feComposite in2="SourceGraphic" operator="in"/></filter></defs>
        <rect x="0" y="250" width="1000" height="250" fill="url(#phbd-mer)"/>
        <path d="${creux}" stroke="${P.mer[1]}" stroke-opacity=".35" stroke-width="1.2"/>
        <path d="${crete}" stroke="#fff" stroke-opacity="${nuit ? .07 : .16}" stroke-width=".9" fill="none"/>
        <path d="${glit}" stroke="${coulGlit}" stroke-opacity="${nuit ? .45 : .75}" stroke-width="1.6" stroke-linecap="round"/>
        <ellipse cx="500" cy="522" rx="490" ry="200" fill="url(#phbd-lagon)"/>
        ${tx("sable") ? `<ellipse cx="500" cy="522" rx="470" ry="186" fill="url(#${tx("sable")})" ${inc} opacity="${nuit ? .2 : .42}"/>` : ""}
        ${nuit ? "" : `<ellipse cx="500" cy="522" rx="470" ry="186" fill="#fff" opacity="${met === "pluie" ? .1 : .2}" filter="url(#phbd-caus)"/>`}
        <g fill="${P.lagon[2]}" opacity=".35"><ellipse cx="92" cy="420" rx="26" ry="6"/><ellipse cx="60" cy="455" rx="34" ry="8"/><ellipse cx="930" cy="430" rx="30" ry="7"/><ellipse cx="955" cy="470" rx="22" ry="6"/></g>
        <path d="M0 251 H1000" stroke="${P.c[2]}" stroke-opacity=".7" stroke-width="2"/>
      </svg>
      ${tx("eau") ? [["loin", 252, 70, .6, .55], ["pres", 318, 182, 2.2, 2.4]].map(([k, y, h, sx, sy]) => `<svg class="phb-l phb-mer-tex ${k}" viewBox="0 0 1120 500" preserveAspectRatio="none" aria-hidden="true">
        <defs><pattern id="phbd-eau-${k}" href="#${tx("eau")}" patternTransform="scale(${sx} ${sy})"/></defs><rect x="0" y="${y}" width="1120" height="${h}" fill="url(#phbd-eau-${k})"/></svg>`).join("") : ""}
      <div class="phb-l phb-horizon" style="--brume:${P.c[2]};--k:${met === "pluie" ? .75 : met === "nuages" ? .55 : nuit ? .3 : .42}" aria-hidden="true"></div>
      ${reflets}
      <svg class="phb-l phb-miroite" viewBox="0 0 1000 500" preserveAspectRatio="none" aria-hidden="true"><path d="${crete2}" stroke="#fff" stroke-opacity="${nuit ? .1 : .26}" stroke-width="1" fill="none"/></svg>
      ${HO ? `<canvas class="phb-l phb-houle" data-houle data-crete="${nuit ? "#c8d7ff" : ph === "jour" ? "#ffffff" : "#ffe2c4"}" data-creux="${P.mer[1]}" data-ecume="${nuit ? "#dce6ff" : "#ffffff"}"${nuit ? ` data-nuit data-lune="${S.x.toFixed(0)},${S.y.toFixed(0)},${forceLune}"${deco.has("phare") ? ' data-phare="55,267,338"' : ""}` : ""} aria-hidden="true"></canvas>` : ""}
      ${mc("mer")}<svg class="phb-l phb-ecume${HO ? " sync" : ""}" viewBox="0 0 1000 500" preserveAspectRatio="none" aria-hidden="true">
        <path d="${ILE}" ${autour(1.028, 1.085)} fill="#effcf8" opacity=".35"/>
        <path d="${ecume(1.026, 1.08, 1, 150)}" fill="#fff" opacity="${nuit ? .5 : .9}"/>
        <path d="${ecume(1.05, 1.16, .6, 90)}" fill="#fff" opacity="${nuit ? .25 : .5}"/>
      </svg>
      <svg class="phb-l" viewBox="0 0 1000 500" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="phbd-sable" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.sable[0]}"/><stop offset=".55" stop-color="${P.sable[1]}"/><stop offset="1" stop-color="${P.sable[2]}"/></linearGradient>
          <radialGradient id="phbd-dune"><stop offset="0" stop-color="#fff" stop-opacity="${nuit ? .08 : .38}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
          <linearGradient id="phbd-flaque" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${nuit ? "#3a5a78" : melange(P.c[2], "#ffffff", .2)}"/><stop offset=".5" stop-color="${P.lagon[1]}"/><stop offset="1" stop-color="${P.lagon[2]}"/></linearGradient>
          <radialGradient id="phbd-cail" cx=".38" cy=".3" r=".75"><stop offset="0" stop-color="${P.rocher[0]}"/><stop offset="1" stop-color="${P.rocher[2]}"/></radialGradient>
          <radialGradient id="phbd-halo"><stop offset="0" stop-color="#ffd27a" stop-opacity=".55"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient>
          ${bois}${grain}
          ${motifL("phbd-m-bois", "bois", "translate(2 0)")}${motifL("phbd-m-toile", "toile", "scale(3.2)")}${motifL("phbd-m-corde", "corde", "scale(.7)")}${motifL("phbd-m-verre", "verre", "scale(.6)")}
          <linearGradient id="phbd-sable-u" gradientUnits="userSpaceOnUse" x1="0" y1="338" x2="0" y2="500"><stop offset="0" stop-color="${P.sable[0]}"/><stop offset=".55" stop-color="${P.sable[1]}"/><stop offset="1" stop-color="${P.sable[2]}"/></linearGradient>
          <filter id="phbd-flou" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="3"/></filter></defs>
        <path d="${ILE}" ${autour(1.014, 1.04)} fill="${solFonce}"/>
        <path d="${ILE}" ${autour(1.014, 1.04)} fill="#fff" opacity="${nuit ? .04 : .12}"/>
        <path d="${ILE}" fill="url(#phbd-sable)"/>
        <path d="${ILE}" fill="url(#phbd-grain)"/>
        ${tx("sable") ? `<path d="${ILE}" fill="url(#${tx("sable")})" ${inc} opacity="${nuit ? .35 : .5}"/>` : ""}
        <g class="phb-ressac">
          <path class="phb-sable-mouille" d="${PLAGE}" fill="none" stroke="${solFonce}" stroke-width="26"/>
          <g class="phb-lame"><path d="${PLAGE}" fill="none" stroke="${P.lagon[0]}" stroke-opacity="${nuit ? .3 : .55}" stroke-width="11"/>
            <path d="${PLAGE}" ${autour(.992, .984)} fill="none" stroke="#fff" stroke-opacity="${nuit ? .35 : .85}" stroke-width="1.8" stroke-dasharray="9 4 16 6 5 3" stroke-linecap="round"/></g></g>
        <ellipse cx="470" cy="372" rx="300" ry="30" fill="url(#phbd-dune)"/>
        <path d="M150 470 C200 418 330 384 500 378 C640 376 760 396 846 452" stroke="#fff" stroke-opacity="${nuit ? .03 : .1}" stroke-width="14" fill="none"/>
        <path d="M150 478 C160 452 200 418 260 398 M760 404 C810 424 840 448 856 480" stroke="${nuit ? "#2f2a20" : "#7f6a3c"}" stroke-width="2.6" stroke-dasharray="7 15 3 22 10 30 4 12" fill="none" opacity=".45" stroke-linecap="round"/>
        <path d="M205 468 q18 -5 36 0 M560 478 q22 -5 44 0 M700 454 q15 -4 30 0 M330 448 q13 -4 26 0 M470 470 q12 -3 24 0" stroke="#000" stroke-opacity=".06" stroke-width="3" fill="none" stroke-linecap="round"/>
        ${[[238, 474, "#f2d3c0"], [452, 486, "#fff"], [668, 488, "#e9d2b0"], [790, 470, "#f5e6d6"], [380, 470, "#d8c8b6"]].map(([x, y, k], i) => i % 2
          ? `<ellipse cx="${x}" cy="${y}" rx="3.4" ry="2.2" fill="${nuit ? "#6a6458" : k}" stroke="#a89880" stroke-width=".6"/>`
          : `<path d="M${x - 4} ${y + 1} C${x - 4} ${y - 4} ${x + 4} ${y - 4} ${x + 4} ${y + 1} Z" fill="${nuit ? "#6a6458" : k}" stroke="#b39880" stroke-width=".6"/>`).join("")}
        ${[[176, 380, 16, 3], [806, 392, 14, 9], [742, 378, 9, 21]].map(([x, y, n, g], i) => `<g class="phb-herbe" style="animation-delay:-${(i * 1.3).toFixed(1)}s">${herbes(P, x, y, n, g)}</g>`).join("")}
        ${liseron(P, 640, 384, 760, 396, 4)}${liseron(P, 108, 470, 190, 432, 8)}
        <g class="phb-flaque${met === "pluie" ? " pluie" : ""}">
          <ellipse cx="${420}" cy="${441}" rx="${P.sa === "automne" ? 82 : 70}" ry="${P.sa === "automne" ? 19 : 17}" fill="${solFonce}" opacity=".7"/>
          <path d="M${P.sa === "automne" ? "340 442 C342 428 384 422 420 422 C458 422 500 428 500 442 C500 456 458 460 420 460 C382 460 338 456 340 442 Z" : "354 441 C356 429 390 424 420 424 C452 424 486 429 486 441 C486 453 452 457 420 457 C388 457 352 453 354 441 Z"}" fill="url(#phbd-flaque)"/>
          <path d="M372 433 q30 -6 70 -2" stroke="#fff" stroke-width="3" opacity="${nuit ? .12 : .45}" fill="none" stroke-linecap="round"/>
          <path d="M392 446 q16 -2 32 0 M440 450 q12 -2 22 0" stroke="#fff" stroke-width="1.2" opacity="${nuit ? .1 : .3}" fill="none" stroke-linecap="round"/>
          ${[[356, 444, 7, 4.6], [368, 454, 5, 3.4], [478, 448, 8, 5], [490, 438, 5.4, 3.6], [430, 459, 6, 3.4], [396, 424, 5, 3]].map(([x, y, rx, ry]) =>
            `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#phbd-cail)"/><ellipse cx="${x - rx * .3}" cy="${y - ry * .35}" rx="${rx * .35}" ry="${ry * .25}" fill="#fff" opacity="${nuit ? .1 : .35}"/>`).join("")}
        </g>
        ${ombre(652, 414, 70, 7, .3)}${portee(652, 408, long * .55, 26, .22)}
        ${N.rocher("phbd-ro", 588, 413, 124, 55, { lum: lumD, coul: P.rocher, texture: tx("roche") })}
        ${[[580, 414, 6, 4], [722, 413, 7, 4.4], [732, 418, 4, 2.6]].map(([x, y, rx, ry]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#phbd-cail)"/>`).join("")}
        ${solSaison({ ...P, tx })}
        ${ombre(262, 426, 34, 6, .22)}${portee(262, 424, long * 1.15, 6, .2)}
        ${ombres ? `<ellipse cx="${262 + versOmbre(222) * long * 1.3}" cy="452" rx="74" ry="12" fill="#3b2a12" opacity=".14" filter="url(#phbd-flou)"/>` : ""}
        ${N.stipe({ id: "phbd", base: [262, 426], c1: [258, 362], c2: [246, 292], cime: [222, 200], w0: 23, w1: 12, lum: lumD, coul: P.stipe, clair: nuit ? "#7a7068" : "#e8d6b6", texture: tx("ecorce"),
          sol: { sable: P.sable, y: [338, 500], grain: "phbd-grain", texture: tx("sable"), texOp: nuit ? .35 : .5, racine: nuit ? "#3e3430" : met === "pluie" ? "#6a4a36" : "#7d5638" } })}
        ${portee(314, 444, long * .7, 3, .2)}${butte(314, 445, 9, 3)}
        ${forceLune ? (() => { const dx = (314 > S.x ? 1 : -1) * (26 + 46 * (1 - S.haut)); return `<path d="M311.6 445.4 L${(314 + dx).toFixed(1)} 449 L${(314 + dx * 1.02).toFixed(1)} 451.4 L316.4 446.6 Z" fill="#02040c" opacity="${(.4 * forceLune).toFixed(2)}" filter="url(#phbd-flou)"/>`; })() : ""}
        <g transform="translate(-16 12)">
        <rect x="326.5" y="362" width="7" height="72" rx="2" fill="url(#phbd-bois)"/>${matiere("M326.5 364 h7 v70 h-7 Z", "phbd-m-bois", .6)}
        <path d="M327.5 374 v52 M331.5 368 v58" stroke="#000" stroke-opacity=".15" stroke-width=".8"/>
        <path d="M330 362 v-6" stroke="#2e2a26" stroke-width="1.6"/>
        <g><g class="phb-si-lumiere"><g class="phb-flamme">${nuit ? `<ellipse cx="330" cy="436" rx="110" ry="20" fill="url(#phbd-halo)"/><ellipse cx="330" cy="436" rx="46" ry="9" fill="url(#phbd-halo)"/><circle cx="330" cy="364" r="78" fill="url(#phbd-halo)"/>` : `<circle cx="330" cy="364" r="20" fill="url(#phbd-halo)"/>`}</g></g>
          <path d="M321 352 L339 352 L336 346 L324 346 Z" fill="#2e2a26"/>
          <g class="phb-si-lumiere"><rect x="322" y="352" width="16" height="20" rx="1.5" fill="#ffd98a"/><ellipse cx="330" cy="363" rx="3" ry="5" fill="#fff8de"/><ellipse cx="330" cy="364" rx="6" ry="7" fill="#ffb347" opacity=".45"/></g>
          <g class="phb-sinon-lumiere"><rect x="322" y="352" width="16" height="20" rx="1.5" fill="${nuit ? "#2a2a30" : "#5a5f63"}"/><path d="M324.5 354 l3 0 l-1.4 15 l-2 0 Z" fill="#fff" opacity=".2"/></g>
          ${matiere("M322 352 h16 v20 h-16 Z", "phbd-m-verre", .55)}<path d="M${lumD > 0 ? "335.4 354 l1 0 l-.6 16 l-1 0" : "323.6 354 l1 0 l.4 16 l-1 0"} Z" fill="#fff" opacity="${nuit ? .25 : .5}"/>
          <path d="M322 352 h16 M322 372 h16 M326 352 v20 M334 352 v20" stroke="#2e2a26" stroke-width="1.3"/><path d="M321 372 L339 372 L337 376 L323 376 Z" fill="#2e2a26"/>
          ${nuit ? `<g class="phb-si-lumiere">${[0, 1].map(i => `<g class="phb-pn" style="animation-delay:-${i * 1.9}s;animation-duration:${(3.4 + i * .9).toFixed(1)}s"><g transform="translate(${346 + i * 4} ${358 - i * 8})"><g class="phb-pn-ailes">
            <path d="M0 0 C-3 -3 -5 -1 -4 1 C-3 2 -1 1.4 0 0 Z M0 0 C3 -3 5 -1 4 1 C3 2 1 1.4 0 0 Z" fill="#f2e6c8" opacity=".85"/><path d="M0 -1 v2.4" stroke="#6a5a40" stroke-width=".7"/></g></g></g>`).join("")}</g>` : ""}</g></g>
        ${dk("lampe", lampe ? (() => {
          // lampe chauffante (choisie en quatre tours de propositions) : une vraie lampe de terrarium. Pied en métal, câble
          // noir enroulé autour (un tour devant, un tour derrière), réflecteur gris uni avec sa rangée de trous d'aération
          // et sa douille en laiton ; l'émetteur en céramique est rentré dedans, seul son bout dépasse du bord. Elle vise
          // Philibert dans la cime ; allumée, le bout et l'intérieur du réflecteur braisent et des ondes de chaleur montent
          // vers lui (céramique : elle chauffe sans éclairer). Le câble passe derrière le socle jusqu'à la batterie
          // (interrupteur rouge, voyants vert et orange), posée contre le panneau solaire ; le câble de la batterie passe
          // derrière le panneau pour s'y brancher. Tête dessinée en unités locales, échelle 1,7, tournée de −45°.
          const HXl = 204, HYl = 246, K = 1.7, Rr = 10, prof = 13.6, dep = 1.4;
          const met = nuit ? ["#8a9096", "#4a5056", "#2a2e32"] : ["#f4f6f8", "#b6bec6", "#6d757c"];
          const dome = `M1 ${-Rr} C-6 ${-Rr} ${-prof} ${-Rr * .6} ${-prof - .4} 0 C${-prof} ${Rr * .6} -6 ${Rr} 1 ${Rr} Z`;
          const trous = Array.from({ length: 7 }, (_, i) => { const y = -6 + i * 2; return `<circle cx="${(-prof + 2.2 + Math.abs(y) * .12).toFixed(1)}" cy="${y}" r=".45" fill="#2a2e32"/>`; }).join("");
          const bout = (on) => `<g clip-path="url(#phbd-lp-bout)"><ellipse cx="${(1 + dep - 4.6).toFixed(1)}" cy="0" rx="4.6" ry="4.8" fill="${on ? "#e8dccb" : nuit ? "#6a665e" : "#b8b0a4"}"/>${on ? `<ellipse class="phb-braise" cx="${(1 + dep - 4.6).toFixed(1)}" cy="0" rx="4.6" ry="4.8" fill="url(#phbd-lp-br)"/>` : ""}</g>`;
          const tete = `<g transform="translate(${HXl} ${HYl}) rotate(-45) scale(${K})">
              <path d="M${-prof} -2.2 h-4 v4.4 h4 Z" fill="#3a3f44"/><path d="M${-prof - 4} -3 h-2.4 v6 h2.4 Z" fill="${nuit ? "#7a6a40" : "#c8b070"}"/><path d="M${-prof - 4.4} -3 v6 M${-prof - 5.4} -3 v6" stroke="#8a7a40" stroke-width=".4"/>
              <path d="${dome}" fill="url(#phbd-lp-al)" stroke="#5a6268" stroke-width=".5"/>${trous}
              <ellipse cx="1" cy="0" rx="1.7" ry="${Rr}" fill="#3a3f44"/>
              <g class="phb-si-lampe"><ellipse cx="1" cy="0" rx="1.1" ry="${Rr - .8}" fill="#5a2a22"/><ellipse class="phb-braise" cx="1.1" cy="0" rx=".9" ry="6.2" fill="#ff6a3a" opacity=".8"/>${bout(true)}</g>
              <g class="phb-sinon-lampe"><ellipse cx="1" cy="0" rx="1.1" ry="${Rr - .8}" fill="${nuit ? "#2a2e32" : "#5a6268"}"/>${bout(false)}</g>
              <path d="M1 ${-Rr} A1.7 ${Rr} 0 0 1 1 ${Rr}" stroke="${nuit ? "#6a7076" : "#c8ced4"}" stroke-width=".6" fill="none"/></g>`;
          // câble enroulé autour du pied : les passages derrière sont dessinés avant le pied
          const spir = (devant) => { let p = ""; const n = 220, tours = 8; for (let i = 1; i <= n; i++) { const t0 = (i - 1) / n, t1 = i / n, a0 = t0 * Math.PI * 2 * tours, a1 = t1 * Math.PI * 2 * tours;
              if ((Math.cos((a0 + a1) / 2) > 0) !== devant) continue;
              const pt = (t, an) => `${(178 + Math.sin(an) * 5.2).toFixed(1)} ${(286 + t * 140 + Math.cos(an) * 1.6).toFixed(1)}`; p += `M${pt(t0, a0)} L${pt(t1, a1)} `; } return p; };
          const cable = nuit ? "#121416" : "#1e2226";
          // batterie et panneau solaire, à droite du pied (à gauche, c'est l'eau)
          const bX = 195, bY = 421, kb = 2.3;
          const batt = `<g transform="translate(${bX} ${bY}) scale(${kb})"><rect x="0" y="0" width="4.6" height="3.8" rx=".6" fill="${nuit ? "#2a342a" : "#3a4a3a"}" stroke="#1e2226" stroke-width=".4"/><rect x="0" y="0" width="4.6" height="1" rx=".5" fill="${nuit ? "#38443a" : "#4a5a4a"}"/>
              <rect x=".7" y="-.6" width="1" height=".6" fill="#c8ced4"/><rect x="2.9" y="-.6" width="1" height=".6" fill="#c8ced4"/><circle cx="1.1" cy="2.4" r=".42" fill="#5aff7a"/>
              <g class="phb-si-lampe"><circle cx="2.2" cy="2.4" r=".42" fill="#ffa040"/><rect x="3" y="1.8" width="1.2" height="1.3" rx=".3" fill="#1e2226"/><rect x="3.2" y="1.9" width=".8" height=".55" fill="#d84a3a"/></g>
              <g class="phb-sinon-lampe"><circle cx="2.2" cy="2.4" r=".42" fill="#6a5040"/><rect x="3" y="1.8" width="1.2" height="1.3" rx=".3" fill="#1e2226"/><rect x="3.2" y="2.5" width=".8" height=".55" fill="#d84a3a"/></g></g>`;
          const pX = 210, pY = 434, kp = 2.1;
          const panneau = `<path d="M${pX + 4} ${pY - 1} v4 M${pX + 22} ${pY - 1} v4" stroke="#6d757c" stroke-width="1.8"/><ellipse cx="${pX + 13}" cy="${pY + 3.6}" rx="15" ry="2.2" fill="#3b2a12" opacity="${ombres ? .2 : .1}"/>
            <g transform="translate(${pX} ${pY}) scale(${kp}) skewX(12)"><rect x="0" y="-6" width="11" height="7" rx=".6" fill="${nuit ? "#1a2438" : "#2a3a5a"}" stroke="#8a9298" stroke-width=".45"/>
              <path d="M2.75 -6 v7 M5.5 -6 v7 M8.25 -6 v7 M0 -2.5 h11" stroke="${nuit ? "#34486a" : "#5a7aaa"}" stroke-width=".32"/><rect x=".4" y="-5.6" width="10.2" height="6.2" fill="#9ac0ff" opacity="${nuit ? .05 : .14}"/></g>`;
          const bcx = bX + 2.3 * kb, bcy = bY + 1.9 * kb;
          const derriere = `<path d="M178 426 C186 430 ${bcx - 10} ${bcy + 4} ${bcx} ${bcy} M${bcx} ${bcy} C${bcx + 8} ${bcy + 4} ${pX + 8} ${pY - 6} ${pX + 14} ${pY - 9}" stroke="${cable}" stroke-width="1.7" fill="none" stroke-linecap="round"/>`;
          const ondes = [0, 1, 2].map(i => `<path class="phb-onde" style="animation-delay:-${(i * .87).toFixed(2)}s" d="M${208 + i * 4} ${240 - i * 4} q3.4 -3.8 0 -7.6 q-3.4 -3.8 0 -7.6" stroke="#ffb070" stroke-width="1.6" fill="none" stroke-linecap="round"/>`).join("");
          return `<g><defs><linearGradient id="phbd-lp-al" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${met[0]}"/><stop offset=".5" stop-color="${met[1]}"/><stop offset="1" stop-color="${met[2]}"/></linearGradient>
                <radialGradient id="phbd-lp-br"><stop offset="0" stop-color="#ff5a2a"/><stop offset=".6" stop-color="#d8401a" stop-opacity=".8"/><stop offset="1" stop-color="#a02a10" stop-opacity="0"/></radialGradient>
                <radialGradient id="phbd-lp-ha"><stop offset="0" stop-color="#ff6a3a" stop-opacity="${nuit ? .4 : .32}"/><stop offset="1" stop-color="#ff6a3a" stop-opacity="0"/></radialGradient>
                <clipPath id="phbd-lp-bout"><rect x="1.3" y="-10" width="8" height="20"/></clipPath></defs>
              ${portee(178, 432, long * .9, 3, .18)}
              <g class="phb-si-lampe"><circle class="phb-braise" cx="208" cy="242" r="${nuit ? 60 : 38}" fill="url(#phbd-lp-ha)"/></g>
              <path d="${spir(false)}" stroke="${cable}" stroke-width="1.6" fill="none" stroke-linecap="round" opacity=".85"/>${derriere}${batt}
              <path d="M178 431 V280 Q178 271 183.4 268" fill="none" stroke="${nuit ? "#3d4248" : "#8d959c"}" stroke-width="5" stroke-linecap="round"/><path d="M176.6 428 V282" stroke="#fff" stroke-opacity="${nuit ? .08 : .35}" stroke-width="1.3"/>
              <rect x="180" y="263" width="8" height="8.4" rx="2" fill="#2e3236" transform="rotate(-45 184 267)"/>
              <ellipse cx="178" cy="432.6" rx="16" ry="4" fill="${nuit ? "#2b2f33" : "#4a4f55"}"/><path d="M164 431.6 C170 429.6 186 429.6 192 431.6" stroke="#fff" stroke-opacity="${nuit ? .05 : .2}" stroke-width="1" fill="none"/>
              <path d="${spir(true)}" stroke="${cable}" stroke-width="1.6" fill="none" stroke-linecap="round"/>
              ${panneau}
              ${tete}
              <g class="phb-si-lampe">${ondes}</g></g>`;
        })() : "")}
        ${dk("hamac", deco.has("hamac") ? `<g>${(() => {
          const dx = ombres ? versOmbre(296) * 14 : 0, y = 436;
          return `<path d="M${(262 + dx).toFixed(1)} ${y - 2} C${(278 + dx).toFixed(1)} ${y + 4} ${(314 + dx).toFixed(1)} ${y + 4} ${(330 + dx).toFixed(1)} ${y - 1.4} C${(318 + dx).toFixed(1)} ${y + 7} ${(274 + dx).toFixed(1)} ${y + 7} ${(262 + dx).toFixed(1)} ${y - 2} Z" fill="#3b2a12" opacity="${ombres ? .18 : .1}" filter="url(#phbd-flou)"/>`;
        })()}<rect x="339" y="298" width="6" height="134" rx="2" fill="url(#phbd-bois)"/>${matiere("M339 300 h6 v132 h-6 Z", "phbd-m-bois", .6)}
          <path d="M339.6 300 v130" stroke="#fff" stroke-opacity="${lumD < 0 ? .22 : .08}" stroke-width="1"/>${butte(342, 431, 9, 3)}
          <defs><linearGradient id="phbd-hamac-o" gradientUnits="userSpaceOnUse" x1="0" y1="318" x2="0" y2="349"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset=".55" stop-color="#000" stop-opacity=".08"/><stop offset="1" stop-color="#000" stop-opacity=".26"/></linearGradient>
            <linearGradient id="phbd-hamac" x1="0" y1="0" x2="1" y2="0">${["#d9653a", "#f1c27a", "#3f8aa8", "#f6ead2", "#d9653a", "#f1c27a", "#3f8aa8", "#f6ead2"].map((k, i) => `<stop offset="${i / 8}" stop-color="${k}"/><stop offset="${(i + 1) / 8}" stop-color="${k}"/>`).join("")}</linearGradient></defs>
          ${(() => {
            // attaches d'un vrai hamac : une corde nouée deux fois autour du tronc (et du piquet), une seule corde jusqu'à
            // un anneau, puis un éventail de fines cordelettes jusqu'au bout froncé de la toile (elles se balancent avec elle)
            const c = nuit ? "#7a7262" : "#e3d7b8", c2 = nuit ? "#5c5548" : "#b9a98a";
            return `<path d="M238.4 297.6 Q245.2 300.8 252.3 298.8 M238.6 300.8 Q245.4 304 252.5 302" stroke="${c2}" stroke-width="1.5" fill="none" stroke-linecap="round"/>
              <path d="M238.4 297.2 Q245.2 300.4 252.3 298.4 M238.6 300.4 Q245.4 303.6 252.5 301.6" stroke="${c}" stroke-width=".9" fill="none" stroke-linecap="round"/>
              <path d="M338.6 300.6 Q342 302.4 345.4 300.6 M338.6 303.4 Q342 305.2 345.4 303.4" stroke="${c2}" stroke-width="1.5" fill="none" stroke-linecap="round"/>
              <path d="M338.6 300.2 Q342 302 345.4 300.2 M338.6 303 Q342 304.8 345.4 303" stroke="${c}" stroke-width=".9" fill="none" stroke-linecap="round"/>
              <path d="M252.4 300.4 Q255.2 302 258 303 M338.8 302.2 Q336.4 303.6 334 304.6" stroke="${c}" stroke-width="1.05" fill="none" stroke-linecap="round"/>`;
          })()}
          <g class="phb-hamac-b">
            <g stroke="${nuit ? "#8a8272" : "#efe6cf"}" stroke-width=".45" fill="none" stroke-linecap="round" opacity=".95">
              <path d="M258 303 L261.8 305.6 M258 303 L262.6 306.8 M258 303 L263.4 308 M258 303 L264.2 309.4 M258 303 L264.8 310.8"/>
              <path d="M334 304.6 L330.2 307.8 M334 304.6 L329.6 309 M334 304.6 L329 310.2 M334 304.6 L328.4 311.4 M334 304.6 L327.8 312.6"/></g>
            <path d="M262 306 C276 344 316 346 330 308 C320 352 272 352 262 306 Z" fill="url(#phbd-hamac)" opacity="${nuit ? .55 : 1}"/>
            ${matiere("M262 306 C276 344 316 346 330 308 C320 352 272 352 262 306 Z", "phbd-m-toile", .55)}
            <path d="M262 306 C276 344 316 346 330 308 C320 352 272 352 262 306 Z" fill="url(#phbd-hamac-o)"/>
            <path d="M262 306 C276 344 316 346 330 308" stroke="#000" stroke-opacity=".16" stroke-width="1.2" fill="none"/>
            <path d="M265 312 C278 345 314 347 327 313" stroke="#fff" stroke-opacity="${nuit ? .06 : .2}" stroke-width="1" fill="none"/></g></g>` : "")}
        ${dk("parasol", deco.has("parasol") ? `<g transform="translate(-15 -40)">${ombres ? `<ellipse cx="${470 + versOmbre(455) * long * .5}" cy="444" rx="56" ry="9" fill="#3b2a12" opacity=".2" filter="url(#phbd-flou)"/>` : ombre(470, 440, 40, 5, .12)}
          <path d="M470 440 V322" stroke="${nuit ? "#4a3e34" : "#b8916a"}" stroke-width="3.4"/>${matiere("M468.3 322 h3.4 v118 h-3.4 Z", "phbd-m-bois", .6)}
          <path d="M${lumD > 0 ? 471 : 469} 324 V438" stroke="#fff" stroke-opacity="${nuit ? .06 : .25}" stroke-width=".8"/><g transform="translate(15 40)">${butte(455, 399, 8, 2.6)}</g>
          <g class="phb-franges">${Array.from({ length: 8 }, (_, i) => { const x0 = 410 + i * 15, x1 = x0 + 15; return `<path d="M${x0 + 1} 353 q${3.25} 6 6.5 0 q3.25 6 6.5 0" fill="${i % 2 ? (nuit ? "#5a5654" : "#f6f1e6") : (nuit ? "#5a2a2a" : "#d9434a")}" opacity=".95"/>`; }).join("")}</g>
          ${Array.from({ length: 8 }, (_, i) => { const x0 = 410 + i * 15, x1 = x0 + 15; return `<path d="M470 316 L${x0} 352 Q${(x0 + x1) / 2} 358 ${x1} 352 Z" fill="${i % 2 ? (nuit ? "#5a5654" : "#f6f1e6") : (nuit ? "#5a2a2a" : "#d9434a")}"/>`; }).join("")}
          ${matiere("M470 316 L410 352 Q417.5 358 425 352 Q432.5 358 440 352 Q447.5 358 455 352 Q462.5 358 470 352 Q477.5 358 485 352 Q492.5 358 500 352 Q507.5 358 515 352 Q522.5 358 530 352 Z", "phbd-m-toile", .5)}
          <path d="M410 352 C430 340 450 332 470 316 C490 332 510 340 530 352" fill="none" stroke="#000" stroke-opacity=".12" stroke-width="2"/>
          <path d="M470 316 L410 352 Q440 358 470 354 Z" fill="#fff" opacity="${lumD < 0 ? .18 : 0}"/><path d="M470 316 L530 352 Q500 358 470 354 Z" fill="#000" opacity=".14"/>
          <circle cx="470" cy="314" r="2.6" fill="#c9c2b6"/></g>` : "")}
        ${dk("chateau", deco.has("chateau") ? (() => {
          // château de sable au seau (choisi en quatre tours de propositions) : trois tours moulées au seau, cerclages en
          // relief, meurtrières, créneaux, remparts, porte avec un coquillage, douves en eau ; sable humide plus foncé en bas,
          // texture de sable moulé limitée à la silhouette. Ombres douces qui suivent la lumière de l'île : chaque tour se teinte
          // de bleu du côté opposé au soleil (ou à la lune) ; l'ombre au sol est la silhouette du château projetée à l'opposé de
          // l'astre (courte à midi, longue au coucher, très légère la nuit). Dessin local 160 × 100, posé à l'échelle 0,5.
          const c = nuit ? ["#7a6e56", "#625844", "#4d4535"] : ["#efd59e", "#d6b47a", "#b9955c"];
          const cote = lumD > 0 ? "g" : "d", dx = -versOmbre(572) * (1 - S.haut) * 1.4, sy = .16, base = 78;
          const tours = [[40, 26, 13], [120, 24, 12], [80, 36, 15]];
          const face = (x, h, w) => `M${x - w} 78 L${x - w * .82} ${78 - h} H${x + w * .82} L${x + w} 78 Z`;
          const crens = (x, h, w) => `M${x - w * .82} ${78 - h} h${w * .33} v-4 h${w * .33} v4 h${w * .32} v-4 h${w * .33} v4 h${w * .32}`;
          const rempart = "M30 78 V64 h6 v-3 h5 v3 h6 v-3 h5 v3 h40 v-3 h5 v3 h6 v-3 h5 v3 h6 V78 Z";
          const silhouette = `<path d="M30 78 V61 H130 V78 Z"/>${tours.map(([x, h, w]) => `<path d="${face(x, h, w)}"/><path d="${crens(x, h, w)} v4 H${x - w * .82} Z"/>`).join("")}<path d="M80 42 V18 h1 V42 Z"/>`;
          const tour = (x, h, w) => `<path d="${face(x, h, w)}" fill="url(#phbd-ch)"/><path d="${crens(x, h, w)}" fill="url(#phbd-ch)"/>
            ${[.35, .7].map(f => `<path d="M${x - w * (1 - .18 * f)} ${78 - h * f} H${x + w * (1 - .18 * f)}" stroke="#fff" stroke-opacity="${nuit ? .12 : .3}" stroke-width=".8"/><path d="M${x - w * (1 - .18 * f)} ${78 - h * f + 1.2} H${x + w * (1 - .18 * f)}" stroke="#000" stroke-opacity=".12" stroke-width=".9"/>`).join("")}
            <rect x="${x - .9}" y="${78 - h * .6}" width="1.8" height="${h * .18}" rx=".9" fill="#5a3c18" opacity=".7"/>
            <path d="${face(x, h, w)}" fill="url(#phbd-ch-o${cote})"/><path d="M${x - w * .82} ${78 - h - 4} H${x + w * .82} V${78 - h} H${x - w * .82} Z" fill="url(#phbd-ch-o${cote})"/>`;
          return `<g><defs><linearGradient id="phbd-ch" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${c[0]}"/><stop offset=".6" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[2]}"/></linearGradient>
              <linearGradient id="phbd-ch-od" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2a3060" stop-opacity="0"/><stop offset=".5" stop-color="#2a3060" stop-opacity=".05"/><stop offset="1" stop-color="#2a3060" stop-opacity="${nuit ? .3 : .24}"/></linearGradient>
              <linearGradient id="phbd-ch-og" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#2a3060" stop-opacity="0"/><stop offset=".5" stop-color="#2a3060" stop-opacity=".05"/><stop offset="1" stop-color="#2a3060" stop-opacity="${nuit ? .3 : .24}"/></linearGradient>
              <linearGradient id="phbd-ch-hu" gradientUnits="userSpaceOnUse" x1="0" y1="78" x2="0" y2="54"><stop offset="0" stop-color="#5a3c18" stop-opacity=".3"/><stop offset="1" stop-color="#5a3c18" stop-opacity="0"/></linearGradient>
              <clipPath id="phbd-ch-cs"><path d="${rempart}"/>${tours.map(([x, h, w]) => `<path d="${face(x, h, w)}"/><path d="${crens(x, h, w)} v4 H${x - w * .82} Z"/>`).join("")}</clipPath>
              ${motifL("phbd-m-sm", "sablemoule", "scale(.84)")}</defs>
            <g transform="translate(532 434) scale(.5)">
              <g transform="matrix(1 0 ${(-dx).toFixed(3)} ${-sy} ${(dx * base).toFixed(2)} ${(base * (1 + sy)).toFixed(2)})" fill="#3b2a12" opacity="${nuit ? .1 : (.12 + .1 * (1 - S.haut)).toFixed(2)}" filter="url(#phbd-flou)">${silhouette}</g>
              <ellipse cx="80" cy="84" rx="60" ry="7" fill="${nuit ? "#3a3022" : "#9a7a4a"}" opacity=".35"/><ellipse class="phb-douves" cx="80" cy="85" rx="52" ry="4.4" fill="${P.lagon[1]}"/><ellipse cx="80" cy="85" rx="52" ry="4.4" fill="${P.lagon[2]}" opacity=".5"/>
              <g class="phb-rides"><path d="M30 83.4 h6 M44 86 h5 M62 84 h8 M90 86.4 h6 M112 84 h7 M120 86 h4" stroke="#fff" stroke-opacity="${nuit ? .3 : .8}" stroke-width=".8" stroke-linecap="round"/></g>
              <path d="${rempart}" fill="url(#phbd-ch)"/><path d="${rempart}" fill="url(#phbd-ch-o${cote})" opacity=".7"/>
              ${tours.map(([x, h, w]) => tour(x, h, w)).join("")}
              <path d="M74 78 v-10 q6 -7 12 0 v10 Z" fill="${nuit ? "#3a2e1e" : "#6a4a2a"}" opacity=".8"/>
              <g transform="translate(80 64.4) scale(.32)"><path d="M-9 0 C-10 -12 10 -12 9 0 Z" fill="${nuit ? "#7a6a64" : "#f6c8c0"}"/>${[-6, 0, 6].map(a => `<path d="M0 0 L${a} -9" stroke="#c97f68" stroke-width="1.4"/>`).join("")}</g>
              <rect clip-path="url(#phbd-ch-cs)" x="26" y="54" width="108" height="24" fill="url(#phbd-ch-hu)"/>
              ${tx("sablemoule") ? `<path clip-path="url(#phbd-ch-cs)" d="M26 78 L28 30 H132 L134 78 Z" fill="url(#phbd-m-sm)" ${inc} opacity="${nuit ? .42 : .7}"/>` : ""}
              <path d="M80 38 V18" stroke="#6a4a2a" stroke-width="1.1"/><circle cx="80" cy="17.4" r=".9" fill="#e8c84a"/>
              <g class="phb-drapeau"><path d="M80 18 l15 3.6 l-15 4.6 Z" fill="${nuit ? "#6a2a2a" : "#d9434a"}"/><path d="M80 21.4 l13.4 .4 l-13.4 1.2 Z" fill="${nuit ? "#9a9590" : "#fff"}" opacity=".9"/></g></g></g>`;
        })() : "")}
        ${dk("coquillages_deco", deco.has("coquillages_deco") ? (() => {
          const n = nuit, k = (j, a) => n ? a : j;
          const coq = {
            st: (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-9 0 C-10 -12 10 -12 9 0 Z" fill="${k("#f4b8a0", "#7a6a64")}"/>${[-8, -4, 0, 4, 8].map(a => `<path d="M0 0 L${a * .9} ${-10 + Math.abs(a) * .3}" stroke="#c97f68" stroke-width=".9"/>`).join("")}</g>`,
            porc: (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cx="0" cy="-3" rx="8" ry="5" fill="${k("#a06a3a", "#5a4a3a")}"/><ellipse cx="-2" cy="-5" rx="4" ry="1.6" fill="#fff" opacity=".45"/></g>`,
            bulot: (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-8 0 C-10 -8 0 -13 8 -7 C6 -2 2 1 -8 0 Z" fill="${k("#f2dcc0", "#7a7064")}" stroke="#b9987a" stroke-width=".6"/></g>`,
            rose: (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-7 0 C-7 -9 7 -9 7 0 Z" fill="${k("#ffd6e0", "#6a6064")}" stroke="#d8a0b0" stroke-width=".6"/></g>`,
          };
          // cœur et flèche tracés dans le sable avec le bâton posé à droite (choisis en quatre tours de propositions) :
          // sillon marron foncé seulement, épaisseur et petite tremblote de la main, marques où le bâton est entré et
          // s'est levé ; coquillages le long du cœur, étoile de mer au milieu
          const coeur = (n, cx = 72, cy = 50, sx = 1.7, sy = 1.45) => Array.from({ length: n }, (_, i) => {
            const t = i / n * Math.PI * 2, x = 16 * Math.pow(Math.sin(t), 3), y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
            return [cx + x * sx, cy + y * sy];
          });
          const trait = (pts, ferme) => {
            const h = i => Math.sin(i * 1.7) * .25 + Math.sin(i * .63 + 1) * .2, P = pts.map(([x, y], i) => [x + h(i), y + h(i + 9)]), m = P.length - 1;
            const d = "M" + P.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(" L") + (ferme ? " Z" : "");
            return `<path d="${d}" stroke="${k("#8a6438", "#4a3620")}" stroke-width="2" opacity=".85"/><path d="${d}" stroke="${k("#6a4a26", "#3a2814")}" stroke-width=".9" opacity=".75" transform="translate(.3 .3)"/>
              ${ferme ? "" : `<ellipse cx="${P[0][0].toFixed(1)}" cy="${P[0][1].toFixed(1)}" rx="1.8" ry="1.2" fill="#8a6a3a" opacity=".45"/><ellipse cx="${P[m][0].toFixed(1)}" cy="${P[m][1].toFixed(1)}" rx="1.1" ry=".8" fill="#8a6a3a" opacity=".3"/>`}`;
          };
          const tige = Array.from({ length: 24 }, (_, i) => [30 + i * (82 / 23), 64 - i * (30 / 23)]);
          const traits = trait(coeur(70), true) + trait(tige, false) + [[[103.6, 35], [112, 34]], [[112, 34], [107.6, 40.4]], [[35, 62.4], [30.4, 57.6]], [[35, 62.4], [32.6, 68]], [[39.4, 60.8], [35, 56]], [[39.4, 60.8], [37, 66.6]]].map(s2 => trait(s2, false)).join("");
          const pts = coeur(14);
          return `<g transform="translate(694 431) scale(.55)"><g fill="none" stroke-linecap="round" stroke-linejoin="round">${traits}</g>
            ${pts.map(([x, y]) => `<ellipse cx="${(x + .8 - lumD * .8).toFixed(1)}" cy="${(y + 1).toFixed(1)}" rx="4" ry="1.2" fill="#3b2a12" opacity=".2"/>`).join("")}
            ${pts.map(([x, y], i) => [coq.rose, coq.st, coq.bulot, coq.porc][i % 4](x.toFixed(1), y.toFixed(1), .55)).join("")}
            <g transform="translate(72 50) scale(.95) rotate(12)"><path class="phb-etoile-bras" d="M0 -9 L2.4 -3 L8.6 -2.8 L3.8 1.2 L5.4 7.4 L0 3.8 L-5.4 7.4 L-3.8 1.2 L-8.6 -2.8 L-2.4 -3 Z" fill="${k("#e8743a", "#6a3a22")}" stroke="#c0521e" stroke-width=".6"/>
              ${[[0, -5], [4, -1.6], [2.6, 3.6], [-2.6, 3.6], [-4, -1.6], [0, 0]].map(([u, v]) => `<circle cx="${u}" cy="${v}" r=".75" fill="${k("#ffc890", "#8a5a3a")}"/>`).join("")}</g>
            <ellipse cx="130" cy="80" rx="20" ry="2" fill="#3b2a12" opacity=".16"/>
            <path d="M112 84 C124 79 138 72 152 66" stroke="${k("#b4a280", "#4a4234")}" stroke-width="3.4" stroke-linecap="round"/><path d="M114 83.4 C126 78.4 139 71.6 151 66.4" stroke="${k("#ddd0b0", "#5a5242")}" stroke-width="1.1" stroke-linecap="round"/>
            <path d="M128 76.6 l2 -2 M140 70.4 l2.4 -1.4" stroke="#8a7a5a" stroke-width=".7"/><path d="M112 84 l3 -1.4" stroke="${k("#d8b67c", "#5a5040")}" stroke-width="3.6" stroke-linecap="round"/>
            ${n ? "" : [[50, 42, 0], [94, 42, 1.4], [72, 72, 2.4]].map(([x, y, d]) => `<path class="phb-eclat" style="animation-delay:-${d}s" d="M${x} ${y - 2.6} l.7 2 l2 .6 l-2 .7 l-.7 2 l-.7 -2 l-2 -.7 l2 -.6 Z" fill="#fff"/>`).join("")}</g>`;
        })() : "")}
        ${dk("bouee", deco.has("bouee") ? (() => {
          // la bouée : un flamant rose gonflable (choisi en quatre tours de propositions), vu au ras de l'eau ; l'anneau est un
          // boudin gonflé posé tout entier sur l'eau (dessus clair, flanc plus sombre, reflet blanc), l'eau se voit dans le
          // trou ; le cou part du milieu du boudin sur le bord droit, cou et tête dans le même plastique, bec jaune au bout
          // noir ; vaguelettes et ronds tout autour, reflet tremblé. Dessin local 160 × 100, échelle 0,8.
          const cy = 60, rx = 28, ry = 7, h = 5, k = (j, a) => nuit ? a : j;
          const tube = `<path d="M52 ${cy} a${rx} ${ry} 0 0 0 56 0 v${h} a${rx} ${ry + .6} 0 0 1 -56 0 Z" fill="url(#phbd-fl-f)"/>
            <path d="M52 ${cy} a${rx} ${ry} 0 1 0 56 0 a${rx} ${ry} 0 1 0 -56 0 Z M66 ${cy - .6} a14 ${ry * .42} 0 1 1 28 0 a14 ${ry * .42} 0 1 1 -28 0 Z" fill="url(#phbd-fl-t)" fill-rule="evenodd"/>
            <path d="M55 ${cy - 2} C66 ${cy - ry - 1} 94 ${cy - ry - 1.2} 102 ${cy - 3}" stroke="#fff" stroke-width="2.2" opacity="${nuit ? .3 : .7}" fill="none" stroke-linecap="round"/>
            <path d="M52.5 ${cy + h * .55} a27.5 ${ry} 0 0 0 55 0" stroke="#fff" stroke-width=".9" opacity=".35" fill="none"/>`;
          const cou = `<path d="M101 ${cy - 1.4} C108 ${cy - 14} 100 ${cy - 26} 104 ${cy - 34} C106 ${cy - 39} 112 ${cy - 39} 114 ${cy - 35}" stroke="url(#phbd-fl-c)" stroke-width="5.4" fill="none" stroke-linecap="round"/>
            <path d="M102.4 ${cy - 2.6} C108 ${cy - 14} 100.6 ${cy - 26} 104.6 ${cy - 33}" stroke="#fff" stroke-width="1.1" opacity="${nuit ? .25 : .6}" fill="none" stroke-linecap="round"/>
            <ellipse cx="113.6" cy="${cy - 34.4}" rx="4.6" ry="4" fill="url(#phbd-fl-t)"/><ellipse cx="112" cy="${cy - 36}" rx="1.6" ry="1" fill="#fff" opacity="${nuit ? .3 : .7}"/>
            <path d="M117.4 ${cy - 35.4} C120 ${cy - 35} 122.4 ${cy - 33.6} 123 ${cy - 31.4} C121.6 ${cy - 31} 119.6 ${cy - 31.6} 117.6 ${cy - 32.6} Z" fill="${k("#f6e08a", "#8a8050")}"/><path d="M121.4 ${cy - 32.6} C122.2 ${cy - 32.4} 122.8 ${cy - 32} 123 ${cy - 31.4} C122.2 ${cy - 31.2} 121.6 ${cy - 31.4} 121 ${cy - 31.8} Z" fill="#2a2420"/>
            <circle cx="114.4" cy="${cy - 35}" r=".85" fill="#2a2420"/>`;
          return `<g><defs><linearGradient id="phbd-fl-f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${k("#f48fb1", "#8a5a6a")}"/><stop offset=".55" stop-color="${k("#e86a96", "#7a4a5a")}"/><stop offset="1" stop-color="${k("#b8486e", "#5a3444")}"/></linearGradient>
              <linearGradient id="phbd-fl-t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${k("#fbb0c8", "#9a6a7a")}"/><stop offset="1" stop-color="${k("#f07aa2", "#8a5a6a")}"/></linearGradient>
              <linearGradient id="phbd-fl-c" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${k("#fbb0c8", "#9a6a7a")}"/><stop offset=".6" stop-color="${k("#f07aa2", "#8a5a6a")}"/><stop offset="1" stop-color="${k("#c8507a", "#6a3a4a")}"/></linearGradient></defs>
            <g transform="translate(886 327) scale(.8)">
              <ellipse class="phb-vaguelette" cx="80" cy="${cy + h}" rx="${rx + 4}" ry="${ry + 2}" fill="none" stroke="#fff" stroke-width=".8" stroke-dasharray="6 4 10 5" opacity="${nuit ? .35 : .7}"/>
              ${[0, 3.25].map(d => `<ellipse class="phb-deco-rond" style="animation-delay:-${d}s" cx="80" cy="${cy + h}" rx="${rx + 8}" ry="${ry + 4}" fill="none" stroke="#fff" stroke-width=".8" opacity="${nuit ? .25 : .5}"/>`).join("")}
              <g class="phb-fl-reflet"><g transform="translate(0 ${2 * (cy + h + 1)}) scale(1 -1)" opacity=".5">${tube}${cou}</g></g><path d="M54 ${cy + h + 9} h52 M60 ${cy + h + 13} h40" stroke="${P.mer[0]}" stroke-width="1.4" opacity=".7"/>
              <ellipse cx="80" cy="${cy + h + .6}" rx="${rx + 1.6}" ry="${ry * .6}" fill="#0a3a5a" opacity=".3"/><ellipse cx="80" cy="${cy - .6}" rx="13.6" ry="${ry * .38}" fill="${P.mer[0]}"/>
              <g class="phb-fl-flotte">${tube}<path d="M52 ${cy + h} a${rx} ${ry + .6} 0 0 0 56 0" stroke="#fff" stroke-width="1.1" fill="none" opacity="${nuit ? .4 : .8}"/>${cou}</g></g></g>`;
        })() : "")}
        ${dk("tiki", deco.has("tiki") ? `<g>${ombre(404, 392, 18, 3.4, .22)}${portee(404, 390, long * .5, 8, .18)}
          <defs><linearGradient id="phbd-ti" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${nuit ? "#2a1e14" : "#5a3d22"}"/><stop offset=".5" stop-color="${nuit ? "#4a3624" : "#9a6a3a"}"/><stop offset="1" stop-color="${nuit ? "#20160e" : "#4a3018"}"/></linearGradient></defs>
          <path d="M393 392 V354 C393 347 397 344 404 344 C411 344 415 347 415 354 V392 Z" fill="url(#phbd-ti)" stroke="#2a1a0c" stroke-width="1"/>
          ${matiere("M393 392 V354 C393 347 397 344 404 344 C411 344 415 347 415 354 V392 Z", "phbd-m-bois", .65)}
          <path d="M395 360.6 h6.6 M406.4 360.6 h6.6 M397 370.6 h14 M396.4 380 h15.2" stroke="#000" stroke-opacity=".22" stroke-width="1.4" stroke-linecap="round"/>
          <path d="M395.6 358 h5.4 M407 358 h5.4" stroke="#2a1a0c" stroke-width="2.4" stroke-linecap="round"/>
          <ellipse cx="398.6" cy="362.6" rx="3" ry="2.4" fill="${nuit ? "#8a806a" : "#f2e2c0"}"/><ellipse cx="409.4" cy="362.6" rx="3" ry="2.4" fill="${nuit ? "#8a806a" : "#f2e2c0"}"/>
          <circle cx="398.6" cy="362.6" r="1.2" fill="#1a1008"/><circle cx="409.4" cy="362.6" r="1.2" fill="#1a1008"/>
          <path d="M402.4 365.6 l1.6 4.6 l1.6 -4.6" fill="none" stroke="#2a1a0c" stroke-width="1.2"/>
          <rect x="396.6" y="373.4" width="14.8" height="5.6" rx="2" fill="#2a1a0c"/><path d="M398 376.2 h12" stroke="${nuit ? "#8a806a" : "#f2e2c0"}" stroke-width="1.4" stroke-dasharray="1.8 1"/>
          <path d="M393 384 h22 M396 389 h16" stroke="#2a1a0c" stroke-width="1" opacity=".7"/><path d="M396 350 q8 -4 16 0" stroke="#fff" stroke-width="1.2" opacity="${nuit ? .05 : .2}" fill="none"/>
          <path d="M${lumD > 0 ? "413.6 355 V390" : "394.4 355 V390"}" stroke="#fff" stroke-opacity="${nuit ? .04 : .14}" stroke-width="1.4"/>
          ${butte(404, 391, 17, 3)}
          <g fill="${nuit ? "#2c3a22" : "#6f8f3a"}"><path d="M393 391 q1 -5 2.6 -1 q.6 -4 2 -.4 q1.4 -3 2.4 .8 Z M411 391 q1 -4 2.2 -.6 q1 -3.6 2.4 0 Z M402 392 q.8 -3 1.8 -.4 q.8 -2.4 1.6 .2 Z"/></g>
          <g fill="${nuit ? "#3a4a2a" : "#9ab858"}" opacity=".8"><circle cx="394.6" cy="386" r="1"/><circle cx="396.4" cy="383.4" r=".7"/><circle cx="413.6" cy="387.4" r=".8"/></g></g>` : "")}
        ${dk("phare", deco.has("phare") ? (() => {
          // le phare au large, sur son rocher (choisi en quatre tours de propositions) : reflet tremblé dans l'eau, rocher
          // mouillé à sa base ; des anneaux d'écume (trait continu) naissent au pied du rocher au rythme du ressac et
          // s'élargissent vers le large en s'effaçant : ils sont dessinés derrière la roche, la moitié du fond passe
          // derrière elle, ils ne montent jamais dessus ; un liseré clair au pied à chaque départ ; la nuit, le faisceau
          // balaie la mer
          const tour = `<path d="M45 318 L48 272 H62 L65 318 Z" fill="url(#phbd-ph)" stroke="#6d757c" stroke-width="1"/>
            <path d="M46.6 300 L47.4 288 H62.6 L63.4 300 Z M45.6 314 L46 308 H64 L64.4 314 Z" fill="${nuit ? "#6a2a2a" : "#d9434a"}"/>
            <path d="M51.6 318 v-6.4 q3.4 -3 6.8 0 v6.4 Z" fill="#3a3f44"/><rect x="53.4" y="279" width="3.2" height="4.4" rx="1.4" fill="${nuit ? "#ffe9a0" : "#3a3f44"}"/>
            <rect x="47.6" y="262" width="14.8" height="10" rx="1" fill="${nuit ? "#ffe9a0" : "#dfe8ee"}" stroke="#3a3f44" stroke-width="1.2"/>
            <path d="M46 262 L55 254 L64 262 Z" fill="#3a3f44"/><rect x="44.6" y="271.4" width="20.8" height="2" fill="#3a3f44"/>
            <path d="M45.2 271.4 v-3.4 M49 271.4 v-3.4 M61 271.4 v-3.4 M64.8 271.4 v-3.4 M45.2 268 H64.8" stroke="#3a3f44" stroke-width=".7"/>
            <path d="M${lumD > 0 ? "58 274 L60 316" : "50 274 L48.2 316"}" stroke="#fff" stroke-opacity="${nuit ? .08 : .45}" stroke-width="1.6"/>`;
          return `<g><defs><linearGradient id="phbd-ph" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${nuit ? "#8a8e94" : "#ffffff"}"/><stop offset="1" stop-color="${nuit ? "#4a4e54" : "#b9bec4"}"/></linearGradient>
              <linearGradient id="phbd-ph-rf" gradientUnits="userSpaceOnUse" x1="0" y1="334" x2="0" y2="392"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>
              <mask id="phbd-ph-m" maskUnits="userSpaceOnUse"><rect x="0" y="334" width="110" height="60" fill="url(#phbd-ph-rf)"/></mask></defs>
            <g mask="url(#phbd-ph-m)" opacity="${nuit ? .4 : .45}"><g transform="translate(0 668) scale(1 -1)">${tour}<path d="M24 334 C30 316 46 311 56 312 C70 313 82 320 86 334 Z" fill="${P.rocher[3] || P.rocher[2]}"/></g>
              <path d="M30 342 h46 M26 350 h56 M34 358 h40 M28 367 h50" stroke="${P.mer[0]}" stroke-width="1.6" opacity=".8"/></g>
            ${[0, 2.17, 4.33].map(d => `<ellipse class="phb-anneau" style="animation-delay:-${d}s" cx="55" cy="336.4" rx="42" ry="5" fill="none" stroke="#fff" stroke-opacity="${nuit ? .35 : .85}" stroke-width="1.2" vector-effect="non-scaling-stroke"/>`).join("")}
            ${N.rocher("phbd-pr", 22, 336, 66, 24, { lum: lumD, coul: P.rocher, texture: tx("roche"), lichen: false })}
            <path d="M80 336 C82 330 88 328 93 330 C96 332 96 335 95 336 Z" fill="${P.rocher[2]}"/><path d="M14 336 C15 332 20 331 23 333 L24 336 Z" fill="${P.rocher[2]}"/>
            <path d="M22 336 C34 333 76 333 88 336 C76 338 34 338 22 336 Z" fill="#06121c" opacity=".3"/>
            <path class="phb-lechee" d="M14 336.2 C30 340 80 340 96 336.2" stroke="#e8fbff" stroke-opacity="${nuit ? .4 : .9}" stroke-width="1.4" fill="none" stroke-linecap="round"/>
            ${tour}
            ${nuit ? (() => {
              // la nuit : deux faisceaux opposés qui tournent (raccourcis quand ils viennent vers nous, puis de l'autre
              // côté), visibles grâce à l'humidité de l'air : vifs et nets près de la lanterne, puis plus larges, plus
              // doux et éteints au loin (trois couches floues : cœur, corps, voile) ; halo diffus autour de la lanterne ;
              // éclair en étoile quand un faisceau nous fait face. Le reflet sur l'eau est dessiné par le calque de houle.
              const hum = met === "pluie" ? 1.8 : met === "nuages" ? 1.5 : 1;
              const grad = (id, L, a) => ["d", "g"].map(s => `<linearGradient id="phbd-fx-${id}${s}" gradientUnits="userSpaceOnUse" x1="55" y1="0" x2="${55 + (s === "d" ? L : -L)}" y2="0"><stop offset="0" stop-color="#fff4d0" stop-opacity="${(a * hum).toFixed(3)}"/><stop offset=".45" stop-color="#ffecb8" stop-opacity="${(a * hum * .5).toFixed(3)}"/><stop offset="1" stop-color="#ffe0a0" stop-opacity="0"/></linearGradient>`).join("");
              const cone = (dir, L, w0, w1, id) => `<path d="M55 ${267 - w0} L${55 + dir * L} ${267 - w1} L${55 + dir * L} ${267 + w1 * .85} L55 ${267 + w0} Z" fill="url(#phbd-fx-${id}${dir > 0 ? "d" : "g"})"/>`;
              const deux = (L, w0, w1, id) => cone(1, L, w0, w1, id) + cone(-1, L, w0, w1, id);
              return `<defs>${grad("v", 520, .24)}${grad("b", 440, .42)}${grad("c", 320, .9)}
                  <radialGradient id="phbd-fx-hp"><stop offset="0" stop-color="#fffef6"/><stop offset=".18" stop-color="#fff0c0" stop-opacity=".85"/><stop offset=".5" stop-color="#ffd890" stop-opacity=".22"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient>
                  <radialGradient id="phbd-fx-loom"><stop offset="0" stop-color="#ffe6b0" stop-opacity="${(.3 * hum).toFixed(2)}"/><stop offset="1" stop-color="#ffe6b0" stop-opacity="0"/></radialGradient>
                  <filter id="phbd-fx-flou" x="-5%" y="-60%" width="110%" height="220%"><feGaussianBlur stdDeviation="3.2"/></filter><filter id="phbd-fx-flou2"><feGaussianBlur stdDeviation="1.4"/></filter></defs>
                <circle cx="55" cy="267" r="110" fill="url(#phbd-fx-loom)"/>
                <g class="phb-fx-rot"><g filter="url(#phbd-fx-flou)">${deux(520, 7, 72, "v")}${deux(440, 5, 34, "b")}${deux(320, 3, 9, "c")}</g></g>
                <circle cx="55" cy="267" r="18" fill="url(#phbd-fx-hp)"/>
                <g class="phb-fx-eclair"><circle cx="55" cy="267" r="46" fill="url(#phbd-fx-hp)"/><path d="M-10 267 H120 M55 214 V320" stroke="#fff6d8" stroke-width="1.4" opacity=".8" filter="url(#phbd-fx-flou2)"/></g>`;
            })() : ""}</g>`;
        })() : "")}
        ${dk("coffre", deco.has("coffre") ? (() => {
          // coffre au trésor (choisi en quatre tours de propositions) : tout est rectangle, vu de face un peu d'en haut ;
          // caisse en planches cerclées de métal, coins renforcés, serrure dorée ; couvercle rabattu en arrière (sa face
          // intérieure, son épaisseur, ses charnières) ; elle est pleine : un tas de pièces aplati presque à ras bord, des
          // rangs de pièces du fond vers l'avant posés les uns sur les autres, quelques-unes sur le bord avant, une qui a
          // glissé contre la caisse, une pierre rouge ; lueur dorée. Le bas dépasse un peu du sable (butte au sable exact de la
          // plage), tas de sable creusé avec la pelle plantée dedans (le haut du fer dépasse), petite carte au trésor.
          // Dessin local 160 × 100, posé à l'échelle 0,7, à gauche du rocher (le chemin de Philibert vers le palmier reste libre).
          const bois = nuit ? ["#4a2e14", "#2a1808"] : ["#9a5e2a", "#5a3010"], fer = nuit ? "#2a2c30" : "#3c3f44";
          const r = (i, s2) => { const v = Math.sin(i * 12.9898 + s2 * 78.233) * 43758.5453; return v - Math.floor(v); };
          let pieces = "";
          for (let k = 0; k < 6; k++) {
            const t = k / 5, y = 58.6 + t * 6.4, demi = 21 + t * 4, n = 8 + k * 2;
            for (let j = 0; j < n; j++) {
              const u = (j + .5) / n * 2 - 1, x = 84 + u * demi + (r(k * 31 + j, 1) - .5) * 2, yy = y - Math.cos(u * Math.PI / 2) * (1 - t * .6) + (r(k * 31 + j, 2) - .5) * .8;
              const rx = 2.2 + t * .7, ry = .9 + r(k * 31 + j, 3) * .8, an = (r(k * 31 + j, 4) - .5) * 30;
              pieces += `<g transform="rotate(${an.toFixed(0)} ${x.toFixed(1)} ${yy.toFixed(1)})"><ellipse cx="${x.toFixed(1)}" cy="${yy.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" fill="url(#phbd-or)" stroke="#8a5a12" stroke-width=".3"/><ellipse cx="${(x - rx * .25).toFixed(1)}" cy="${(yy - ry * .3).toFixed(1)}" rx="${(rx * .42).toFixed(1)}" ry="${(ry * .3).toFixed(1)}" fill="#fff6c8" opacity=".5"/></g>`;
            }
          }
          const piece = (x, y, rr) => `<circle cx="${x}" cy="${y}" r="${rr}" fill="url(#phbd-or)" stroke="#8a5a12" stroke-width=".5"/><circle cx="${x}" cy="${y}" r="${rr * .62}" fill="none" stroke="#b8841f" stroke-width=".4" opacity=".7"/>`;
          return `<g><defs><linearGradient id="phbd-cf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bois[0]}"/><stop offset="1" stop-color="${bois[1]}"/></linearGradient>
              <linearGradient id="phbd-or" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff4b8"/><stop offset=".4" stop-color="#f1c84a"/><stop offset="1" stop-color="#a8741a"/></linearGradient>
              <linearGradient id="phbd-dm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4cf5a"/><stop offset=".6" stop-color="#c8922a"/><stop offset="1" stop-color="#7a4e10"/></linearGradient>
              <radialGradient id="phbd-gl" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffe9a0" stop-opacity="${nuit ? 1 : .9}"/><stop offset="1" stop-color="#ffd060" stop-opacity="0"/></radialGradient>
              ${motifL("phbd-m-bois-h", "bois", "rotate(90) scale(.42)")}${motifL("phbd-m-metal", "metal", "scale(2.2)")}</defs>
            ${ombre(550, 418, 38, 4.2, .18)}
            <g transform="translate(489.2 360.1) scale(.7)">
              <path d="M58 42.8 H110 V44.4 H58 Z" fill="${nuit ? "#3a2410" : "#6a3c18"}"/>
              <path d="M58 44.4 H110 V62 H58 Z" fill="${nuit ? "#24140a" : "#3a2010"}" stroke="#2a1608" stroke-width=".7"/>${matiere("M58 44.4 H110 V62 H58 Z", "phbd-m-bois-h", .45)}
              <path d="M58 53.2 H110" stroke="#2a1608" stroke-width=".5" opacity=".7"/>
              <path d="M70 44.4 V62 M98 44.4 V62" stroke="${fer}" stroke-width="2.6"/>${tx("metal") ? `<path d="M70 44.4 V62 M98 44.4 V62" stroke="url(#phbd-m-metal)" stroke-width="2.6" ${inc} opacity=".6"/>` : ""}
              <path d="M58 48 V44.4 H62 M106 44.4 H110 V48" stroke="${fer}" stroke-width="1.6" fill="none"/>${[64, 104].map(x => `<rect x="${x - 2}" y="60.6" width="4" height="2.6" rx=".6" fill="${fer}"/>`).join("")}
              <path d="M58 62 H110 V66 H58 Z" fill="#2a1608"/><path d="M58 62 H110 V63.6 H58 Z" fill="#3e2410"/>
              <ellipse class="phb-lueur" cx="84" cy="56" rx="30" ry="10" fill="url(#phbd-gl)"/>
              <path d="M58 66 V62 C59 59.4 62 58.4 66 58.2 H102 C106 58.4 109 59.4 110 62 V66 Z" fill="url(#phbd-dm)"/>${pieces}
              <path d="M90 55 l2.4 -2.2 l2.4 2.2 l-2.4 3 Z" fill="#d81c3a" stroke="#7a0a1a" stroke-width=".35"/><path d="M91 54.2 l1.4 -.7" stroke="#fff" stroke-width=".45"/>
              <path d="M58 66 H110 V77 H58 Z" fill="url(#phbd-cf)" stroke="#3a1e08" stroke-width=".7"/>${matiere("M58 66 H110 V77 H58 Z", "phbd-m-bois-h", .6)}
              <path d="M58 71.2 H110" stroke="#2a1608" stroke-width=".5" opacity=".6"/><path d="M70 66 V77 M98 66 V77" stroke="${fer}" stroke-width="3"/>
              ${[[70, 69.4], [70, 74], [98, 69.4], [98, 74]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".6" fill="#9aa0a6"/>`).join("")}
              <path d="M58 66.4 H110" stroke="${nuit ? "#6a4a30" : "#d8a26a"}" stroke-width="1" opacity=".8"/>
              <path d="M58 70 V66 H62 M106 66 H110 V70 M58 73 V77 H62 M106 77 H110 V73" stroke="${fer}" stroke-width="1.6" fill="none"/>
              <rect x="80.6" y="66.4" width="7" height="6" rx="1.2" fill="url(#phbd-or)" stroke="#7a4e10" stroke-width=".5"/><circle cx="84.1" cy="68.6" r=".8" fill="#3a2408"/>
              ${[[61, 65.6, -15], [66.6, 65.8, 10], [102, 65.6, -8], [107.4, 65.6, 20]].map(([x, y, an]) => `<g transform="rotate(${an} ${x} ${y})"><ellipse cx="${x}" cy="${y}" rx="2.6" ry="1" fill="url(#phbd-or)" stroke="#8a5a12" stroke-width=".3"/></g>`).join("")}
              <ellipse cx="62.4" cy="74.6" rx="1" ry="2.5" fill="url(#phbd-or)" stroke="#8a5a12" stroke-width=".3" transform="rotate(8 62.4 74.6)"/></g>
            ${butte(550, 416, 43, 5.6)}${butte(507, 416, 15, 9.5)}
            <g transform="translate(489.2 360.1) scale(.7)">
              <path d="M31.4 66.6 L32.2 61.4 Q35.2 59.6 38.4 61.8 L37.6 67 Z" fill="${nuit ? "#4a4e54" : "#8a9096"}"/><path d="M32.4 62 Q35 60.6 37.6 62.2" stroke="${nuit ? "#7a8086" : "#d8dde0"}" stroke-width=".7" fill="none"/><path d="M37.6 67 L38.4 61.8" stroke="#5a5f64" stroke-width=".6"/>
              <path d="M35.2 60.6 L40 26" stroke="${nuit ? "#3e3020" : "#7a5a32"}" stroke-width="2.2" stroke-linecap="round"/><path d="M36.4 24.6 h7.4" stroke="${nuit ? "#3e3020" : "#7a5a32"}" stroke-width="2.4" stroke-linecap="round"/>
              <path d="M29.4 67 C31.6 65.2 37.6 65 39.8 66.8" stroke="#fff" stroke-opacity="${nuit ? .08 : .3}" stroke-width="1.4" fill="none"/>
              <circle class="phb-miette" cx="44" cy="70" r="1" fill="${nuit ? "#5a5040" : "#c9a66a"}"/>
              <g transform="translate(120 82) rotate(-10)"><ellipse cx="7" cy="6.6" rx="8" ry="1.4" fill="#3b2a12" opacity=".18"/><path d="M0 0 H14 V7 H0 Z" fill="${nuit ? "#6a6250" : "#efe0b8"}"/>
                <g class="phb-coin-carte"><path d="M14 0 c2.4 0 3 2 1.4 4 c-.8 1.2 -1.4 2 -1.4 3" fill="${nuit ? "#5a5242" : "#e2cf9e"}"/></g><path d="M0 0 c-2 0 -2 7 0 7" fill="${nuit ? "#5a5242" : "#d8c48e"}"/>
                <path d="M2 5.4 q2.6 -4 5 -2 q2 1.4 4 -1.4" stroke="#8a6a3a" stroke-width=".45" stroke-dasharray="1 .8" fill="none"/><path d="M10 1.6 l2 2 M12 1.6 l-2 2" stroke="#d9434a" stroke-width=".8"/></g>
              ${piece(52, 84, 2.2)}
              ${nuit ? "" : [[76, 54, 0], [96, 53, 1.1], [104, 62, 1.8], [52, 80, 2.6]].map(([x, y, d]) => `<path class="phb-eclat" style="animation-delay:-${d}s" d="M${x} ${y - 2.6} l.7 2 l2 .6 l-2 .7 l-.7 2 l-.7 -2 l-2 -.7 l2 -.6 Z" fill="#fff"/>`).join("")}</g></g>`;
        })() : "")}
        ${dk("benitier", deco.has("benitier") ? (() => {
          // bénitier géant (choisi en quatre tours de propositions), d'après les vrais Tridacna : vu de face et un peu
          // d'au-dessus, la fente entre les deux valves fait un grand zigzag ; chaque pli est éclairé d'un côté, ombré de
          // l'autre, avec de petites écailles ; le manteau vert et doré à taches bleu vif remplit la fente et déborde sur
          // la lèvre. À sa gauche (côté large, la plage est à droite) : une algue ruban verte, deux
          // plumes rouges et des herbes qui ondulent segment par segment ; deux petits poissons nagent devant, aller et retour.
          // Coquille dessinée à l'échelle 0,8 (repère local 160 × 100).
          const n = 5, x0 = 40, x1 = 120, base = 64, A = 5, gap = 5, levre = 1.2, fond = 90, dos = 48, k = 60;
          const env = (t) => Math.sin(Math.PI * t) ** .6;
          const ondule = (t) => 1 - 2 * Math.abs(((n * t) % 1) - .5) * 2;
          const bord = (t) => base - A * env(t) * ondule(t), haut = (t) => bord(t) - gap * env(t) ** 1.4;
          const Q = (fn, a0 = 0, a1 = 1, m = k) => Array.from({ length: m + 1 }, (_, i) => { const t = a0 + (a1 - a0) * i / m; return `${(x0 + (x1 - x0) * t).toFixed(2)} ${fn(t).toFixed(2)}`; });
          const vBas = `M${Q(bord).join(" L")} C${x1 + 2} ${base + 16} 96 ${fond} 80 ${fond} C64 ${fond} ${x0 - 2} ${base + 16} ${x0} ${base} Z`;
          const vHaut = `M${Q(haut).join(" L")} C${x1 - 4} ${base - 14} 98 ${dos} 80 ${dos} C62 ${dos} ${x0 + 4} ${base - 14} ${x0} ${base} Z`;
          const pans = (fn, py, clair, sombre, cid) => Array.from({ length: n * 2 }, (_, i) => `<path d="M${Q(fn, i / (n * 2), (i + 1) / (n * 2), 8).join(" L")} L80 ${py} Z" fill="${i % 2 ? sombre : clair}" clip-path="url(#${cid})"/>`).join("");
          const ecailles = Array.from({ length: n }, (_, i) => { const t = (i + .5) / n, x = x0 + (x1 - x0) * t, y = bord(t); return [5, 11, 17].map((dy, j) => { const xx = x + (80 - x) * dy / (fond - y), yy = y + dy, w = 3.4 - j * .7; return `<path d="M${(xx - w).toFixed(1)} ${yy.toFixed(1)} q${w} ${(-w * .8).toFixed(2)} ${(2 * w).toFixed(1)} 0" stroke="${nuit ? "#a8a090" : "#fffaf0"}" stroke-width=".9" fill="none" opacity=".85" clip-path="url(#phbd-bn-cb)"/>`; }).join(""); }).join("");
          const manteau = `M${Q((t) => haut(t) + .3).join(" L")} L${Q((t) => bord(t) + levre * env(t)).reverse().join(" L")} Z`;
          const taches = Array.from({ length: 14 }, (_, i) => { const t = .08 + .84 * (i + .5) / 14, y = (haut(t) + bord(t)) / 2 + (i % 2 ? -.6 : .6) * gap * .2; return `<circle cx="${(x0 + (x1 - x0) * t).toFixed(1)}" cy="${y.toFixed(1)}" r="${(.55 + (i % 3) * .22).toFixed(2)}" fill="${nuit ? "#2a8aa8" : "#3ad0ff"}"/>`; }).join("");
          const c = nuit ? { vh: "#5a5648", vhc: "#7a766a", vhs: "#4a4638", vb: "#6a6656", vbc: "#8a8676", vbs: "#55513f", tr: "#3a362a" }
            : { vh: "#cfc2a4", vhc: "#efe6d2", vhs: "#c2b394", vb: "#e2d6bc", vbc: "#fbf5e8", vbs: "#cbbc9c", tr: "#8a7a60" };
          const coquille = `<g transform="translate(8 406.8) scale(.8)"><defs><clipPath id="phbd-bn-cb"><path d="${vBas}"/></clipPath><clipPath id="phbd-bn-ch"><path d="${vHaut}"/></clipPath><clipPath id="phbd-bn-eau"><rect x="0" y="84" width="160" height="20"/></clipPath></defs>
            <path d="${vHaut}" fill="${c.vh}"/>${pans(haut, dos - 6, c.vhc, c.vhs, "phbd-bn-ch")}<path d="${vHaut}" fill="none" stroke="${c.tr}" stroke-width=".8"/>
            <path d="${vBas}" fill="${c.vb}"/>${pans(bord, fond + 8, c.vbc, c.vbs, "phbd-bn-cb")}${ecailles}
            <path d="M${x0 + 6} ${fond - 9} C${x0 + 20} ${fond + 1} ${x1 - 20} ${fond + 1} ${x1 - 6} ${fond - 9}" stroke="${c.tr}" stroke-width="1.6" fill="none" opacity=".25"/>
            <path d="${vBas}" fill="none" stroke="${c.tr}" stroke-width=".8"/>
            <path d="${vBas}" fill="${P.mer[0]}" opacity=".4" clip-path="url(#phbd-bn-eau)"/>
            <path d="${manteau}" fill="url(#phbd-mt)" opacity="${nuit ? .6 : 1}" stroke="#2a6a4a" stroke-width=".6" stroke-linejoin="round"/>
            <path class="phb-bn-reflet" d="${manteau}" fill="#fff"/>${taches}
            <path d="M${Q((t) => bord(t) + levre * env(t) - .5, .04, .96).join(" L")}" stroke="#eaf8a8" stroke-width=".7" fill="none" opacity="${nuit ? .4 : .8}"/>
            <path d="M${Q((t) => bord(t) + levre * env(t) + 1.3, .03, .97).join(" L")}" stroke="${nuit ? "#a8a090" : "#fffaf0"}" stroke-width="1.3" fill="none" stroke-linejoin="round" opacity=".9"/></g>`;
          // une algue articulée : chaque segment est un groupe qui tourne autour de sa base, dans celui du segment du dessous
          const algue = (x, y, h, m, forme, fill, d, a = 5) => {
            const L = h / m;
            let html = "";
            for (let i = m - 1; i >= 0; i--) {
              const y0 = y - i * L;
              let corps = "";
              if (forme === "ruban") { const W = t => 2.2 * Math.sin(Math.PI * (t * .88 + .1)) + .4, w0 = W(i / m), w1 = W((i + 1) / m), o = (i % 2 ? 1 : -1) * .4;
                corps = `<path d="M${(x - w0).toFixed(2)} ${(y0 + .4).toFixed(2)} Q${(x - (w0 + w1) / 2 + o).toFixed(2)} ${(y0 - L / 2).toFixed(2)} ${(x - w1).toFixed(2)} ${(y0 - L - .4).toFixed(2)} L${(x + w1).toFixed(2)} ${(y0 - L - .4).toFixed(2)} Q${(x + (w0 + w1) / 2 + o).toFixed(2)} ${(y0 - L / 2).toFixed(2)} ${(x + w0).toFixed(2)} ${(y0 + .4).toFixed(2)} Z" fill="${fill}"/><path d="M${x} ${(y0 + .4).toFixed(2)} V${(y0 - L - .4).toFixed(2)}" stroke="#2a5a2a" stroke-width=".4" opacity=".5"/>`; }
              if (forme === "herbe") { const w = 1 * (1 - i / m) + .25; corps = `<path d="M${(x - w).toFixed(2)} ${y0.toFixed(2)} L${(x - w * .7).toFixed(2)} ${(y0 - L - .5).toFixed(2)} L${(x + w * .7).toFixed(2)} ${(y0 - L - .5).toFixed(2)} L${(x + w).toFixed(2)} ${y0.toFixed(2)} Z" fill="${fill}"/>`; }
              if (forme === "plume") corps = `<path d="M${x} ${y0.toFixed(2)} V${(y0 - L - .4).toFixed(2)}" stroke="${fill}" stroke-width="1"/><path d="M${x} ${(y0 - L * .4).toFixed(2)} q-2.4 -.8 -3.2 -2.4 M${x} ${(y0 - L * .8).toFixed(2)} q2.4 -.8 3.2 -2.4" stroke="${fill}" stroke-width="1.1" fill="none" stroke-linecap="round"/>`;
              html = `<g class="phb-seg" style="--a:${(a * (.5 + i / m)).toFixed(1)}deg;transform-origin:${x}px ${y0.toFixed(2)}px;animation-delay:-${(d + i * .28).toFixed(2)}s">${corps}${html}</g>`;
            }
            return html;
          };
          const vert = nuit ? "#2a4a2a" : "url(#phbd-bn-al)", rouge = nuit ? "#5a2a30" : "#c84a5a", rouge2 = nuit ? "#5a2a30" : "#d85a6a", herbe = nuit ? "#2a4a2a" : "#5aae6a";
          const algues = `${algue(26, 481, 24, 5, "ruban", vert, 0)}${algue(34, 481, 16, 4, "plume", rouge, .6, 7)}${algue(10, 478, 14, 4, "plume", rouge2, 1.1, 7)}${[16, 18.4, 20.8].map((x, i) => algue(x, 481, 13 + i * 3, 4, "herbe", herbe, i * .3, 7)).join("")}`;
          const poisson = (k1, k2, sc) => `<g transform="scale(${sc})"><g class="phb-pq-corps"><path d="M0 0 C3 -3.4 9 -3.6 12 0 C9 3.6 3 3.4 0 0 Z" fill="${k1}"/><path d="M4 -2.6 C6 -4.6 8 -4.4 8.6 -2.8" fill="${k2}"/><circle cx="9.8" cy="-.6" r=".7" fill="#111"/><circle cx="10" cy="-.8" r=".25" fill="#fff"/></g><g class="phb-pq-queue"><path d="M0 0 L-4.4 -3.4 L-3.4 0 L-4.4 3.4 Z" fill="${k2}"/></g></g>`;
          const poissons = `<g opacity="${nuit ? .35 : .8}"><g class="phb-pq1"><g>${poisson("#f4a020", "#e0601a", .7)}</g></g><g class="phb-pq2"><g>${poisson("#3a8ad8", "#1a5aa8", .62)}</g></g></g>`;
          return `<g><defs><linearGradient id="phbd-mt" x1="0" y1="0" x2="1" y2="0">${["#6aa83a", "#c8a83a", "#4a9a6a", "#c8a83a", "#6aa83a"].map((k2, i) => `<stop offset="${i / 4}" stop-color="${k2}"/>`).join("")}</linearGradient>
              <linearGradient id="phbd-bn-al" gradientUnits="userSpaceOnUse" x1="0" y1="481" x2="0" y2="456"><stop offset="0" stop-color="#2f6a3a"/><stop offset="1" stop-color="#7ac86a"/></linearGradient></defs>
            <ellipse cx="72" cy="480" rx="40" ry="5" fill="#06121c" opacity=".18"/>${ronds(72, 474, 42, 5.4, .8)}
            ${algues}${coquille}
            ${poissons}
            <g class="phb-clapot"><path d="M36 474.4 q8 -1.4 16 0 q9 -1.4 18 0 q9 -1.4 18 0 q8 -1.4 16 0" stroke="#fff" stroke-opacity="${nuit ? .3 : .6}" stroke-width="1.1" fill="none" stroke-linecap="round"/></g></g>`;
        })() : "")}
        ${e.veto ? (() => {
          // la tortue vétérinaire (choisie en quatre tours de propositions) nage vers l'île pendant que Philibert est soigné :
          // vue de côté, carapace qui affleure (le dessous plus pâle sous la surface), la tête dehors ; la grande nageoire avant
          // bat comme une aile, la petite arrière gouverne ; sa trousse à croix rouge attachée sur la carapace ; un petit
          // bourrelet d'écume sous le menton (jamais devant la tête), sillage en V derrière. Dessin local, échelle 0,9.
          const k = (j, a) => nuit ? a : j, surf = 59;
          const dessous = `<g class="phb-to-av"><path d="M78 60 C72 64 62 70 54 72 C60 66 68 61 76 57 Z" fill="${k("#7a9a4a", "#3e4e2a")}"/></g><g class="phb-to-ar"><path d="M58 60 C54 62 50 64 46 64 C50 61 54 59 58 58 Z" fill="${k("#7a9a4a", "#3e4e2a")}"/></g>
            <path d="M56 60 C56 52 66 48 76 48 C86 48 94 52 96 60 C90 64 64 64 56 60 Z" fill="${k("#5a7a3a", "#2e3e22")}"/>`;
          const carapace = `<path d="M56 60 C56 52 66 48 76 48 C86 48 94 52 96 60 Z" fill="${k("#5a7a3a", "#2e3e22")}"/><path d="M62 56 L70 51 L80 50 L88 52 M70 51 L72 58 M80 50 L81 58 M88 52 L86 58" stroke="${k("#3a5a24", "#1e2a14")}" stroke-width=".8" fill="none"/>
            <ellipse cx="72" cy="52.4" rx="9" ry="1.8" fill="#fff" opacity="${nuit ? .08 : .22}"/>
            <g transform="translate(70 43)"><rect x="0" y="0" width="11" height="6.4" rx="1.4" fill="${k("#f4efe6", "#8a867e")}" stroke="#b8b0a0" stroke-width=".5"/><path d="M5.5 1 v4.4 M3.3 3.2 h4.4" stroke="#d9343c" stroke-width="1.2"/><path d="M1 6 L-2 9 M10 6 L13 9" stroke="#8a7a5a" stroke-width=".6"/></g>`;
          const tete = `<path d="M94 58 C98 52 106 50 110 54 C111 57 106 59 98 59 Z" fill="${k("#8aaa5a", "#46562e")}"/><circle cx="106" cy="53.4" r=".9" fill="#111"/><path d="M106.6 56.4 q1.4 .4 2.6 -.4" stroke="#3a5a24" stroke-width=".5" fill="none"/>`;
          return `<g transform="translate(743 248) scale(.9)"><defs><clipPath id="phbd-to-sous"><rect x="0" y="${surf}" width="160" height="41"/></clipPath><clipPath id="phbd-to-sur"><rect x="0" y="0" width="160" height="${surf}"/></clipPath></defs>
            ${[0, .6, 1.2].map(d => `<path class="phb-to-sillage" style="animation-delay:-${d}s" d="M56 58.6 C48 56 40 54.6 30 55 M56 60.6 C48 63 40 64.4 30 64" stroke="#fff" stroke-width="1" opacity="${nuit ? .4 : .8}" fill="none"/>`).join("")}
            <g class="phb-to-avance"><g clip-path="url(#phbd-to-sous)" opacity=".45">${dessous}</g><g clip-path="url(#phbd-to-sur)">${carapace}</g>
              <g class="phb-to-moustache"><path d="M110 59.4 C107 59 103 59.2 100 59.8" stroke="#fff" stroke-width="1.1" fill="none" opacity="${nuit ? .45 : .9}" stroke-linecap="round"/></g><ellipse cx="109.4" cy="59.4" rx="2.2" ry=".8" fill="#fff" opacity="${nuit ? .45 : .9}"/>
              <g clip-path="url(#phbd-to-sur)">${tete}</g></g>
            <path d="M54 ${surf} C70 ${surf - 1.6} 90 ${surf - 1.6} 96 ${surf}" stroke="#fff" stroke-width="1" opacity="${nuit ? .35 : .75}" fill="none"/></g>`;
        })() : ""}
      </svg>
      <svg class="phb-l phb-palmes ${PC ? "js" : "vent"}"${PC ? " data-cocotier" : ""} viewBox="0 0 1000 500" preserveAspectRatio="none" aria-hidden="true">
        ${(PC || N).couronne([222, 200], { palmes: P.palmes, sec: P.sec, noix: P.noix }, "phbd-cr")}
      </svg>
      ${nuit ? `<div class="phb-l phb-vignette" aria-hidden="true"></div>` : ""}
      ${jourSec && ombres ? `<div class="phb-l phb-chaleur" aria-hidden="true">${[0, 1, 2].map(i => `<i style="left:${61 + i * 3.4}%;animation-delay:-${i * .9}s"></i>`).join("")}
        ${S.haut > .55 ? [[24, 80], [36, 76], [50, 80], [74, 82], [82, 88], [44, 92]].map(([x, y], i) => `<i class="sable" style="left:${x}%;top:${y}%;animation-delay:-${(i * .7).toFixed(1)}s"></i>`).join("") : ""}</div>` : ""}
      <div class="phb-l phb-crabes" aria-hidden="true">${[0, 1].map(i => `<div class="phb-crabe${CR ? " js" : ""}"${CR ? ` data-crabe="fantome" data-min="${[-1, -3.2][i]}" data-max="${[4, 2.6][i]}"` : ""} style="left:${18 + i * 50}%;top:${85 - i * 4}%;--d:${13 + i * 3}s;--r:-${i * 5}s">${CR ? CR.svg("fantome", "phbd-cb" + i) : N.crabe("phbd-cb" + i)}</div>`).join("")}
        <div class="phb-violon${CR ? " js" : ""}"${CR ? ' data-crabe="violoniste" data-min="-1.6" data-max="1.6"' : ""} style="left:52%;top:87%;--d:17s;--r:-3s">${CR ? CR.svg("violoniste", "phbd-cv") : N.violoniste("phbd-cv")}</div>
        ${jourSec ? (OI
          ? `<div class="phb-goeland-sol js" data-oiseau="sol" data-x="60" data-y="77"><div class="gs-sol">${OI.svgSol("phbd-gp")}</div><div class="gs-vol">${OI.svgVol("phbd-gv")}</div></div>`
          : `<div class="phb-goeland-sol" style="left:60%;top:77%;--d:48s;--r:-6s"><div class="gs-sol">${N.goelandPose("phbd-gp")}</div><div class="gs-vol">${N.goeland("phbd-gv")}</div></div>`) : ""}</div>
      ${jourSec && ["printemps", "ete"].includes(P.sa) ? `<div class="phb-l phb-papillons" aria-hidden="true">${[0, 1].map(i => `<div class="phb-papillon" style="left:${30 + i * 30}%;top:${58 - i * 8}%;--d:${11 + i * 4}s;--r:-${i * 3}s">${N.papillon(i === 1)}</div>`).join("")}</div>` : ""}
      ${nuit && met !== "pluie" && P.sa !== "hiver" ? `<div class="phb-l phb-lucioles" aria-hidden="true">${Array.from({ length: 7 }, (_, i) =>
        `<i style="left:${18 + (i * 37) % 60}%;top:${55 + (i * 13) % 28}%;--d:${5 + i % 3 * 2}s;animation-delay:-${i * 1.1}s"></i>`).join("")}</div>` : ""}
      ${met === "pluie" ? `<div class="phb-l phb-impacts" aria-hidden="true">${Array.from({ length: 30 }, (_, i) => {
        const flaque = i % 5 === 0, x = flaque ? 37 + (i * 7) % 10 : 13 + (i * 37) % 75, y = flaque ? 86 + (i * 3) % 5 : 74 + (i * 13) % 24;
        return `<i style="left:${x}%;top:${y}%;animation-delay:-${((i * .37) % 1.4).toFixed(2)}s;animation-duration:${(1 + (i % 4) * .2).toFixed(1)}s"></i>`;
      }).join("")}</div>
      <div class="phb-l phb-brume" aria-hidden="true"></div><div class="phb-l phb-pluie" aria-hidden="true"><svg viewBox="0 0 1000 1000" preserveAspectRatio="none">${gouttes()}</svg></div>` : ""}
      ${P.temps === "brume" ? `<div class="phb-l phb-brume phb-brume-saison" aria-hidden="true"></div>` : ""}
      ${nuit && TX ? `<div class="phb-l phb-grain" style="background-image:url(${window.PhilibertTextures.image("grain", 128)})" aria-hidden="true"></div>` : ""}
      ${mc("dessus")}${lumiereScene(P, S)}
      <div class="phb-l phb-nuit" style="--o-on:${nuit ? .2 : ph === "coucher" ? .1 : ph === "aube" ? .08 : 0};--o-off:${nuit ? .34 : ph === "coucher" ? .1 : ph === "aube" ? .08 : 0}" aria-hidden="true"></div>
      ${absent() ? `<div class="phb-l phb-pancarte" role="status"><div>${e.veto
        ? `<b>Philibert se repose chez le vétérinaire</b><span>retour dans ${fmtH(e.veto.reste_s)} · la tortue s'occupe bien de lui</span>`
        : `<b>Philibert est en pension chez la voisine</b><span>sur l'île d'à côté, tout est en pause</span><button class="phb-b phb-prim" data-phb="revenir">Le faire revenir</button>`}</div></div>` : ""}`;
  }

  // Position de Philibert sur l'île (en % de la scène : gauche du dessin, bas des pattes)
  function place(e, r) {
    if (r === "bain_mer") return { x: 82, y: 86, pose: "nage" };
    if (r === "bain_flaque") return { x: 34.5, y: 90, pose: "nage" };
    if (e.position === "palmier") return { x: 14.6, y: 43, pose: "dort", rot: -8 };
    if (e.position === "rocher") return { x: 57, y: 75.6, pose: e.dort ? "dort" : "plat" };
    return { x: flaneX, y: 87, pose: e.dort ? "dort" : "debout" };
  }

  function rendreScene() {
    const sc = dlg.querySelector(".phb-scene");
    if (!sc || !e) return;
    dlg.toggleAttribute("data-lumiere", !!e.lumiere);
    dlg.toggleAttribute("data-lampe", !!(e.lampe.possede && e.lampe.allumee));
    const cle = [e.ciel.phase, e.ciel.meteo, e.ciel.saison, e.ciel.temps, e.lampe.possede, (e.deco || []).join(), e.niveau, Math.round(e.ciel.heure * 2),
      e.veto ? Math.round(e.veto.reste_s / 600) : ""].join("|");
    if (cle !== cleScene) {
      const dec = sc.querySelector(".phb-decor"), V = vent(e);
      dec.innerHTML = decor(e);
      dec.style.setProperty("--vd", V.d); dec.style.setProperty("--vf", V.f); dec.dataset.vent = V.d;
      if (window.PhilibertCrabes) window.PhilibertCrabes.animer(dec);                   // crabes vivants (moteur commun)
      if (window.PhilibertOiseaux) window.PhilibertOiseaux.animer(dec);                 // goélands vivants (moteur commun)
      if (window.PhilibertCocotier) window.PhilibertCocotier.animer(dec);               // palmes vivantes (moteur commun)
      if (window.PhilibertVagues) window.PhilibertVagues.animer(dec);                   // houle et vague qui déferle (moteur commun)
      if (window.PhilibertMeteo) window.PhilibertMeteo.animer(dec);                     // étoiles filantes, éclairs, rafales (moteur commun)
      cleScene = cle;
      const P = palette(e);           // bandes de part et d'autre de la scène (écran large) : même ciel et même mer
      sc.parentElement.style.background = `linear-gradient(${P.c[0]}, ${P.c[1]} 29%, ${P.c[2]} 48.5%, ${melange(P.mer[0], P.c[2], .35)} 50%, ${P.mer[0]} 54%, ${P.mer[1]})`;
    }
    const perso = sc.querySelector(".phb-perso");
    perso.hidden = absent();
    sc.querySelector(".phb-crottes").innerHTML = absent() ? "" : Array.from({ length: e.crottes }, (_, i) =>
      `<button class="phb-crotte" style="left:${[44, 58, 39, 66][i]}%;top:${[92, 94, 85, 89][i]}%" data-phb="nettoyer" aria-label="Ramasser la crotte">
       <svg viewBox="0 0 20 16"><ellipse cx="10" cy="14.6" rx="8" ry="1.2" fill="#3b2a12" opacity=".2"/>
       <path d="M2.4 13.6 C1.6 11.4 3.4 9.6 6.4 9.8 C8.6 8.4 11.6 8.6 13 10.2 C14.4 11.6 13.6 14.2 11 14.6 L5 14.8 C3.8 14.8 2.8 14.4 2.4 13.6 Z" fill="#5e4026"/>
       <path d="M4 11.6 C6 10.4 9 10.2 11.4 11" stroke="#7a5634" stroke-width=".8" fill="none"/>
       <path d="M12.6 10.6 C14.2 9 17.6 9.4 18.2 11.6 C18.6 13.4 16.8 14.6 14.6 14.4 C13 14.2 12.2 12.4 12.6 10.6 Z" fill="#f3efe2" stroke="#cfc8b2" stroke-width=".5"/>
       <ellipse cx="15.4" cy="11.4" rx="1.4" ry=".6" fill="#fff"/></svg></button>`).join("");
    if (absent()) { posPrec = null; return; }
    if (trajet) return;                                  // un trajet animé le déplace lui-même (bain, palmier)
    if (posPrec && posPrec !== e.position && (e.position === "palmier" || posPrec === "palmier") && peutAnimer()) {
      const monte = e.position === "palmier";
      posPrec = e.position;
      finTrajet = grimper(perso, monte);
      return;
    }
    posPrec = e.position;
    const p = place(e, reaction);
    perso.style.setProperty("--x", p.x);
    perso.style.setProperty("--y", p.y);
    perso.style.setProperty("--rot", (p.rot || 0) + "deg");
    // la nuit, la lanterne (x ≈ 31 %) éclaire Philibert d'autant plus qu'il en est près (--lux, utilisé par le CSS)
    perso.style.setProperty("--lux", e.ciel.phase === "nuit" && e.lumiere ? Math.max(0, 1 - Math.abs(p.x + 8.5 - 31.4) / 32).toFixed(2) : "0");
    const h = e.humeur === "appel" ? "calme" : e.humeur;
    const html = D.svg({ stade: e.stade, variante: e.variante, mutation: e.mutation, marques: e.marques, humeur: e.dort ? "dort" : reaction === "refus" ? "grognon" : h, pose: p.pose,
      portes: e.portes, mue: e.mue, ventre: e.ventre_rond, malade: !!e.malade, froid: e.jauges.chaleur < 35, label: e.titre, fendu: e.stade === "oeuf" && e.age_jours > .004, uid: "i",
      lumiere: lumierePerso(e, p.x + 8.5, p.y - 6) });
    const box = perso.querySelector(".phb-flip");
    if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; }
    perso.classList.toggle("plat", p.pose === "plat");
    perso.classList.toggle("nage", p.pose === "nage");
    perso.dataset.eau = reaction === "bain_flaque" ? "flaque" : "mer";
    perso.classList.toggle("dort", p.pose === "dort");
    perso.classList.toggle("malade", !!e.malade);
    perso.classList.toggle("froid", e.jauges.chaleur < 35 && !e.malade);
    perso.classList.toggle("chaud", e.jauges.chaleur > 85 && !e.malade);       // squelette : bouche ouverte de temps en temps pour se rafraîchir
  }

  // ---- petits effets (cœurs, gouttes, miettes, étoiles, coquillages) qui partent de sa tête ----
  function effet(type, n = 6) {
    if (reduit() || gm() || !e || absent()) return;
    const box = dlg.querySelector(".phb-effets");
    if (!box) return;
    const p = place(e, reaction), g = dlg.querySelector(".phb-perso").classList.contains("gauche");
    const x = p.x + (g ? 3 : 14), y = p.y - 12;
    const F = { coeur: ico("coeur"), etoile: ico("etoile"), goutte: ico("goutte"), coquillage: icone("coquillage"), miette: "", note: ico("bulle") };
    for (let i = 0; i < n; i++) {
      const s = document.createElement("span");
      s.className = "phb-fx phb-fx-" + type;
      s.innerHTML = F[type] || "";
      const a = (i / n) * Math.PI * 2;
      s.style.left = x + "%"; s.style.top = y + "%";
      s.style.setProperty("--dx", (type === "coeur" || type === "etoile" ? (Math.random() - .5) * 60 : Math.cos(a) * (24 + Math.random() * 20)).toFixed(0) + "px");
      s.style.setProperty("--dy", (type === "miette" ? 18 + Math.random() * 14 : type === "goutte" ? -20 - Math.random() * 30 : -40 - Math.random() * 40).toFixed(0) + "px");
      s.style.animationDelay = (i * .06).toFixed(2) + "s";
      box.appendChild(s);
      setTimeout(() => s.remove(), 1900);
    }
  }
  function effetAliment(id) {
    if (reduit() || !e || absent()) return;
    const box = dlg.querySelector(".phb-effets");
    const p = place(e, ""), g = dlg.querySelector(".phb-perso").classList.contains("gauche");
    const s = document.createElement("span");
    s.className = "phb-fx phb-fx-aliment";
    s.innerHTML = icone(id);
    s.style.left = (p.x + (g ? 1 : 16)) + "%"; s.style.top = (p.y - 24) + "%";
    box.appendChild(s);
    setTimeout(() => s.remove(), 1200);
  }

  // ---- l'île garde la trace de ce qui s'y passe : empreintes de Philibert (signalées par son squelette à chaque pied
  // posé) et des crabes, sable projeté par ses pieds, ronds dans l'eau ; tout s'efface peu à peu ----
  function versScene(cx, cy) {                     // coordonnées de l'écran → % de la scène
    const sc = dlg.querySelector(".phb-scene");
    if (!sc) return null;
    const R = sc.getBoundingClientRect();
    return R.width ? [(cx - R.left) / R.width * 100, (cy - R.top) / R.height * 100] : null;
  }
  const surSable = (x, y) => y > 72 && y < 99 && x > 12 && x < 89 && !(x > 35 && x < 49 && y > 84 && y < 92.5);   // pas dans la flaque
  function marque(cls, x, y, duree, style = {}) {
    const box = dlg.querySelector(".phb-traces");
    if (!box) return;
    const i = document.createElement("i");
    i.className = cls;
    i.style.left = x.toFixed(2) + "%"; i.style.top = y.toFixed(2) + "%";
    for (const [k, v] of Object.entries(style)) i.style.setProperty(k, v);
    box.appendChild(i);
    while (box.children.length > 70) box.firstChild.remove();
    setTimeout(() => i.remove(), duree);
  }
  function empreinte(ev) {
    if (!peutAnimer() || !e || absent()) return;
    const p = versScene(ev.detail.x, ev.detail.y);
    if (p && surSable(p[0], p[1])) marque("phb-trace" + (ev.detail.loin ? " loin" : ""), p[0], p[1] + .6, 25500, { "--k": e.stade === "bebe" ? .6 : e.stade === "juvenile" ? .8 : 1 });
  }
  function sableVole(ev) {
    if (!peutAnimer() || !e || absent()) return;
    const p = versScene(ev.detail.x, ev.detail.y);
    if (!p || !surSable(p[0], p[1])) return;
    for (let n = 0; n < 3; n++) marque("phb-grain-vole", p[0], p[1], 700, {
      "--dx": (ev.detail.dx * (10 + Math.random() * 12)).toFixed(1) + "px", "--dy": (-6 - Math.random() * 10).toFixed(1) + "px", "animation-delay": (n * .04).toFixed(2) + "s" });
  }
  function ronds(x, y, n = 3) {
    if (!peutAnimer()) return;
    for (let k = 0; k < n; k++) marque("phb-rond-eau", x, y, 2600, { "animation-delay": (k * .35).toFixed(2) + "s" });
  }
  // les crabes laissent de petites traces quand ils filent sur le sable
  let crabesT = 0;
  const crabesPos = new WeakMap();
  function tracesCrabes() {
    clearTimeout(crabesT);
    if (!dlg.open) return;
    crabesT = setTimeout(tracesCrabes, 450);
    if (!peutAnimer() || !e) return;
    for (const c of dlg.querySelectorAll(".phb-crabe, .phb-violon")) {
      const r = c.getBoundingClientRect();
      if (!r.width) continue;
      const x = r.left + r.width / 2, avant = crabesPos.get(c);
      if (avant !== undefined && Math.abs(x - avant) < 7) continue;
      crabesPos.set(c, x);
      if (avant === undefined) continue;
      const p = versScene(x, r.bottom - r.height * .12);
      if (p && surSable(p[0], p[1])) marque("phb-trace crabe", p[0], p[1], 12000);
    }
  }

  // Petite flânerie sur la plage pendant que la fenêtre est ouverte (rien quand l'onglet est caché / mode jeu)
  function flaner() {
    clearTimeout(flanerT);
    if (!dlg.open) return;
    flanerT = setTimeout(flaner, 4000 + Math.random() * 5000);
    if (!e || document.hidden || gm() || reduit()) return;
    if (e.position !== "plage" || e.dort || e.stade === "oeuf" || reaction || trajet || feuille === "jeu" || absent()) return;
    const perso = dlg.querySelector(".phb-perso");
    const r = Math.random();
    if (r < .5) {
      const lent = e.malade || e.jauges.chaleur < 35;
      const cible = 38 + Math.random() * 26, duree = Math.abs(cible - flaneX) * (lent ? .7 : .42);   // ≈ rythme des pattes
      // demi-tour d'abord s'il change de sens (0,3 s), puis il part dans la direction où il regarde
      const tourne = perso.classList.contains("gauche") !== (cible < flaneX);
      perso.classList.toggle("gauche", cible < flaneX);
      const partir = () => {
        perso.classList.add("marche");
        perso.style.transitionDuration = duree.toFixed(1) + "s";
        flaneX = cible;
        rendreScene();
        setTimeout(() => { if (trajet) return; perso.classList.remove("marche"); perso.style.transitionDuration = ""; }, duree * 1000 + 100);
      };
      if (tourne) setTimeout(partir, 340); else partir();
    } else if (r < .7) anim("hoche", 1500);
    else if (r < .85) anim("fanon", 1400);
    else anim("regarde", 1600);
  }
  function anim(c, ms) {
    const p = dlg.querySelector(".phb-perso");
    if (!p) return;
    p.classList.add(c);
    setTimeout(() => p.classList.remove(c), ms);
  }

  // ---- en-tête, jauges, paroles, soins ----
  function medaillon(e) {
    return `<span class="phb-medaillon" aria-hidden="true">${e.stade === "oeuf" ? D.svg({ stade: "oeuf", uid: "m" })
      : D.svg({ stade: e.stade, variante: e.variante, mutation: e.mutation, marques: e.marques, humeur: e.dort ? "dort" : "joyeux", portes: e.portes, malade: !!e.malade, label: "", uid: "m", leger: true })}</span>`;
  }
  function tete() {
    const t = e.ciel.temps || e.ciel.meteo, nuitC = e.ciel.phase === "nuit";
    const met = nuitC && ["soleil", "arc", "nuages", "pluie"].includes(t) ? (t === "pluie" ? "pluie" : t === "nuages" ? "nuage" : "lune") : ICO_METEO[t] || "soleil";
    const nomM = m => (nuitC && NOM_METEO_NUIT[m]) || NOM_METEO[m] || m;
    // prévision : les prochains changements de météo (heure locale), sans dire combien de temps dure la saison
    const NOM_PREV = { ...NOM_METEO, nuages: "nuages", soleil: (h => h >= 21 || h < 6 ? "ciel dégagé" : "soleil") };
    const prev = (e.ciel.prevision || []).slice(0, 3).map(p => {
      const n = NOM_PREV[p.meteo];
      return `${typeof n === "function" ? n(p.h) : n || p.meteo} vers ${p.h} h`;
    }).join(", puis ");
    const metTxt = { aube: "Aube", jour: "Jour", coucher: "Coucher de soleil", nuit: "Nuit" }[e.ciel.phase] + " · " +
      nomM(t);
    return `${medaillon(e)}
      <div class="phb-titres"><h2 id="phb-titre">${esc(e.titre)}</h2>
        <div class="phb-puces">${e.stade === "oeuf" ? `<span>Œuf</span>` : `<span>${esc(e.stade_nom)}</span><span>${age(e.age_jours)}</span><span>${poids(e.poids_g)}${e.ventre_rond ? " · ventre rond" : ""}</span>`}</div></div>
      <div class="phb-ciel-info"><span class="phb-puce" title="${esc(prev ? `Météo de l'île. Ensuite : ${prev}` : "Météo de l'île")}">${ico(met)}${metTxt}</span>
        <span class="phb-puce" title="${esc(e.ciel.saison_texte || "")}">${ico(ICO_SAISON[e.ciel.saison] || "fleur")}${esc(e.ciel.saison_nom || "")}</span>
        ${prev ? `<span class="phb-puce phb-puce-prev" title="Les prochains changements de météo">${ico(ICO_METEO[e.ciel.prevision[0].meteo] || "nuage")}Ensuite : ${esc(prev)}</span>` : ""}</div>
      <button class="phb-b phb-fermer phb-amb phb-theme" data-phb="theme" aria-pressed="${interfaceSombre()}"
        aria-label="${interfaceSombre() ? "Passer l'interface en clair" : "Passer l'interface en sombre"}" title="Interface claire ou sombre (réglage complet dans Réglages)">${ico(interfaceSombre() ? "soleil" : "lune")}</button>
      <button class="phb-b phb-fermer phb-amb" data-phb="ambiance" aria-pressed="${!!(e.reglages.sons && e.reglages.ambiance !== false)}"
        aria-label="${e.reglages.sons && e.reglages.ambiance !== false ? "Couper les bruits de l'île" : "Écouter les bruits de l'île"}" title="Bruits de l'île (vagues, pluie, vent, oiseaux…)">${ico(e.reglages.sons && e.reglages.ambiance !== false ? "son" : "muet")}</button>
      <span class="phb-coq" role="img" aria-label="${e.coquillages} coquillages">${icone("coquillage")}<b>${e.coquillages}</b></span>
      <button class="phb-b phb-fermer" data-phb="fermer" aria-label="Fermer l'île de Philibert">${ico("fermer")}</button>`;
  }
  const niveauJauge = v => v >= 60 ? "haut" : v >= 30 ? "moyen" : "bas";
  function blocJauges() {
    return `<div class="phb-jauges" role="list" aria-label="Jauges de Philibert">${JAUGES.map(([k, n, ic, c]) => {
      const v = e.jauges[k];
      return `<div class="phb-jauge" role="listitem" data-niveau="${niveauJauge(v)}" style="--c:${c}"><span class="phb-j-ic">${ico(ic)}</span>
        <span class="phb-j-nom">${n}</span><b>${v}</b>
        <span class="phb-j-barre" role="progressbar" aria-label="${n}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${v}"><i style="width:${v}%"></i></span></div>`;
    }).join("")}</div>`;
  }
  function parole() {
    if (message) return message;
    if (e.niveau === "oeuf") return "L'œuf est bien au chaud dans le sable. Il va bientôt éclore… (les œufs d'iguane incubent dans le sable chaud)";
    if (e.niveau === "veto") return `La tortue vétérinaire prend soin de lui sur l'île d'à côté. Pendant ce temps, ses jauges ne baissent pas. Retour dans ${fmtH(e.veto.reste_s)}.`;
    if (e.niveau === "pension") return "Philibert est chez la voisine : tout est en pause (ses jauges et son âge). Fais-le revenir quand tu veux.";
    if (e.dort) return e.sieste ? "Petite sieste sur le sable chaud…" : "Chut… Philibert dort en haut de son palmier.";
    if (e.malade) return `Il ne se sent pas bien : il a ${e.malade.texte}. Un remède, du repos et de la chaleur l'aideront.`;
    if (e.appel && e.appel.type === "caprice" && e.jauges.bonheur <= 30) return "Philibert te regarde avec insistance… a-t-il vraiment besoin de quelque chose ?";
    const b = e.besoins.filter(x => x.id !== "ventre");
    if (b.length) return b[0].texte;
    if (e.jauges.chaleur < 35) return "Brrr… il fait frisquet pour un lézard à sang froid.";
    if (e.humeur === "joyeux") return "Philibert hoche la tête : tout va bien sur son île !";
    return "Philibert prend le temps de vivre, entre le sable et la mer.";
  }
  function blocEtat() {
    const b = e.besoins;
    const ev = e.evenement;
    const etat = absent() || e.niveau === "oeuf" ? "" : e.malade ? `<span class="phb-pastille malade">${ico("soin")}Malade</span>`
      : e.niveau === "fatigue" ? `<span class="phb-pastille fatigue">${ico("lune")}${e.grognon ? "Grognon" : "Pas au mieux"}</span>` : `<span class="phb-pastille forme">${ico("coeur")}En forme</span>`;
    const appel = e.appel && (e.appel.type !== "caprice" || e.jauges.bonheur <= 30) ? `<span class="phb-pastille appel" title="${e.appel.type === "caprice" ? "Il réclame de l'attention… mais a-t-il vraiment besoin de quelque chose ?" : "Il a besoin de toi"}">${ico("bulle")}Il t'appelle</span>` : "";
    return `<div class="phb-parole" role="status"><p>${esc(parole())}</p></div>
      <div class="phb-besoins">${etat}${appel}${e.dort ? `<span class="phb-pastille dort">${ico("lune")}${e.sieste ? "Sieste" : "Il dort"}</span>` : ""}
        ${b.map(x => `<span class="phb-besoin">${ico(ICO_BESOIN[x.id] || "bulle")}${esc(x.texte)}</span>`).join("")}</div>
      ${ev ? `<div class="phb-evt"><span class="phb-evt-txt"><b>Sur l'île :</b> ${esc(ev.texte)}</span> ${Object.entries(ev.choix).map(([k, t]) => `<button class="phb-b" data-phb="evenement" data-choix="${k}">${esc(t)}</button>`).join("")}</div>` : ""}`;
  }
  function tuile(act, ic, txt, c, opts = {}) {
    return `<button class="phb-tuile" style="--c:${c}" data-phb="${act}"${opts.off ? " disabled" : ""}${opts.titre ? ` title="${esc(opts.titre)}"` : ""}${opts.pressed != null ? ` aria-pressed="${opts.pressed}"` : ""}>
      <span class="phb-tuile-ic">${ico(ic)}</span><span class="phb-tuile-txt">${txt}</span></button>`;
  }
  function boutons() {
    const off = ["oeuf", "veto", "pension"].includes(e.niveau);
    const o = { off };
    return `<div class="phb-actions" role="toolbar" aria-label="Soins">
        ${tuile("f-nourrir", "nourrir", "Nourrir", "#3a9e4a", { ...o, titre: "Repas de verdure, fleurs, friandises" })}
        ${tuile("chauffer", "soleil", "Chauffer", "#e8731a", { ...o, titre: nuitHeure() ? "La nuit, c'est la lampe chauffante" : "Au soleil sur le rocher chaud" })}
        ${e.lampe.possede ? tuile("lampe", "flamme", e.lampe.allumee ? "Lampe allumée" : "Lampe éteinte", "#c4552a", { ...o, pressed: e.lampe.allumee, titre: "Lampe chauffante (sans lumière)" }) : ""}
        ${nuitHeure() || !e.lumiere ? tuile("lumiere", e.lumiere ? "lune" : "ampoule", e.lumiere ? "Éteindre" : "Rallumer", "#3b5a9a", { ...o, pressed: !e.lumiere, titre: "La nuit, il dort mieux dans le noir" }) : ""}
        ${tuile("f-bain", "goutte", "Bain", "#2a86cc", o)}
        ${tuile("nettoyer", "balai", "Nettoyer", "#8a6a3d", o)}
        ${tuile("soigner", "soin", `Soigner${e.inventaire.remede ? ` <small>×${e.inventaire.remede}</small>` : ""}`, "#d4483b", { ...o, titre: "Donner un remède (il agit mieux au chaud)" })}
        ${tuile("caresser", "main", "Caresser", "#e0507a", o)}
        ${tuile("f-jouer", "de", "Jouer", "#7356cf", { ...o, titre: "Mini-jeux : bonheur et coquillages" })}
        ${tuile("feliciter", "etoile", "Féliciter", "#d69a0b", { ...o, titre: "Juste après une bonne action" })}
        ${tuile("gronder", "bulle", "Gronder", "#5f717a", { ...o, titre: "Doucement : pour un caprice, pas pour un vrai besoin" })}
      </div>
      <div class="phb-actions phb-actions-2" role="toolbar" aria-label="Île">
        ${tuile("ramasser", "coquillage", `Ramasser${e.ramasser_dans_s ? ` <small>${fmtH(e.ramasser_dans_s)}</small>` : ""}`, "#c9785f", { off, titre: e.ramasser_dans_s ? "La mer en rapporte dans " + fmtH(e.ramasser_dans_s) : "Ramasser des coquillages sur la plage" })}
        ${tuile("f-boutique", "panier", "Boutique", "#0d6470")}
        ${tuile("f-garde", "chapeau", "Garde-robe", "#a8812f")}
        ${tuile("f-carnet", "livre", "Carnet", "#6a5a38")}
        ${tuile("f-reglages", "reglages", "Réglages", "#5f717a")}
      </div>`;
  }

  // ---- panneaux ----
  const titre = (ic, t, petit = "") => `<h3>${ico(ic)}<span>${t}${petit ? ` <small>${petit}</small>` : ""}</span></h3>`;
  function feuilleNourrir() {
    const groupes = [["Repas du quotidien", ["verdure", "legume"]], ["Fleurs", ["fleur"]], ["Friandises — à limiter", ["friandise"]]];
    return `${titre("nourrir", "Nourrir Philibert", "· 100 % végétal")}
      ${groupes.map(([t, cats]) => `<div class="phb-groupe">${t}</div><div class="phb-grille">${Object.entries(cat.aliments).filter(([, a]) => cats.includes(a.cat)).map(([id, a]) => {
        const n = a.prix ? (e.inventaire[id] || 0) : "∞";
        return `<button class="phb-carte" data-phb="nourrir" data-aliment="${id}" ${a.prix && !n ? "disabled" : ""} title="${esc(a.texte)}">
          <span class="phb-ic">${icone(id)}</span><span>${esc(a.nom)}</span><small>${a.prix ? `×${n}` : "gratuit"}</small></button>`;
      }).join("")}</div>`).join("")}
      <p class="phb-astuce">${ico("fleur")}<span>Le savais-tu ? Un iguane vert ne mange que des plantes. Il en manque ? Passe à la <button class="phb-lien" data-phb="f-boutique">boutique</button>.</span></p>`;
  }
  function feuilleBain() {
    return `${titre("goutte", "Le bain")}<div class="phb-grille phb-grille-2">
      <button class="phb-carte" data-phb="bain" data-lieu="flaque"><span class="phb-ic phb-ic-ico" style="--c:#2a86cc">${ico("goutte")}</span><span>Bain tiède dans la flaque</span><small>propreté, aide la mue</small></button>
      <button class="phb-carte" data-phb="bain" data-lieu="mer"><span class="phb-ic phb-ic-ico" style="--c:#0f8fb0">${ico("vent")}</span><span>Nager dans la mer</span><small>bonheur, mais l'eau rafraîchit</small></button></div>`;
  }
  // onglet « Couleurs » du carnet : les marques (fanon, crête, queue, yeux, motif), qui s'ajoutent à la couleur du corps
  function marquesCarnet(c) {
    const MQ = cat.marques || {}, CAT = cat.categories_marques || {}, vues = new Set(c.marques_vues || []), porte = new Set(c.marques || []);
    if (!Object.keys(MQ).length) return "";
    const stade = c.stade === "oeuf" ? "bebe" : c.stade === "bebe" ? "juvenile" : c.stade;
    return `<h4 class="phb-sous-titre">Marques</h4>
      <p class="phb-gris">D'autres mutations, qui s'ajoutent à sa couleur : une par partie du corps, gagnée à une mue selon sa vie.
        ${vues.size} marque${vues.size > 1 ? "s" : ""} découverte${vues.size > 1 ? "s" : ""} sur ${Object.keys(MQ).length}.</p>
      ${Object.entries(CAT).map(([k, nomCat]) => `<p class="phb-cat-marque">${esc(nomCat)}</p><div class="phb-grille phb-grille-album">${Object.entries(MQ).filter(([, m]) => m.cat === k).map(([id, m]) => `
        <div class="phb-carte phb-couleur r-${m.rarete}${vues.has(id) ? " ok" : ""}">
          ${m.rarete !== "commun" ? `<span class="phb-ruban phb-rare">${ico("etoile")}${esc((cat.raretes || {})[m.rarete] || m.rarete)}</span>` : ""}
          <div class="phb-portrait">${vues.has(id) ? D.svg({ stade, variante: c.variante, mutation: c.mutation, marques: [id], humeur: "calme", label: m.nom, uid: "q" + id, leger: true })
            : `<div class="phb-mystere" aria-hidden="true">?</div>`}</div>
          <span>${vues.has(id) ? esc(m.nom) + (porte.has(id) ? " · porté" : "") : "Marque inconnue"}</span>
          <small>${vues.has(id) ? esc(m.texte) + " (" + esc(m.condition) + ")" : "Indice : " + esc(m.condition)}</small></div>`).join("")}</div>`).join("")}`;
  }
  function feuilleJouer() {
    const J = [["feuilles", "nourrir", "#3a9e4a", "Attrape les feuilles et les fleurs, évite les insectes : un palier de plus toutes les 20 s (9 paliers, 3 min au plus)"],
      ["course", "drapeau", "#e8731a", "Cours jusqu'au rocher chaud en 10 étapes, de plus en plus vite : saute les crabes, attrape les rayons de soleil"],
      ["devin", "loupe", "#7356cf", "Devine de quel côté il va tourner la tête : 5 manches, 3 vies, vise la partie parfaite"],
      ["rythme", "coeur", "#e0507a", "Reproduis ses hochements de tête ET son fanon, de plus en plus vite (3 à 14 gestes)"]];
    return `${titre("de", "Jouer avec Philibert")}<div class="phb-grille phb-grille-2">${J.map(([id, ic, c, t]) => `<button class="phb-carte phb-carte-jeu" data-phb="jeu" data-jeu="${id}">
      <span class="phb-ic phb-ic-ico" style="--c:${c}">${ico(ic)}</span><span>${esc(cat.jeux[id] || id)}</span><small>${esc(t)}</small></button>`).join("")}</div>
      <p class="phb-astuce">${ico("coquillage")}<span>Encore ${e.jeux_restants} coquillages à gagner aujourd'hui aux jeux. Bien au chaud, il joue mieux !</span></p>`;
  }
  // ---- boutique : chaque objet dessiné comme en jeu ----
  // Accessoires : Philibert qui le porte (son stade, ses couleurs), cadré là où il se porte. Déco et lampe chauffante :
  // le dessin même de l'île (groupe data-deco de decor()), au soleil de la saison, recadré sur l'objet. Calculés une
  // fois (mesure dans un calque caché) puis gardés.
  const vignettes = new Map();
  function mesurer(html, f) {
    const b = document.createElement("div");
    b.style.cssText = "position:fixed;left:-12000px;top:0;width:1000px;height:500px;visibility:hidden;pointer-events:none";
    b.setAttribute("aria-hidden", "true");
    b.innerHTML = html;
    dlg.appendChild(b);
    try { return f(b); } finally { b.remove(); }
  }
  function vignetteAccessoire(id, o) {
    const stade = e.stade === "oeuf" ? "bebe" : e.stade;
    const dessin = D.svg({ stade, variante: e.variante, mutation: e.mutation, marques: e.marques, humeur: "joyeux", portes: { [o.emplacement]: id }, uid: "bq" + id, label: o.nom });
    const k = "acc|" + id + "|" + stade + "|" + e.variante;
    let vb = vignettes.get(k);
    if (!vb) {
      // cadre carré mesuré sur le vrai dessin
      vb = mesurer(dessin, cal => {
        const sv = cal.querySelector("svg"), R = sv.getBoundingClientRect(), u = 128 / R.width;
        const boite = sel => {
          const rs = [...sv.querySelectorAll(sel)].map(n => n.getBoundingClientRect()).filter(r => r.width);
          if (!rs.length) return null;
          const x0 = Math.min(...rs.map(r => r.left)), y0 = Math.min(...rs.map(r => r.top)), x1 = Math.max(...rs.map(r => r.right)), y1 = Math.max(...rs.map(r => r.bottom));
          return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
        };
        const a = boite(".phb-acc"), t = boite(".phb-tete, .phb-r-tete");
        if (!a) return "0 0 128 64";
        // chapeau : la tête entière dessous ; lunettes, collier : centré sur l'objet, assez près pour bien le voir ; cape : tout le dos
        const b = o.emplacement === "tete" && t ? { x0: Math.min(a.x0, t.x0), y0: Math.min(a.y0, t.y0), x1: Math.max(a.x1, t.x1), y1: Math.max(a.y1, t.y1) } : a;
        const cote = o.emplacement === "tete" || id === "cape" ? Math.max(b.x1 - b.x0, b.y1 - b.y0) * 1.14 : Math.max(Math.max(a.w, a.h) * 1.5, t ? t.h * .8 : 0);
        const c = cote * u, cx = ((b.x0 + b.x1) / 2 - R.left) * u, cy = ((b.y0 + b.y1) / 2 - R.top) * u;
        return [cx - c / 2, cy - c / 2, c, c].map(v => v.toFixed(1)).join(" ");
      });
      vignettes.set(k, vb);
    }
    return dessin.replace(/viewBox="[^"]*"/, `viewBox="${vb}"`);
  }
  function vignettesDeco() {
    const k = "deco|" + (e.ciel.saison || "");
    if (vignettes.has(k)) return vignettes.get(k);
    const ids = Object.keys(cat.objets).filter(i => cat.objets[i].type === "deco");
    const f = { ...e, deco: ids, lampe: { ...e.lampe, possede: true },
      ciel: { ...e.ciel, phase: "jour", heure: 11, meteo: "soleil", temps: "soleil", teinte: null, prevision: [] } };
    const out = mesurer(`<div class="phb-decor">${decor(f)}</div>`, b => {
      const r = {}, ile = [...b.firstChild.children].find(n => n.querySelector && n.querySelector("[data-deco]"));
      if (!ile) return r;
      const defs = [...ile.querySelectorAll(":scope > defs")].map(d => d.outerHTML).join("");
      for (const g of ile.querySelectorAll("[data-deco]")) {
        const bb = g.getBBox(), m = Math.max(bb.width, bb.height) * .08, w = bb.width + 2 * m, h = bb.height + 2 * m, c = Math.max(w, h);
        // identifiants propres à la boutique (sinon ceux de l'île, déjà dans la page, prendraient le dessus)
        const h0 = defs + g.outerHTML, ids = new Set([...h0.matchAll(/\bid="([^"]+)"/g)].map(x => x[1]));
        const h1 = ids.size ? h0.replace(/(\bid="|#)([\w-]+)/g, (t, p, i) => ids.has(i) ? p + "bq" + g.dataset.deco + "-" + i : t) : h0;
        r[g.dataset.deco] = `<svg viewBox="${(bb.x - m - (c - w) / 2).toFixed(1)} ${(bb.y - m - (c - h) / 2).toFixed(1)} ${c.toFixed(1)} ${c.toFixed(1)}" aria-hidden="true">${h1}</svg>`;
      }
      return r;
    });
    vignettes.set(k, out);
    return out;
  }
  function vignette(id) {
    const o = cat.objets[id];
    try {
      if (o && o.type === "accessoire") return vignetteAccessoire(id, o);
      if (o && (o.type === "deco" || id === "lampe")) { const v = vignettesDeco()[id]; if (v) return v; }
    } catch (x) { console.error("Boutique :", x); }
    return icone(id);
  }
  function feuilleBoutique() {
    const O = cat.objets, A = cat.aliments;
    const onglets = { nourriture: "Nourriture", soins: "Soins et équipement", accessoires: "Accessoires", deco: "Déco de l'île" };
    let items;
    if (boutiqueOnglet === "nourriture") items = Object.entries(A).filter(([, a]) => a.prix).map(([id, a]) => {
      const promo = id === e.promo || id === e.promo2;
      return [id, a.nom, promo ? Math.max(1, a.prix - 1) : a.prix, a.texte, `en réserve : ${e.inventaire[id] || 0}`, false, promo];
    });
    else {
      const t = { soins: ["soin", "equipement"], accessoires: ["accessoire"], deco: ["deco"] }[boutiqueOnglet];
      items = Object.entries(O).filter(([, o]) => t.includes(o.type)).map(([id, o]) => {
        const a = id === "lampe" ? e.lampe.possede : (e.accessoires.includes(id) || e.deco.includes(id));
        return [id, o.nom, o.prix, o.texte, id === "remede" ? `en réserve : ${e.inventaire.remede || 0}` : a ? "déjà à toi" : "", a, false, o.rarete || "commun"];
      });
    }
    return `${titre("panier", "Boutique de l'île", `· tu as ${e.coquillages} coquillage${e.coquillages > 1 ? "s" : ""}`)}
      <div class="phb-onglets" role="tablist">${Object.entries(onglets).map(([k, t]) => `<button class="phb-b${k === boutiqueOnglet ? " phb-on" : ""}" role="tab" aria-selected="${k === boutiqueOnglet}" data-phb="boutique-onglet" data-o="${k}">${t}</button>`).join("")}</div>
      <div class="phb-grille">${items.map(([id, nom, prix, texte, info, possede, promo, rarete = "commun"]) => `<div class="phb-carte phb-article${promo ? " promo" : ""} r-${rarete}">
        ${promo ? `<span class="phb-ruban">de saison · −1</span>` : rarete !== "commun" ? `<span class="phb-ruban phb-rare">${ico("etoile")}${esc((cat.raretes || {})[rarete] || rarete)}</span>` : ""}
        <span class="phb-ic${cat.objets[id] && id !== "remede" ? " phb-ic-vrai" : ""}">${cat.objets[id] ? vignette(id) : icone(id)}</span><span>${esc(nom)}</span><small>${esc(texte)}</small>${info ? `<small class="phb-info">${esc(info)}</small>` : ""}
        <button class="phb-b phb-prim" data-phb="acheter" data-article="${id}" ${possede ? "disabled" : ""} aria-label="Acheter ${esc(nom)} pour ${prix} coquillages">${possede ? "✔ À toi" : `<span class="phb-ic-mini">${icone("coquillage")}</span>${prix}`}</button></div>`).join("")}</div>
      ${["accessoires", "deco"].includes(boutiqueOnglet) ? `<p class="phb-astuce">${ico("etoile")}<span>Les pièces <b>rares</b>, <b>très rares</b> et <b>légendaires</b> sont faites à la main par les artisans de l'île voisine, en un seul exemplaire : elles coûtent cher, mais les soins (remède, nourriture) restent toujours bon marché.</span></p>` : ""}
      ${boutiqueOnglet === "nourriture" ? `<p class="phb-astuce">${ico("nourrir")}<span>Pas d'insectes, de viande ni de croquettes ici : Philibert est herbivore. Le trèfle de l'île est toujours gratuit.</span></p>` : ""}`;
  }
  function feuilleGarde() {
    const slots = { tete: "Tête", yeux: "Yeux", cou: "Cou" };
    const parSlot = s => e.accessoires.filter(a => cat.objets[a].emplacement === s);
    return `${titre("chapeau", "Garde-robe")}<div class="phb-garde"><div class="phb-apercu">${D.svg({ stade: e.stade === "oeuf" ? "bebe" : e.stade, variante: e.variante, mutation: e.mutation, marques: e.marques, humeur: "joyeux", portes: e.portes, label: "Aperçu de Philibert", uid: "g" })}</div>
      <div>${Object.entries(slots).map(([s, n]) => `<div class="phb-groupe">${n}</div><div class="phb-ligne">${parSlot(s).map(a => `<button class="phb-b${e.portes[s] === a ? " phb-on" : ""}" data-phb="${e.portes[s] === a ? "retirer" : "porter"}" data-article="${a}" data-emplacement="${s}" aria-pressed="${e.portes[s] === a}">
        <span class="phb-ic-mini">${icone(a)}</span>${esc(cat.objets[a].nom)}${cat.objets[a].rarete && cat.objets[a].rarete !== "commun" ? `<small class="phb-r-puce r-${cat.objets[a].rarete}">${esc((cat.raretes || {})[cat.objets[a].rarete] || "")}</small>` : ""}</button>`).join("") || `<small class="phb-gris">Rien pour l'instant (voir la boutique).</small>`}</div>`).join("")}</div></div>`;
  }
  function portrait(x) {
    return `<div class="phb-portrait">${D.svg({ stade: x.stade, variante: x.variante, mutation: x.mutation, marques: x.marques, portes: x.portes, humeur: "joyeux", label: x.titre, uid: "a" })}</div>`;
  }
  function feuilleCarnet() {
    const c = carnetDonnees;
    const onglets = { historique: "Historique", album: "Album", couleurs: "Couleurs", stats: "Statistiques", succes: "Succès", cartes: "Cartes postales", faits: "Le savais-tu ?" };
    let corps = `<p class="phb-gris">Chargement…</p>`;
    if (c) {
      if (carnetOnglet === "historique") corps = `<ol class="phb-histo">${c.historique.map(h => `<li><time>${new Date(h.t * 1000).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</time> ${esc(h.texte)}</li>`).join("")}</ol>`;
      else if (carnetOnglet === "album") {
        const et = c.etapes || [], al = c.album || [];
        corps = `<div class="phb-groupe">Les étapes de ${esc(c.titre)}</div>
          ${et.length ? `<div class="phb-frise">${et.map(x => `<figure class="phb-photo">${portrait(x)}<figcaption><b>${esc(cat.stades[x.stade] || x.stade)}${x.variante ? " · " + esc(cat.variantes[x.variante] || "") : ""}</b><small>${date(x.t)} · ${age(x.age_jours)}</small></figcaption></figure>`).join("")}</div>`
            : `<p class="phb-gris">Encore un œuf : la première photo sera prise à l'éclosion.</p>`}
          <div class="phb-groupe">Les Philibert d'avant</div>
          ${al.length ? `<div class="phb-grille phb-grille-album">${al.map(x => `<div class="phb-carte phb-ancien">${portrait(x)}<span>${esc(x.titre)}</span>
            <small>${date(x.eclos || x.ne)} → ${date(x.fin)} · ${age(x.age_jours)}</small>
            <small>${x.repas} repas · ${x.jeux} parties · ${x.mues} mue${x.mues > 1 ? "s" : ""} · ${x.succes} succès${x.sejours_veto ? ` · ${x.sejours_veto} séjour${x.sejours_veto > 1 ? "s" : ""} chez la tortue` : ""}</small>
            <small class="phb-info">Il vit maintenant sur une île voisine.</small></div>`).join("")}</div>`
            : `<p class="phb-gris">Personne pour l'instant : quand tu recommences avec un nouvel œuf, Philibert part vivre sur une île voisine et garde sa place ici.</p>`}`;
      } else if (carnetOnglet === "couleurs") {
        const M = cat.mutations || {}, vues = new Set(c.mutations_vues || []), cur = c.mutation;
        corps = `<p class="phb-gris">À chaque mue, sa nouvelle peau peut changer de couleur selon sa vie : ce qu'il mange, le soleil, les bains, les jeux,
          le froid, les maladies soignées trop tard… ${vues.size} couleur${vues.size > 1 ? "s" : ""} découverte${vues.size > 1 ? "s" : ""} sur ${Object.keys(M).length}.</p>
          ${cur ? `<p class="phb-astuce">${ico("etoile")}<span>En ce moment : <b>${esc(cur.nom)}</b> (intensité ${cur.niveau} sur 3). ${esc(cur.texte)}</span></p>` : ""}
          <div class="phb-grille phb-grille-album">${Object.entries(M).map(([id, m]) => `<div class="phb-carte phb-couleur${vues.has(id) ? " ok" : ""}">
            <div class="phb-portrait">${vues.has(id) ? D.svg({ stade: c.stade === "oeuf" ? "bebe" : c.stade === "bebe" ? "juvenile" : c.stade, variante: c.variante, mutation: { id, niveau: 3 }, humeur: "calme", label: m.nom, uid: "k" + id, leger: true })
              : `<div class="phb-mystere" aria-hidden="true">?</div>`}</div>
            <span>${vues.has(id) ? esc(m.nom) : "Couleur inconnue"}</span><small>${vues.has(id) ? esc(m.texte) + " (" + esc(m.condition) + ")" : "Indice : " + esc(m.condition)}</small></div>`).join("")}</div>
          ${marquesCarnet(c)}`;
      } else if (carnetOnglet === "stats") {
        const s = c.stats, L = [["Âge", age(c.age_jours)], ["Né le", new Date(c.ne * 1000).toLocaleDateString("fr-FR")], ["Repas", s.repas], ["dont verdure et légumes", s.verdure], ["Fleurs", s.fleurs],
          ["Friandises", s.friandises], ["Verdures goûtées", `${c.gouts.length} / 6`], ["Refus (aliments pas pour lui)", s.refus], ["Bains (dont mer)", `${s.bains} (${s.bains_mer})`], ["Séances au soleil", s.soleil],
          ["Parties jouées", s.jeux], ["Caresses", s.caresses], ["Mues", s.mues], ["Maladies (guéries à la maison)", `${s.maladies} (${s.gueris})`], ["Séjours chez le vétérinaire", s.sejours_veto],
          ["Nuits dans le noir", s.nuits_eteintes], ["Saisons vécues", `${(c.saisons_vues || []).length} / ${Object.keys(cat.saisons || {}).length || 4}`], ["Météos vécues", `${(c.meteos_vues || []).length} / ${Object.keys(cat.meteos || {}).length || 7}`], ["Coquillages gagnés", s.coquillages_gagnes],
          ["Records : feuilles · course · devin · en rythme", `${s.meilleur_feuilles} (palier ${s.palier_feuilles || 0}) · ${s.meilleur_course || 0} (étape ${s.etape_course || 0}) · ${s.meilleur_devin} · ${s.meilleur_rythme} gestes`]];
        corps = `<table class="phb-tbl">${L.map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}</table>`;
      } else if (carnetOnglet === "succes") {
        const n = Object.values(c.succes).filter(s => s.quand).length;
        corps = `<p class="phb-gris">${n} succès sur ${Object.keys(c.succes).length}</p><div class="phb-grille">${Object.entries(c.succes).map(([, s]) => `<div class="phb-carte phb-succes${s.quand ? " ok" : ""}">
          <span class="phb-ic phb-ic-ico" style="--c:${s.quand ? "#d69a0b" : "#9aa6ab"}">${ico(s.quand ? "etoile" : "loupe")}</span><span>${esc(s.nom)}</span><small>${esc(s.texte)}${s.gain ? ` · +${s.gain} coquillages` : ""}</small>${s.quand ? `<small class="phb-info">${new Date(s.quand * 1000).toLocaleDateString("fr-FR")}</small>` : ""}</div>`).join("")}</div>`;
      } else if (carnetOnglet === "cartes") corps = c.cartes.length ? c.cartes.map(carteHtml).join("") : `<p class="phb-gris">Aucune carte postale : Philibert n'est jamais allé chez la tortue vétérinaire.</p>`;
      else corps = `<p class="phb-gris">${c.faits.length} fiche${c.faits.length > 1 ? "s" : ""} sur ${c.faits_total} — on en débloque en s'occupant de lui.</p>
        <ul class="phb-faits">${c.faits.map(f => `<li>${ico("fleur")}<span>${esc(f.texte)}</span></li>`).join("")}</ul>`;
    }
    return `${titre("livre", "Carnet de " + esc(c ? c.titre : "Philibert"))}
      <div class="phb-onglets" role="tablist">${Object.entries(onglets).map(([k, t]) => `<button class="phb-b${k === carnetOnglet ? " phb-on" : ""}" role="tab" aria-selected="${k === carnetOnglet}" data-phb="carnet-onglet" data-o="${k}">${t}</button>`).join("")}</div>${corps}`;
  }
  function carteHtml(c) {
    const u = "phbp" + (++nIco);
    // carte postale : la tortue vétérinaire (tortue verte, carapace à écailles) sur sa plage, au soleil
    const ecailles = [[54, 49, 60, 44, 67, 44, 70, 49, 64, 52, 57, 52], [44, 52, 50, 47, 54, 49, 57, 52, 52, 56, 46, 56], [70, 49, 74, 46, 79, 49, 78, 54, 73, 55, 64, 52],
      [46, 56, 52, 56, 57, 52, 64, 52, 62, 58, 50, 59], [64, 52, 73, 55, 76, 58, 70, 61, 62, 58, 64, 52]];
    return `<div class="phb-postale"><div class="phb-postale-img" aria-hidden="true"><svg viewBox="0 0 120 80"><defs>
        <linearGradient id="${u}c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f86cf"/><stop offset="1" stop-color="#cfe8f3"/></linearGradient>
        <linearGradient id="${u}m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f7fb0"/><stop offset=".5" stop-color="#2fc4c4"/><stop offset="1" stop-color="#9fe8de"/></linearGradient>
        <linearGradient id="${u}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4e6c2"/><stop offset="1" stop-color="#d9bf88"/></linearGradient>
        <radialGradient id="${u}t" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#9a8a4a"/><stop offset=".6" stop-color="#6b5e2e"/><stop offset="1" stop-color="#3e3618"/></radialGradient>
        <radialGradient id="${u}p" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#b9c08a"/><stop offset="1" stop-color="#7a8450"/></radialGradient>
        <radialGradient id="${u}o"><stop offset="0" stop-color="#fffbe8"/><stop offset=".4" stop-color="#ffe9a0" stop-opacity=".6"/><stop offset="1" stop-color="#ffe9a0" stop-opacity="0"/></radialGradient></defs>
      <rect width="120" height="44" fill="url(#${u}c)"/><circle cx="96" cy="16" r="13" fill="url(#${u}o)"/><circle cx="96" cy="16" r="4.2" fill="#fffdf2"/>
      <path d="M14 20 C20 16 30 17 32 21 C36 19 42 21 40 24 L12 24 C9 23 10 20 14 20 Z" fill="#fff" opacity=".9"/>
      <rect y="42" width="120" height="16" fill="url(#${u}m)"/><path d="M0 47 h120 M0 52 h120" stroke="#fff" stroke-opacity=".25" stroke-width=".5" stroke-dasharray="6 9 3 12"/>
      <path d="M0 62 C30 54 90 54 120 60 V80 H0 Z" fill="url(#${u}s)"/><path d="M0 62 C30 54 90 54 120 60" stroke="#fff" stroke-width="1.6" fill="none" opacity=".85" stroke-dasharray="9 2 4 2"/>
      <path d="M12 74 C12 60 10 46 4 34" stroke="#7a6650" stroke-width="2.6" fill="none"/>
      ${[[-40, 22], [-10, 24], [20, 22], [-80, 20], [50, 18]].map(([an, l]) => { const r = an * Math.PI / 180; return `<path d="M4 34 Q${(4 + Math.cos(r) * l * .6).toFixed(1)} ${(34 + Math.sin(r) * l * .6 - 6).toFixed(1)} ${(4 + Math.cos(r) * l).toFixed(1)} ${(34 + Math.sin(r) * l + 6).toFixed(1)}" stroke="#3f7d32" stroke-width="3.4" fill="none" stroke-linecap="round" stroke-dasharray="2 1"/>`; }).join("")}
      <ellipse cx="62" cy="66" rx="30" ry="3.4" fill="#3b2a12" opacity=".2"/>
      <path d="M44 60 C38 64 34 68 36 70 C40 70 46 66 49 62 Z M76 60 C84 62 90 66 89 69 C85 70 79 66 74 62 Z" fill="url(#${u}p)" stroke="#5a6236" stroke-width=".6"/>
      <path d="M42 58 C42 48 52 42 62 42 C72 42 81 48 81 57 C81 61 72 63 62 63 C51 63 42 62 42 58 Z" fill="url(#${u}t)" stroke="#2e2810" stroke-width=".7"/>
      ${ecailles.map(q => `<path d="M${q[0]} ${q[1]} L${q[2]} ${q[3]} L${q[4]} ${q[5]} L${q[6]} ${q[7]} L${q[8]} ${q[9]} L${q[10]} ${q[11]} Z" fill="none" stroke="#c9b26a" stroke-width=".6" opacity=".7"/>`).join("")}
      <path d="M48 46 C54 43 62 42 68 43" stroke="#fff" stroke-width="1" fill="none" opacity=".3"/><path d="M42 59 C50 62 72 62 81 58" stroke="#d8cfa0" stroke-width="1.4" fill="none"/>
      <path d="M80 56 C84 50 92 49 96 52 C99 54 98 58 94 59 C90 60 85 60 80 59 Z" fill="url(#${u}p)" stroke="#5a6236" stroke-width=".6"/>
      <path d="M86 51 l2 2 l3 -1 l1 3 M88 56 l3 -.4" stroke="#5a6236" stroke-width=".5" fill="none" opacity=".7"/>
      <circle cx="92" cy="54" r="1.3" fill="#1a1610"/><circle cx="92.4" cy="53.6" r=".4" fill="#fff"/><path d="M94 57.6 q2 -.4 3.4 -1.6" stroke="#3e3a22" stroke-width=".6" fill="none"/>
      <path d="M85 50.6 C85.4 46 93 45.4 95 50.2 Z" fill="#fbfbf6" stroke="#c9c9c0" stroke-width=".5"/><path d="M90 46.6 v3 M88.5 48.1 h3" stroke="#e2464f" stroke-width="1.1"/>
      ${[[24, 70, 0], [104, 72, 1], [32, 76, 2]].map(([x, y, k]) => k === 1 ? `<circle cx="${x}" cy="${y}" r="1.6" fill="#f2dcc0"/>` : `<path d="M${x - 2.4} ${y} C${x - 2.4} ${y - 3} ${x + 2.4} ${y - 3} ${x + 2.4} ${y} Z" fill="#f4b8a0"/>`).join("")}</svg></div>
      <div><b>Carte postale de la tortue vétérinaire</b> <small>· ${new Date(c.t * 1000).toLocaleDateString("fr-FR")} · séjour de ${c.duree_h} h</small>
      <p>« Bonjour ! Philibert s'est bien reposé chez moi. ${esc(c.texte)} »</p><p class="phb-conseil"><b>Mon conseil :</b> ${esc(c.conseil)}</p>
      <small>${c.cout ? `Consultation : ${c.cout} coquillages.` : "Consultation offerte."} Il revient en pleine forme !</small></div></div>`;
  }
  function feuilleReglages() {
    const r = e.reglages;
    const chk = (k, t) => `<label class="phb-chk"><input type="checkbox" data-phb-r="${k}" ${r[k] ? "checked" : ""}> <span>${t}</span></label>`;
    const curseur = (k, t) => { const v = r[k] == null ? 60 : r[k]; return `<label class="phb-chk phb-volume"><span>${t}</span>
      <input type="range" min="0" max="100" step="5" value="${v}" data-phb-r="${k}" aria-valuetext="${v} %"><output>${v} %</output></label>`; };
    return `${titre("reglages", "Réglages de Philibert")}
      ${chk("visible", "Le voir se promener en haut de la page")}
      ${chk("sons", "Petits sons (seulement dans son île)")}
      ${chk("ambiance", "Bruits de l'île selon la météo : vagues, pluie, orage, vent, oiseaux, grenouilles la nuit (avec les petits sons)")}
      ${curseur("volume_ambiance", "Volume des bruits de l'île")}
      ${curseur("volume_jeux", "Volume des petits sons et des mini-jeux")}
      <label class="phb-chk"><span>Couleurs de l'interface</span> <select data-phb-r="theme"><option value="auto"${r.theme === "auto" || !r.theme ? " selected" : ""}>Automatique (selon le thème du panel et la nuit sur l'île)</option>
        <option value="clair"${r.theme === "clair" ? " selected" : ""}>Clair</option><option value="sombre"${r.theme === "sombre" ? " selected" : ""}>Sombre</option></select></label>
      ${chk("notif_windows", "Notification Windows s'il tombe malade ou part chez le vétérinaire (jamais en mode jeu)")}
      ${chk("discord", "Me prévenir aussi sur Discord (si le bot de NEXUS est configuré)")}
      ${chk("anim_mode_jeu", "Garder l'île animée pendant le mode jeu (sinon, quand tu joues, Philibert et son île se figent pour laisser toute la place au jeu)")}
      <label class="phb-chk"><span>Vitesse du temps</span> <select data-phb-r="vitesse"><option value="normale"${r.vitesse === "normale" ? " selected" : ""}>Normale</option>
        <option value="lente"${r.vitesse === "lente" ? " selected" : ""}>Lente (deux fois moins vite)</option></select></label>
      ${window.PhilibertSquelette ? `<label class="phb-chk"><input type="checkbox" data-phb-sq ${window.PhilibertSquelette.actif() ? "checked" : ""}> <span>Animations naturelles : ses pieds se posent vraiment, sa queue et sa tête suivent ses mouvements (décoche pour revenir à l'ancienne animation)</span></label>` : ""}
      <div class="phb-groupe">Mode vacances</div>
      <p class="phb-gris">La voisine de l'île le prend en pension : jauges, âge et maladie sont en pause jusqu'à son retour.</p>
      ${e.vacances ? `<button class="phb-b phb-prim" data-phb="revenir">Le faire revenir</button>` : `<button class="phb-b" data-phb="vacances" ${e.niveau === "veto" || e.niveau === "oeuf" ? "disabled" : ""}>Partir en pension chez la voisine</button>`}
      <div class="phb-groupe">Recommencer</div>
      <p class="phb-gris">Philibert part vivre sur une île voisine (il garde sa place dans l'album du carnet) et un nouvel œuf apparaît.</p>
      <button class="phb-b phb-danger" data-phb="recommencer">Recommencer avec un nouvel œuf…</button>`;
  }

  function rendreFeuille() {
    const f = dlg.querySelector(".phb-feuille");
    // pendant un mini-jeu, la faune de la scène (cachée derrière le jeu) se met en pause (js/philibert-moteur.js)
    const sc = dlg.querySelector(".phb-scene");
    if (sc) sc.toggleAttribute("data-phb-pause", feuille === "jeu");
    // … et toute la page le sait (html.nx-jeu) : les animations en boucle du tableau de bord et de l'île s'arrêtent
    // (js/fps60.js), pour laisser toute la place au jeu
    document.documentElement.classList.toggle("nx-jeu", feuille === "jeu");
    if (!f) return;
    if (!feuille || !cat) { f.hidden = true; f.innerHTML = ""; return; }
    if (feuille === "jeu") return;                        // géré par js/philibert-jeux.js
    const html = { nourrir: feuilleNourrir, bain: feuilleBain, jouer: feuilleJouer, boutique: feuilleBoutique, garde: feuilleGarde, carnet: feuilleCarnet,
      reglages: feuilleReglages, carte: () => carteHtml(e.carte) + `<button class="phb-b phb-prim" data-phb="carte-lue">Merci, docteur Tortue !</button>` }[feuille]();
    f.hidden = false;
    f.className = "phb-feuille phb-f-" + feuille;
    const msg = message && ["boutique", "garde", "reglages"].includes(feuille) ? `<p class="phb-dit" role="status">${esc(message)}</p>` : "";
    f.innerHTML = `<button class="phb-b phb-fermer-f" data-phb="fermer-feuille" aria-label="Fermer ce panneau">${ico("fermer")}</button>${msg}${html}`;
  }

  function rendre() {
    if (!e) return;
    const t = dlg.querySelector(".phb-tete-ile");
    if (!t) return;
    dlg.dataset.phase = e.ciel.phase;
    dlg.toggleAttribute("data-nuit", e.ciel.phase === "nuit");
    dlg.toggleAttribute("data-sombre", interfaceSombre());
    Ambiance.maj();
    dlg.toggleAttribute("data-lumiere", !!e.lumiere);
    t.innerHTML = tete();
    dlg.querySelector(".phb-bas").innerHTML = `${e.niveau === "oeuf" || absent() ? "" : blocJauges()}<div class="phb-etat">${blocEtat()}</div>${boutons()}`;
    rendreScene();
    if (feuille && feuille !== "jeu") rendreFeuille();
    if (e.carte && !feuille) { feuille = "carte"; rendreFeuille(); }
    nouveautes();
  }
  // Succès et fiches « Le savais-tu ? » débloqués : un petit bandeau, puis marqués comme vus
  let vuEnvoye = false;
  function nouveautes() {
    if (!e.nouveau || !e.nouveau.length || vuEnvoye) return;
    const box = dlg.querySelector(".phb-bandeaux");
    box.innerHTML = e.nouveau.map(n => `<div class="phb-bandeau">${n.type === "succes" ? `${ico("etoile")}<span><b>Succès :</b> ${esc(n.nom)} — ${esc(n.texte)}</span>` : `${ico("fleur")}<span><b>Le savais-tu ?</b> ${esc(n.texte)}</span>`}</div>`).join("");
    son("joie");
    effet("etoile", 6);
    vuEnvoye = true;
    setTimeout(() => { box.innerHTML = ""; vuEnvoye = false; }, 9000);
    api("/api/philibert/action", { action: "vu" }).then(r => { e.nouveau = []; diffuser(r.etat); }).catch(() => {});
  }

  function diffuser(nv) {
    e = ciel(nv);
    document.documentElement.classList.toggle("phb-anim-jeu", !!(nv && nv.reglages && nv.reglages.anim_mode_jeu));
    dispatchEvent(new CustomEvent("philibert:etat", { detail: nv }));
  }
  function appliquer(nv) { diffuser(nv); if (dlg.open) rendre(); }
  // une liste, une case ou un champ du panneau ouvert a le focus : on ne redessine pas le panneau sous ses doigts
  const saisieEnCours = () => { const a = document.activeElement; return !!(a && a.closest && a.closest(".phb-feuille") && /^(SELECT|INPUT|TEXTAREA)$/.test(a.tagName)); };
  function dire(m) {
    message = m || "";
    clearTimeout(messageT);
    if (message) messageT = setTimeout(() => { message = ""; if (dlg.open && e) { const p = dlg.querySelector(".phb-parole p"); if (p) p.textContent = parole(); } }, 15000);
  }

  async function action(nom, params = {}) {
    try {
      const r = await api("/api/philibert/action", { action: nom, ...params });
      dire(r.message);
      appliquer(r.etat);
      if (r.reaction) jouerReaction(r.reaction);
      return r;
    } catch (x) {
      dire(x.message);
      son("non");
      if (dlg.open) rendre();
      return null;
    }
  }
  function jouerReaction(r) {
    clearTimeout(reactionT);
    const s = { mange_verdure: "croc", mange_legume: "croc", mange_fleur: "croc", mange_friandise: "croc", bain_mer: "plouf", bain_flaque: "plouf", coquillage: "ding", achat: "ding",
      refus: "non", gueri: "joie", fier: "pop", caresse: "pop", repu: "non", non: "non", joue: "joie", bonjour: "joie" }[r];
    if (r.startsWith("bain") && peutAnimer()) { finTrajet = finTrajet.then(() => baigner(r)); return; }   // après un trajet en cours ; « plouf » en entrant dans l'eau
    if (s) son(s);
    const avant = reaction;
    reaction = ["bain_mer", "bain_flaque", "refus"].includes(r) ? r : "";
    if (reaction !== avant) rendreScene();
    const p = dlg.querySelector(".phb-perso");
    if (!p) return;
    const cls = r.startsWith("mange") ? "mange" : { refus: "refus", caresse: "fanon", fier: "hoche", gueri: "hoche", bonjour: "hoche", triste: "triste", repu: "refus", calme: "hoche", joue: "saute" }[r];
    if (cls) { p.classList.remove(cls); void p.offsetWidth; p.classList.add(cls); setTimeout(() => p.classList.remove(cls), 1600); }
    if (r.startsWith("mange")) { effetAliment(dernierAliment); setTimeout(() => effet("miette", 7), 450); }
    else if (r.startsWith("bain")) setTimeout(() => effet("goutte", 9), 900);
    else if (r === "caresse" || r === "joue" || r === "bonjour") effet("coeur", 5);
    else if (r === "fier" || r === "gueri") effet("etoile", r === "gueri" ? 8 : 4);
    else if (r === "coquillage" || r === "achat") effet("coquillage", 4);
    reactionT = setTimeout(() => { reaction = ""; rendreScene(); }, r.startsWith("bain") ? 3500 : 1600);
  }

  // ---- trajets animés : aller se baigner, grimper dans le palmier ou en redescendre ----
  // Pendant un trajet, rendreScene ne replace pas Philibert ; tout s'arrête proprement si la fenêtre se ferme.
  let trajet = null, posPrec = null, finTrajet = Promise.resolve(), secherT = 0;
  const peutAnimer = () => dlg.open && !document.hidden && !reduit() && !gm();
  const attendre = ms => new Promise(ok => setTimeout(ok, ms));
  const posActuelle = perso => [parseFloat(perso.style.getPropertyValue("--x")) || flaneX, parseFloat(perso.style.getPropertyValue("--y")) || 87];
  function aller(perso, x, y, rot, s) {
    perso.style.transitionDuration = s.toFixed(2) + "s";
    perso.style.setProperty("--x", x.toFixed(2));
    perso.style.setProperty("--y", y.toFixed(2));
    perso.style.setProperty("--rot", rot + "deg");
    return attendre(s * 1000);
  }
  async function marcherVers(perso, x, y, vitesse = .42) {
    const [x0] = posActuelle(perso);
    if (Math.abs(x - x0) > .5) {
      const tourne = perso.classList.contains("gauche") !== (x < x0);
      perso.classList.toggle("gauche", x < x0);
      if (tourne) await attendre(340);
    }
    perso.classList.add("marche");
    await aller(perso, x, y, 0, Math.min(4.5, Math.max(.6, Math.abs(x - x0) * vitesse)));
    perso.classList.remove("marche");
  }
  async function baigner(r) {
    const perso = dlg.querySelector(".phb-perso");
    if (!perso || absent() || !peutAnimer() || trajet) return;
    trajet = r;
    try {
      const dest = place(e, r);
      perso.classList.remove("plat", "dort");
      await marcherVers(perso, dest.x + (dest.x > 50 ? -3 : 3), 87, .09);            // jusqu'au bord de l'eau, d'un pas pressé
      if (!dlg.open) return;
      perso.classList.add("marche");
      await aller(perso, dest.x, dest.y, 0, .7);                                        // il entre dans l'eau…
      perso.classList.remove("marche");
      son("plouf");
      ronds(dest.x + 8.5, dest.y - 1.5);                                                // des ronds s'élargissent à la surface
      reaction = r;
      trajet = null;
      rendreScene();                                                                     // … et nage (pose « nage »)
      trajet = r;
      effet("goutte", 12);
      perso.classList.add("plonge");
      setTimeout(() => perso.classList.remove("plonge"), 900);
      await attendre(5200);
      if (!dlg.open) return;
      perso.classList.add("marche");
      reaction = "";
      trajet = null;
      perso.style.transitionDuration = "1.6s";
      rendreScene();                                                                     // il ressort et revient sur le sable
      trajet = r;
      effet("goutte", 7);
      await attendre(1600);
      perso.classList.remove("marche");
      perso.classList.add("mouille");                                                   // peau mouillée et brillante…
      clearTimeout(secherT); secherT = setTimeout(() => perso.classList.remove("mouille"), 8000);   // … qui sèche peu à peu
      anim("ebroue", 900);                                                              // il s'ébroue
      effet("goutte", 6);
    } finally {
      trajet = null;
      reaction = reaction === r ? "" : reaction;
      perso.style.transitionDuration = "";
      if (dlg.open) rendreScene();
    }
  }
  // Grimper dans le palmier pour la nuit (ou en redescendre le matin) : il marche jusqu'au pied du tronc, se dresse,
  // monte le long du tronc courbe (pattes en mouvement) jusqu'à la couronne, puis s'installe sur sa palme.
  // Le tronc va de (26 %, 85 %) à (22 %, 40 %) de la scène ; Philibert pivote autour du milieu de ses pattes.
  const TRONC = [[25.4, 80], [24.8, 70], [23.8, 60], [22.6, 51]];
  async function grimper(perso, monte) {
    trajet = monte ? "monte" : "descend";
    const L = 8.5;                                                                       // demi-largeur du dessin (17 % de la scène)
    try {
      perso.classList.remove("plat", "dort", "nage");
      if (monte) {
        await marcherVers(perso, TRONC[0][0] - L + 6, 87, .12);                         // jusqu'au pied du palmier
        const g = perso.classList.contains("gauche"), rot = g ? 70 : -70;               // la tête vers le haut
        await aller(perso, TRONC[0][0] - L, TRONC[0][1], rot, .6);
        perso.classList.add("marche", "grimpe");
        for (const [x, y] of TRONC.slice(1)) await aller(perso, x - L, y, rot, 1.3);
        perso.classList.remove("marche", "grimpe");
      } else {
        const g = perso.classList.contains("gauche"), rot = g ? -70 : 70;               // la tête vers le bas
        await aller(perso, TRONC[3][0] - L, TRONC[3][1], rot, .7);
        perso.classList.add("marche", "grimpe");
        for (const [x, y] of TRONC.slice(0, 3).reverse()) await aller(perso, x - L, y, rot, 1.2);
        perso.classList.remove("grimpe");
        await aller(perso, TRONC[0][0] - L + 2, 87, 0, .6);                             // pattes sur le sable
        perso.classList.remove("marche");
        flaneX = TRONC[0][0] - L + 2;
      }
    } finally {
      trajet = null;
      perso.classList.remove("marche", "grimpe");
      perso.style.transitionDuration = monte ? ".9s" : "";
      if (dlg.open) rendreScene();
      setTimeout(() => { perso.style.transitionDuration = ""; }, 950);
    }
  }

  async function charger() {
    try { appliquer(await api("/api/philibert")); } catch (x) { dire("NEXUS ne répond pas : " + x.message); }
  }

  // ---- ouverture ----
  async function ouvrir(f) {
    if (!dlg.innerHTML) {
      dlg.innerHTML = `<div class="phb-ile">
        <div class="phb-tete-ile"></div>
        <div class="phb-scene-zone"><div class="phb-scene"><div class="phb-decor"></div><div class="phb-traces" aria-hidden="true"></div><div class="phb-crottes"></div>
          <button class="phb-perso phb-anim" data-phb="caresser" aria-label="Caresser Philibert"><span class="phb-flip"></span><span class="phb-zz" aria-hidden="true"><i>z</i><i>z</i><i>Z</i></span><span class="phb-eau" aria-hidden="true"><i></i><i></i><i></i></span></button>
          <div class="phb-effets" aria-hidden="true"></div></div>
          <div class="phb-bandeaux" aria-live="polite"></div></div>
        <div class="phb-feuille" hidden></div>
        <div class="phb-bas"></div></div>`;
    }
    if (!dlg.open) dlg.showModal();
    if (!cat) { try { cat = await api("/api/philibert/catalogue"); } catch (x) { /* réessayé à la prochaine ouverture */ } }
    dire("");
    e = ciel((window.nxPhilibert && window.nxPhilibert.etat()) || e);
    if (e) rendre();
    await charger();
    clearInterval(pollT);
    pollT = setInterval(() => { if (!document.hidden && dlg.open && feuille !== "jeu" && !saisieEnCours()) charger(); }, 30000);
    flaner();
    tracesCrabes();
    const perso = dlg.querySelector(".phb-perso");
    if (perso && !perso.dataset.traces) {
      perso.dataset.traces = "1";
      perso.addEventListener("phb-pas", empreinte);
      perso.addEventListener("phb-sable", sableVole);
    }
    if (f && typeof f === "string") ouvrirFeuille(f);
  }
  // Fermeture : le son et le reste s'arrêtent tout de suite (dès que l'attribut « open » disparaît), sans attendre
  // l'évènement « close » qui peut arriver une demi-seconde plus tard sur une page chargée ; et un « close » tardif
  // n'abîme plus une île rouverte entre-temps.
  function quandFerme() {
    if (dlg.open) return;
    Ambiance.maj();
    clearInterval(pollT); clearTimeout(flanerT); clearTimeout(crabesT);
    feuille = null;
    if (window.PhilibertJeux) window.PhilibertJeux.arreter();
    rendreFeuille();
  }
  dlg.addEventListener("close", quandFerme);
  new MutationObserver(() => { if (dlg.open) Ambiance.maj(); else quandFerme(); }).observe(dlg, { attributes: true, attributeFilter: ["open"] });
  dlg.addEventListener("cancel", ev => {                              // Échap : ferme d'abord le panneau ouvert
    if (feuille && feuille !== "carte") { ev.preventDefault(); fermerFeuille(); }
  });
  function fermerFeuille() {
    if (feuille === "jeu" && window.PhilibertJeux) window.PhilibertJeux.arreter();
    feuille = null;
    rendreFeuille();
    const b = dlg.querySelector(".phb-actions .phb-tuile");
    if (b) b.focus();
  }
  async function ouvrirFeuille(f) {
    feuille = f;
    dire("");
    if (f === "carnet") { carnetDonnees = null; rendreFeuille(); try { carnetDonnees = await api("/api/philibert/carnet"); } catch (x) { dire(x.message); } }
    rendreFeuille();
    const prem = dlg.querySelector(".phb-feuille button:not(.phb-fermer-f), .phb-feuille input");
    if (prem) prem.focus();
  }

  dlg.addEventListener("click", async ev => {
    if (ev.target === dlg) { dlg.close(); return; }
    const b = ev.target.closest("[data-phb]");
    if (!b || b.disabled) return;
    const a = b.dataset.phb;
    if (a === "fermer") return dlg.close();
    if (a === "fermer-feuille") return fermerFeuille();
    if (a.startsWith("f-")) return ouvrirFeuille(a.slice(2));
    if (a === "boutique-onglet") { boutiqueOnglet = b.dataset.o; return rendreFeuille(); }
    if (a === "carnet-onglet") { carnetOnglet = b.dataset.o; return rendreFeuille(); }
    if (a === "nourrir") { feuille = null; rendreFeuille(); dernierAliment = b.dataset.aliment; await action("nourrir", { aliment: b.dataset.aliment }); return; }
    if (a === "bain") { feuille = null; rendreFeuille(); await action("bain", { lieu: b.dataset.lieu }); return; }
    if (a === "lampe") return action("lampe", { on: !e.lampe.allumee });
    if (a === "theme") return action("reglages", { theme: interfaceSombre() ? "clair" : "sombre" });
    if (a === "ambiance") return action("reglages", e.reglages.sons ? { ambiance: e.reglages.ambiance === false } : { sons: true, ambiance: true });
    if (a === "lumiere") return action("lumiere", { on: !e.lumiere });
    if (a === "acheter") { await action("acheter", { article: b.dataset.article }); return; }
    if (a === "porter") return action("porter", { article: b.dataset.article });
    if (a === "retirer") return action("retirer", { emplacement: b.dataset.emplacement });
    if (a === "evenement") return action("evenement", { choix: b.dataset.choix });
    if (a === "revenir") { await action("vacances", { on: false }); return; }
    if (a === "vacances") { if (confirm("Envoyer Philibert en pension chez la voisine ? Tout sera en pause jusqu'à son retour.")) { await action("vacances", { on: true }); fermerFeuille(); } return; }
    if (a === "recommencer") {
      if (!confirm("Recommencer avec un nouvel œuf ?\nPhilibert partira vivre sur une île voisine (il restera dans l'album du carnet).")) return;
      if (!confirm("Vraiment sûr ? Cette action ne peut pas être annulée.")) return;
      await action("recommencer", { confirmer: "NOUVEL OEUF" });
      fermerFeuille();
      return;
    }
    if (a === "carte-lue") { feuille = null; await action("carte_lue"); rendreFeuille(); return; }
    if (a === "jeu") { if (window.PhilibertJeux) { feuille = "jeu"; rendreFeuille(); window.PhilibertJeux.lancer(b.dataset.jeu, dlg.querySelector(".phb-feuille"), { etat: () => e, fin: finJeu }); } return; }
    if (a === "caresser" && (["veto", "pension", "oeuf"].includes(e && e.niveau))) return;
    action(a);
  });
  // curseurs de volume : effet immédiat pendant qu'on le déplace (essai sonore), enregistré quand on le lâche
  dlg.addEventListener("input", ev => {
    const i = ev.target.closest("input[type=range][data-phb-r]");
    if (!i || !e) return;
    e.reglages[i.dataset.phbR] = +i.value;
    i.setAttribute("aria-valuetext", i.value + " %");
    const o = i.parentElement.querySelector("output");
    if (o) o.textContent = i.value + " %";
    if (i.dataset.phbR === "volume_ambiance") Ambiance.volumeChange();
  });
  dlg.addEventListener("change", ev => {
    const sq = ev.target.closest("[data-phb-sq]");                 // animations naturelles (squelette) : réglage de ce navigateur
    if (sq) { if (window.PhilibertSquelette) window.PhilibertSquelette.choisir(sq.checked); cleScene = ""; if (e) appliquer(e); return; }   // (le décor aussi : crabes, goélands, palmes, houle)
    const i = ev.target.closest("[data-phb-r]");
    if (!i) return;
    if (i.type === "range" && i.dataset.phbR === "volume_jeux") son("ding");
    const k = i.dataset.phbR, v = i.type === "checkbox" ? i.checked : i.type === "range" ? +i.value : i.value;
    action("reglages", { [k]: v }).then(r => {
      // un serveur NEXUS lancé avant cette version ne connaît pas encore ce réglage : on le dit au lieu de revenir en arrière en silence
      if (r && r.etat && i.type === "range" && r.etat.reglages[k] !== v) {
        e.reglages[k] = v;
        dire("Le volume s'applique, mais NEXUS doit être redémarré pour l'enregistrer (le serveur date d'avant cette mise à jour).");
        rendre();
      }
    });
    if (i.dataset.phbR === "notif_windows" && i.checked && "Notification" in window && Notification.permission === "default") Notification.requestPermission();
  });
  function finJeu(r) {
    if (window.PhilibertJeux) window.PhilibertJeux.arreter();
    if (feuille !== "jeu") return;                    // panneau fermé entre-temps
    feuille = "jouer";
    if (r && r.etat) { dire(r.message); son("ding"); appliquer(r.etat); effet("coquillage", 4); }
    rendreFeuille();
  }
  // enregistrer un réglage sans redessiner (curseur de volume pendant un mini-jeu)
  async function reglerSilencieux(p) {
    try { const r = await api("/api/philibert/action", { action: "reglages", ...p }); if (r && r.etat) diffuser(r.etat); } catch (x) { /* réessayé au prochain réglage */ }
  }
  window.PhilibertIle = { ambiance: Ambiance, ouvrir, appliquer, action, icone, reglerSilencieux, etat: () => e, fermer: () => dlg.close() };
})();
