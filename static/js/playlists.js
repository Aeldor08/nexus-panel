"use strict";
// ===== Onglet Média : playlists Spotify (spotify.py, docs/SPOTIFY.md) =====
// Compte Premium relié (⚙ Réglages → Spotify) : toutes ses playlists, un clic les lance sur le PC.
// Tout compte (gratuit compris) : raccourcis ajoutés en collant un lien de partage ; un clic les ouvre dans l'appli Spotify.
// Fonctionne aussi depuis le téléphone (la lecture se fait sur le PC) ; seule la liaison du compte se règle sur le PC.
(() => {
  const root = $("tab-media");
  const card = document.createElement("div");
  card.className = "card c-playlists";
  card.innerHTML = `
    <h2>Playlists <small id="pl-sub"></small></h2>
    <div id="pl-body"><div class="empty">Chargement…</div></div>`;
  const apres = $("m-sessions");
  if (apres) apres.insertAdjacentElement("afterend", card); else root.appendChild(card);
  const body = $("pl-body");

  let etat = null;          // { connecte, favoris, erreur }
  let liste = null;         // playlists du compte (null : pas encore lues)
  let listeErr = "", listeAt = 0, filtre = "", charge = false, tout = false;
  const FILTRE_DES = 12;    // au-delà : champ « Filtrer »
  const LIMITE = 12;        // playlists montrées d'abord (gros comptes : « Voir les N playlists »)

  const titres = n => n ? `${n} titre${n > 1 ? "s" : ""}` : "";
  const genre = uri => ({ playlist: "Playlist", album: "Album", artist: "Artiste", track: "Titre", show: "Podcast", episode: "Épisode" })[uri.split(":")[1]] || "";
  const pochette = p => p.image
    ? `<img src="${esc(p.image)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`
    : `<span class="pl-vide" aria-hidden="true">♫</span>`;

  function tuile(p, fav) {
    const sous = fav ? genre(p.uri) : [titres(p.titres), p.de].filter(Boolean).join(" · ");
    return `<li class="pl-item">
      <button class="pl-tile" data-pl-uri="${esc(p.uri)}" title="${esc(p.nom)}">
        <span class="pl-cover">${pochette(p)}<span class="pl-play" aria-hidden="true">▶</span></span>
        <span class="pl-nom">${esc(p.nom)}</span>
        ${sous ? `<span class="pl-de">${esc(sous)}</span>` : ""}
      </button>
      ${fav ? `<button class="pl-x" data-pl-retirer="${esc(p.uri)}" aria-label="Retirer le raccourci ${esc(p.nom)}" title="Retirer">✕</button>` : ""}
    </li>`;
  }

  function render() {
    if (!etat) return;
    const favs = etat.favoris || [];
    $("pl-sub").textContent = etat.connecte ? (liste ? `${liste.length} dans ton compte` : "compte relié") : favs.length ? `${favs.length} raccourci${favs.length > 1 ? "s" : ""}` : "";
    let html = "";
    if (etat.connecte) {
      const f = filtre.trim().toLowerCase();
      const vues = liste ? liste.filter(p => !f || p.nom.toLowerCase().includes(f) || (p.de || "").toLowerCase().includes(f)) : [];
      html += `<div class="pl-tete">
          <span class="pl-titre">Mes playlists Spotify</span>
          ${liste && liste.length > FILTRE_DES ? `<input class="in pl-filtre" type="search" value="${esc(filtre)}" placeholder="Filtrer…" aria-label="Filtrer les playlists">` : ""}
          <button class="btn" data-pl-act="relire" title="Relire la liste" aria-label="Relire la liste des playlists">⟳</button>
        </div>`;
      if (listeErr) html += `<p class="pl-err">⚠ ${esc(listeErr)}</p>`;
      if (!liste && !listeErr) html += `<div class="empty">Chargement des playlists…</div>`;
      else if (liste && !liste.length) html += `<div class="empty">Aucune playlist dans ce compte.</div>`;
      else if (liste && !vues.length) html += `<div class="empty">Aucune playlist ne correspond.</div>`;
      else if (liste) {
        const coupe = !f && !tout && vues.length > LIMITE + 2;
        html += `<ul class="pl-grid">${(coupe ? vues.slice(0, LIMITE) : vues).map(p => tuile(p, false)).join("")}</ul>`;
        if (coupe) html += `<div class="form-row pl-plus"><button class="btn" data-pl-act="tout">Voir les ${vues.length} playlists</button></div>`;
        else if (tout && !f && vues.length > LIMITE + 2) html += `<div class="form-row pl-plus"><button class="btn" data-pl-act="moins">Réduire</button></div>`;
      }
    }
    html += `<div class="pl-tete"><span class="pl-titre">Raccourcis</span></div>`;
    html += favs.length ? `<ul class="pl-grid">${favs.map(p => tuile(p, true)).join("")}</ul>`
      : `<p class="muted pl-aide">Ajoute une playlist, un album ou un artiste en collant son lien de partage : un clic l'ouvre ensuite dans Spotify.
          Marche avec tous les comptes, gratuits compris.</p>`;
    html += `<form class="form-row pl-ajout">
        <input class="in grow" name="lien" placeholder="https://open.spotify.com/playlist/…" spellcheck="false" autocomplete="off" aria-label="Lien de partage Spotify" required>
        <input class="in pl-nomin" name="nom" placeholder="Nom (facultatif)" autocomplete="off" aria-label="Nom du raccourci (facultatif)" maxlength="120">
        <button class="btn" type="submit">+ Ajouter</button>
      </form>
      <small class="muted pl-aide">Dans Spotify : ⋯ à côté de la playlist → Partager → Copier le lien.</small>`;
    if (!etat.connecte) {
      html += `<p class="pl-premium">${etat.erreur ? `<span class="pl-err">⚠ ${esc(etat.erreur)}</span> ` : ""}Spotify Premium ? Relie ton compte pour voir
        toutes tes playlists ici et les lancer d'un clic. <button class="btn" data-pl-act="guide">Mode d'emploi</button></p>`;
    }
    // garde le focus du champ « Filtrer » pendant la frappe
    const actif = document.activeElement, enFiltre = actif && actif.classList.contains("pl-filtre"), pos = enFiltre ? actif.selectionStart : 0;
    const saisie = [...body.querySelectorAll(".pl-ajout input")].map(i => i.value);
    body.innerHTML = html;
    body.querySelectorAll(".pl-ajout input").forEach((i, k) => { i.value = saisie[k] || ""; });
    if (enFiltre) { const n = body.querySelector(".pl-filtre"); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }
  }

  async function lireListe(forcer) {
    if (charge) return;
    charge = true;
    try {
      const r = await api(`/api/spotify/playlists?forcer=${forcer ? 1 : 0}`);
      liste = r.playlists; listeErr = ""; listeAt = Date.now();
    } catch (e) { listeErr = e.message; }
    charge = false;
    render();
  }
  async function rafraichir(forcer = false) {
    try { etat = await api("/api/spotify"); } catch (e) { body.innerHTML = `<div class="empty">Spotify indisponible : ${esc(e.message)}</div>`; return; }
    if (!etat.connecte) { liste = null; listeErr = ""; }
    render();
    if (etat.connecte && (forcer || !liste || Date.now() - listeAt > 120000)) lireListe(forcer);
  }
  window.nxPlaylists = { rafraichir };

  body.addEventListener("input", e => { if (e.target.classList.contains("pl-filtre")) { filtre = e.target.value; render(); } });
  body.addEventListener("submit", async e => {
    e.preventDefault();
    const f = e.target, b = f.querySelector("button");
    b.disabled = true;
    try {
      etat = await api("/api/spotify/favoris", { lien: f.lien.value.trim(), nom: f.nom.value.trim() });
      f.lien.value = ""; f.nom.value = "";
      toast("Raccourci ajouté.");
    } catch (x) { toast("Spotify : " + x.message, true); }
    b.disabled = false;
    render();
  });
  body.addEventListener("click", async e => {
    const b = e.target.closest("[data-pl-uri], [data-pl-retirer], [data-pl-act]");
    if (!b) return;
    if (b.dataset.plAct === "guide") { if (window.nxGuideSpotify) window.nxGuideSpotify.ouvrir(); return; }
    if (b.dataset.plAct === "tout" || b.dataset.plAct === "moins") { tout = b.dataset.plAct === "tout"; render(); return; }
    if (b.dataset.plAct === "relire") { b.disabled = true; await lireListe(true); return; }
    if (b.dataset.plRetirer) {
      try { etat = await api("/api/spotify/favoris", { retirer: b.dataset.plRetirer }); toast("Raccourci retiré."); }
      catch (x) { toast("Spotify : " + x.message, true); }
      render();
      return;
    }
    const nom = b.getAttribute("title") || "Spotify";
    b.classList.add("lance");
    try {
      const r = await api("/api/spotify/ouvrir", { uri: b.dataset.plUri });
      toast(r.mode === "lecture" ? `▶ ${nom}${r.appareil ? " · " + r.appareil : ""}`
        : r.mode === "appli" ? `${nom} : ouvert dans Spotify sur le PC.` : `${nom} : ouvert dans le navigateur du PC.`);
    } catch (x) { toast("Spotify : " + x.message, true); }
    b.classList.remove("lance");
  });

  // relu à chaque ouverture de l'onglet Média (media.js garde le gestionnaire de l'onglet : on observe son affichage)
  new MutationObserver(() => { if (!root.hidden) rafraichir(); }).observe(root, { attributes: true, attributeFilter: ["hidden"] });
  if (!root.hidden) rafraichir();
  else api("/api/spotify").then(s => { etat = s; render(); }).catch(() => {});
})();
