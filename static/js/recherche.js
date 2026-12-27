"use strict";
/* Recherche rapide (Ctrl+K, ou bouton 🔍 du haut) : un jeu, une appli, une page, une partie de page ou un réglage,
   en tapant son nom. Les pages viennent du sommaire, les réglages du menu ⚙ et les jeux du lanceur : rien à tenir
   à jour ici. Accents et majuscules sans importance. */
(() => {
  const btn = $("btn-recherche");
  const dlg = document.createElement("dialog");
  dlg.className = "ver-dlg rch-dlg";
  dlg.setAttribute("aria-label", "Recherche rapide");
  dlg.innerHTML = `
    <div class="rch-barre"><span aria-hidden="true">🔍</span>
      <input class="in rch-champ" id="rch-champ" type="text" placeholder="Un jeu, une page, un réglage…" autocomplete="off" spellcheck="false"
        role="combobox" aria-expanded="true" aria-controls="rch-liste" aria-autocomplete="list" aria-label="Rechercher un jeu, une page ou un réglage">
      <button class="btn" id="rch-fermer" aria-label="Fermer la recherche">✕</button></div>
    <div class="rch-liste" id="rch-liste" role="listbox" aria-label="Résultats"></div>
    <div class="rch-aide" aria-hidden="true"><kbd>↑</kbd> <kbd>↓</kbd> choisir · <kbd>Entrée</kbd> ouvrir · <kbd>Échap</kbd> fermer</div>`;
  document.body.appendChild(dlg);
  const champ = $("rch-champ"), zone = $("rch-liste");
  const MAX = 12;
  let fixes = [], lanceur = [], vus = [], choix = 0, bouge = false;     // bouge : choix fait aux flèches, à garder

  const simple = s => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const aller = h => () => { if (location.hash === h) dispatchEvent(new Event("hashchange")); else location.hash = h; };

  function pages() {
    const out = [];
    document.querySelectorAll("#tab-accueil .home-tile").forEach(t => {
      const a = t.querySelector(".home-main"), titre = t.querySelector(".home-title").firstChild.textContent.trim();
      const ico = t.dataset.panel === "philibert" ? "🦎" : t.querySelector(".home-ico").textContent.trim();
      const ouvre = l => "philibert" in l.dataset ? () => window.nxPhilibert && window.nxPhilibert.ouvrir(l.dataset.philibert || undefined) : aller(l.getAttribute("href"));
      out.push({ nom: titre, type: "Page", ico, mots: t.querySelector(".home-title small").textContent, f: ouvre(a) });
      t.querySelectorAll(".home-parts a").forEach(l => out.push({ nom: l.textContent.trim(), type: titre, ico, mots: titre, f: ouvre(l) }));
    });
    out.push({ nom: "Sommaire", type: "Page", ico: "⌂", mots: "accueil", f: aller("#accueil") });
    return out;
  }
  function reglages() {
    const r = window.nxReglages ? window.nxReglages.liste().map(c => ({ nom: c.titre, type: "Réglage", ico: c.icone, mots: c.sous, f: () => window.nxReglages.ouvrir(c.id) })) : [];
    if (window.nxVersion) r.push({ nom: "Version et mises à jour", type: "Fenêtre", ico: "ℹ", mots: "nouveautés notes", f: () => window.nxVersion.ouvrir() });
    if (window.nxSante) r.push({ nom: "Santé de NEXUS", type: "Fenêtre", ico: "✚", mots: "état services erreurs journal d'activité", f: () => window.nxSante.ouvrir() });
    return r;
  }
  async function chargerLanceur() {
    try {
      const d = await api("/api/launcher");
      const un = type => x => ({ nom: x.name, type, ico: "▶", mots: x.store || "", img: x.icon, f: async () => {
        try { await api("/api/launcher/launch", { id: x.id }); toast("▶ Lancement : " + x.name); } catch (e) { toast("Échec : " + e.message, true); }
      } });
      lanceur = [...d.games.filter(g => !g.hidden).map(un("Jeu")), ...d.apps.map(un("Appli"))];
      if (dlg.open) chercher(true);
    } catch (e) { /* lanceur indisponible : les pages et les réglages restent */ }
  }

  // Plus la note est basse, meilleur est le résultat ; null : ne correspond pas
  function note(x, mots) {
    const nom = simple(x.nom), tout = nom + " " + simple(x.type + " " + x.mots);
    let n = 0;
    for (const m of mots) {
      if (nom.startsWith(m)) n += 0;
      else if (nom.split(/[\s'’:-]+/).some(p => p.startsWith(m))) n += 1;
      else if (nom.includes(m)) n += 2;
      else if (tout.includes(m)) n += 4;
      else return null;
    }
    return n + nom.length / 1000;
  }
  function chercher(garder) {
    const mots = simple(champ.value).split(/\s+/).filter(Boolean);
    const avant = garder && bouge ? vus[choix] : null;
    bouge = !!avant;
    vus = mots.length ? [...fixes, ...lanceur].map(x => [note(x, mots), x]).filter(([n]) => n !== null).sort((a, b) => a[0] - b[0]).slice(0, MAX).map(([, x]) => x)
      : [...lanceur.slice(0, 4), ...fixes.filter(x => x.type === "Page")].slice(0, MAX);      // rien de tapé : derniers jeux, puis pages
    choix = Math.max(0, vus.indexOf(avant));
    zone.innerHTML = vus.map((x, i) => `<div class="rch-el" role="option" id="rch-${i}" data-i="${i}" aria-selected="false">
      <span class="rch-ico" aria-hidden="true">${x.img ? `<img src="${esc(x.img)}" alt="">` : esc(x.ico)}</span><span class="rch-nom">${esc(x.nom)}</span><small>${esc(x.type)}</small></div>`).join("")
      || `<div class="empty">Rien ne correspond à « ${esc(champ.value.trim())} ».</div>`;
    zone.querySelectorAll("img").forEach(i => { i.onerror = () => i.replaceWith("▶"); });
    marquer();
  }
  function marquer() {
    zone.querySelectorAll(".rch-el").forEach((el, i) => {
      el.setAttribute("aria-selected", String(i === choix));
      if (i === choix) el.scrollIntoView({ block: "nearest" });
    });
    if (vus.length) champ.setAttribute("aria-activedescendant", "rch-" + choix); else champ.removeAttribute("aria-activedescendant");
  }
  function valider(i) {
    const x = vus[i];
    if (!x) return;
    dlg.close();
    setTimeout(x.f, 0);              // après ce clic : arrivé au document, il refermerait aussitôt le menu ⚙
  }
  function ouvrir() {
    const sp = $("splash");
    if (dlg.open || document.querySelector("dialog[open]") || (sp && !sp.hidden && getComputedStyle(sp).display !== "none")) return;
    fixes = [...pages(), ...reglages()];
    champ.value = "";
    dlg.showModal();
    chercher();
    champ.focus();
    chargerLanceur();
  }

  champ.addEventListener("input", () => chercher());
  dlg.addEventListener("keydown", e => {
    const pas = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (pas && vus.length) { e.preventDefault(); choix = (choix + pas + vus.length) % vus.length; bouge = true; marquer(); }
    else if (e.key === "Enter" && e.target === champ) { e.preventDefault(); valider(choix); }
  });
  dlg.addEventListener("click", e => {
    const el = e.target.closest(".rch-el");
    if (el) valider(Number(el.dataset.i));
    else if (e.target === dlg || e.target.closest("#rch-fermer")) dlg.close();
  });
  btn.addEventListener("click", ouvrir);
  document.addEventListener("keydown", e => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== "k") return;
    e.preventDefault();                                     // (sinon le navigateur ouvre sa propre barre de recherche)
    if (dlg.open) dlg.close(); else ouvrir();
  });
})();
