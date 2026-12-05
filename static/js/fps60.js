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
  function scanner(now) {
    aScanner = false; scanT = now;
    for (const a of document.getAnimations()) {
      if (gerees.has(a) || a.playState !== "running" || !enBoucle(a)) continue;
      a.pause();
      const g = { n: 1, retard: 0, fluide: fluide(a) };
      g.n = pasDe(a, g);
      gerees.set(a, g);
    }
    // Les animations retirées (classe enlevée, élément supprimé) sont oubliées ; la vitesse a pu changer (anneaux)
    for (const [a, g] of gerees) {
      if (a.playState === "idle" || !a.effect || !a.effect.target || !a.effect.target.isConnected) gerees.delete(a);
      else g.n = pasDe(a, g);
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
      if (image % g.n === 0) { a.currentTime += g.retard; g.retard = 0; }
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
