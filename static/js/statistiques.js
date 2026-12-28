"use strict";
// ===== Onglet Statistiques personnelles : temps de PC, de jeu, de musique, activité CPU/GPU =====
// Les mesures sont faites par le serveur (statistiques.py) : noms de processus et durées uniquement.
(() => {
  const root = $("tab-statistiques");
  const CAT_COLOR = { jeu: "var(--cyan)", musique: "var(--magenta)", video: "var(--yellow)", navigation: "var(--green)",
                      travail: "var(--ok)", autre: "var(--muted)" };
  let period = "jour", timer = null;
  const dur = s => {
    const m = Math.round((s || 0) / 60);
    return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}` : `${m} min`;
  };
  const hm = t => new Date(t * 1000).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const pct = v => v == null ? "–" : Math.round(v) + " %";
  const nb = (v, d) => v.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
  const kwh = wh => wh >= 1000 ? nb(wh / 1000, wh >= 100000 ? 1 : 2) + " kWh" : nb(wh, 0) + " Wh";
  // coût : seulement si l'option est activée (⚙ Réglages → Statistiques), sinon le serveur n'envoie pas de prix
  const euros = (wh, prix) => { const e = wh / 1000 * prix; return e > 0 && e < .01 ? "< 0,01 €" : nb(e, 2) + " €"; };

  root.innerHTML = `
    <div class="st-bar">
      <div class="st-periods" role="tablist">
        <button class="btn on" data-p="jour">Aujourd'hui</button><button class="btn" data-p="7j">7 jours</button><button class="btn" data-p="30j">30 jours</button>
      </div>
      <span class="st-service" id="st-service"></span>
      <button class="btn" id="st-pause">⏸ Mettre en pause</button>
      <label class="st-keep">Garder <select class="in" id="st-keep">
        ${[30, 90, 180, 365, 730, 1825].map(d => `<option value="${d}">${d >= 365 ? (d / 365) + " an" + (d >= 730 ? "s" : "") : d + " jours"}</option>`).join("")}
      </select></label>
      <button class="btn danger" id="st-clear">🗑 Tout effacer</button>
    </div>
    <div class="st-grid">
      <section class="card c-stat"><h2>Résumé <small id="st-range"></small></h2><div id="st-summary"></div></section>
      <section class="card c-stat"><h2>Par catégorie</h2><div class="st-donut-wrap"><div class="st-donut" id="st-donut"></div><div id="st-legend"></div></div></section>
      <section class="card c-stat"><h2>Jeux les plus joués</h2><div id="st-games"></div></section>
      <section class="card c-stat st-wide" data-panel="st-conso"><h2>Consommation estimée <small id="st-cs-range"></small></h2><div id="st-conso"></div></section>
      <section class="card c-stat st-wide" data-panel="st-temp"><h2>Températures <small id="st-tp-range"></small></h2>
        <div class="st-periods tp-periodes" role="group" aria-label="Durée affichée"></div><div id="st-temp"></div></section>
      <section class="card c-stat st-wide"><h2 id="st-days-title">Activité</h2><div class="st-chart" id="st-days"></div><div class="st-load" id="st-load"></div></section>
      <section class="card c-stat st-wide st-detail-card"><h2 id="st-dhead">Détail du jour <small id="st-dtitle"></small></h2>
        <div class="st-dnav">
          <button class="btn" id="st-dprev" aria-label="Jour précédent">◀</button>
          <button class="btn" id="st-dtoday">Aujourd'hui</button>
          <button class="btn" id="st-dnext" aria-label="Jour suivant">▶</button>
          <input class="in" type="date" id="st-dpick" aria-label="Choisir un jour">
          <small class="muted">ou clique sur une barre de « Activité par jour » (7 ou 30 jours)</small>
        </div>
        <div id="st-detail"></div></section>
      <section class="card c-stat"><h2>Autres applis <small>(premier plan, lecture)</small></h2><div id="st-apps"></div></section>
    </div>
    <p class="hint">Seuls des <b>noms de processus et des durées</b> sont enregistrés, sur ce PC : jamais de titre de fenêtre,
      d'historique de navigation, de frappe ni de contenu d'écran. Associe tes jeux et applis dans <code>jeux.json</code> (voir docs\\UTILISATION.md).</p>`;

  const CAT_NAME = { jeu: "jeu", musique: "musique", video: "vidéo", navigation: "navigation", travail: "travail", autre: "autre" };
  function bars(list, max, withCat = false) {
    return list.map(a => `<div class="st-row"><span class="st-name">${esc(a.nom)}${withCat ? ` <small class="muted">· ${CAT_NAME[a.categorie] || ""}</small>` : ""}</span>
      <span class="st-track"><i style="width:${Math.max(2, a.secondes / max * 100)}%;background:${CAT_COLOR[a.categorie] || "var(--cyan)"}"></i></span>
      <b>${dur(a.secondes)}</b></div>`).join("");
  }

  // ---- Consommation électrique estimée (consommation.py) : 24 dernières heures, 7 ou 30 jours ----
  const CS = [["cpu_wh", "Processeur", "cpu"], ["gpu_wh", "Carte graphique", "gpu"], ["reste_wh", "Reste (forfait)", "reste"]];
  async function loadConso() {
    const p = period === "jour" ? "24h" : period;
    let c;
    try { c = await api(`/api/statistiques/conso?periode=${p}`); }
    catch (e) { $("st-conso").innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
    if (p !== (period === "jour" ? "24h" : period)) return;      // période changée entre-temps
    $("st-cs-range").textContent = p === "24h" ? "24 dernières heures" : p === "7j" ? "7 derniers jours" : "30 derniers jours";
    if (!c.duree_s) {
      $("st-conso").innerHTML = `<div class="empty">Pas encore de mesure sur cette période : le suivi commence maintenant.</div>`;
      return;
    }
    const cout = wh => c.prix_kwh ? euros(wh, c.prix_kwh) : "";
    const nom = pt => p === "24h" ? pt.heure + "h" : new Date(pt.jour + "T12:00").toLocaleDateString("fr-FR", { day: "numeric", month: "numeric" });
    const max = Math.max(1, ...c.points.map(pt => pt.total_wh)), n = c.points.length;
    const bulle = pt => `${nom(pt)} : ${kwh(pt.total_wh)}${c.prix_kwh ? ` (${cout(pt.total_wh)})` : ""} · processeur ${kwh(pt.cpu_wh)} · carte graphique ${kwh(pt.gpu_wh)} · reste ${kwh(pt.reste_wh)}`;
    let courbe = "";
    if (p === "24h") {                                           // courbe empilée : reste, puis processeur, puis carte graphique
      let bas = c.points.map(() => 0);
      for (const [k, , cl] of [CS[2], CS[0], CS[1]]) {
        const haut = c.points.map((pt, i) => bas[i] + pt[k]);
        const xy = (l, i) => `${(i + .5) / n * 100},${(100 - l[i] / max * 100).toFixed(2)}`;
        const aller = haut.map((_, i) => xy(haut, i)), retour = bas.map((_, i) => xy(bas, i)).reverse();
        courbe += `<polygon class="cs-${cl}" points="${[...aller, ...retour].join(" ")}"/>`;
        bas = haut;
      }
      courbe = `<svg class="cs-courbe" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${courbe}</svg>`;
    }
    const cols = c.points.map((pt, i) => {
      const t = esc(bulle(pt)), etq = p === "7j" || (p === "24h" ? pt.heure % 3 === 0 : (n - 1 - i) % 5 === 0) ? `<span>${nom(pt)}</span>` : "";
      if (p === "24h") return `<div class="st-col" title="${t}">${etq}</div>`;
      const pile = [CS[1], CS[0], CS[2]].map(([k, , cl]) => `<i class="cs-${cl}" style="height:${pt[k] / max * 100}%"></i>`).join("");
      return `<button class="st-col" data-sday="${pt.jour}" title="${t} — clic : détail de ce jour" aria-label="${t}"><div class="cs-pile">${pile}</div>${etq}</button>`;
    }).join("");
    const amax = Math.max(1, ...c.applis.map(a => a.wh));
    const manque = [[c.cpu_manque, "du processeur", "LibreHardwareMonitor ne tournait pas"], [c.gpu_manque, "de la carte graphique", "capteur absent"]]
      .filter(([v]) => v > .1).map(([v, q, r]) => `<div class="facts t-warn">⚠ Watts ${q} absents ${Math.round(v * 100)} % du temps (${r}) : le total est trop bas.</div>`).join("");
    const enCours = c.depuis && c.depuis > c.points[0].jour ? ` Suivi depuis le ${new Date(c.depuis + "T12:00").toLocaleDateString("fr-FR")}.` : "";
    $("st-conso").innerHTML = `
      <div class="st-kpis cs-kpis">
        <div class="rate"><div class="label">Total</div><div class="v">${kwh(c.total_wh)}</div></div>
        ${c.prix_kwh ? `<div class="rate"><div class="label">Coût</div><div class="v">${cout(c.total_wh)}</div></div>` : ""}
        <div class="rate"><div class="label">Puissance moyenne</div><div class="v">${nb(c.total_wh / (c.duree_s / 3600), 0)} W</div></div>
        <div class="rate"><div class="label">PC allumé</div><div class="v">${dur(c.duree_s)}</div></div>
      </div>
      <div class="st-chart cs-chart" role="group" aria-label="Consommation ${p === "24h" ? "par heure" : "par jour"}, au plus ${kwh(max)}">${courbe}${cols}</div>
      <div class="st-load">${CS.map(([k, t, cl]) => `<span><i class="st-k cs-${cl}"></i>${t} <b>${kwh(c[k])}</b> (${Math.round(c[k] / c.total_wh * 100)} %)</span>`).join("")}
        <span>plus haut : <b>${kwh(max)}</b> ${p === "24h" ? "en une heure" : "en un jour"}</span></div>
      ${manque}
      <h3 class="cs-titre">Par appli au premier plan</h3>
      ${c.applis.slice(0, 10).map(a => `<div class="st-row cs-row"><span class="st-name" title="${esc(a.nom)}">${esc(a.nom)}</span>
        <span class="st-track"><i style="width:${Math.max(2, a.wh / amax * 100)}%;background:${CAT_COLOR[a.categorie] || "var(--cyan)"}"></i></span>
        <span class="cs-val"><b>${kwh(a.wh)}</b> <small class="muted">${dur(a.secondes)}${c.prix_kwh ? " · " + cout(a.wh) : ""}</small></span></div>`).join("")}
      <p class="hint">Estimation : processeur et carte graphique mesurés, plus ${c.reste_w} W pour le reste du PC, sans l'écran. Seul le temps où NEXUS tourne
        est compté.${enCours} « Autres applis » : celles qui ne sont pas dans <code>jeux.json</code>.
        <button class="btn" id="st-cs-regler">⚙ Régler</button></p>`;
    marque();
  }
  // ---- Températures (temperatures.py) : maximum de chaque minute (1 h) jusqu'à celui de chaque jour (7 et 30 jours) ----
  // durée choisie dans la carte, retenue sur cet appareil ; les boutons du haut de l'onglet la changent aussi
  const TP_DUREES = { "1h": ["1 h", "Dernière heure", "chaque minute", 15], "5h": ["5 h", "5 dernières heures", "chaque tranche de 5 minutes", 60],
    "12h": ["12 h", "12 dernières heures", "chaque tranche de 10 minutes", 120], "24h": ["24 h", "24 dernières heures", "chaque heure"],
    "7j": ["7 j", "7 derniers jours", "chaque jour"], "30j": ["30 j", "30 derniers jours", "chaque jour"] };
  let tpDuree = "24h";
  try { const v = localStorage.getItem("nexus-temp-duree"); if (Object.hasOwn(TP_DUREES, v)) tpDuree = v; } catch { /* stockage bloqué */ }
  root.querySelector(".tp-periodes").innerHTML = Object.entries(TP_DUREES)
    .map(([k, [court, long]]) => `<button class="btn" data-tp="${k}" title="${long}" aria-label="${long}">${court}</button>`).join("");
  const deg = v => v == null ? "–" : Math.round(v) + " °C";
  const TP = [["cpu", "Processeur"], ["gpu", "Carte graphique"]];
  async function loadTemp() {
    const p = tpDuree, [, titre, tranche, etqMin] = TP_DUREES[p];
    root.querySelectorAll("[data-tp]").forEach(b => { b.classList.toggle("on", b.dataset.tp === p); b.setAttribute("aria-pressed", b.dataset.tp === p); });
    let t;
    try { t = await api(`/api/statistiques/temperatures?periode=${p}`); }
    catch (e) { $("st-temp").innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
    if (p !== tpDuree) return;                                   // durée changée entre-temps
    const fin = !!t.pas_min;                                     // 1, 5 ou 12 h : points serrés, la ligne suffit
    $("st-tp-range").textContent = titre;
    const toutes = t.points.flatMap(pt => [pt.cpu_max, pt.gpu_max]).filter(v => v != null);
    if (!toutes.length) {
      $("st-temp").innerHTML = `<div class="empty">Pas encore de mesure sur cette durée${fin ? "" : " : le suivi commence maintenant"}. La température du
        processeur demande LibreHardwareMonitor.</div>`;
      return;
    }
    const n = t.points.length, bas = Math.max(0, Math.floor((Math.min(...toutes) - 5) / 10) * 10), haut = Math.ceil((Math.max(...toutes) + 2) / 10) * 10;
    const y = v => (v - bas) / (haut - bas) * 100, pas = haut - bas > 50 ? 20 : 10;
    const nom = pt => fin ? hm(pt.t) + (t.pas_min > 1 ? " à " + hm(pt.t + (t.pas_min - 1) * 60) : "") : p === "24h" ? pt.heure + "h" : new Date(pt.jour + "T12:00").toLocaleDateString("fr-FR", { day: "numeric", month: "numeric" });
    const bulle = pt => `${nom(pt)} : ` + (TP.filter(([k]) => pt[k + "_max"] != null)
      .map(([k, q]) => `${q.toLowerCase()} max. ${deg(pt[k + "_max"])}, moy. ${deg(pt[k + "_moy"])}`).join(" · ") || "pas de mesure");
    const grille = [];
    for (let v = bas; v <= haut; v += pas) grille.push(v);
    const lignes = TP.map(([k]) => {                             // un trou dans les mesures coupe la ligne
      const bouts = [[]];
      t.points.forEach((pt, i) => { if (pt[k + "_max"] == null) bouts.push([]); else bouts[bouts.length - 1].push(`${(i + .5) / n * 100},${(100 - y(pt[k + "_max"])).toFixed(2)}`); });
      return bouts.filter(b => b.length > 1).map(b => `<polyline class="tp-${k}" points="${b.join(" ")}"/>`).join("");
    }).join("");
    const seul = (i, k) => [i - 1, i + 1].every(j => !t.points[j] || t.points[j][k + "_max"] == null);   // sans voisin : pas de ligne, donc un point
    const cols = t.points.map((pt, i) => {
      const heure = fin && new Date(pt.t * 1000);
      const b = esc(bulle(pt)), etq = fin ? ((heure.getHours() * 60 + heure.getMinutes()) % etqMin ? "" : `<span>${hm(pt.t)}</span>`) : p === "7j" || (p === "24h" ? pt.heure % 3 === 0 : (n - 1 - i) % 5 === 0) ? `<span>${nom(pt)}</span>` : "";
      const dots = TP.filter(([k]) => pt[k + "_max"] != null && (!fin || seul(i, k))).map(([k]) => `<em class="tp-pt tp-${k}" style="bottom:${y(pt[k + "_max"])}%"></em>`).join("");
      return fin || p === "24h" ? `<div class="st-col" title="${b}"><div class="tp-zone">${dots}</div>${etq}</div>`
        : `<button class="st-col" data-sday="${pt.jour}" title="${b} — clic : détail de ce jour" aria-label="${b}"><div class="tp-zone">${dots}</div>${etq}</button>`;
    }).join("");
    const ligne = (titre, x, temps) => `<tr><th scope="row">${esc(titre)}${temps ? ` <small class="muted">${dur(temps)}</small>` : ""}</th>
      ${TP.map(([k]) => `<td><b>${deg(x[k + "_max"])}</b> <small class="muted">moy. ${deg(x[k + "_moy"])}</small></td>`).join("")}</tr>`;
    $("st-temp").innerHTML = `
      <div class="st-kpis cs-kpis">${TP.map(([k, q]) => `
        <div class="rate"><div class="label">${q} max.</div><div class="v">${deg(t[k + "_max"])}</div></div>
        <div class="rate"><div class="label">${q} moy.</div><div class="v">${deg(t[k + "_moy"])}</div></div>`).join("")}</div>
      <div class="tp-graphe"><div class="tp-axe" aria-hidden="true">${grille.map(v => `<span style="bottom:${y(v)}%">${v}°</span>`).join("")}</div>
        <div class="st-chart cs-chart${fin ? " tp-fin" : ""}" role="group" aria-label="Température maximale de ${tranche}">
          <div class="tp-grille" aria-hidden="true">${grille.map(v => `<i style="bottom:${y(v)}%"></i>`).join("")}</div>
          <svg class="cs-courbe" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lignes}</svg>${cols}</div></div>
      <div class="st-load">${TP.map(([k, q]) => `<span><i class="st-k cs-${k}"></i>${q}</span>`).join("")}
        <span>maximum de ${tranche} ; un trou = pas de mesure</span></div>
      <h3 class="cs-titre">Maximum par jeu</h3>
      ${t.jeux.length || t.repos ? `<table class="tp-table"><thead><tr><th scope="col">Au premier plan</th>${TP.map(([, q]) => `<th scope="col">${q}</th>`).join("")}</tr></thead>
        <tbody>${t.jeux.map(j => ligne(j.nom, j, j.secondes)).join("")}${t.repos ? ligne("PC inactif", t.repos) : ""}</tbody></table>` : ""}
      ${t.jeux.length ? "" : `<div class="empty">Aucun jeu mesuré sur cette durée.</div>`}
      <p class="hint">Relevé toutes les 10 secondes.${!fin && t.depuis > t.points[0].jour ? ` Suivi depuis le ${new Date(t.depuis + "T12:00").toLocaleDateString("fr-FR")}.` : ""}
        <button class="btn" id="st-tp-regler">⚙ Régler les alertes</button></p>`;
    marque();
  }
  const marque = () => root.querySelectorAll("[data-sday]").forEach(b => b.classList.toggle("sel", b.dataset.sday === dDay));
  addEventListener("nexus-conso", () => { if (timer) { loadConso(); loadDetail(); } });   // réglages changés (js/reglages.js)

  async function load() {
    loadConso();
    loadTemp();
    let r;
    try { r = await api(`/api/statistiques?periode=${period}`); } catch (e) { toast("Statistiques : " + e.message, true); return; }
    root.querySelectorAll("[data-p]").forEach(b => b.classList.toggle("on", b.dataset.p === period));
    const svc = r.service || {};
    $("st-service").innerHTML = r.pause ? `<b class="t-warn">⏸ Suivi en pause</b>` :
      svc.etat === "erreur" ? `<b class="t-hot">⚠ mesure en erreur</b> <small class="muted">${esc(svc.erreur || "")}</small>` :
      svc.erreur_jeux ? `<b class="t-warn">⚠ ${esc(svc.erreur_jeux)}</b>` : `<span class="dot on"></span> suivi actif`;
    $("st-pause").textContent = r.pause ? "▶ Reprendre le suivi" : "⏸ Mettre en pause";
    $("st-pause").dataset.pause = r.pause ? "1" : "0";
    $("st-keep").value = String(r.conservation_jours);
    $("st-range").textContent = r.du === r.au ? new Date(r.au + "T12:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })
      : `du ${new Date(r.du + "T12:00").toLocaleDateString("fr-FR")} au ${new Date(r.au + "T12:00").toLocaleDateString("fr-FR")}`;
    const first = r.sessions[0], last = r.sessions[r.sessions.length - 1];
    const totalApps = r.categories.reduce((n, c) => n + c.secondes, 0);
    $("st-summary").innerHTML = `
      <div class="st-kpis">
        <div class="rate"><div class="label">Actif</div><div class="v">${dur(r.actif_s)}</div></div>
        <div class="rate"><div class="label">Inactif</div><div class="v">${dur(r.inactif_s)}</div></div>
        <div class="rate"><div class="label">Jeu</div><div class="v">${dur((r.categories.find(c => c.categorie === "jeu") || {}).secondes)}</div></div>
        <div class="rate"><div class="label">Musique</div><div class="v">${dur((r.categories.find(c => c.categorie === "musique") || {}).secondes)}</div></div>
      </div>
      <div class="facts">${period === "jour" ? (first ? `Début de session <b>${hm(first.debut)}</b> · dernière activité <b>${hm(last.fin)}</b> ·
        <b>${r.sessions.length}</b> session${r.sessions.length > 1 ? "s" : ""}` : "Pas encore d'activité aujourd'hui.")
        : `<b>${r.sessions.length}</b> session${r.sessions.length > 1 ? "s" : ""} · moyenne <b>${dur(r.actif_s / r.jours.length)}</b> d'activité par jour`}
        ${r.jeux[0] ? `<br>Jeu le plus joué : <b>${esc(r.jeux[0].nom)}</b> (${dur(r.jeux[0].secondes)})` : ""}</div>`;
    // camembert (conic-gradient : suit les couleurs du mode et du profil)
    let acc = 0;
    const parts = r.categories.filter(c => c.secondes > 0).map(c => {
      const a = acc; acc += c.secondes / (totalApps || 1) * 360;
      return `${CAT_COLOR[c.categorie]} ${a}deg ${acc}deg`;
    });
    $("st-donut").style.background = parts.length ? `conic-gradient(${parts.join(",")})` : "var(--track)";
    $("st-donut").setAttribute("aria-label", r.categories.map(c => `${c.nom} ${dur(c.secondes)}`).join(", "));
    $("st-legend").innerHTML = r.categories.map(c => `<div class="st-leg"><i style="background:${CAT_COLOR[c.categorie]}"></i>${c.nom}
      <b>${dur(c.secondes)}</b><small>${totalApps ? Math.round(c.secondes / totalApps * 100) : 0} %</small></div>`).join("");
    const gmax = Math.max(1, ...r.jeux.map(a => a.secondes));
    $("st-games").innerHTML = bars(r.jeux, gmax) || `<div class="empty">Aucun jeu compté sur la période.</div>`;
    const others = r.applis.filter(a => a.categorie !== "jeu");
    $("st-apps").innerHTML = bars(others, Math.max(1, ...others.map(a => a.secondes)), true) ||`<div class="empty">Rien pour l'instant.</div>`;
    // activité : par heure (aujourd'hui) ou par jour
    const pts = period === "jour" ? r.heures.map(h => ({ k: h.heure + "h", v: h.actif_s, max: 3600, cpu: h.cpu_moy, cpux: h.cpu_max, gpu: h.gpu_moy, gpux: h.gpu_max }))
      : r.jours.map(d => ({ k: new Date(d.jour + "T12:00").toLocaleDateString("fr-FR", { day: "numeric", month: "numeric" }), v: d.actif_s, max: 0,
                            cpu: d.cpu_moy, cpux: d.cpu_max, gpu: d.gpu_moy, gpux: d.gpu_max }));
    const vmax = period === "jour" ? 3600 : Math.max(3600, ...pts.map(p => p.v));
    $("st-days-title").textContent = period === "jour" ? "Activité par heure" : "Activité par jour";
    const days = period === "jour" ? null : r.jours.map(d => d.jour);
    $("st-days").innerHTML = pts.map((p, i) => {
      const tip = `${p.k} : ${dur(p.v)} actif · CPU moy. ${pct(p.cpu)} (pic ${pct(p.cpux)}) · GPU moy. ${pct(p.gpu)} (pic ${pct(p.gpux)})`;
      const inner = `<i style="height:${p.v / vmax * 100}%"></i>${p.cpu != null ? `<s style="bottom:${Math.min(100, p.cpu)}%"></s>` : ""}<span>${p.k}</span>`;
      return days ? `<button class="st-col${days[i] === dDay ? " sel" : ""}" data-sday="${days[i]}" title="${tip} — clic : détail de ce jour" aria-label="${tip}">${inner}</button>`
        : `<div class="st-col" title="${tip}">${inner}</div>`;
    }).join("");
    const withCpu = pts.filter(p => p.cpu != null);
    const avg = k => withCpu.length ? withCpu.reduce((n, p) => n + (p[k] || 0), 0) / withCpu.length : null;
    const peak = k => withCpu.length ? Math.max(...withCpu.map(p => p[k] || 0)) : null;
    $("st-load").innerHTML = `<span><i class="st-k act"></i>temps actif</span><span><i class="st-k cpu"></i>charge CPU moyenne</span>
      <span>CPU : moy. <b>${pct(avg("cpu"))}</b> · pic <b>${pct(peak("cpux"))}</b></span>
      <span>GPU : moy. <b>${pct(avg("gpu"))}</b> · pic <b>${pct(peak("gpux"))}</b></span>`;
  }

  // ---- Détail d'un jour (n'importe quel jour gardé : clic sur une barre, ◀ ▶, date) ----
  const pad = n => String(n).padStart(2, "0");
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const shift = (s, n) => { const d = new Date(s + "T12:00"); d.setDate(d.getDate() + n); return ymd(d); };
  let dDay = ymd(new Date());
  async function loadDetail() {
    let d;
    try { d = await api(`/api/statistiques/jour/${dDay}`); } catch (e) { $("st-detail").innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
    const today = ymd(new Date());
    $("st-dtitle").textContent = new Date(dDay + "T12:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    $("st-dpick").value = dDay; $("st-dpick").max = today;
    $("st-dnext").disabled = dDay >= today;
    marque();
    if (d.vide) {
      $("st-detail").innerHTML = `<div class="empty">Aucune donnée pour ce jour : le PC était éteint, le suivi était en pause,
        ou ce jour est plus ancien que la durée de conservation.</div>`;
      return;
    }
    const cats = d.categories.filter(c => c.secondes > 0).map(c => ({ ...c, nom: c.nom }));
    const block = (title, list, withCat) => `<div class="st-dblock"><h3>${title}</h3>${bars(list, Math.max(1, ...list.map(a => a.secondes)), withCat)
      || `<div class="muted">—</div>`}</div>`;
    const hmax = 3600;
    $("st-detail").innerHTML = `
      <div class="st-kpis st-dkpis">
        <div class="rate"><div class="label">Début</div><div class="v">${d.debut ? hm(d.debut) : "–"}</div></div>
        <div class="rate"><div class="label">Fin</div><div class="v">${d.fin ? hm(d.fin) : "–"}</div></div>
        <div class="rate"><div class="label">Actif</div><div class="v">${dur(d.actif_s)}</div></div>
        <div class="rate"><div class="label">Inactif</div><div class="v">${dur(d.inactif_s)}</div></div>
      </div>
      <div class="facts">${d.sessions.length} session${d.sessions.length > 1 ? "s" : ""}
        · CPU moy. <b>${pct(d.cpu_moy)}</b> (pic <b>${pct(d.cpu_max)}</b>) · GPU moy. <b>${pct(d.gpu_moy)}</b> (pic <b>${pct(d.gpu_max)}</b>)
        ${d.temperatures.cpu_max != null || d.temperatures.gpu_max != null ? `<br>Températures les plus hautes : processeur <b>${deg(d.temperatures.cpu_max)}</b>
        · carte graphique <b>${deg(d.temperatures.gpu_max)}</b>` : ""}
        ${d.conso.duree_s ? `<br>Consommation estimée <b>${kwh(d.conso.total_wh)}</b>${d.conso.prix_kwh ? ` (${euros(d.conso.total_wh, d.conso.prix_kwh)})` : ""}
        · surtout <b>${esc(d.conso.applis[0].nom)}</b> (${kwh(d.conso.applis[0].wh)})` : ""}</div>
      <div class="st-frise" role="img" aria-label="Activité heure par heure">${d.heures.map(h => `<div class="st-fh" title="${h.heure} h : ${dur(h.actif_s)} actif, ${dur(h.inactif_s)} inactif · CPU ${pct(h.cpu_moy)} · GPU ${pct(h.gpu_moy)}">
        <i style="height:${Math.min(100, h.actif_s / hmax * 100)}%"></i>${h.cpu_moy != null ? `<s style="bottom:${Math.min(100, h.cpu_moy)}%"></s>` : ""}
        ${h.heure % 3 === 0 ? `<span>${h.heure}h</span>` : ""}</div>`).join("")}</div>
      <div class="st-dgrid">
        ${block("Par catégorie", cats.map(c => ({ nom: c.nom, categorie: c.categorie, secondes: c.secondes })))}
        ${block("Jeux", d.jeux)}
        ${block("Musique et médias", d.medias, true)}
        ${block("Applis", d.applis.filter(a => a.categorie !== "jeu"), true)}
      </div>`;
  }
  function goDay(s) { const t = ymd(new Date()); dDay = s > t ? t : s; loadDetail(); }
  $("st-dprev").addEventListener("click", () => goDay(shift(dDay, -1)));
  $("st-dnext").addEventListener("click", () => goDay(shift(dDay, 1)));
  $("st-dtoday").addEventListener("click", () => goDay(ymd(new Date())));
  $("st-dpick").addEventListener("change", e => { if (e.target.value) goDay(e.target.value); });

  root.addEventListener("click", async e => {
    const tp = e.target.closest("[data-tp]");
    if (tp) {
      tpDuree = tp.dataset.tp;
      try { localStorage.setItem("nexus-temp-duree", tpDuree); } catch { /* stockage bloqué */ }
      loadTemp();
      return;
    }
    const p = e.target.closest("[data-p]"), sd = e.target.closest("[data-sday]");
    // (après ce clic : arrivé au document, il refermerait aussitôt le menu ⚙)
    if (e.target.closest("#st-cs-regler") && window.nxReglages) { setTimeout(() => window.nxReglages.ouvrir("rg-conso"), 0); return; }
    if (e.target.closest("#st-tp-regler") && window.nxReglages) { setTimeout(() => window.nxReglages.ouvrir("rg-alertes"), 0); return; }
    if (p) { period = p.dataset.p; tpDuree = period === "jour" ? "24h" : period; load(); }
    else if (sd) goDay(sd.dataset.sday);
  });
  $("st-pause").addEventListener("click", async () => {
    try { await api("/api/statistiques/reglages", { pause: $("st-pause").dataset.pause !== "1" }); load(); } catch (e) { toast(e.message, true); }
  });
  $("st-keep").addEventListener("change", async e => {
    try { await api("/api/statistiques/reglages", { conservation_jours: Number(e.target.value) }); toast("Durée de conservation enregistrée."); load(); }
    catch (err) { toast(err.message, true); }
  });
  $("st-clear").addEventListener("click", async () => {
    const t = prompt("Effacer TOUTES les statistiques personnelles (temps, jeux, sessions, activité) ? C'est définitif.\nTape EFFACER pour confirmer :");
    if (t !== "EFFACER") { if (t !== null) toast("Rien n'a été effacé (il fallait taper EFFACER)."); return; }
    try { await api("/api/statistiques/effacer", { confirmation: "EFFACER" }); toast("Statistiques effacées."); load(); } catch (e) { toast(e.message, true); }
  });

  Tabs.register("statistiques", {
    show() { load(); loadDetail(); clearInterval(timer); timer = setInterval(() => { if (!document.hidden) { load(); if (dDay === ymd(new Date())) loadDetail(); } }, 30000); },
    hide() { clearInterval(timer); timer = null; },
  });
})();
