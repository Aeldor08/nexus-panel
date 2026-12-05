"use strict";
// ===== Modes d'emploi dans NEXUS : « Relier Google Agenda » et « Relier Spotify » =====
// Une fenêtre (même style que les notes de version) : étapes numérotées, état actuel (étapes faites cochées),
// problèmes courants, bouton vers la bonne partie de ⚙ Réglages. Même contenu que docs/GOOGLE_AGENDA.md et
// docs/SPOTIFY.md, en plus court. window.nxGuideGoogle.ouvrir() (Agenda, Réglages), window.nxGuideSpotify.ouvrir()
// (Média, Réglages).
(() => {
  const dlg = document.createElement("dialog");
  dlg.className = "ver-dlg gg-dlg";
  dlg.setAttribute("aria-labelledby", "gg-title");
  document.body.appendChild(dlg);
  let reglage = "";   // section de ⚙ Réglages ouverte par le bouton du bas

  const lien = (url, texte) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${texte} ↗</a>`;

  // g = { titre, pastille (HTML), etat (HTML), etapes: [{titre, corps}], faites, problemes: [[message, solution]], fin, reglage }
  function afficher(g) {
    reglage = g.reglage || "";
    dlg.innerHTML = `
      <div class="ver-head">
        <h2 id="gg-title">${g.pastille} ${g.titre}</h2>
        <button class="btn" data-gg="fermer" aria-label="Fermer">✕</button>
      </div>
      <div class="ver-body gg-body">
        ${g.etat}
        <ol class="gg-etapes">${g.etapes.map((e, i) => `
          <li class="gg-etape${i < g.faites ? " fait" : ""}">
            <span class="gg-num" aria-hidden="true">${i < g.faites ? "✔" : i + 1}</span>
            <div class="gg-txt"><h3>${e.titre}${i < g.faites ? ` <small>fait</small>` : ""}</h3>${e.corps}</div>
          </li>`).join("")}
        </ol>
        <details class="gg-pb"><summary>Un problème ?</summary>
          <dl>${g.problemes.map(([m, s]) => `<dt>${esc(m)}</dt><dd>${esc(s)}</dd>`).join("")}</dl></details>
        <p class="gg-note">${g.fin}</p>
        <div class="form-row gg-actions">
          ${reglage ? `<button class="btn big" data-gg="reglages">⚙ ${esc(g.bouton)}</button>` : ""}
          <button class="btn big" data-gg="fermer">Fermer</button>
        </div>
      </div>`;
    if (!dlg.open) dlg.showModal();
    dlg.querySelector(".gg-body").scrollTop = 0;
  }
  dlg.addEventListener("click", e => {
    if (e.target === dlg) { dlg.close(); return; }                       // clic sur le fond
    const b = e.target.closest("[data-gg]");
    if (!b) return;
    dlg.close();
    // (après ce clic : sinon le clic, arrivé au document, refermerait aussitôt le menu ⚙)
    if (b.dataset.gg === "reglages" && reglage && window.nxReglages) { const r = reglage; setTimeout(() => window.nxReglages.ouvrir(r), 0); }
  });

  // ---------------------------------------------------------------- Google Agenda
  const GOOGLE = [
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
  const PB_GOOGLE = [
    ["« Le nom de l'application ne respecte pas les exigences de Google »", "Choisis un autre nom, sans marque Google (étape 3)."],
    ["Error 403 : access_denied", "Ajoute ton adresse dans Utilisateurs test (étape 3), ou publie l'application."],
    ["« L'API Google Calendar n'est pas activée »", "Étape 2, dans le bon projet (sélecteur en haut de la console)."],
    ["« Google ne reconnaît pas l'identifiant client »", "Recopie l'ID et le code secret : Réglages → Changer d'identifiant client."],
    ["« Délai dépassé (5 minutes) »", "Relance Se connecter à Google et termine dans les 5 minutes."],
    ["« Reconnecte-toi » au bout de 7 jours", "Application encore en test : publie-la (étape 3), puis reconnecte-toi."],
  ];

  async function ouvrirGoogle() {
    let g = null;
    try { g = await api("/api/agenda/google"); } catch (e) { g = null; }   // téléphone : réglé depuis le PC
    afficher({
      titre: "Relier Google Agenda",
      pastille: `<span class="ag-gdot" aria-hidden="true">G</span>`,
      etat: !g ? `<p class="gg-etat">Les étapes 1 à 4 se font sur le site de Google, l'étape 5 sur le PC où tourne NEXUS.</p>`
        : g.connecte ? `<p class="gg-etat ok">✔ C'est fait : NEXUS est relié${g.agenda_nom ? ` à <b>${esc(g.agenda_nom)}</b>` : ""}.</p>`
        : g.configure ? `<p class="gg-etat">Identifiant client enregistré : il reste à te connecter à Google (étape 5).</p>`
        : `<p class="gg-etat">À faire une seule fois, environ 10 minutes, gratuit et sans carte bancaire. Google demande que chaque
            programme qui touche à un agenda ait son propre identifiant : tu le crées dans ton compte Google.</p>`,
      etapes: GOOGLE,
      faites: !g ? 0 : g.connecte ? 5 : g.configure ? 4 : 0,
      problemes: PB_GOOGLE,
      fin: `Une fois relié : tes évènements NEXUS partent dans Google Agenda (sans doublon) et ceux de Google apparaissent ici,
        relus toutes les 10 minutes. Tes identifiants restent dans le gestionnaire d'identifiants de Windows.`,
      reglage: g ? "rg-google" : "",
      bouton: "Ouvrir les réglages Google Agenda",
    });
  }

  // ---------------------------------------------------------------- Spotify (compte Premium)
  const SPOTIFY = [
    {
      titre: "Ouvrir le tableau de bord développeur",
      corps: `<ol>
        <li>Va sur ${lien("https://developer.spotify.com/dashboard", "developer.spotify.com/dashboard")} et connecte-toi avec
          <b>ton compte Spotify Premium</b>.</li>
        <li>La première fois : accepte les conditions des développeurs (et confirme ton adresse e-mail si Spotify le demande).</li></ol>`,
    },
    {
      titre: "Créer l'appli",
      corps: `<ol>
        <li><b>Create app</b>.</li>
        <li>App name : <code>NEXUS</code> ; App description : ce que tu veux (ex. <code>Mes playlists sur mon PC</code>).</li>
        <li>Redirect URIs : <code>http://127.0.0.1:8890/callback</code> → <b>Add</b>.
          <p class="gg-note">Exactement ainsi, avec <b>:8890</b>. Pas de « localhost » : Spotify le refuse.</p></li>
        <li>Which API/SDKs : coche <b>Web API</b>, accepte les conditions → <b>Save</b>.</li></ol>`,
    },
    {
      titre: "Copier l'identifiant client",
      corps: `<ol>
        <li>Dans ton appli : <b>Settings</b> (ou <b>Basic Information</b>).</li>
        <li>Copie le <b>Client ID</b> : 32 caractères, chiffres et lettres de a à f.
          <p class="gg-note">Pas besoin du « Client secret » : NEXUS ne s'en sert pas.</p></li></ol>`,
    },
    {
      titre: "Le donner à NEXUS et se connecter",
      corps: `<ol>
        <li>Sur le PC (pas depuis le téléphone) : <b>⚙ Réglages</b> → <b>Spotify</b>.</li>
        <li>Colle l'identifiant client → <b>Enregistrer</b>.</li>
        <li><b>🔗 Se connecter à Spotify</b> : accepte l'accès à tes playlists et à la lecture, dans les 5 minutes.</li>
        <li>La page affiche « NEXUS est relié à Spotify ✔ » : ferme-la. Tes playlists apparaissent dans <b>Média</b>.</li></ol>`,
    },
  ];
  const PB_SPOTIFY = [
    ["« This redirect URI is not secure » (tableau de bord)", "Ajoute le port : http://127.0.0.1:8890/callback (étape 2)."],
    ["« INVALID_CLIENT: Invalid redirect URI »", "L'adresse de retour doit être exactement http://127.0.0.1:8890/callback (étape 2)."],
    ["« Ce compte n'est pas autorisé dans ton appli Spotify » (ou « User not registered »)", "Dans ton appli : User Management → ajoute le nom et l'adresse e-mail du compte Spotify."],
    ["« Lancer une playlist depuis NEXUS demande Spotify Premium »", "Spotify réserve ce mode à Premium : utilise plutôt les raccourcis de Média (ils marchent sans)."],
    ["« Aucun appareil Spotify trouvé »", "Ouvre l'appli Spotify sur ce PC, connectée au même compte, puis réessaie."],
    ["« Reconnecte-toi » au bout de quelques mois", "Spotify limite la durée de l'accès : Se connecter à Spotify une nouvelle fois."],
  ];

  async function ouvrirSpotify() {
    let s = null;
    try { s = await api("/api/spotify/reglages"); } catch (e) { s = null; }   // téléphone : réglé depuis le PC
    afficher({
      titre: "Relier Spotify",
      pastille: `<span class="sp-dot" aria-hidden="true">♫</span>`,
      etat: (!s ? `<p class="gg-etat">Les étapes 1 à 3 se font sur le site de Spotify, l'étape 4 sur le PC où tourne NEXUS.</p>`
        : s.connecte ? `<p class="gg-etat ok">✔ C'est fait : NEXUS est relié à Spotify${s.compte ? ` (<b>${esc(s.compte)}</b>)` : ""}.</p>`
        : s.configure ? `<p class="gg-etat">Identifiant client enregistré : il reste à te connecter à Spotify (étape 4).</p>`
        : `<p class="gg-etat">Pour voir toutes tes playlists dans Média et les lancer d'un clic. À faire une seule fois, environ
            5 minutes, gratuit. <b>Il faut Spotify Premium</b> : Spotify le demande pour ce genre d'appli et pour lancer la lecture.</p>`)
        + `<p class="gg-note">Sans Premium : dans Média, ajoute tes playlists en <b>raccourcis</b> (colle leur lien de partage).
            Un clic les ouvre dans Spotify, sans rien régler ici.</p>`,
      etapes: SPOTIFY,
      faites: !s ? 0 : s.connecte ? 4 : s.configure ? 3 : 0,
      problemes: PB_SPOTIFY,
      fin: `Une fois relié : clique sur une playlist dans Média et elle démarre dans l'appli Spotify du PC (NEXUS l'ouvre si besoin).
        L'accès reste dans le gestionnaire d'identifiants de Windows ; pour le retirer : Se déconnecter, ou spotify.com → Compte → Applis.`,
      reglage: s ? "rg-spotify" : "",
      bouton: "Ouvrir les réglages Spotify",
    });
  }

  window.nxGuideGoogle = { ouvrir: ouvrirGoogle };
  window.nxGuideSpotify = { ouvrir: ouvrirSpotify };
})();
