"use strict";
/* Menu ⚙ Réglages (barre du haut) : des catégories repliées (<details>), une seule dépliée à la fois.
   Les tailles sont des variables CSS (--nx-z-…) posées sur <html> en « !important » : un profil visuel
   ne peut pas les annuler (il n'a pas non plus le droit d'utiliser zoom ni --nx-…, voir profiles.py).
   Mémorisé sur CET appareil (localStorage « nexus-tailles ») : le téléphone et le PC ont leurs propres tailles.
   Le même calcul est fait très tôt dans <head> (index.html) pour éviter un saut à l'ouverture. */
(() => {
  const KEY = "nexus-tailles";
  const SIZES = [
    { id: "lanceur", label: "Lanceur", def: 125 },
    { id: "deck", label: "Stream deck (boutons)", def: 115 },
    { id: "melangeur", label: "Mélangeur de son", def: 115 },
    { id: "agenda", label: "Agenda (contenu des fenêtres)", def: 105 },
  ];
  const MIN = 80, MAX = 150;
  const INTRO_KEY = "nexus-intro-profils";          // lu par js/splash.js
  const introOn = () => { try { return localStorage.getItem(INTRO_KEY) !== "0"; } catch (e) { return true; } };
  // Passage au sommaire : choisi et retenu PAR PROFIL visuel (lu par js/splash.js).
  // { id du profil: "cercle" | "tele" | "fondu" | "profil" (= celui prévu par le profil) } ; ancien réglage commun en repli.
  const OUV_MAP = "nexus-ouverture-profils", OUV_OLD = "nexus-ouverture";
  const OUV_NOMS = { cercle: "Ouverture en rond", tele: "Vieille télé qui s'allume", fondu: "Simple fondu" };
  const curProfil = () => { const p = window.nexusProfile; return p && p.id === document.documentElement.dataset.profile ? p : null; };
  const ouvMap = () => { try { return JSON.parse(localStorage.getItem(OUV_MAP) || "{}") || {}; } catch (e) { return {}; } };
  const ouvChoice = id => { const m = ouvMap(); let v = Object.prototype.hasOwnProperty.call(m, id) ? m[id] : null;
    if (v === null) { try { v = localStorage.getItem(OUV_OLD); } catch (e) {} }
    return OUV_NOMS[v] ? v : ""; };
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const write = v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} };
  let cur = read();
  const value = s => Math.min(MAX, Math.max(MIN, Number(cur[s.id]) || s.def));

  function apply() {
    for (const s of SIZES) document.documentElement.style.setProperty(`--nx-z-${s.id}`, String(value(s) / 100), "important");
    dispatchEvent(new Event("resize"));            // grilles et canevas se recalculent
  }

  const wrap = document.getElementById("rg-wrap"), btn = document.getElementById("btn-reglages"), menu = document.getElementById("rg-menu");
  // Une catégorie dépliable. id : son contenu (rempli ici, ou plus tard par une fonction render… pour ce qui vient du serveur)
  const cat = (id, icone, titre, sous, corps = `<small class="muted rg-note">Chargement…</small>`) => `
      <details class="rg-cat" name="rg-cat" data-titre="${titre}" data-sous="${sous}" data-icone="${icone}"><summary><span class="rg-ic" aria-hidden="true">${icone}</span>
        <span class="rg-titre">${titre}<small>${sous}</small></span></summary><div class="rg-corps" id="${id}">${corps}</div></details>`;
  const bloc = (titre, ...cats) => `<div class="rg-bloc"><div class="rg-group">${titre}</div>${cats.join("")}</div>`;
  // Catégorie absente de cet appareil (ex. réglée depuis le PC seulement) : elle disparaît du menu
  const montrer = (box, oui) => { box.closest(".rg-cat").hidden = !oui; if (!oui) box.innerHTML = ""; };

  function render() {
    const tailles = `
      ${SIZES.map(s => `<label class="rg-row"><span>${esc(s.label)}</span>
        <input type="range" min="${MIN}" max="${MAX}" step="5" value="${value(s)}" data-size="${s.id}" aria-label="Taille : ${esc(s.label)}">
        <b data-out="${s.id}">${value(s)} %</b></label>`).join("")}
      <button class="btn" data-act="reset-sizes">↺ Tailles par défaut</button>`;
    const garde = `
      <label class="rg-row rg-chk"><input type="checkbox" data-act="intro" ${introOn() ? "checked" : ""}>
        <span>Jouer l'intro animée des profils visuels (Sakura, Pluie d'étoiles…)</span></label>
      ${(() => { const p = curProfil(), a = p && p.animations;
        if (!p || !a || !a.remplace_transition) return `<small class="muted rg-note">Passage au sommaire : réglable pour chaque profil visuel animé
          (Sakura, Pluie d'étoiles, Dés du destin…). Choisis d'abord le profil dans le menu des profils.</small>`;
        const def = OUV_NOMS[a.ouverture] || OUV_NOMS.fondu, cur = ouvChoice(p.id);
        return `<label class="rg-row rg-sel"><span>Passage au sommaire · <b>${esc(p.nom || p.id)}</b></span>
        <select class="in" data-act="ouverture" data-profil="${esc(p.id)}" aria-label="Passage de la page de garde au sommaire pour le profil ${esc(p.nom || p.id)}">
          ${[["", `Celui du profil (${def})`], ...Object.entries(OUV_NOMS)]
            .map(([v, t]) => `<option value="${v}"${cur === v ? " selected" : ""}>${esc(t)}</option>`).join("")}
        </select></label>
        <small class="muted rg-note">Retenu pour ce profil seulement : chaque profil garde son propre passage.</small>`; })()}
`;
    const effets = window.nxEffetsIA ? (() => { const f = window.nxEffetsIA.reglages(), on = c => c ? "checked" : "";
        return `
      <label class="rg-row rg-sel"><span>Le profil t'appelle (« Bonjour, … »)</span>
        <select class="in" data-ia="appellation" aria-label="Comment le profil IA t'appelle">
          ${[["", "Comme prévu par le profil"], ["monsieur", "Monsieur"], ["madame", "Madame"]].map(([v, t]) => `<option value="${v}"${(f.appellation || "") === v ? " selected" : ""}>${t}</option>`).join("")}
        </select></label>
      <label class="rg-row rg-chk"><input type="checkbox" data-ia="glitch" ${on(f.glitch)}><span>Glitchs aléatoires (ULTRON)</span></label>
      <label class="rg-row rg-sel"><span>Intensité des glitchs</span>
        <select class="in" data-ia="intensite" aria-label="Intensité des glitchs">
          ${[["faible", "Faible"], ["moyenne", "Moyenne"], ["forte", "Forte"]].map(([v, t]) => `<option value="${v}"${f.intensite === v ? " selected" : ""}>${t}</option>`).join("")}
        </select></label>
      <label class="rg-row rg-chk"><input type="checkbox" data-ia="sons" ${on(f.sons)}><span>Sons d'interface (survol, clic, glitch)</span></label>
      <label class="rg-row rg-chk"><input type="checkbox" data-ia="intrusion" ${on(f.intrusion)}><span>Intrusion (JARVIS) : un système hostile prend la main quelques secondes</span></label>
      <label class="rg-row rg-sel"><span>Intrusion environ toutes les</span>
        <select class="in" data-ia="intrusion_minutes" aria-label="Fréquence de l'intrusion">
          ${window.nxEffetsIA.INTRUSION_MINUTES.map(m => `<option value="${m}"${+f.intrusion_minutes === m ? " selected" : ""}>${m < 60 ? m + " min" : m / 60 + " h"}</option>`).join("")}
        </select></label>
      <div class="rg-row rg-essais"><span>Essayer maintenant</span>
        <button class="btn" data-ia-essai="glitch">Glitch</button><button class="btn" data-ia-essai="intrusion">Intrusion</button><button class="btn" data-ia-essai="demarrage">Démarrage</button></div>
      <small class="muted rg-note">Ou au clavier : Ctrl+Alt+G (glitch), Ctrl+Alt+I (intrusion), Ctrl+Alt+B (démarrage), avec le profil
        JARVIS ou ULTRON. « Réduire les animations » de Windows coupe glitchs et mouvements.</small>`; })() : "";
    const economie = `
      ${window.nxRepos ? `<label class="rg-row rg-chk"><input type="checkbox" data-act="repos" ${window.nxRepos.actif() ? "checked" : ""}>
        <span>Mettre les animations en pause quand NEXUS n'est pas au premier plan (après 20 s)</span></label>
      <small class="muted rg-note">Les valeurs continuent de se mettre à jour. Moins de travail pour le processeur et la
        carte graphique, surtout sur un écran 144/165 Hz.</small>` : ""}
      ${window.nxFps60 ? `<label class="rg-row rg-chk"><input type="checkbox" data-act="fps60" ${window.nxFps60.actif() ? "checked" : ""}>
        <span>Limiter les animations à 60 images/s</span></label>
      <small class="muted rg-note">Sur un écran 144/165 Hz : même mouvement, presque trois fois moins de travail.</small>` : ""}`;
    const philibert = window.nxPhilibert ? `
      <label class="rg-row rg-chk"><input type="checkbox" data-act="philibert-visible" ${window.nxPhilibert.visible() ? "checked" : ""}>
        <span>Le voir se promener sous la barre du haut</span></label>
      <button class="btn" data-act="philibert">🦎 Ouvrir son île</button>
      ${window.nxNouvelAn && window.nxNouvelAn.saison() ? `<div class="rg-row rg-essais"><span>Sa fête du Nouvel An</span>
        <button class="btn" data-act="nouvel-an">Voir la fête</button><button class="btn" data-act="nouvel-an-rebours">Avec le compte à rebours</button></div>` : ""}` : "";
    const debit = `
      <label class="rg-row rg-sel"><span>Unité des débits</span>
        <select class="in" data-act="debit" aria-label="Unité des débits réseau">
          <option value="octets">Mo/s (mégaoctets)</option><option value="bits"${window.nxDebit.bits() ? " selected" : ""}>Mb/s (mégabits)</option></select></label>
      <small class="muted rg-note">Utilisée partout : débits du PC et de la box, test de débit, onglet PC. 1 Mo/s = 8 Mb/s. Les
        téléchargements s'affichent souvent en Mo/s, les abonnements Internet en Mb/s.</small>`;
    const rappels = `
      <label class="rg-row rg-chk"><input type="checkbox" data-act="sound" ${window.reminderSound && window.reminderSound.on ? "checked" : ""}>
        <span>Jouer un son à chaque rappel</span></label>
      <button class="btn" data-act="test-sound">♪ Tester le son</button>
      <small class="muted rg-note">Délais par défaut et heure de référence des rappels : config.json, section « agenda » (voir docs\\UTILISATION.md).</small>`;
    menu.innerHTML = `
      <div class="pf-head">Réglages <small>· clique sur une catégorie pour l'ouvrir</small></div>
      ${bloc("Affichage <small>(sur cet appareil)</small>",
        cat("rg-tailles", "🔍", "Taille de l'interface", "Lanceur, Deck, mélangeur, agenda", tailles),
        cat("rg-garde", "🚪", "Page de garde", "Intro animée, passage au sommaire", garde),
        cat("rg-debit", "📶", "Débit réseau", "Mo/s ou Mb/s", debit),
        effets && cat("rg-effets-ia", "🤖", "Effets JARVIS et ULTRON", "Glitchs, sons, intrusion", effets),
        economie.trim() && cat("rg-economie", "🌙", "Économie", "Pause des animations, 60 images/s", economie),
        philibert && cat("rg-philibert", "🦎", "Philibert, l'iguane", "Sa promenade, son île", philibert))}
      ${bloc("Suivi et rappels",
        cat("rg-alertes", "🚨", "Alertes", "Températures, mémoire, disque plein"),
        cat("rg-conso", "⚡", "Statistiques", "Consommation du PC, coût en euros"),
        cat("rg-rappels", "🔔", "Rappels de l'agenda", "Son des rappels", rappels))}
      ${bloc("Comptes reliés",
        cat("rg-google", "📅", "Google Agenda", "Connexion, agenda relié, envoi"),
        cat("rg-spotify", "🎵", "Spotify", "Connexion, playlists"))}
      ${bloc("NEXUS",
        cat("rg-sauvegardes", "💾", "Sauvegardes", "Copie de chaque jour, restauration"),
        cat("rg-demarrage", "🚀", "Démarrage de Windows", "Lancement automatique, températures"),
        cat("rg-maj", "⬆", "Version et mises à jour", "Vérification, dépôt GitHub"))}`;
  }
  // Catégorie dépliée : amenée à l'écran si elle dépasse en bas (son titre reste visible)
  menu.addEventListener("toggle", e => {
    if (!e.target.open || !e.target.classList.contains("rg-cat")) return;
    const m = menu.getBoundingClientRect(), d = e.target.getBoundingClientRect(), haut = d.top - m.top - 8;
    if (haut < 0) menu.scrollTop += haut;
    else if (d.bottom > m.bottom) menu.scrollTop += Math.min(haut, d.bottom - m.bottom + 12);
  }, true);
  // ---- Statistiques : consommation estimée (réglages communs à tous les appareils ; coût en euros désactivé par défaut) ----
  async function renderConso() {
    const box = document.getElementById("rg-conso");
    if (!box) return;
    let c;
    try { c = await api("/api/statistiques/conso/reglages"); } catch (e) { box.innerHTML = `<small class="muted rg-note">Indisponible : ${esc(e.message)}</small>`; return; }
    box.innerHTML = `
      <label class="rg-row rg-chk"><input type="checkbox" data-conso="cout" ${c.cout ? "checked" : ""}>
        <span>Afficher ce que le PC a coûté en euros</span></label>
      ${c.cout ? `<label class="rg-row rg-sel"><span>Prix du kWh (€)</span>
        <input class="in rg-nb" type="number" min="0.01" max="5" step="any" data-conso="prix_kwh" value="${c.prix_kwh}"></label>
      <small class="muted rg-note">Il est écrit sur ta facture d'électricité. Le changer recalcule aussi les jours passés.</small>` : ""}
      <label class="rg-row rg-sel"><span>Reste du PC (watts)</span>
        <input class="in rg-nb" type="number" min="0" max="500" step="5" data-conso="reste_w" value="${c.reste_w}"></label>
      <small class="muted rg-note">Carte mère, ventilateurs, disques, pertes de l'alimentation : Windows ne les mesure pas, NEXUS ajoute donc
        cette valeur fixe au processeur et à la carte graphique. 50 W convient à la plupart des PC.</small>`;
  }
  menu.addEventListener("change", async e => {
    const k = e.target.dataset && e.target.dataset.conso;
    if (!k) return;
    try {
      await api("/api/statistiques/conso/reglages", { [k]: k === "cout" ? e.target.checked : e.target.value });
      toast(k !== "cout" ? "Réglage enregistré." : e.target.checked ? "Coût en euros affiché dans Statistiques." : "Coût en euros masqué.");
      dispatchEvent(new Event("nexus-conso"));               // l'onglet Statistiques se met à jour
    } catch (x) { toast("Statistiques : " + x.message, true); }
    await renderConso();
    const champ = menu.querySelector(`[data-conso="${k}"]`);   // (contenu refait : le clavier reste sur le même réglage)
    if (champ) champ.focus({ preventScroll: true });
  });
  // ---- Alertes (PC seulement) : les mêmes seuils pour le bandeau de la page, Windows et Discord ----
  async function renderAlertes() {
    const box = document.getElementById("rg-alertes");
    if (!box) return;
    let a;
    try { a = await api("/api/alertes"); } catch (e) { montrer(box, false); return; }   // téléphone : réglé depuis le PC
    montrer(box, true);
    box.innerHTML = `
      ${a.seuils.map(s => `<div class="rg-row rg-seuil">
        <label class="rg-row rg-chk"><input type="checkbox" data-alerte-on="${s.id}" data-defaut="${s.defaut}" ${s.valeur == null ? "" : "checked"}><span>${esc(s.nom)}</span></label>
        <span class="rg-val"><input class="in rg-nb" type="number" min="${s.min}" max="${s.max}" step="1" data-alerte="${s.id}" value="${s.valeur == null ? s.defaut : s.valeur}"
          ${s.valeur == null ? "disabled" : ""} aria-label="${esc(s.nom)} : prévenir à partir de (${s.unite})"> ${s.unite}</span></div>`).join("")}
      <label class="rg-row rg-sel"><span>Me le rappeler toutes les</span>
        <span class="rg-val"><input class="in rg-nb" type="number" min="5" max="1440" step="5" data-alerte="cooldown_minutes" value="${a.cooldown_minutes}"> min</span></label>
      <button class="btn" data-alerte-act="defaut">↺ Valeurs par défaut</button>
      <small class="muted rg-note">Valable pour le bandeau en haut de la page, les notifications Windows et Discord. Décoche une alerte pour ne
        plus la recevoir.</small>`;
  }
  async function reglerAlertes(valeurs, message) {
    try { await api("/api/alertes", valeurs); toast(message); }
    catch (x) { toast("Alertes : " + x.message, true); }
    await renderAlertes();
  }
  menu.addEventListener("change", async e => {
    const on = e.target.dataset.alerteOn, k = e.target.dataset.alerte;
    if (on) await reglerAlertes({ [on]: e.target.checked ? Number(e.target.dataset.defaut) : null }, e.target.checked ? "Alerte activée." : "Alerte désactivée.");
    else if (k) await reglerAlertes({ [k]: e.target.value === "" ? "" : Number(e.target.value) }, "Réglage enregistré.");
    else return;
    const c = menu.querySelector(on ? `[data-alerte-on="${on}"]` : `[data-alerte="${k}"]`);   // (contenu refait : le clavier reste au même endroit)
    if (c) c.focus({ preventScroll: true });
  });
  menu.addEventListener("click", e => {
    if (!e.target.closest('[data-alerte-act="defaut"]')) return;
    const v = { cooldown_minutes: 30 };
    menu.querySelectorAll("[data-alerte-on]").forEach(c => { v[c.dataset.alerteOn] = Number(c.dataset.defaut); });
    reglerAlertes(v, "Alertes remises par défaut.");
  });
  // ---- Sauvegardes (PC seulement) : une par jour, les 7 dernières gardées ; restaurer garde d'abord l'état actuel ----
  let copies = [];
  const quandCopie = s => new Date(s.cree * 1000).toLocaleString("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  async function renderSauvegardes(r) {
    const box = document.getElementById("rg-sauvegardes");
    if (!box) return;
    if (!r) { try { r = await api("/api/sauvegardes"); } catch (e) { montrer(box, false); return; } }   // téléphone : depuis le PC
    montrer(box, true);
    copies = r.sauvegardes;
    box.innerHTML = `
      <small class="rg-note">NEXUS copie tes données une fois par jour et garde les ${r.garder} dernières copies.</small>
      ${r.erreur ? `<small class="rg-note rg-err">⚠ Copie du jour impossible : ${esc(r.erreur)}</small>` : ""}
      <div class="rg-copies">${copies.map(s => `<div class="rg-copie"><span>${esc(quandCopie(s))}<small>${esc(s.genre_nom)}${s.photos ? ` · ${s.photos} photo${s.photos > 1 ? "s" : ""}` : ""}</small></span>
        ${s.abimee ? `<small class="t-warn">base abîmée</small>` : `<button class="btn" data-copie="${esc(s.nom)}" aria-label="Restaurer la copie du ${esc(quandCopie(s))}">Restaurer</button>`}</div>`).join("")
        || `<div class="empty">Aucune copie pour l'instant : la première se fait une minute après le démarrage.</div>`}</div>
      <button class="btn" data-copie-act="creer">💾 Copier maintenant</button>
      <small class="muted rg-note">Copié : journal, souvenirs et photos, agenda, statistiques, Philibert, lanceur et Deck. Ce que tu effaces dans NEXUS reste
        dans les copies jusqu'à leur remplacement. Dossier : <code>${esc(r.dossier)}</code></small>`;
  }
  menu.addEventListener("click", async e => {
    const b = e.target.closest("[data-copie], [data-copie-act]");
    if (!b) return;
    const s = copies.find(x => x.nom === b.dataset.copie);
    if (s && !confirm(`Restaurer la copie du ${quandCopie(s)} ?\n\nTon journal, tes souvenirs, ton agenda, tes statistiques, Philibert, le lanceur et le Deck reviennent à cette date.\n\nTes données actuelles sont copiées avant : tu pourras revenir en arrière.`)) return;
    b.disabled = true;
    try {
      if (s) {
        await api("/api/sauvegardes/restaurer", { nom: s.nom });
        toast("Données restaurées ✔ La page se recharge…");
        setTimeout(() => location.reload(), 1500);
        return;
      }
      await renderSauvegardes(await api("/api/sauvegardes/creer", {}));
      toast("Copie faite ✔");
    } catch (x) { toast("Sauvegardes : " + x.message, true); b.disabled = false; renderSauvegardes(); }
  });
  // ---- Mises à jour : réglages (config.json, hors Git) ; le jeton n'est jamais réaffiché ----
  async function renderMaj() {
    const box = document.getElementById("rg-maj");
    if (!box) return;
    let m;
    try { m = await api("/api/maj"); } catch (e) { box.innerHTML = `<small class="muted rg-note">Indisponible : ${esc(e.message)}</small>`; return; }
    const r = m.reglages;
    box.innerHTML = `
      <button class="btn" data-maj-act="ouvrir">ℹ Version ${esc(m.version)}${m.disponible ? ` · ${esc(m.disponible.version)} disponible` : ""}</button>
      <label class="rg-row rg-chk"><input type="checkbox" data-maj="actif" ${r.actif ? "checked" : ""}>
        <span>Vérifier les mises à jour automatiquement</span></label>
      <label class="rg-row rg-sel"><span>Toutes les</span>
        <select class="in" data-maj="intervalle_heures" aria-label="Intervalle de vérification">
          ${[1, 3, 6, 12, 24, 48, 168].map(h => `<option value="${h}"${Number(r.intervalle_heures) === h ? " selected" : ""}>${h < 24 ? h + " h" : h === 168 ? "semaine" : h / 24 + " j"}</option>`).join("")}
        </select></label>
      <label class="rg-row rg-chk"><input type="checkbox" data-maj="discord" ${r.discord ? "checked" : ""}>
        <span>Me prévenir sur Discord quand une version sort (le bot n'installe jamais rien)</span></label>
      <label class="rg-row rg-sel"><span>Dépôt GitHub</span>
        <input class="in" data-maj-champ="depot" value="${esc(r.depot)}" placeholder="propriétaire/nom" spellcheck="false" aria-label="Dépôt GitHub à surveiller"></label>
      <label class="rg-row rg-sel"><span>Jeton (dépôt privé)</span>
        <input class="in" type="password" data-maj-champ="jeton" autocomplete="off" placeholder="${m.jeton.enregistre ? "•••••• enregistré" : "github_pat_…"}" aria-label="Jeton GitHub en lecture seule"></label>
      <div class="form-row"><button class="btn" data-maj-act="enregistrer">Enregistrer</button>
        ${m.jeton.enregistre ? `<button class="btn danger" data-maj-act="effacer">Effacer le jeton</button>` : ""}</div>
      <small class="muted rg-note">Jeton en lecture seule, limité à ce dépôt (voir docs\\JETON_GITHUB.md) ; rangé dans le gestionnaire
        d'identifiants de Windows, envoyé uniquement à api.github.com.</small>`;
  }
  // ---- Google Agenda (PC seulement) : identifiant client, connexion, agenda relié. Aucun secret n'est réaffiché ----
  let gTimer = null, gClient = false, gAttente = false;
  async function renderGoogle() {
    clearTimeout(gTimer);
    const box = document.getElementById("rg-google");
    if (!box || menu.hidden) return;
    let g;
    try { g = await api("/api/agenda/google"); } catch (e) { montrer(box, false); return; }   // téléphone : réglé depuis le PC
    montrer(box, true);
    const cx = g.connexion, msg = cx && cx.message ? `<small class="rg-note ${cx.etat === "erreur" ? "rg-err" : "muted"}">${esc(cx.message)}</small>` : "";
    if (!g.configure || gClient) {
      box.innerHTML = `
        <small class="muted rg-note">Relie l'Agenda de NEXUS à Google Agenda, dans les deux sens. À faire une fois (10 minutes environ) :
          crée ton identifiant client sur Google Cloud, puis colle-le ici.</small>
        <div class="form-row"><button class="btn" data-g-act="guide">Mode d'emploi pas à pas</button></div>
        <label class="rg-row rg-sel"><span>Identifiant client</span>
          <input class="in" data-g-champ="client_id" value="${esc(g.client_id)}" placeholder="….apps.googleusercontent.com" spellcheck="false" autocomplete="off" aria-label="Identifiant client OAuth de Google"></label>
        <label class="rg-row rg-sel"><span>Code secret du client</span>
          <input class="in" type="password" data-g-champ="client_secret" autocomplete="off" placeholder="${g.secret_range ? "•••••• enregistré" : "GOCSPX-…"}" aria-label="Code secret du client OAuth"></label>
        <div class="form-row"><button class="btn" data-g-act="client">Enregistrer</button>
          ${gClient ? `<button class="btn" data-g-act="client-annuler">Annuler</button>` : ""}</div>
        <small class="muted rg-note">Le code secret est rangé dans le gestionnaire d'identifiants de Windows et n'est envoyé qu'à Google.</small>`;
      return;
    }
    if (!g.connecte) {
      box.innerHTML = `
        <button class="btn" data-g-act="connexion" ${cx && cx.etat === "attente" ? "disabled" : ""}>🔗 Se connecter à Google</button>
        ${msg}
        ${cx && cx.etat === "attente" && cx.url ? `<small class="rg-note"><a href="${esc(cx.url)}" target="_blank" rel="noopener">Ouvrir la page de Google</a></small>` : ""}
        <small class="muted rg-note">Google ouvre une page dans ton navigateur : choisis ton compte et accepte l'accès à ton agenda. Si Google
          affiche « Google n'a pas validé cette application », clique sur « Continuer » : c'est ton propre projet.</small>
        <div class="form-row"><button class="btn" data-g-act="guide">Mode d'emploi</button>
          <button class="btn" data-g-act="client-changer">Changer d'identifiant client</button>
          <button class="btn danger" data-g-act="client-effacer">Effacer</button></div>`;
      if (cx && cx.etat === "attente") { gAttente = true; gTimer = setTimeout(renderGoogle, 2000); }
      return;
    }
    if (gAttente && window.agendaRefresh) {   // vient d'être relié : relecture (et envoi) en arrière-plan, l'Agenda suit
      gAttente = false;
      for (const ms of [1500, 6000, 15000]) setTimeout(() => window.agendaRefresh(), ms);
    }
    const quand = g.derniere_synchro ? fmtAgo(g.derniere_synchro) : "jamais";
    box.innerHTML = `
      <small class="rg-note">✔ Relié${g.agenda_nom ? ` à <b>${esc(g.agenda_nom)}</b>` : ""} · ${g.nb_evenements} évènement(s) en copie · relu ${esc(quand)}
        ${g.lecture_seule ? "<br>⚠ Cet agenda est en lecture seule : choisis-en un autre pour y écrire." : ""}</small>
      ${g.erreur ? `<small class="rg-note rg-err">⚠ ${esc(g.erreur)}</small>` : ""}
      <label class="rg-row rg-sel"><span>Agenda relié</span>
        <select class="in" data-g="agenda" aria-label="Agenda Google relié"><option value="${esc(g.agenda)}">${esc(g.agenda_nom || g.agenda)}</option></select></label>
      <label class="rg-row rg-sel"><span>Nouveaux évènements</span>
        <select class="in" data-g="cible" aria-label="Agenda proposé pour les nouveaux évènements">
          <option value="google"${g.cible === "google" ? " selected" : ""}>dans Google Agenda</option>
          <option value="nexus"${g.cible === "nexus" ? " selected" : ""}>dans NEXUS seulement</option></select></label>
      <label class="rg-row rg-sel"><span>Relire Google Agenda toutes les</span>
        <select class="in" data-g="intervalle_minutes" aria-label="Intervalle de relecture">
          ${[5, 10, 15, 30, 60].map(m => `<option value="${m}"${Number(g.intervalle_minutes) === m ? " selected" : ""}>${m} min</option>`).join("")}</select></label>
      <label class="rg-row rg-chk"><input type="checkbox" data-g="envoi_auto" ${g.envoi_auto ? "checked" : ""}>
        <span>Envoyer automatiquement mes évènements NEXUS dans Google Agenda</span></label>
      <small class="muted rg-note">${g.envoi && g.envoi.message ? esc(g.envoi.message) + ". " : ""}${g.a_envoyer ? `${g.a_envoyer} évènement(s) NEXUS
        ${g.envoi_auto && !g.lecture_seule ? "partiront à la prochaine relecture" : "restent dans NEXUS"}. ` : "Aucun évènement NEXUS en attente. "}${g.seulement_nexus ? `${g.seulement_nexus} gardé(s) « sur ce PC seulement ». ` : ""}
        Une fois dans Google, l'évènement est retiré de NEXUS (pas de doublon). Le choix « NEXUS (sur ce PC seulement) » du
        formulaire garde un évènement ici.</small>
      <label class="rg-row rg-chk"><input type="checkbox" data-g="rappels" ${g.rappels ? "checked" : ""}>
        <span>Rappels de NEXUS aussi pour les évènements Google (panel, Discord)</span></label>
      <div class="form-row"><button class="btn" data-g-act="relire">⟳ Relire maintenant</button>
        <button class="btn danger" data-g-act="deconnexion">Se déconnecter</button></div>
      <small class="muted rg-note">Les évènements Google restent dans Google Agenda : NEXUS en garde une copie pour les afficher et les
        rappels. Les créer, modifier ou supprimer dans l'Agenda les change aussi dans Google.</small>`;
    try {
      const r = await api("/api/agenda/google/agendas"), sel = box.querySelector('[data-g="agenda"]');
      if (sel && r.agendas.length) sel.innerHTML = r.agendas.map(a => `<option value="${esc(a.id)}"${a.id === g.agenda || (g.agenda === "primary" && a.principal) ? " selected" : ""}>${esc(a.nom)}${a.principal ? " (principal)" : ""}</option>`).join("");
    } catch (e) { /* hors connexion : on garde l'agenda actuel */ }
  }
  menu.addEventListener("change", async e => {
    const k = e.target.dataset && e.target.dataset.g;
    if (!k) return;
    const v = e.target.type === "checkbox" ? e.target.checked : k === "intervalle_minutes" ? Number(e.target.value) : e.target.value;
    try {
      await api("/api/agenda/google/reglages", { [k]: v });
      toast(k === "agenda" ? "Agenda relié changé : relecture en cours…" : k === "envoi_auto" && v ? "Envoi des évènements NEXUS en cours…" : "Réglage enregistré.");
      if (k === "agenda" || (k === "envoi_auto" && v)) { await api("/api/agenda/synchroniser", {}).catch(() => {}); renderGoogle(); }
      if (window.agendaRefresh) window.agendaRefresh();
    } catch (x) { toast("Google Agenda : " + x.message, true); }
  });
  menu.addEventListener("click", e => {
    const b = e.target.closest("[data-ia-essai]");
    if (!b || !window.nxEffetsIA) return;
    const quoi = b.dataset.iaEssai, raison = window.nxEffetsIA.tester(quoi);
    if (raison) { toast(raison, true); return; }
    menu.hidden = true; btn.setAttribute("aria-expanded", "false");   // (menu fermé : l'effet se voit en entier)
  });
  menu.addEventListener("click", async e => {
    const b = e.target.closest("[data-g-act]");
    if (!b) return;
    const act = b.dataset.gAct;
    if (act === "guide") { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); if (window.nxGuideGoogle) window.nxGuideGoogle.ouvrir(); return; }
    if (act === "client-changer") { gClient = true; renderGoogle(); return; }
    if (act === "client-annuler") { gClient = false; renderGoogle(); return; }
    b.disabled = true;
    try {
      if (act === "client") {
        const val = c => menu.querySelector(`[data-g-champ="${c}"]`).value.trim();
        await api("/api/agenda/google/client", { client_id: val("client_id"), client_secret: val("client_secret") });
        gClient = false; toast("Identifiant client enregistré. Connecte-toi maintenant à Google.");
      } else if (act === "client-effacer") {
        if (!confirm("Effacer l'identifiant client de Google Agenda ?")) { b.disabled = false; return; }
        await api("/api/agenda/google/client", { client_id: "", client_secret: "" }); toast("Identifiant client effacé.");
      } else if (act === "connexion") {
        // la page de Google : onglet ouvert tout de suite (sinon bloqué), ou navigateur de Windows depuis la fenêtre native
        const w = window.pywebview ? null : window.open("about:blank", "_blank");
        const r = await api("/api/agenda/google/connexion", { ouvrir: w ? "page" : "serveur" });
        if (w) { try { w.opener = null; } catch (x) {} w.location.href = r.url; }
        else if (!r.ouvert) window.open(r.url, "_blank", "noopener");
      } else if (act === "relire") {
        const r = await api("/api/agenda/synchroniser", {});
        toast(r.google && r.google.erreur ? "Google Agenda : " + r.google.erreur : "Google Agenda relu ✔", !!(r.google && r.google.erreur));
        if (window.agendaRefresh) window.agendaRefresh();
      } else if (act === "deconnexion") {
        if (!confirm("Se déconnecter de Google Agenda ? Les évènements Google ne s'afficheront plus dans NEXUS (ils restent dans Google Agenda).")) { b.disabled = false; return; }
        await api("/api/agenda/google/deconnexion", {}); toast("Google Agenda déconnecté.");
        if (window.agendaRefresh) window.agendaRefresh();
      }
    } catch (x) { toast("Google Agenda : " + x.message, true); }
    renderGoogle();
  });
  // ---- Spotify (PC seulement) : identifiant client de l'appli Spotify du compte Premium, connexion. Aucun jeton réaffiché ----
  let sTimer = null, sClient = false, sAttente = false;
  async function renderSpotify() {
    clearTimeout(sTimer);
    const box = document.getElementById("rg-spotify");
    if (!box || menu.hidden) return;
    let s;
    try { s = await api("/api/spotify/reglages"); } catch (e) { montrer(box, false); return; }   // téléphone : réglé depuis le PC
    montrer(box, true);
    const cx = s.connexion, msg = cx && cx.message ? `<small class="rg-note ${cx.etat === "erreur" ? "rg-err" : "muted"}">${esc(cx.message)}</small>` : "";
    if (!s.configure || sClient) {
      box.innerHTML = `
        <small class="muted rg-note">Compte Spotify Premium : toutes tes playlists dans Média, lancées d'un clic. À faire une fois
          (5 minutes environ) : crée ton appli sur developer.spotify.com, puis colle son identifiant client ici. Sans Premium,
          ajoute tes playlists en raccourcis directement dans Média.</small>
        <div class="form-row"><button class="btn" data-s-act="guide">Mode d'emploi pas à pas</button></div>
        <label class="rg-row rg-sel"><span>Identifiant client</span>
          <input class="in" data-s-champ="client_id" value="${esc(s.client_id)}" placeholder="32 caractères (Client ID)" spellcheck="false" autocomplete="off" aria-label="Identifiant client de l'appli Spotify"></label>
        <div class="form-row"><button class="btn" data-s-act="client">Enregistrer</button>
          ${sClient ? `<button class="btn" data-s-act="client-annuler">Annuler</button>` : ""}</div>`;
      return;
    }
    if (!s.connecte) {
      box.innerHTML = `
        <button class="btn" data-s-act="connexion" ${cx && cx.etat === "attente" ? "disabled" : ""}>🔗 Se connecter à Spotify</button>
        ${msg}
        ${cx && cx.etat === "attente" && cx.url ? `<small class="rg-note"><a href="${esc(cx.url)}" target="_blank" rel="noopener">Ouvrir la page de Spotify</a></small>` : ""}
        ${s.erreur ? `<small class="rg-note rg-err">⚠ ${esc(s.erreur)}</small>` : ""}
        <small class="muted rg-note">Spotify ouvre une page dans ton navigateur : accepte l'accès à tes playlists et à la lecture.</small>
        <div class="form-row"><button class="btn" data-s-act="guide">Mode d'emploi</button>
          <button class="btn" data-s-act="client-changer">Changer d'identifiant client</button>
          <button class="btn danger" data-s-act="client-effacer">Effacer</button></div>`;
      if (cx && cx.etat === "attente") { sAttente = true; sTimer = setTimeout(renderSpotify, 2000); }
      return;
    }
    if (sAttente) { sAttente = false; if (window.nxPlaylists) window.nxPlaylists.rafraichir(true); }   // vient d'être relié
    box.innerHTML = `
      <small class="rg-note">✔ Relié${s.compte ? ` au compte <b>${esc(s.compte)}</b>` : ""} : tes playlists sont dans Média.</small>
      ${s.erreur ? `<small class="rg-note rg-err">⚠ ${esc(s.erreur)}</small>` : ""}
      <div class="form-row"><button class="btn" data-s-act="guide">Mode d'emploi</button>
        <button class="btn danger" data-s-act="deconnexion">Se déconnecter</button></div>
      <small class="muted rg-note">L'accès est rangé dans le gestionnaire d'identifiants de Windows et n'est envoyé qu'à Spotify.</small>`;
  }
  menu.addEventListener("click", async e => {
    const b = e.target.closest("[data-s-act]");
    if (!b) return;
    const act = b.dataset.sAct;
    if (act === "guide") { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); if (window.nxGuideSpotify) window.nxGuideSpotify.ouvrir(); return; }
    if (act === "client-changer") { sClient = true; renderSpotify(); return; }
    if (act === "client-annuler") { sClient = false; renderSpotify(); return; }
    b.disabled = true;
    try {
      if (act === "client") {
        await api("/api/spotify/reglages/client", { client_id: menu.querySelector('[data-s-champ="client_id"]').value.trim() });
        sClient = false; toast("Identifiant client enregistré. Connecte-toi maintenant à Spotify.");
      } else if (act === "client-effacer") {
        if (!confirm("Effacer l'identifiant client Spotify ?")) { b.disabled = false; return; }
        await api("/api/spotify/reglages/client", { client_id: "" }); toast("Identifiant client effacé.");
      } else if (act === "connexion") {
        // la page de Spotify : onglet ouvert tout de suite (sinon bloqué), ou navigateur de Windows depuis la fenêtre native
        const w = window.pywebview ? null : window.open("about:blank", "_blank");
        const r = await api("/api/spotify/reglages/connexion", { ouvrir: w ? "page" : "serveur" });
        if (w) { try { w.opener = null; } catch (x) {} w.location.href = r.url; }
        else if (!r.ouvert) window.open(r.url, "_blank", "noopener");
      } else if (act === "deconnexion") {
        if (!confirm("Se déconnecter de Spotify ? Tes playlists ne s'afficheront plus dans Média (les raccourcis restent).")) { b.disabled = false; return; }
        await api("/api/spotify/reglages/deconnexion", {}); toast("Spotify déconnecté.");
      }
    } catch (x) { toast("Spotify : " + x.message, true); }
    if (window.nxPlaylists && (act === "deconnexion" || act === "client-effacer")) window.nxPlaylists.rafraichir();
    renderSpotify();
  });
  // ---- Démarrage de Windows (PC seulement : le serveur refuse ces réglages depuis le téléphone) ----
  async function renderDemarrage() {
    const box = document.getElementById("rg-demarrage");
    if (!box) return;
    let d;
    try { d = await api("/api/demarrage"); } catch (e) { montrer(box, false); return; }   // téléphone, autre système
    if (!d.windows) { montrer(box, false); return; }
    box.innerHTML = `
      <label class="rg-row rg-chk"><input type="checkbox" data-dem="autostart" ${d.autostart ? "checked" : ""}>
        <span>Lancer NEXUS au démarrage de Windows</span></label>
      ${d.autostart ? `<label class="rg-row rg-chk"><input type="checkbox" data-dem="autostart_fenetre" ${d.autostart_fenetre ? "checked" : ""}>
        <span>Ouvrir aussi la fenêtre de NEXUS</span></label>
      <small class="muted rg-note">Sinon, NEXUS reste une icône près de l'horloge : clique dessus pour l'ouvrir.</small>` : ""}
      ${d.autostart_ailleurs ? `<small class="muted rg-note">Une autre copie de NEXUS se lance déjà au démarrage : cocher la case la remplace
        par celle-ci.</small>` : ""}
      ${d.lhm_present || d.lhm_sans_fenetre ? `<label class="rg-row rg-chk"><input type="checkbox" data-dem="lhm_sans_fenetre" ${d.lhm_sans_fenetre ? "checked" : ""}>
        <span>Démarrer LibreHardwareMonitor sans la fenêtre d'autorisation de Windows</span></label>
      <small class="muted rg-note">Températures du processeur : Windows demande une seule fois ton accord pour l'activer (ou le
        désactiver). LibreHardwareMonitor est alors copié dans Program Files, que seul un administrateur peut modifier, et une
        tâche planifiée le lance pour ton compte, sans plus rien demander.${d.lhm_en_marche ? " · En marche" : ""}</small>` : ""}`;
  }
  menu.addEventListener("change", async e => {
    const k = e.target.dataset && e.target.dataset.dem;
    if (!k) return;
    const c = e.target, voulu = c.checked;
    c.disabled = true;
    if (k === "lhm_sans_fenetre") toast("Accepte la fenêtre d'autorisation de Windows (une seule fois)…");
    try {
      await api("/api/demarrage", { [k]: voulu });
      toast(k === "autostart_fenetre" ? (voulu ? "La fenêtre de NEXUS s'ouvrira au démarrage de Windows." : "NEXUS démarrera en icône, sans ouvrir de fenêtre.")
        : k === "autostart" ? (voulu ? "NEXUS se lancera au démarrage de Windows." : "NEXUS ne se lancera plus au démarrage.")
        : (voulu ? "LibreHardwareMonitor démarrera sans fenêtre d'autorisation." : "LibreHardwareMonitor redemandera l'autorisation à chaque démarrage."));
    } catch (x) { toast("Démarrage de Windows : " + x.message, true); }
    renderDemarrage();
  });
  menu.addEventListener("change", async e => {
    const k = e.target.dataset && e.target.dataset.maj;
    if (!k) return;
    try { await api("/api/maj/reglages", { [k]: e.target.type === "checkbox" ? e.target.checked : Number(e.target.value) }); toast("Réglage enregistré."); }
    catch (x) { toast("Mises à jour : " + x.message, true); }
  });
  menu.addEventListener("click", async e => {
    const b = e.target.closest("[data-maj-act]");
    if (!b) return;
    const act = b.dataset.majAct;
    if (act === "ouvrir") { menu.hidden = true; if (window.nxVersion) window.nxVersion.ouvrir(); return; }
    try {
      if (act === "enregistrer") {
        const depot = menu.querySelector('[data-maj-champ="depot"]').value.trim(), jeton = menu.querySelector('[data-maj-champ="jeton"]').value.trim();
        await api("/api/maj/reglages", { depot });
        if (jeton) { const r = await api("/api/maj/jeton", { jeton }); toast(r.verification.resultat === "ok" ? "Jeton enregistré et vérifié ✔" : "Jeton enregistré, mais : " + r.verification.erreur, r.verification.resultat !== "ok"); }
        else toast("Dépôt enregistré.");
      } else if (act === "effacer") { await api("/api/maj/jeton", { jeton: "" }); toast("Jeton effacé."); }
      renderMaj();
    } catch (x) { toast("Mises à jour : " + x.message, true); }
  });
  menu.addEventListener("input", e => {
    const r = e.target.closest("[data-size]");
    if (!r) return;
    cur[r.dataset.size] = Number(r.value);
    write(cur);
    menu.querySelector(`[data-out="${r.dataset.size}"]`).textContent = r.value + " %";
    apply();
  });
  menu.addEventListener("change", e => {
    if (e.target.dataset.act === "sound" && window.reminderSound) window.reminderSound.on = e.target.checked;
    if (e.target.dataset.act === "debit") { window.nxDebit.regler(e.target.value === "bits"); toast(`Débits affichés en ${e.target.value === "bits" ? "Mb/s" : "Mo/s"}.`); }
    if (e.target.dataset.act === "repos" && window.nxRepos) window.nxRepos.regler(e.target.checked);
    if (e.target.dataset.act === "fps60" && window.nxFps60) window.nxFps60.regler(e.target.checked);
    if (e.target.dataset.act === "philibert-visible" && window.nxPhilibert) window.nxPhilibert.afficher(e.target.checked);
    if (e.target.dataset.ia && window.nxEffetsIA) {   // effets des profils IA (js/effets-ia.js)
      const k = e.target.dataset.ia;
      window.nxEffetsIA.regler({ [k]: e.target.type === "checkbox" ? e.target.checked : k === "intrusion_minutes" ? +e.target.value : e.target.value });
    }
    if (e.target.dataset.act === "intro") { try { localStorage.setItem(INTRO_KEY, e.target.checked ? "1" : "0"); } catch (x) {} }
    if (e.target.dataset.act === "ouverture") {
      const m = ouvMap();
      m[e.target.dataset.profil] = e.target.value || "profil";     // « profil » : celui prévu par le profil (même si l'ancien réglage commun existe)
      try { localStorage.setItem(OUV_MAP, JSON.stringify(m)); } catch (x) {}
      toast(`Passage au sommaire retenu pour ce profil : ${e.target.selectedOptions[0].textContent}.`);
    }
  });
  menu.addEventListener("click", e => {
    const a = e.target.closest("button[data-act]");
    if (!a) return;
    if (a.dataset.act === "reset-sizes") { 
      cur = {}; write(cur); apply();
      for (const s of SIZES) { menu.querySelector(`[data-size="${s.id}"]`).value = value(s); menu.querySelector(`[data-out="${s.id}"]`).textContent = value(s) + " %"; }
    }
    if (a.dataset.act === "test-sound" && window.reminderSound) window.reminderSound.play();
    if (/^nouvel-an/.test(a.dataset.act)) { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); window.nxNouvelAn.apercu(a.dataset.act === "nouvel-an-rebours"); }
    if (a.dataset.act === "philibert" && window.nxPhilibert) { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); window.nxPhilibert.ouvrir(); }
  });
  function ouvrirMenu() {
    render(); menu.hidden = false; menu.scrollTop = 0; btn.setAttribute("aria-expanded", "true");
    return Promise.allSettled([renderAlertes(), renderConso(), renderSauvegardes(), renderDemarrage(), renderMaj(), renderGoogle(), renderSpotify()]);   // (sections lues sur le serveur)
  }
  btn.addEventListener("click", e => {
    e.stopPropagation();
    if (menu.hidden) ouvrirMenu();
    else { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); }
  });
  // Ouvre le menu sur une section (ex. « rg-google » depuis le mode d'emploi Google Agenda)
  const PC_SEUL = new Set(["rg-alertes", "rg-sauvegardes", "rg-demarrage", "rg-maj", "rg-google", "rg-spotify"]);
  window.nxReglages = {
    // Catégories du menu, pour la recherche rapide (js/recherche.js)
    liste() {
      if (menu.hidden) render();
      const surPC = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(location.hostname);
      return [...menu.querySelectorAll(".rg-cat")].map(d => ({ id: d.querySelector(".rg-corps").id, titre: d.dataset.titre, sous: d.dataset.sous, icone: d.dataset.icone }))
        .filter(c => surPC || !PC_SEUL.has(c.id));
    },
    async ouvrir(id) {
      if (menu.hidden) await ouvrirMenu();   // toutes les sections remplies : la position visée ne bouge plus
      else if (id === "rg-google") await renderGoogle();
      else if (id === "rg-spotify") await renderSpotify();
      const s = id && document.getElementById(id), d = s && s.closest(".rg-cat");
      if (d) d.open = true;
      // (défile dans le menu, puis amène le menu entier à l'écran : page défilée vers le bas, ex. depuis Média)
      if (s) { menu.scrollTop += (d || s).getBoundingClientRect().top - menu.getBoundingClientRect().top - 8; menu.scrollIntoView({ block: "nearest" }); const c = s.querySelector("input, select") || s.querySelector("button"); if (c) c.focus({ preventScroll: true }); }
    },
  };
  document.addEventListener("click", e => { if (!menu.hidden && !wrap.contains(e.target)) { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); } });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && !menu.hidden) { e.stopImmediatePropagation(); menu.hidden = true; btn.focus(); }
  }, true);
  apply();
})();
