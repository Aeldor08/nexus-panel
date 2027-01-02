"use strict";
/* Animations limitées à 60 images/s.
   Le CSS ne sait pas brider la cadence d'une animation : sur un écran 144/165 Hz, chaque animation en boucle
   (pattes et queue de Philibert, voyants, balayage de l'en-tête, glitch du titre…) faisait recalculer le style
   de la page 144 à 165 fois par seconde. Ce script prend la main sur les animations CSS EN BOUCLE : il les met
   en pause et les fait avancer lui-même 60 fois par seconde (via nxImage, déjà bridé à 60, voir index.html).
   Le mouvement est le même, à la cadence d'un écran 60 Hz.
   - Les animations qui ont une fin (intros, apparitions, transitions) restent gérées par le navigateur : courtes,
     elles ne coûtent rien, et leurs évènements de fin doivent partir normalement.
   - Mode repos (html.nx-repos), onglet caché (html.nx-pause) ou « réduire les animations » : elles n'avancent pas.
   - Mini-jeu de Philibert en cours (html.nx-jeu) : seules celles du panneau de jeu avancent.
   - Les animations lentes (un anneau qui fait un tour en 60 s, un fond qui dérive en 200 s) bougent de moins d'un
     pixel par image : elles avancent 20 ou 12 fois par seconde, toutes sur les mêmes images (un seul recalcul).
     Sauf si l'élément porte « --ia-fluide: 1 » : une animation longue dont un court passage va vite (une ligne
     qui traverse l'écran en 6 s toutes les 5 min) garde ses 60 images/s.
   - Les animations par paliers (glitch du titre, voyants, curseur : steps(), ou valeur fixe entre deux images clés) ne
     sont touchées que quand leur aspect change : le reste du temps, aucun recalcul ni repeinture pour rien.
   - Réglable dans ⚙ Réglages → Économie (localStorage « nexus-fps60 », sur CET appareil). */
(() => {
  if (!document.getAnimations || !window.nxImage) return;
  const KEY = "nexus-fps60";
  const root = document.documentElement;
  const reduit = matchMedia("(prefers-reduced-motion: reduce)");
  const gerees = new Map();            // animation → { n : 1 image sur n, retard : temps à rattraper (ms), fluide }
  // durée d'un tour (ms, à vitesse 1) → 1 image sur n : 20 images/s dès 25 s, 12 dès 60 s
  const CADENCES = [[60000, 5], [25000, 3]];
  let dernier = 0, boucle = false, image = 0;

  const actif = () => { try { return localStorage.getItem(KEY) !== "0"; } catch (e) { return true; } };
  const fige = () => root.classList.contains("nx-repos") || root.classList.contains("nx-pause") || reduit.matches;
  // mini-jeu de Philibert en cours (html.nx-jeu) : seules les animations du panneau de jeu avancent, le reste attend
  const enJeu = () => root.classList.contains("nx-jeu");
  const duJeu = a => { const t = a.effect && a.effect.target; return !!(t && t.closest && t.closest(".phb-feuille")); };

  function enBoucle(a) {
    if (typeof CSSTransition !== "undefined" && a instanceof CSSTransition) return false;
    try { return a.effect && a.effect.getComputedTiming().iterations === Infinity; } catch (e) { return false; }
  }

  // Relire la liste des animations force un recalcul de style : on ne le fait que quand une animation démarre
  // (évènement animationstart) ou, par sécurité, 4 fois par seconde. Entre deux, on avance seulement les nôtres.
  let aScanner = true, scanT = 0;
  document.addEventListener("animationstart", () => { aScanner = true; }, true);
  function fluide(a) {
    try { const e = a.effect; return getComputedStyle(e.target, e.pseudoElement || null).getPropertyValue("--ia-fluide").trim() === "1"; } catch (e) { return false; }
  }
  function pasDe(a, g) {
    if (g && g.fluide) return 1;
    let d = 0;
    try { d = a.effect.getComputedTiming().duration / Math.max(.01, Math.abs(a.playbackRate || 1)); } catch (e) {}
    for (const [min, n] of CADENCES) if (d >= min) return n;
    return 1;
  }
  // Paliers d'une animation : { duree, retard, cles: [{ de, n }] } où n = nombre de paliers entre cette image clé et la
  // suivante (1 : valeur fixe). null : mouvement continu quelque part, ou cas qu'on ne sait pas découper → avancée à
  // chaque image, comme avant. Seulement quand toutes les images clés portent les mêmes propriétés (sinon une propriété
  // peut bouger à travers une image clé qui ne la cite pas).
  const HORS = new Set(["offset", "computedOffset", "easing", "composite"]);
  function paliers(a) {
    try {
      const t = a.effect.getTiming(), k = a.effect.getKeyframes();
      if (t.direction !== "normal" || t.easing !== "linear" || t.iterationStart || !(t.duration > 0) || k.length < 2) return null;
      const props = Object.keys(k[0]).filter(p => !HORS.has(p)).sort(), nom = props.join();
      if (k[0].computedOffset !== 0 || k[k.length - 1].computedOffset !== 1) return null;
      if (k.some(x => Object.keys(x).filter(p => !HORS.has(p)).sort().join() !== nom)) return null;
      let utile = false;
      const cles = k.slice(0, -1).map((x, i) => {
        const fixe = props.every(p => x[p] === k[i + 1][p]), m = /^steps\((\d+)/.exec(x.easing);
        const n = fixe ? 1 : x.easing === "step-start" || x.easing === "step-end" ? 1 : m ? +m[1] : 0;     // 0 : continu
        if (n) utile = true;
        return { de: x.computedOffset, a: k[i + 1].computedOffset, n };
      });
      return utile ? { duree: t.duration, retard: t.delay, cles } : null;
    } catch (e) { return null; }
  }
  // Palier où se trouve l'animation au temps t (ms) ; null : elle bouge en continu à cet endroit
  function palier(p, t) {
    const x = (t - p.retard) / p.duree;
    if (x < 0) return -1;
    const f = x - Math.floor(x);
    for (let i = 0; i < p.cles.length; i++) {
      const c = p.cles[i];
      if (f >= c.a || c.a === c.de) continue;
      return c.n ? i + Math.floor((f - c.de) / (c.a - c.de) * c.n) / c.n : null;
    }
    return null;
  }
  let style = 0;                       // change de profil : les images clés ont pu changer, on les relit
  const relire = () => { style++; };
  addEventListener("nexus:profile", relire);
  addEventListener("nexus:couleurs", relire);

  function scanner(now) {
    aScanner = false; scanT = now;
    for (const a of document.getAnimations()) {
      if (gerees.has(a) || a.playState !== "running" || !enBoucle(a)) continue;
      a.pause();
      const g = { n: 1, retard: 0, fluide: fluide(a), paliers: null, ici: null, style: -1 };
      g.n = pasDe(a, g);
      gerees.set(a, g);
    }
    // Les animations retirées (classe enlevée, élément supprimé) sont oubliées ; la vitesse a pu changer (anneaux)
    for (const [a, g] of gerees) {
      if (a.playState === "idle" || !a.effect || !a.effect.target || !a.effect.target.isConnected) gerees.delete(a);
      else {
        g.n = pasDe(a, g);
        const d = a.effect.getTiming().duration;
        if (g.style !== style || g.duree !== d) { g.paliers = paliers(a); g.ici = null; g.style = style; g.duree = d; }
      }
    }
  }

  function tic(now) {
    if (!boucle) return;
    const dt = dernier ? Math.min(now - dernier, 100) : 0;     // (retour d'une longue pause : pas de bond)
    dernier = now;
    if (fige()) { nxImage(tic); return; }                     // figé : rien à relire ni à avancer (pas de recalcul de style)
    if (aScanner || now - scanT > 250) scanner(now);
    const jeu = enJeu();
    image++;
    if (dt) for (const [a, g] of gerees) {
      if (a.currentTime == null || (jeu && !duJeu(a))) continue;
      g.retard += dt * (a.playbackRate || 1);
      if (image % g.n) continue;
      if (g.paliers) {
        const ici = palier(g.paliers, a.currentTime + g.retard);
        if (ici !== null && ici === g.ici) continue;       // même aspect qu'à la dernière image : rien à redessiner
        g.ici = ici;
      }
      a.currentTime += g.retard; g.retard = 0;
    }
    nxImage(tic);
  }

  function demarrer() {
    if (boucle || !actif()) return;
    boucle = true; dernier = 0;
    nxImage(tic);
  }
  function arreter() {
    boucle = false;
    for (const [a, g] of gerees) { try { a.currentTime += g.retard; a.play(); } catch (e) {} }   // rendues au navigateur, là où elles en étaient
    gerees.clear();
  }

  // Une animation CSS mise en pause par le script reste en pause si le CSS la remet « running » plus tard :
  // à la sortie du mode repos / de l'onglet caché, elles repartent simplement au tic suivant.
  document.addEventListener("visibilitychange", () => { if (!document.hidden) dernier = 0; });
  addEventListener("nexus:repos", () => { dernier = 0; });
  demarrer();

  window.nxFps60 = {
    actif,
    regler(on) {
      try { localStorage.setItem(KEY, on ? "1" : "0"); } catch (e) {}
      if (on) demarrer(); else arreter();
    },
  };
})();
