"use strict";
// ===== Menus de la barre du haut (profils, ⚙ Réglages, Focus) : toujours entiers dans la fenêtre =====
// Ils s'ouvrent calés sur le bord droit de leur bouton. Fenêtre étroite : la barre passe à la ligne, le bouton se
// retrouve à gauche et le menu sortirait de l'écran. On le décale alors juste ce qu'il faut.
(() => {
  const MARGE = 8;
  const menus = ["pf-menu", "rg-menu", "focus-menu"].map(id => document.getElementById(id)).filter(Boolean);
  function placer(menu) {
    menu.style.right = "";
    if (menu.hidden || getComputedStyle(menu).position !== "absolute") return;   // (téléphone : le CSS le met en pleine largeur)
    const r = menu.getBoundingClientRect(), large = document.documentElement.clientWidth;
    // le bord gauche passe avant le droit : c'est là que commence le texte
    const dx = Math.max(MARGE - r.left, Math.min(0, large - MARGE - r.right));
    if (dx) menu.style.right = -dx + "px";
  }
  const tous = () => menus.forEach(placer);
  const vu = new MutationObserver(l => l.forEach(m => placer(m.target)));         // ouvert : placé avant d'être affiché
  const barre = new ResizeObserver(tous);                                         // la barre change de hauteur, menu ouvert
  for (const m of menus) { vu.observe(m, { attributes: true, attributeFilter: ["hidden"] }); barre.observe(m.parentElement.parentElement); }
  addEventListener("resize", tous);
})();
