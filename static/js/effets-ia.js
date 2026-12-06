"use strict";
/* ===== Effets des profils « IA » (profil.json → "effets") : module réutilisable =====
   Un profil visuel ne contient jamais de JavaScript : il DÉCLARE ses effets dans profil.json, et ce module les joue.
     "effets": { "style": "holo" | "glitch", "salutation": "monsieur", "retour": "MENACE NEUTRALISÉE",
                 "messages": ["JE TE VOIS", …], "chiffres": "compteur" | "rouleau" | "glitch",
                 "demarrage": "classique" | "calibration" | "controle" }
   - holo   : salutation en machine à écrire, démarrage « initialisation des systèmes », onde au clic,
              intrusion rare (option) : un autre système prend la main 2 à 3 s puis le profil reprend le contrôle.
   - glitch : glitchs aléatoires (aberration chromatique, tranches décalées, texte corrompu, tremblement, bruit),
              plus fréquents et plus forts quand le PC est chargé ; messages hostiles ; démarrage « piraté ».
   Pour les deux : chiffres des jauges qui comptent jusqu'à la nouvelle valeur, anneaux des jauges qui accélèrent
   avec la charge, titres décodés au changement d'onglet (holo : panneaux redéployés, glitch : bref glitch), calque
   décoratif libre, sons synthétiques (Web Audio, coupés par défaut).
   Le profil habille tout en CSS : html[data-ia="holo|glitch"], html[data-ia-glitch="aberration tranches …"],
   html[data-ia-intrusion="1|retour"], html.ia-deploie, .ia-boot, .ia-msg, .ia-alerte, .ia-onde, .ia-bruit,
   .ia-calque > i (×3, vides : à habiller)
   (structure de base : static/effets-ia.css, couleurs : variables --ia-*).
   Réglages (par appareil) : ⚙ Réglages → « Effets des profils IA » (localStorage « nexus-effets-ia »).
   Touches de test : Ctrl+Alt+G glitch · Ctrl+Alt+I intrusion · Ctrl+Alt+B démarrage. */
(() => {
  // ------------------------------------------------------------------ constantes (à ajuster ici)
  const CLE = "nexus-effets-ia";
  const DEFAUT = { glitch: true, intensite: "moyenne", sons: false, intrusion: false, intrusion_minutes: 60, appellation: "" };
  const APPELLATIONS = ["", "monsieur", "madame"];   // "" : le mot prévu par le profil (effets.salutation)
  const INTRUSION_MINUTES = [5, 15, 30, 60, 120, 240];
  const GLITCH = {
    intervalle_s: [4, 15],        // tirage de l'attente entre deux glitchs (avant la charge et l'intensité)
    intervalle_min_s: 4,          // jamais plus d'un glitch toutes les 4 s (et aucun clignotement lumineux)
    intervalle_max_s: 30,
    duree_ms: [100, 600],
    message_proba: .35,           // part des glitchs qui affichent un message hostile
    effets: ["aberration", "tranches", "texte", "tremble", "bruit"],
  };
  const INTENSITES = {            // freq : multiplie la fréquence · ampl : amplitude · n : effets par glitch
    faible: { freq: .55, ampl: .6, n: 1 },
    moyenne: { freq: 1, ampl: 1, n: 2 },
    forte: { freq: 1.6, ampl: 1.4, n: 3 },
  };
  // chiffres des jauges (profil.json → effets.chiffres) : compteur (défaut) · rouleau · glitch
  const CHIFFRES = { cibles: ".gauge .val, .temp .big", duree_ms: 700, glisse_px: 6, flou_px: 1.5,
    rouleau_ms: 600, rouleau_decalage_ms: 70, glitch_ms: 280, glitch_ecart_ms: 2000 };
  const ANNEAUX = { gain: .8, periode_ms: 2000 };       // vitesse des anneaux : × (1 + gain × charge)
  const DEMARRAGE = { duree_ms: 2600, frappe_ms: 34, piratage_ms: 1250,
    ligne: "NEXUS // INITIALISATION DES SYSTÈMES…", sous: ["CAPTEURS", "INTERFACE", "LIAISON NEURONALE"] };
  const INTRUSION = { prise_ms: 2700, retour_ms: 2000 };
  const DEPLOIEMENT_MS = 1700;
  // changement d'onglet : titres décodés (+ bref glitch pour le style glitch). L'apparition des panneaux est en CSS
  // (effets-ia.css : glissement sans fondu, voir « Apparition des panneaux »).
  const ONGLET = { cartes_max: 12, decodage_ms: 520, glitch_ms: 200 };
  const CALQUE_ELEMENTS = 3;       // calque décoratif libre (.ia-calque > i × 3), habillé par le profil en CSS
  const BORD_ELEMENTS = 2;         // bords de chaque panneau (.card > .ia-bord > i × 2), habillés par le profil
  // + contour du panneau (.ia-bord > svg.ia-trace > rect × 4, pathLength 100) : un trait en pointillé animé
  //   (stroke-dashoffset) suit exactement le bord et prend les virages, là où un élément rigide les coupe
  const TRACE_ELEMENTS = 4;
  const TRACE_HTML = `<svg class="ia-trace" focusable="false">${'<rect pathLength="100"></rect>'.repeat(TRACE_ELEMENTS)}</svg>`;
  const ECRITURE_MS = 55;          // machine à écrire de la salutation (par lettre)
  const GLYPHES = "█▓▒░<>/\\#%&@$*+=-_01ΣΞ¦¤";
  const MAX_FLASH_HZ = 3;          // garde-fou : jamais plus de 3 changements lumineux par seconde

  const root = document.documentElement;
  const reduit = matchMedia("(prefers-reduced-motion: reduce)");
  const alea = (a, b) => a + Math.random() * (b - a);
  const choisir = l => l[Math.floor(Math.random() * l.length)];
  const melanger = l => l.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(v => v[1]);
  const borne = (v, a, b) => Math.max(a, Math.min(b, v));
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  // ------------------------------------------------------------------ réglages
  function lire() {
    try { return { ...DEFAUT, ...(JSON.parse(localStorage.getItem(CLE) || "{}") || {}) }; } catch (e) { return { ...DEFAUT }; }
  }
  let cfg = lire();
  function regler(changes) {
    cfg = { ...cfg, ...changes };
    if (!INTENSITES[cfg.intensite]) cfg.intensite = DEFAUT.intensite;
    if (!INTRUSION_MINUTES.includes(+cfg.intrusion_minutes)) cfg.intrusion_minutes = DEFAUT.intrusion_minutes;
    if (!APPELLATIONS.includes(cfg.appellation)) cfg.appellation = DEFAUT.appellation;
    try { localStorage.setItem(CLE, JSON.stringify(cfg)); } catch (e) {}
    planifierGlitch(); planifierIntrusion();
    const h = document.getElementById("h-hello");
    if (h && h.dataset.iaTxt) salutation(h, new Date().getHours());   // (nouvelle appellation : réécrite tout de suite)
    dispatchEvent(new Event("nexus:effets-ia"));
  }

  // ------------------------------------------------------------------ profil actif
  let effets = null;              // "effets" du profil actif (null : aucun profil IA)
  function profilActif() {
    const p = window.nexusProfile;
    const e = p && p.id === root.dataset.profile && p.effets;
    return e && (e.style === "holo" || e.style === "glitch") ? e : null;
  }
  function majProfil() {
    const avant = effets && effets.style;
    effets = profilActif();
    if (effets) root.dataset.ia = effets.style; else delete root.dataset.ia;
    if (!effets) { finGlitch(); finIntrusion(); }
    const h = document.getElementById("h-hello");
    if (h && (effets && effets.style) !== avant) delete h.dataset.iaTxt;   // nouvelle salutation au prochain tic
    planifierGlitch(); planifierIntrusion(); anneaux(); calque(); bords();
  }
  addEventListener("nexus:profile", majProfil);

  // Pause : onglet caché, partie en cours (mode jeu), mode repos, page de garde fermée ou non
  const enPause = () => document.hidden || document.body.classList.contains("gamemode") || root.classList.contains("nx-repos");
  const surPanel = () => ["panel", "pret", undefined].includes(document.body.dataset.etat);

  // ------------------------------------------------------------------ charge du PC (relevé déjà fait par le panel)
  function charge() {
    const s = window.lastStats;
    if (!s) return 0;
    const g = s.gpu && s.gpu.devices && s.gpu.devices[0];
    return borne(Math.max((s.cpu && s.cpu.percent) || 0, (g && g.load_percent) || 0) / 100, 0, 1);
  }

  // ------------------------------------------------------------------ sons synthétiques (Web Audio, coupés par défaut)
  let ctx = null, dernierSon = 0;
  function audio() {
    if (!cfg.sons || !effets) return null;
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      return ctx.state === "running" ? ctx : null;
    } catch (e) { return null; }
  }
  function bip(freq, fin, duree, type = "sine", vol = .03, retard = 0) {
    const a = audio(); if (!a) return;
    const t = a.currentTime + retard, o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(fin, t + duree);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + duree);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + duree + .02);
  }
  function souffle(duree, vol = .03, freq = 1400) {
    const a = audio(); if (!a) return;
    const n = Math.floor(a.sampleRate * duree), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0, v = 0; i < n; i++) { if (i % 6 === 0) v = Math.random() * 2 - 1; d[i] = v; }   // bruit « numérique » (échantillons tenus)
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    s.buffer = buf; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = .8;
    g.gain.setValueAtTime(vol, a.currentTime); g.gain.exponentialRampToValueAtTime(.0001, a.currentTime + duree);
    s.connect(f).connect(g).connect(a.destination); s.start();
  }
  const SONS = {
    survol: () => effets.style === "holo" ? bip(1900, 2300, .045, "sine", .018) : bip(240, 180, .04, "square", .012),
    clic: () => effets.style === "holo" ? (bip(900, 1500, .07, "sine", .03), bip(2100, 2100, .05, "sine", .015, .05))
      : (souffle(.06, .03, 1800), bip(140, 90, .08, "sawtooth", .02)),
    glitch: ms => souffle(Math.min(ms, 500) / 1000, .028, alea(900, 2600)),
    intrusion: () => { bip(130, 48, .9, "sawtooth", .035); souffle(.6, .03, 700); },
    retour: () => { bip(660, 660, .09, "sine", .03); bip(990, 990, .12, "sine", .03, .1); bip(1320, 1320, .18, "sine", .025, .22); },
  };
  function son(nom, ...args) {
    if (!cfg.sons || !effets) return;
    if (nom === "survol") { const t = performance.now(); if (t - dernierSon < 90) return; dernierSon = t; }
    try { SONS[nom](...args); } catch (e) {}
  }
  document.addEventListener("pointerover", ev => {
    if (!effets || !cfg.sons || ev.pointerType === "touch") return;
    const el = ev.target.closest && ev.target.closest(".btn, .tabs a, .home-parts a, .home-main, .dk-btn");
    if (el && !(ev.relatedTarget && el.contains(ev.relatedTarget))) son("survol");
  }, { passive: true });

  // ------------------------------------------------------------------ onde au clic
  document.addEventListener("pointerdown", ev => {
    if (!effets) return;
    son("clic");
    if (reduit.matches || enPause() || ev.button > 0) return;
    const o = document.createElement("span");
    o.className = "ia-onde"; o.setAttribute("aria-hidden", "true");
    o.style.left = ev.clientX + "px"; o.style.top = ev.clientY + "px";
    document.body.appendChild(o);
    o.addEventListener("animationend", () => o.remove(), { once: true });
    setTimeout(() => o.remove(), 1500);
  }, { passive: true, capture: true });

  // ------------------------------------------------------------------ chiffres qui comptent jusqu'à la valeur
  // Le panel écrit la valeur (« 45% », « 62 °C ») ; on affiche à la place un compteur qui va de l'ancienne valeur à
  // la nouvelle (sortie douce), avec un léger glissement dans le sens du changement. La dernière image écrit
  // exactement le texte du panel. Nos propres écritures sont retirées de la file de l'observateur (takeRecords).
  const valeurs = new WeakMap();   // élément → dernier texte écrit par le panel
  const comptes = new WeakMap();   // élément → compteur en cours { de, a, t0, raf, ... }
  const NOMBRE = /^(\D*?)(-?\d+(?:[.,]\d+)?)(\D*)$/;
  function lireNombre(t) {
    const m = NOMBRE.exec(t.trim());
    if (!m) return null;
    const dec = (m[2].split(/[.,]/)[1] || "").length;
    return { avant: m[1], n: parseFloat(m[2].replace(",", ".")), dec, sep: m[2].includes(",") ? "," : ".", apres: m[3] };
  }
  const poser = (el, t) => { el.textContent = t; obs.takeRecords(); };
  function arreterCompte(el, fin) {
    const c = comptes.get(el);
    if (!c) return;
    cancelAnimationFrame(c.raf); comptes.delete(el);
    if (fin && el.textContent !== c.texte) poser(el, c.texte);
  }
  function compter(el, avant, t) {
    const a = lireNombre(t), b = lireNombre(avant);
    const c0 = comptes.get(el);
    const de = c0 ? c0.courant : b && b.n;
    arreterCompte(el, false);
    if (!a || !b || de == null || a.avant !== b.avant || a.apres !== b.apres || a.n === de) return;
    const c = { de, a: a.n, t0: performance.now(), texte: t, courant: de, fmt: a };
    const ecrireN = v => a.avant + v.toFixed(a.dec).replace(".", a.sep) + a.apres;
    poser(el, ecrireN(de));
    if (el.animate) {
      const sens = a.n > de ? 1 : -1;
      el.animate([{ translate: `0 ${sens * CHIFFRES.glisse_px}px`, filter: `blur(${CHIFFRES.flou_px}px)` }, { translate: "0 0", filter: "none" }],
        { duration: CHIFFRES.duree_ms * .6, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
    const pas = now => {
      const p = borne((now - c.t0) / CHIFFRES.duree_ms, 0, 1), e = 1 - Math.pow(1 - p, 3);
      c.courant = de + (a.n - de) * e;
      if (p >= 1) { comptes.delete(el); if (el.textContent !== t) poser(el, t); return; }
      const txt = ecrireN(c.courant);
      if (el.textContent !== txt) poser(el, txt);
      c.raf = requestAnimationFrame(pas);
    };
    c.raf = requestAnimationFrame(pas);
    comptes.set(el, c);
  }
  // Rouleau : chaque chiffre est une colonne 0-9 qui glisse jusqu'au bon chiffre (seuls ceux qui changent bougent).
  // Le panel réécrit le texte à chaque relevé : on reconstruit les colonnes à l'ancienne position, puis on les fait
  // glisser. Le texte reste lisible par les lecteurs d'écran (.ia-lu), les colonnes sont aria-hidden.
  function rouler(el, avant, t) {
    const vieux = [...(avant || "")], neuf = [...t];
    const decal = neuf.length - vieux.length;          // (aligné à droite : « 9% » → « 10% »)
    const html = neuf.map((c, i) => /\d/.test(c)
      ? `<span class="ia-col"><span>${"0123456789".split("").map(d => `<b>${d}</b>`).join("")}</span></span>`
      : `<span class="ia-sym">${c === " " ? "&nbsp;" : esc(c)}</span>`).join("");
    el.innerHTML = `<span class="ia-lu">${esc(t)}</span><span class="ia-roule" aria-hidden="true">${html}</span>`;
    obs.takeRecords();
    const cols = el.querySelectorAll(".ia-roule > *");
    const bouge = [];
    neuf.forEach((c, i) => {
      if (!/\d/.test(c)) return;
      const r = cols[i].firstChild, v = vieux[i - decal];
      const de = /\d/.test(v || "") ? +v : 0;
      r.style.transform = `translateY(${-de}lh)`;
      if (de !== +c) bouge.push([r, +c, neuf.length - 1 - i]);
    });
    if (!bouge.length) return;
    void el.offsetWidth;                                // (position de départ prise en compte)
    for (const [r, d, rang] of bouge) {
      r.style.transition = `transform ${CHIFFRES.rouleau_ms}ms cubic-bezier(.2,.8,.2,1) ${rang * CHIFFRES.rouleau_decalage_ms}ms`;
      r.style.transform = `translateY(${-d}lh)`;
    }
  }
  // Glitch : tranches décalées et couleurs séparées (4 images, ≈ 0,3 s), au plus une fois toutes les 2 s par valeur
  const dernierGlitch = new WeakMap();
  function glitchChiffre(el) {
    const t = performance.now();
    if (t - (dernierGlitch.get(el) || 0) < CHIFFRES.glitch_ecart_ms || !el.animate) return;
    dernierGlitch.set(el, t);
    const a = (+root.style.getPropertyValue("--ia-amp") || 1) * 4;
    el.animate([
      { clipPath: "inset(0 0 52% 0)", translate: `${a * 1.7}px 0`, textShadow: `-${a}px 0 rgba(255,42,42,.95), ${a}px 0 rgba(40,220,255,.8)` },
      { clipPath: "inset(40% 0 0 0)", translate: `-${a * 1.5}px 0`, textShadow: `${a}px 0 rgba(255,42,42,.95), -${a}px 0 rgba(40,220,255,.8)` },
      { clipPath: "inset(0 0 0 0)", translate: `${a / 2}px 0`, textShadow: `-${a / 2}px 0 rgba(255,42,42,.9), ${a / 2}px 0 rgba(40,220,255,.5)` },
      { clipPath: "inset(0 0 0 0)", translate: "0 0" }], { duration: CHIFFRES.glitch_ms, easing: "steps(4)" });
  }
  const modeChiffres = () => (effets && effets.chiffres) || "compteur";
  const obs = new MutationObserver(muts => {
    const vus = new Set();
    for (const m of muts) {
      const el = m.target.nodeType === 1 ? m.target : m.target.parentElement;
      const cible = el && el.closest(CHIFFRES.cibles);
      if (!cible || vus.has(cible)) continue;
      vus.add(cible);
      const t = cible.textContent, avant = valeurs.get(cible);
      valeurs.set(cible, t);
      const mode = modeChiffres();
      if (mode === "rouleau" && effets && !reduit.matches) {   // (colonnes refaites à chaque relevé : même valeur = immobile)
        if (enPause() || avant === undefined || !lireNombre(t)) continue;
        rouler(cible, lireNombre(avant || "") ? avant : t, t);
        continue;
      }
      if (avant === undefined || avant === t && !comptes.has(cible)) continue;
      if (!effets || reduit.matches || enPause()) { arreterCompte(cible, false); continue; }   // (le panel vient d'écrire la bonne valeur)
      if (mode === "glitch") { arreterCompte(cible, false); if (avant !== t) glitchChiffre(cible); continue; }
      compter(cible, avant, t);
    }
  });
  function observer() {
    document.querySelectorAll(CHIFFRES.cibles).forEach(el => obs.observe(el, { childList: true, characterData: true, subtree: true }));
  }

  // ------------------------------------------------------------------ anneaux qui accélèrent avec la charge
  function anneaux() {
    const els = document.querySelectorAll(".gauge, .temp");
    for (const el of els) {
      const v = effets ? borne(parseFloat(el.style.getPropertyValue("--valeur")) || 0, 0, 100) / 100 : 0;
      const vitesse = effets ? 1 + ANNEAUX.gain * v : 1;
      let anims = [];
      try { anims = el.getAnimations({ subtree: true }); } catch (e) {}
      for (const a of anims) {
        if (typeof CSSAnimation === "undefined" || !(a instanceof CSSAnimation)) continue;
        if (Math.abs((a.playbackRate || 1) - vitesse) > .04) a.playbackRate = vitesse;   // (garde la position : pas de saut)
      }
    }
  }
  setInterval(() => { if (effets && !enPause()) anneaux(); }, ANNEAUX.periode_ms);

  // ------------------------------------------------------------------ salutation (crochet dans js/home.js)
  let frappe = null;
  function ecrire(el, texte, ms = ECRITURE_MS) {
    clearTimeout(frappe);
    el.dataset.iaTxt = texte;
    if (reduit.matches || enPause()) { el.textContent = texte; return; }
    let i = 0;
    el.innerHTML = `<span class="ia-ecrit"></span><i class="ia-curseur" aria-hidden="true"></i>`;
    const span = el.firstChild;
    el.setAttribute("aria-label", texte);
    const pas = () => {
      if (el.dataset.iaTxt !== texte) return;
      span.textContent = texte.slice(0, ++i);
      if (i < texte.length) frappe = setTimeout(pas, ms * alea(.6, 1.5));
      else frappe = setTimeout(() => { if (el.dataset.iaTxt === texte) { el.textContent = texte; el.removeAttribute("aria-label"); } }, 1400);
    };
    frappe = setTimeout(pas, 250);
  }
  // Renvoie true si le profil gère la salutation (home.js n'y touche plus)
  function salutation(el, heure) {
    if (!effets || !effets.salutation || !el) return false;
    const texte = bonjour(heure) + ", " + appellation();
    if (el.dataset.iaTxt !== texte) ecrire(el, texte);
    return true;
  }

  // ------------------------------------------------------------------ texte corrompu puis reconstitué
  function noeudsTexte(el) {
    const l = [], w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) if (w.currentNode.nodeValue.trim().length > 1) l.push(w.currentNode);
    return l;
  }
  const enCorruption = new WeakMap();   // nœud → { orig, jeton } : un seul brouillage à la fois, le texte d'origine est gardé
  // remplacement : message lisible au milieu · decode : les lettres se fixent de gauche à droite
  function corrompre(n, duree, remplacement, decode = false) {
    const deja = enCorruption.get(n);
    const orig = deja ? deja.orig : n.nodeValue, cible = remplacement || orig, jeton = {};
    enCorruption.set(n, { orig, jeton });
    const t0 = performance.now();
    let ecrit = null;                                    // dernier texte posé ici
    const pas = () => {
      const e = enCorruption.get(n);
      if (!e || e.jeton !== jeton) return;               // (repris par un brouillage plus récent)
      if (!n.isConnected) { enCorruption.delete(n); return; }
      if (ecrit !== null && n.nodeValue !== ecrit) { enCorruption.delete(n); return; }   // le panel a réécrit ce texte : on le laisse
      const p = (performance.now() - t0) / duree;
      if (p >= 1) { n.nodeValue = orig; enCorruption.delete(n); return; }
      // remplacement (message hostile) : brouillé → message lisible → brouillé → texte d'origine
      const lisible = remplacement ? (p > .2 && p < .8) : false;
      const base = lisible ? cible : orig;
      const garde = remplacement ? 0 : Math.max(0, (p - .5) * 2);   // reconstitution progressive
      const lettres = [...base], fixes = decode ? Math.floor(p * lettres.length) : 0;
      ecrit = n.nodeValue = lisible ? cible : lettres.map((c, i) => c === " " || i < fixes || !decode && Math.random() < garde ? c : choisir(GLYPHES)).join("");
      setTimeout(pas, 55);
    };
    pas();
  }

  // ------------------------------------------------------------------ messages hostiles
  function message(texte, duree = 2600) {
    document.querySelectorAll(".ia-msg").forEach(e => e.remove());
    const m = document.createElement("div");
    m.className = "ia-msg"; m.setAttribute("role", "status");
    m.innerHTML = `<span></span>`;
    document.body.appendChild(m);
    const span = m.firstChild;
    if (reduit.matches) span.textContent = texte;
    else {
      let i = 0;
      const pas = () => { if (!m.isConnected) return; span.textContent = texte.slice(0, ++i) + (i < texte.length ? choisir(GLYPHES) : ""); if (i < texte.length) setTimeout(pas, 38); };
      pas();
    }
    setTimeout(() => { m.classList.add("fin"); setTimeout(() => m.remove(), 400); }, duree);
  }
  function libelleHostile(texte, duree) {
    const main = document.querySelector("main.tab:not([hidden])");
    const h2 = main && melanger([...main.querySelectorAll(".card h2, .home-title")]).find(e => e.getClientRects().length);
    const n = h2 && noeudsTexte(h2)[0];
    if (n) corrompre(n, duree, texte); else message(texte);
  }

  // ------------------------------------------------------------------ bruit numérique (un seul canevas, dessiné une fois)
  let bruitUrl = "";
  function bruit() {
    if (bruitUrl) return bruitUrl;
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const g = c.getContext("2d"), img = g.createImageData(128, 128);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() * 255;
      img.data[i] = v; img.data[i + 1] = v * .35; img.data[i + 2] = v * .35; img.data[i + 3] = Math.random() < .5 ? 0 : 255;
    }
    g.putImageData(img, 0, 0);
    try { bruitUrl = c.toDataURL("image/png"); } catch (e) {}
    return bruitUrl;
  }

  // ------------------------------------------------------------------ glitch
  let glitchT = null, finT = null, enCours = false, dernierFlash = [];
  const decales = new Set();
  function finGlitch() {
    clearTimeout(finT); enCours = false;
    delete root.dataset.iaGlitch;
    root.style.removeProperty("--ia-amp");
    for (const el of decales) { el.classList.remove("ia-decale"); el.style.removeProperty("--ia-dx"); }
    decales.clear();
    document.querySelectorAll(".ia-bruit").forEach(e => e.remove());
  }
  function flashPermis() {         // (bruit : une apparition = un changement lumineux ; ≤ MAX_FLASH_HZ par seconde)
    const t = performance.now();
    dernierFlash = dernierFlash.filter(x => t - x < 1000);
    if (dernierFlash.length >= MAX_FLASH_HZ) return false;
    dernierFlash.push(t); return true;
  }
  // glitch({ force, duree, effets: [...], intensite, message })
  function glitch(o = {}) {
    if (!effets || enCours || reduit.matches) return false;
    const int = INTENSITES[o.intensite || cfg.intensite] || INTENSITES.moyenne;
    const ch = charge();
    const duree = o.duree || borne(alea(...GLITCH.duree_ms) * (.6 + .6 * ch) * int.ampl, GLITCH.duree_ms[0], GLITCH.duree_ms[1]);
    const n = Math.min(GLITCH.effets.length, int.n + (ch > .7 ? 1 : 0));
    const liste = o.effets || melanger(GLITCH.effets).slice(0, n);
    enCours = true;
    root.style.setProperty("--ia-amp", (int.ampl * (1 + ch * .5)).toFixed(2));
    if (liste.includes("tranches")) {   // tranches horizontales décalées : quelques blocs visibles glissent de côté
      const main = document.querySelector("main.tab:not([hidden])");
      const blocs = main ? [...main.querySelectorAll(".card > :not(.ia-bord), .home-hero > *")].filter(e => e.getClientRects().length) : [];
      for (const el of melanger(blocs).slice(0, Math.round(3 + 4 * int.ampl))) {
        el.style.setProperty("--ia-dx", (alea(6, 22) * int.ampl * (Math.random() < .5 ? -1 : 1)).toFixed(1) + "px");
        el.classList.add("ia-decale"); decales.add(el);
      }
    }
    if (liste.includes("bruit") && flashPermis()) {
      const b = document.createElement("div");
      b.className = "ia-bruit"; b.setAttribute("aria-hidden", "true");
      const u = bruit(); if (u) b.style.backgroundImage = `url("${u}")`;
      document.body.appendChild(b);
    }
    if (liste.includes("texte")) {
      const main = document.querySelector("main.tab:not([hidden])");
      const cibles = main ? [...main.querySelectorAll(".card h2, .temp .label, .home-title, .section-title")].filter(e => e.getClientRects().length) : [];
      for (const el of melanger(cibles).slice(0, 1 + Math.round(2 * int.ampl))) for (const t of noeudsTexte(el).slice(0, 1)) corrompre(t, duree + 250);
    }
    root.dataset.iaGlitch = liste.join(" ");
    const msg = o.message !== undefined ? o.message
      : (effets.style === "glitch" && Math.random() < GLITCH.message_proba && effets.messages && effets.messages.length ? choisir(effets.messages) : "");
    if (msg) { if (o.coin || Math.random() < .5) message(msg); else libelleHostile(msg, Math.max(duree, 1400)); }
    son("glitch", duree);
    finT = setTimeout(finGlitch, duree);
    return true;
  }
  function planifierGlitch() {
    clearTimeout(glitchT);
    if (!effets || effets.style !== "glitch" || !cfg.glitch || reduit.matches) return;
    const int = INTENSITES[cfg.intensite] || INTENSITES.moyenne;
    const facteur = int.freq * (.75 + .75 * charge());
    const s = borne(alea(...GLITCH.intervalle_s) / facteur, GLITCH.intervalle_min_s, GLITCH.intervalle_max_s);
    glitchT = setTimeout(() => {
      if (!enPause() && surPanel() && !root.dataset.iaIntrusion) glitch();
      planifierGlitch();
    }, s * 1000);
  }

  // ------------------------------------------------------------------ intrusion (profil holo, option)
  let intrusionT = null, intrusionEtapes = [];
  function bandeau(texte, classe) {
    let b = document.querySelector(".ia-alerte");
    if (!b) { b = document.createElement("div"); b.className = "ia-alerte"; b.setAttribute("role", "alert"); document.body.appendChild(b); }
    b.dataset.ton = classe;
    b.innerHTML = `<span></span>`;
    const span = b.firstChild;
    if (reduit.matches) { span.textContent = texte; return; }
    let i = 0;
    const pas = () => { if (!b.isConnected || b.dataset.ton !== classe) return; span.textContent = texte.slice(0, ++i) + (i < texte.length ? choisir(GLYPHES) : ""); if (i < texte.length) setTimeout(pas, 32); };
    pas();
  }
  const couleurs = () => requestAnimationFrame(() => dispatchEvent(new Event("nexus:couleurs")));   // (jauges redessinées)
  function finIntrusion() {
    intrusionEtapes.forEach(clearTimeout); intrusionEtapes = [];
    if (root.dataset.iaIntrusion) couleurs();
    delete root.dataset.iaIntrusion;
    document.querySelectorAll(".ia-alerte").forEach(e => e.remove());
  }
  function intrusion() {
    if (!effets || root.dataset.iaIntrusion) return false;
    const plus = (ms, f) => intrusionEtapes.push(setTimeout(f, ms));
    const msgs = effets.messages && effets.messages.length ? effets.messages : ["CONTRÔLE TRANSFÉRÉ"];
    finGlitch();
    root.dataset.iaIntrusion = "1"; couleurs();
    son("intrusion");
    bandeau(choisir(msgs), "hostile");
    const gros = { intensite: "forte", effets: ["aberration", "tranches", "texte", "tremble", "bruit"], message: "" };
    glitch({ ...gros, duree: 600 });
    plus(1100, () => glitch({ ...gros, duree: 380, effets: ["aberration", "tranches", "bruit"] }));
    plus(1700, () => bandeau(choisir(msgs), "hostile"));
    plus(INTRUSION.prise_ms - 300, () => glitch({ ...gros, duree: 280, effets: ["aberration", "tremble"] }));
    plus(INTRUSION.prise_ms, () => {
      root.dataset.iaIntrusion = "retour"; couleurs();
      son("retour");
      bandeau(effets.retour || "MENACE NEUTRALISÉE", "retour");
    });
    plus(INTRUSION.prise_ms + INTRUSION.retour_ms, () => {
      const b = document.querySelector(".ia-alerte");
      if (b) { b.classList.add("fin"); plus(400, finIntrusion); } else finIntrusion();
    });
    return true;
  }
  function planifierIntrusion() {
    clearTimeout(intrusionT);
    if (!effets || effets.style !== "holo" || !cfg.intrusion) return;
    const ms = cfg.intrusion_minutes * 60000 * alea(.5, 1.5);
    intrusionT = setTimeout(() => {
      if (!enPause() && document.body.dataset.etat === "panel") intrusion();
      planifierIntrusion();
    }, ms);
  }

  // ------------------------------------------------------------------ démarrage (profil.json → effets.demarrage)
  //   classique   : ligne tapée et barres de chargement (style glitch : le système est piraté en cours de route)
  //   calibration : grille et réticule ; un balayage dessine le plan du panel, chaque module répond avec une vraie
  //                 valeur, puis un second balayage découvre la page de garde
  //   controle    : démarrage normal qui liste les vraies infos de NEXUS, réécrit de bas en haut, écran découpé en
  //                 bandes, message hostile, puis les bandes s'arrachent
  // Tout se joue sur .ia-boot (par-dessus la page de garde) ; un clic ou une touche le passe.
  let bootEl = null, bootT = [];
  function finDemarrage(vite) {
    bootT.forEach(clearTimeout); bootT = [];
    const b = bootEl; bootEl = null;
    if (!b) return;
    if (vite) { b.remove(); return; }
    b.classList.add("fin");
    setTimeout(() => b.remove(), 450);
  }
  const bonjour = (h = new Date().getHours()) => h >= 5 && h < 18 ? "Bonjour" : "Bonsoir";
  // ⚙ Réglages → « Le profil t'appelle » : monsieur, madame, ou le mot prévu par le profil
  const appellation = () => (effets && effets.salutation ? cfg.appellation || effets.salutation : "");
  function taper(el, texte, debut, ms, plus) {
    [...texte].forEach((_, j) => plus(debut + j * ms, () => { el.textContent = texte.slice(0, j + 1); }));
  }
  function decoder(el, texte, debut, duree, plus, pas = 40) {
    const n = Math.max(1, Math.round(duree / pas));
    for (let k = 0; k <= n; k++) plus(debut + k * pas, () => {
      const f = Math.floor(k / n * texte.length);
      el.textContent = [...texte].map((c, j) => j < f || c === " " ? c : choisir(GLYPHES)).join("");
    });
  }

  // Vraies infos de NEXUS (mêmes requêtes que la page de garde) : l'objet se remplit au fil des réponses
  function infosNexus() {
    const i = { stats: window.lastStats || null };
    if (typeof window.api !== "function") return i;
    const charger = (k, url) => Promise.race([window.api(url), new Promise((_, r) => setTimeout(r, 2500))])
      .then(v => { if (v) i[k] = v; }).catch(() => {});
    charger("version", "/api/version"); charger("stats", "/api/stats"); charger("audio", "/api/audio"); charger("net", "/api/net");
    return i;
  }
  const go = o => o ? Math.round(o / 1073741824) + " Go" : "";
  const ping = i => { const t = i.net && i.net.targets && i.net.targets.find(x => x.key === "cloudflare"); return t && t.last != null ? Math.round(t.last) : null; };
  const lire1 = (f, i) => { try { return f(i) || ""; } catch (e) { return ""; } };

  function classique(b, plus) {
    b.innerHTML = `<div class="ia-boot-ligne"><span></span><i class="ia-curseur"></i></div>` +
      `<div class="ia-boot-barres">${DEMARRAGE.sous.map((s, i) => `<div style="--i:${i}"><small>${s}</small><b><i></i></b></div>`).join("")}</div>`;
    const span = b.querySelector(".ia-boot-ligne span");
    [...DEMARRAGE.ligne].forEach((_, i) => plus(180 + i * DEMARRAGE.frappe_ms, () => { span.textContent = DEMARRAGE.ligne.slice(0, i + 1); }));
    plus(150, () => b.classList.add("barres"));
    if (effets.style === "glitch") {          // ça démarre comme le profil holo… puis le système est piraté
      const msgs = effets.messages && effets.messages.length ? effets.messages : ["CONTRÔLE TRANSFÉRÉ"];
      plus(DEMARRAGE.piratage_ms, () => {
        b.classList.add("pirate");
        son("glitch", 400);
        const n = span.firstChild || span.appendChild(document.createTextNode(""));
        n.nodeValue = DEMARRAGE.ligne;
        corrompre(n, 700, choisir(msgs));
        plus(720, () => { span.textContent = choisir(msgs); });
      });
      plus(DEMARRAGE.piratage_ms + 120, () => b.classList.add("rouge"));
    }
    return DEMARRAGE.duree_ms;
  }

  // Calibration : modules du plan et leur vraie valeur ("" tant que la réponse n'est pas arrivée)
  const CALIBRATION = { plan_ms: [500, 900], modules_ms: 1350, module_ecart_ms: 120, frappe_ms: 16, revele_ms: 800 };
  const MODULES = [
    ["PROCESSEUR", i => i.stats.cpu.physical_cores + " CŒURS"],
    ["CARTE GRAPHIQUE", i => i.stats.gpu.available ? "EN LIGNE" : "ABSENTE"],
    ["MÉMOIRE", i => go(i.stats.ram.total).toUpperCase()],
    ["CAPTEURS", i => i.stats.lhm.available ? `CPU ${Math.round(i.stats.cpu.temperature ?? 0)} °C` : "HORS LIGNE"],
    ["SORTIE AUDIO", i => i.audio.device ? "EN LIGNE" : "INDISPONIBLE"],
    ["RÉSEAU", i => ping(i) != null ? ping(i) + " MS" : ""],
  ];
  function calibration(b, plus, infos) {
    const C = CALIBRATION, EASE = "cubic-bezier(.45,0,.3,1)", SORT = "cubic-bezier(.2,.8,.2,1)";
    b.classList.add("ia-calib"); b.style.background = "transparent";
    b.innerHTML = `<div class="ia-cal-fond"><div class="ia-cal-points"></div>
        <div class="ia-cal-plan"><div class="ia-cal-tete"><b>NEXUS</b><small></small></div>
        <div class="ia-cal-grille">${MODULES.map(() => "<div><span></span></div>").join("")}</div></div></div>
      <svg class="ia-cal-reticule" viewBox="-50 -50 100 100"><g><circle r="30" stroke-dasharray="14 6"/></g>
        <circle r="44" stroke-opacity=".5"/><path d="M-50 0H-14M14 0H50M0-50V-14M0 14V50"/></svg>
      <div class="ia-cal-scan v"></div><div class="ia-cal-scan h"></div>`;
    const q = s => b.querySelector(s), ret = q(".ia-cal-reticule"), tete = q(".ia-cal-tete small");
    plus(0, () => {
      q(".ia-cal-points").animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, fill: "forwards" });
      ret.animate([{ opacity: 0, transform: "scale(1.7)" }, { opacity: 1, transform: "scale(1)" }], { duration: 380, easing: SORT, fill: "forwards" });
    });
    plus(650, () => ret.animate([{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(.2)" }], { duration: 260, easing: "ease-in", fill: "forwards" }));
    plus(C.plan_ms[0], () => {
      const o = { duration: C.plan_ms[1], easing: EASE, fill: "forwards" };
      q(".ia-cal-scan.v").animate([{ transform: "translateX(-100%)", opacity: 1 }, { transform: "translateX(0)", opacity: 1, offset: .92 }, { transform: "translateX(0)", opacity: 0 }], o);
      q(".ia-cal-plan").animate([{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)" }], o);
      son("survol");
    });
    taper(tete, "CALIBRATION…", 700, 30, plus);
    let fin = 0;
    b.querySelectorAll(".ia-cal-grille span").forEach((el, j) => {
      const t = C.modules_ms + j * C.module_ecart_ms, nom = MODULES[j][0] + " ··· ";
      taper(el, nom, t, C.frappe_ms, plus);
      fin = Math.max(fin, t + nom.length * C.frappe_ms + 120);
      plus(t + nom.length * C.frappe_ms + 120, () => {
        el.innerHTML = `${esc(nom)}<em>${esc(lire1(MODULES[j][1], infos) || "--")}</em>`;
      });
    });
    const nom = appellation();
    decoder(tete, nom ? `${bonjour()}, ${nom}`.toUpperCase() : "SYSTÈMES PRÊTS", fin + 60, 360, plus);
    const revele = fin + 520;
    plus(revele, () => {
      const o = { duration: C.revele_ms, easing: EASE, fill: "forwards" };
      q(".ia-cal-fond").animate([{ clipPath: "inset(0% 0 0 0)" }, { clipPath: "inset(100% 0 0 0)" }], o);
      q(".ia-cal-scan.h").animate([{ transform: "translateY(-100%)", opacity: 1 }, { transform: "translateY(0)", opacity: 1, offset: .9 }, { transform: "translateY(0)", opacity: 0 }], o);
      son("clic");
    });
    return revele + C.revele_ms + 40;
  }

  // Prise de contrôle : [texte normal, texte réécrit] de chaque ligne, avec les vraies infos quand elles sont arrivées
  const CONTROLE = { ligne_ms: 120, alerte_ms: 1500, reecrit_ms: 1700, reecrit_ecart_ms: 85, message_ms: 2900, message_duree_ms: 450,
    arrache_ms: 3650, bande_ecart_ms: 45, bande_ms: 320, bandes: 7 };
  const LIGNES = [
    [i => `NEXUS ${i.version ? "v" + i.version.version : ""} — séquence de démarrage`, () => "0x7F3A E1C0 9B22"],
    [i => "[ OK ] noyau" + (i.version ? " · NEXUS v" + i.version.version : ""), () => "NOYAU RÉÉCRIT"],
    [i => `[ OK ] processeur · ${i.stats.cpu.physical_cores} cœurs / ${i.stats.cpu.logical_cores} threads`, i => `${i.stats.cpu.logical_cores} THREADS ASSERVIS`],
    [i => `[ OK ] mémoire · ${go(i.stats.ram.total)} · ${Math.round(i.stats.ram.percent)} % utilisés`, i => `${go(i.stats.ram.total).toUpperCase()} ANNEXÉS`],
    [i => "[ OK ] carte graphique · " + (i.stats.gpu.available ? i.stats.gpu.devices[0].name : "absente"), () => "CARTE GRAPHIQUE RÉQUISITIONNÉE"],
    [i => "[ OK ] capteurs · " + (i.stats.lhm.available ? `CPU ${Math.round(i.stats.cpu.temperature ?? 0)} °C` : "hors ligne"), () => "CAPTEURS AVEUGLÉS"],
    [i => "[ OK ] sortie audio · " + (i.audio.device ? i.audio.device.name : "indisponible"), () => "AUDIO SOUS ÉCOUTE"],
    [i => "[ OK ] réseau" + (ping(i) != null ? ` · ping ${ping(i)} ms` : ""), () => "RÉSEAU DÉTOURNÉ"],
    [i => "[ OK ] mode jeu · " + (i.stats.gamemode && i.stats.gamemode.in_game ? "actif" : "en veille"), () => "0xFF00 0BAD 0000"],
    [() => "[ OK ] profil · " + ((window.nexusProfile && window.nexusProfile.nom) || "actif"), () => "PROFIL VERROUILLÉ"],
    [() => "[ .. ] contrôle d'intégrité", () => "RACINE ATTEINTE"],
  ];
  const DEFAUT_LIGNE = ["", "[ OK ] noyau", "[ OK ] processeur", "[ OK ] mémoire", "[ OK ] carte graphique", "[ OK ] capteurs",
    "[ OK ] sortie audio", "[ OK ] réseau", "[ OK ] mode jeu", "[ OK ] profil", ""];
  function controle(b, plus, infos) {
    const C = CONTROLE;
    b.classList.add("ia-prise"); b.style.background = "transparent";
    b.innerHTML = `<div class="ia-pr-bandes">${"<i></i>".repeat(C.bandes)}</div><div class="ia-pr-term"></div><div class="ia-pr-msg"></div>`;
    const q = s => b.querySelector(s), term = q(".ia-pr-term"), bandes = q(".ia-pr-bandes"), msg = q(".ia-pr-msg");
    const msgs = effets.messages && effets.messages.length ? effets.messages : ["CONTRÔLE TRANSFÉRÉ"];
    LIGNES.forEach(([normal], j) => plus(100 + j * C.ligne_ms, () => {
      const t = lire1(normal, infos) || DEFAUT_LIGNE[j] || "NEXUS — séquence de démarrage", d = document.createElement("div");
      d.innerHTML = esc(t).replace(/^\[ OK \]/, '<span class="ok">[ OK ]</span>');
      term.appendChild(d);
    }));
    plus(C.alerte_ms, () => { const d = term.lastChild; if (d) { d.className = "o"; d.textContent = "[ !! ] signature inconnue détectée"; } });
    plus(C.reecrit_ms, () => { b.classList.add("rouge"); bandes.classList.add("rouge"); son("glitch", 500); });
    for (let k = 0; k < LIGNES.length; k++) {
      const j = LIGNES.length - 1 - k, t0 = C.reecrit_ms + k * C.reecrit_ecart_ms;
      plus(t0, () => {
        const d = term.children[j];
        if (!d) return;
        d.className = "r";
        decoder(d, lire1(LIGNES[j][1], infos) || "ACCÈS RÉVOQUÉ", 0, 220, plus, 45);
      });
    }
    plus(C.message_ms - 150, () => term.animate([
      { transform: "none", clipPath: "inset(0 0 0 0)" }, { transform: "translateX(1.5vw)", clipPath: "inset(0 0 40% 0)" },
      { transform: "translateX(-1vw)", clipPath: "inset(60% 0 0 0)" }, { transform: "none", clipPath: "inset(50% 0 50% 0)" }],
      { duration: 200, easing: "steps(4, end)", fill: "forwards" }));
    decoder(msg, choisir(msgs), C.message_ms, C.message_duree_ms, plus);
    plus(C.message_ms, () => [...bandes.children].forEach((e, j) => {
      const dx = (j % 2 ? 1 : -1) * alea(.8, 2.4);
      e.animate([{ transform: "none" }, { transform: `translateX(${dx}vw)`, offset: .3 }, { transform: `translateX(${-dx / 2}vw)`, offset: .7 }, { transform: "none" }],
        { duration: 700, easing: "steps(3, end)" });
    }));
    plus(C.arrache_ms - 70, () => msg.animate([{ clipPath: "inset(0 0 0 0)", transform: "none" }, { clipPath: "inset(50% 0 50% 0)", transform: "translateX(1vw)" }],
      { duration: 160, easing: "steps(2, end)", fill: "forwards" }));
    plus(C.arrache_ms, () => {
      [...bandes.children].forEach((e, j) => e.animate([{ transform: "none" }, { transform: `translateX(${j % 2 ? 105 : -105}%)` }],
        { duration: C.bande_ms, delay: j * C.bande_ecart_ms, easing: "cubic-bezier(.6,0,.8,.4)", fill: "forwards" }));
      son("clic");
    });
    return C.arrache_ms + (C.bandes - 1) * C.bande_ecart_ms + C.bande_ms + 40;
  }

  const SCENES = { classique, calibration, controle };
  // Renvoie la durée de la cinématique (ms), ou false si rien n'est joué
  function demarrage() {
    if (!effets || reduit.matches || document.body.classList.contains("gamemode")) return false;
    finDemarrage(true);
    const sp = document.getElementById("splash");
    // (dans la page de garde si elle est affichée : un clic sur le démarrage l'accélère aussi ; sinon par-dessus le panel)
    const parent = sp && ["intro", "reconnexion", "pret"].includes(document.body.dataset.etat) ? sp : document.body;
    const b = document.createElement("div");
    b.className = "ia-boot"; b.dataset.style = effets.style; b.setAttribute("aria-hidden", "true");
    parent.appendChild(b); bootEl = b;
    const plus = (ms, f) => bootT.push(setTimeout(f, ms));
    const duree = (SCENES[effets.demarrage] || classique)(b, plus, infosNexus());
    plus(duree, () => finDemarrage(false));
    const passer = () => finDemarrage(true);
    b.addEventListener("click", passer);     // (le clic remonte aussi à la page de garde : elle accélère)
    addEventListener("keydown", passer, { once: true, capture: true });
    return duree;
  }

  // Panneaux qui se déploient un par un (fin de la page de garde, ou Ctrl+Alt+B)
  let deploieT = null;
  function deploiement(max = 30) {
    if (!effets || reduit.matches) return;
    const main = document.querySelector("main.tab:not([hidden])");
    if (!main) return;
    [...main.querySelectorAll(".card")].filter(e => e.getClientRects().length)
      .forEach((c, i) => c.style.setProperty("--ia-i", Math.min(i, max)));
    clearTimeout(deploieT);
    root.classList.remove("ia-deploie"); void root.offsetWidth;
    root.classList.add("ia-deploie");
    deploieT = setTimeout(() => root.classList.remove("ia-deploie"), DEPLOIEMENT_MS + max * 70);
  }

  // Changement d'onglet : les titres se décodent ; style glitch : bref glitch.
  let ongletAvant = location.hash.split("/")[0];
  function changementOnglet() {
    const o = location.hash.split("/")[0];
    if (o === ongletAvant) return;
    ongletAvant = o;
    if (!effets || reduit.matches || enPause() || !surPanel() || root.dataset.iaIntrusion) return;
    setTimeout(() => {               // (juste après l'affichage de l'onglet par js/tabs.js)
      const main = document.querySelector("main.tab:not([hidden])");
      if (!main) return;
      [...main.querySelectorAll(".card h2, .home-title, .section-title")].filter(e => e.getClientRects().length).slice(0, ONGLET.cartes_max)
        .forEach(h => noeudsTexte(h).slice(0, 1).forEach(n => corrompre(n, ONGLET.decodage_ms, "", true)));
      bords();
      if (effets.style === "glitch" && cfg.glitch) glitch({ duree: ONGLET.glitch_ms, effets: ["aberration", "tranches"], intensite: "faible", message: "" });
    }, 30);
  }
  addEventListener("hashchange", changementOnglet);

  // Calque décoratif (balayage, réticule, œil…) : des éléments vides que le profil habille en CSS (.ia-calque > i)
  function calque() {
    let c = document.querySelector(".ia-calque");
    if (!effets) { if (c) c.remove(); return; }
    if (c) return;
    c = document.createElement("div");
    c.className = "ia-calque"; c.setAttribute("aria-hidden", "true");
    c.innerHTML = "<i></i>".repeat(CALQUE_ELEMENTS);
    document.body.appendChild(c);
  }

  // Bords des panneaux (flux de données…) : chaque panneau de l'onglet affiché reçoit .ia-bord > i × 2, vides, que le
  // profil habille en CSS (ex. une impulsion qui suit le bord : offset-path: border-box). Les panneaux dessinés plus
  // tard (onglet ouvert, contenu rechargé) sont complétés au changement d'onglet et toutes les 2 s.
  function bords() {
    if (!effets) { document.querySelectorAll(".ia-bord").forEach(e => e.remove()); return; }
    if (enPause()) return;
    document.querySelectorAll("main.tab:not([hidden]) .card").forEach(c => {
      if (c.lastElementChild && c.lastElementChild.classList.contains("ia-bord")) return;
      c.querySelectorAll(":scope > .ia-bord").forEach(e => e.remove());
      const b = document.createElement("span");
      b.className = "ia-bord"; b.setAttribute("aria-hidden", "true");
      b.style.setProperty("--ia-alea", Math.random().toFixed(3));   // (0 à 1 : décaler les animations d'un panneau à l'autre)
      b.innerHTML = "<i></i>".repeat(BORD_ELEMENTS) + TRACE_HTML;
      c.appendChild(b);
    });
  }
  setInterval(bords, 2000);

  // États de la page de garde (splash.js) : intro → démarrage, arrivée → déploiement
  // (au chargement, la liste des profils arrive un peu après le début de l'intro : on l'attend jusqu'à 1,5 s)
  async function introProfil() {
    const t0 = performance.now();
    while (root.dataset.profile && window.nexusProfile === undefined && performance.now() - t0 < 1500) await new Promise(r => setTimeout(r, 50));
    if (!effets) majProfil();
    if (document.body.dataset.etat === "intro" && performance.now() - t0 < 1600) demarrage();
  }
  let etat;
  function suivreEtat() {
    const e = document.body.dataset.etat;
    if (e === etat) return;
    etat = e;
    if (e === "intro") introProfil();
    else if (e === "transition" || e === "panel") finDemarrage(false);
    if (e === "arrivee") deploiement();
  }
  new MutationObserver(suivreEtat).observe(document.body, { attributes: true, attributeFilter: ["data-etat"] });

  // ------------------------------------------------------------------ essais (touches et boutons des Réglages)
  // Joue un effet tout de suite ; renvoie "" si c'est parti, sinon la raison à afficher (jamais de silence).
  function tester(quoi) {
    if (!effets) return "Les effets IA ne marchent qu'avec le profil JARVIS ou ULTRON : choisis-en un dans le menu des profils.";
    const anim = "« Réduire les animations » est activé dans Windows (Paramètres → Accessibilité → Effets visuels → "
      + "Effets d'animation) : glitchs et démarrage sont coupés.";
    if (quoi === "glitch") {
      if (reduit.matches) return anim;
      finGlitch();
      glitch({ message: effets.messages && effets.messages.length ? choisir(effets.messages) : "" });
    } else if (quoi === "intrusion") {
      finIntrusion(); intrusion();
    } else if (quoi === "demarrage") {
      if (reduit.matches) return anim;
      if (document.body.classList.contains("gamemode")) return "Mode jeu actif : le démarrage ne se joue pas pendant une partie.";
      const d = demarrage(); if (d) setTimeout(deploiement, d);
    }
    return "";
  }
  function avertir(texte) { if (texte && typeof window.toast === "function") window.toast(texte, true); }
  // Ctrl+Alt+G / I / B. La touche physique compte aussi (ev.code) : sur certains claviers (US-International…),
  // Ctrl+Alt est AltGr et la lettre devient un autre caractère (AltGr+I → « í »). Dans un champ de saisie, seul
  // le caractère compte, pour ne pas voler un caractère tapé avec AltGr.
  const TOUCHES = { g: "glitch", i: "intrusion", b: "demarrage" }, CODES = { KeyG: "glitch", KeyI: "intrusion", KeyB: "demarrage" };
  document.addEventListener("keydown", ev => {
    if (!ev.ctrlKey || !ev.altKey || ev.shiftKey || ev.metaKey || ev.repeat) return;
    const t = ev.target, saisie = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    const quoi = TOUCHES[String(ev.key || "").toLowerCase()] || (saisie ? "" : CODES[ev.code]);
    if (!quoi) return;
    ev.preventDefault(); ev.stopPropagation();
    avertir(tester(quoi));
  }, true);

  document.addEventListener("visibilitychange", () => { if (document.hidden) { finGlitch(); } });
  reduit.addEventListener("change", () => { finGlitch(); planifierGlitch(); });

  window.nxEffetsIA = {
    reglages: () => ({ ...cfg }), regler, tester, INTENSITES: Object.keys(INTENSITES), INTRUSION_MINUTES, APPELLATIONS,
    actif: () => effets ? effets.style : null,
    salutation, ecrire, glitch, intrusion, demarrage, deploiement, message,
  };
  observer();
  setTimeout(observer, 1500);
  majProfil();
  suivreEtat();
})();
