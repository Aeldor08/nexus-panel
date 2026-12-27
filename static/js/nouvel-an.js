"use strict";
/* Nouvel An : QUAND faire la fête, et la petite banderole. La scène elle-même (Philibert, confettis, langue de
   belle-mère) est dans js/nouvel-an-fete.js, chargée seulement quand elle sert.
   - Le 31 décembre à 23:59:50, NEXUS affiché : compte à rebours, puis la fête à minuit.
   - Du 1er au 7 janvier : la fête sans compte à rebours, une seule fois par appareil, après la page de garde (NEXUS
     était fermé ou caché à minuit), au retour d'une partie, ou au premier geste si personne n'était devant l'écran.
   - Fête fermée : une banderole « Bonne année » sous les onglets jusqu'au 7 janvier. Un clic rejoue la fête, ✕ la retire.
   L'année vient de l'horloge : rien à changer d'une année à l'autre. Mémoire : localStorage « nexus-nouvel-an ». */
(() => {
  const CLE = "nexus-nouvel-an", DERNIER_JOUR = 7, REBOURS = 10000, PRESENCE = 10 * 60000, HEURE = 3600000;
  const splash = document.getElementById("splash");
  let enCours = false, minuteur = 0, geste = Date.now(), attendGeste = false, apercu = 0, hote = null;

  const lire = an => { try { const m = JSON.parse(localStorage.getItem(CLE)) || {}; return m.an === an ? m : {}; } catch (e) { return {}; } };
  const noter = (an, quoi) => { try { localStorage.setItem(CLE, JSON.stringify({ ...lire(an), an, ...quoi })); } catch (e) { /* stockage indisponible */ } };
  const enJanvier = d => d.getMonth() === 0 && d.getDate() <= DERNIER_JOUR;
  const libre = () => !document.hidden && !document.body.classList.contains("gamemode");      // ni caché, ni pendant une partie
  const garde = () => !!splash && splash.dataset.state !== "gone";

  let scene = null;
  const charger = () => scene || (scene = new Promise((ok, non) => {
    const s = document.createElement("script");
    s.src = "/static/js/nouvel-an-fete.js";
    s.onload = ok;
    s.onerror = () => { s.remove(); scene = null; non(new Error("fichier introuvable")); };
    document.head.appendChild(s);
  }));

  // minuit : date (ms) de l'année qui arrive, pour le compte à rebours ; 0 : la fête tout de suite
  async function lancer(an, minuit) {
    if (enCours) return false;
    enCours = true;
    try {
      const P = window.nxPhilibert;                    // (absent sur téléphone : un Philibert adulte fait la fête)
      await Promise.all([charger(), P && !P.etat() && Promise.race([P.charger(), new Promise(ok => setTimeout(ok, 1500))])]);
      await window.NxFeteNouvelAn.jouer({ an, minuit, philibert: P && P.etat() });
      return true;
    } catch (e) { console.error(e); return false; } finally { enCours = false; }
  }

  async function verifier() {
    clearTimeout(minuteur);
    if (enCours) return;
    const d = new Date(), an = d.getFullYear();
    let attente = HEURE;                               // (revu au moins chaque heure : le PC a pu dormir entre-temps)
    if (enJanvier(d)) {
      const m = lire(an);
      if (m.vu || attendGeste) banderole(an);
      else if (libre() && !garde()) { if (await lancer(an, 0)) { noter(an, { vu: true }); banderole(an); } }
    } else {
      if (!apercu) retirer();
      const minuit = new Date(an + 1, 0, 1).getTime(), reste = minuit - d.getTime();
      if (reste > REBOURS) attente = Math.min(HEURE, reste - REBOURS);
      else {
        attente = reste + 50;                          // rien d'affiché à minuit : la fête sans compte à rebours prendra le relais
        if (libre() && !lire(an + 1).vu && await lancer(an + 1, minuit)) {
          if (Date.now() - geste < PRESENCE) noter(an + 1, { vu: true });
          else attendGeste = true;                     // personne devant l'écran : elle sera rejouée au premier geste
          attente = Math.max(50, minuit - Date.now() + 50);
        }
      }
    }
    clearTimeout(minuteur);
    minuteur = setTimeout(verifier, attente);
  }

  // ---------------- la banderole : un fanion par lettre. Dans un « shadow root » : les profils visuels ne la déforment pas ----------------
  const FANIONS = [["#c23a22", "#fff"], ["#1f7040", "#fff"], ["#ffc928", "#17301a"], ["#1f5cc0", "#fff"]];
  function banderole(an) {
    if (hote && hote.dataset.an === String(an)) return;
    if (lire(an).fermee && apercu !== an) return;
    retirer();
    const onglets = document.getElementById("tabs");
    if (!onglets) return;
    hote = document.createElement("div");
    hote.id = "nx-banderole";
    hote.dataset.an = an;
    let n = 0;
    const mots = ["Bonne", "année", String(an)], total = mots.join("").length + mots.length - 1;
    const lettres = mots.map(mot => {
      const h = [...mot].map(c => {
        const t = n / (total - 1), [f, e] = FANIONS[n++ % FANIONS.length];
        return `<i style="--y:${(4 * t * (1 - t)).toFixed(3)};--f:${f};--e:${e}">${c.toUpperCase()}</i>`;
      }).join("");
      n++;
      return h;
    }).join("<b></b>");
    hote.attachShadow({ mode: "open" }).innerHTML = `<style>
      :host { display: block; margin: -6px 0 14px; }
      div { display: flex; align-items: flex-start; justify-content: center; gap: 6px; }
      button { font: inherit; margin: 0; border: 0; background: none; cursor: pointer; }
      button:focus-visible { outline: 3px solid #ffc928; outline-offset: 2px; border-radius: 4px; }
      .fil { position: relative; display: flex; flex: 0 1 540px; min-width: 0; padding: 4px 0 16px; }
      svg { position: absolute; left: 0; top: 3px; width: 100%; height: 15px; overflow: visible; }
      i { position: relative; flex: 1 1 0; margin: 0 1px; padding: 5px 0 13px; transform: translateY(calc(var(--y) * 13px));
        font: 700 clamp(14px, 4.4vw, 19px)/1 "Trebuchet MS", system-ui, sans-serif; text-align: center; color: var(--e); background: var(--f);
        clip-path: polygon(0 0, 100% 0, 100% 66%, 50% 100%, 0 66%); }
      b { flex: .55 1 0; }
      .x { flex: none; width: 32px; height: 32px; border-radius: 50%; color: #17301a; background: #ffc928; font: 700 15px/1 system-ui, sans-serif; }
      .fil:hover i { filter: brightness(1.1); }
      @media (max-width: 600px) { .x { width: 40px; height: 40px; } }
    </style><div><button class="fil" aria-label="Bonne année ${an} : revoir la fête" title="Revoir la fête">
      <svg viewBox="0 0 100 15" preserveAspectRatio="none" aria-hidden="true"><path d="M0 1 Q50 27 100 1" fill="none" stroke="#e9dcc0" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>
      ${lettres}</button><button class="x" aria-label="Retirer la banderole" title="Retirer la banderole">✕</button></div>`;
    hote.shadowRoot.querySelector(".fil").addEventListener("click", () => lancer(an, 0));
    hote.shadowRoot.querySelector(".x").addEventListener("click", () => {
      if (apercu === an) apercu = 0; else noter(an, { fermee: true });
      retirer();
    });
    onglets.after(hote);
  }
  function retirer() { if (hote) { hote.remove(); hote = null; } }

  // ---------------- quand revérifier ----------------
  for (const t of ["pointermove", "pointerdown", "keydown"]) addEventListener(t, () => {
    geste = Date.now();
    if (attendGeste && !enCours && libre()) { attendGeste = false; verifier(); }
  }, { capture: true, passive: true });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) verifier(); });
  const suivi = new MutationObserver(() => { if (libre()) verifier(); });
  suivi.observe(document.body, { attributeFilter: ["class"] });                    // fin d'une partie (body.gamemode)
  if (splash) suivi.observe(splash, { attributeFilter: ["data-state"] });          // page de garde passée

  window.nxNouvelAn = {
    // proposé dans ⚙ Réglages → Philibert, du 15 décembre au 7 janvier
    saison: () => { const d = new Date(); return enJanvier(d) || (d.getMonth() === 11 && d.getDate() >= 15); },
    async apercu(rebours) {
      const d = new Date(), an = d.getFullYear() + (d.getMonth() ? 1 : 0);
      if (!await lancer(an, rebours ? Date.now() + 5400 : 0)) return;
      if (!enJanvier(new Date())) apercu = an;         // hors du 1er au 7 janvier : banderole montrée jusqu'au rechargement
      banderole(an);
    },
  };
  verifier();
})();
