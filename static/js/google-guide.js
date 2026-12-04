"use strict";
// ===== Mode d'emploi « Relier Google Agenda » =====
// Fenêtre dans NEXUS (même contenu que docs/GOOGLE_AGENDA.md, en plus court) : les 5 étapes pour créer son identifiant
// client Google et relier l'Agenda, avec l'état actuel de la liaison (étapes faites cochées) et un bouton vers
// ⚙ Réglages → Google Agenda. Ouverte depuis l'Agenda (sous le calendrier) et depuis les Réglages : window.nxGuideGoogle.ouvrir().
(() => {
  const dlg = document.createElement("dialog");
  dlg.className = "ver-dlg gg-dlg";
  dlg.setAttribute("aria-labelledby", "gg-title");
  document.body.appendChild(dlg);

  const lien = (url, texte) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${texte} ↗</a>`;
  const ETAPES = [
    {
      titre: "Créer un projet Google Cloud",
      corps: `<ol>
        <li>Va sur ${lien("https://console.cloud.google.com/", "console.cloud.google.com")} avec le compte Google de ton agenda.</li>
        <li>En haut à gauche, sélecteur de projet → <b>Nouveau projet</b>.</li>
        <li>Nom du projet : <code>NEXUS</code> → <b>Créer</b>, puis vérifie qu'il est bien sélectionné en haut.</li></ol>`,
    },
    {
      titre: "Activer l'API Google Calendar",
      corps: `<ol>
        <li>Menu ☰ → <b>API et services</b> → <b>Bibliothèque</b>
          (ou directement ${lien("https://console.cloud.google.com/apis/library/calendar-json.googleapis.com", "Google Calendar API")}).</li>
        <li>Cherche <b>Google Calendar API</b>, ouvre-la → <b>Activer</b>.</li></ol>`,
    },
    {
      titre: "Écran de consentement",
      corps: `<ol>
        <li>Menu ☰ → <b>API et services</b> → <b>Écran de consentement OAuth</b> (ou <b>Google Auth Platform</b>) → <b>Commencer</b>.</li>
        <li>Nom de l'application : <code>Tableau de bord PC</code>, adresse e-mail d'assistance : la tienne → <b>Suivant</b>.
          <p class="gg-note">⚠ Pas « NEXUS » : Google refuse les noms qui reprennent une de ses marques (Nexus, Google, Android…).
            Ce nom n'apparaît que sur la page de connexion de Google.</p></li>
        <li>Audience : <b>Externe</b> → <b>Suivant</b> ; coordonnées : ton adresse → <b>Suivant</b> → accepte → <b>Créer</b>.</li>
        <li><b>Audience</b> → <b>Utilisateurs test</b> → <b>Ajouter des utilisateurs</b> → ton adresse Gmail → <b>Enregistrer</b>.</li></ol>
        <p class="gg-note">Conseil : <b>Audience</b> → <b>Publier l'application</b> → <b>Confirmer</b>. Sinon Google oublie l'accès
          au bout de 7 jours et il faut se reconnecter.</p>`,
    },
    {
      titre: "Créer l'identifiant client",
      corps: `<ol>
        <li>Menu ☰ → <b>API et services</b> → <b>Identifiants</b> (ou <b>Google Auth Platform</b> → <b>Clients</b>).</li>
        <li><b>Créer des identifiants</b> → <b>ID client OAuth</b> (ou <b>Créer un client</b>).</li>
        <li>Type d'application : <b>Application de bureau</b>, nom : <code>NEXUS</code> → <b>Créer</b>.</li>
        <li>Garde la fenêtre ouverte : l'<b>ID client</b> finit par <code>.apps.googleusercontent.com</code>,
          le <b>code secret</b> commence par <code>GOCSPX-</code>.</li></ol>`,
    },
    {
      titre: "Le donner à NEXUS et se connecter",
      corps: `<ol>
        <li>Sur le PC (pas depuis le téléphone) : <b>⚙ Réglages</b> → <b>Google Agenda</b>.</li>
        <li>Colle l'identifiant client et le code secret → <b>Enregistrer</b>.</li>
        <li><b>🔗 Se connecter à Google</b> : choisis ton compte et accepte l'accès à ton agenda, dans les 5 minutes.
          <p class="gg-note">Si Google affiche « Google n'a pas validé cette application » : <b>Paramètres avancés</b> →
            <b>Accéder à Tableau de bord PC</b>. C'est normal, c'est ton propre projet.</p></li>
        <li>La page affiche « NEXUS est relié à Google Agenda ✔ » : ferme-la, les évènements arrivent dans l'Agenda.</li></ol>`,
    },
  ];
  const PROBLEMES = [
    ["« Le nom de l'application ne respecte pas les exigences de Google »", "Choisis un autre nom, sans marque Google (étape 3)."],
    ["Error 403 : access_denied", "Ajoute ton adresse dans Utilisateurs test (étape 3), ou publie l'application."],
    ["« L'API Google Calendar n'est pas activée »", "Étape 2, dans le bon projet (sélecteur en haut de la console)."],
    ["« Google ne reconnaît pas l'identifiant client »", "Recopie l'ID et le code secret : Réglages → Changer d'identifiant client."],
    ["« Délai dépassé (5 minutes) »", "Relance Se connecter à Google et termine dans les 5 minutes."],
    ["« Reconnecte-toi » au bout de 7 jours", "Application encore en test : publie-la (étape 3), puis reconnecte-toi."],
  ];

  function render(g) {
    // g : état de la liaison (PC) ; null sur le téléphone ou hors ligne
    const faites = !g ? 0 : g.connecte ? 5 : g.configure ? 4 : 0;
    const etat = !g ? `<p class="gg-etat">Les étapes 1 à 4 se font sur le site de Google, l'étape 5 sur le PC où tourne NEXUS.</p>`
      : g.connecte ? `<p class="gg-etat ok">✔ C'est fait : NEXUS est relié${g.agenda_nom ? ` à <b>${esc(g.agenda_nom)}</b>` : ""}.</p>`
      : g.configure ? `<p class="gg-etat">Identifiant client enregistré : il reste à te connecter à Google (étape 5).</p>`
      : `<p class="gg-etat">À faire une seule fois, environ 10 minutes, gratuit et sans carte bancaire. Google demande que chaque
          programme qui touche à un agenda ait son propre identifiant : tu le crées dans ton compte Google.</p>`;
    dlg.innerHTML = `
      <div class="ver-head">
        <h2 id="gg-title"><span class="ag-gdot" aria-hidden="true">G</span> Relier Google Agenda</h2>
        <button class="btn" data-gg="fermer" aria-label="Fermer">✕</button>
      </div>
      <div class="ver-body gg-body">
        ${etat}
        <ol class="gg-etapes">${ETAPES.map((e, i) => `
          <li class="gg-etape${i < faites ? " fait" : ""}">
            <span class="gg-num" aria-hidden="true">${i < faites ? "✔" : i + 1}</span>
            <div class="gg-txt"><h3>${e.titre}${i < faites ? ` <small>fait</small>` : ""}</h3>${e.corps}</div>
          </li>`).join("")}
        </ol>
        <details class="gg-pb"><summary>Un problème ?</summary>
          <dl>${PROBLEMES.map(([m, s]) => `<dt>${esc(m)}</dt><dd>${esc(s)}</dd>`).join("")}</dl></details>
        <p class="gg-note">Une fois relié : tes évènements NEXUS partent dans Google Agenda (sans doublon) et ceux de Google
          apparaissent ici, relus toutes les 10 minutes. Tes identifiants restent dans le gestionnaire d'identifiants de Windows.</p>
        <div class="form-row gg-actions">
          ${g ? `<button class="btn big" data-gg="reglages">⚙ Ouvrir les réglages Google Agenda</button>` : ""}
          <button class="btn big" data-gg="fermer">Fermer</button>
        </div>
      </div>`;
  }

  async function ouvrir() {
    let g = null;
    try { g = await api("/api/agenda/google"); } catch (e) { g = null; }   // téléphone : réglé depuis le PC
    render(g);
    if (!dlg.open) dlg.showModal();
    dlg.querySelector(".gg-body").scrollTop = 0;
  }
  dlg.addEventListener("click", e => {
    if (e.target === dlg) { dlg.close(); return; }                       // clic sur le fond
    const b = e.target.closest("[data-gg]");
    if (!b) return;
    dlg.close();
    // (après ce clic : sinon le clic, arrivé au document, refermerait aussitôt le menu ⚙)
    if (b.dataset.gg === "reglages" && window.nxReglages) setTimeout(() => window.nxReglages.ouvrir("rg-google"), 0);
  });
  window.nxGuideGoogle = { ouvrir };
})();
