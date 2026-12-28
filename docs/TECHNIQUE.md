# Partie technique

[← Retour au README](../README.md)

- [Fichiers du projet](#fichiers-du-projet)
- [config.json](#configjson)
- [Autres réglages](#autres-réglages)
- [Construire l'application Windows et le portable](#construire-lapplication-windows-et-le-portable)
- [Signature de code](#signature-de-code)
- [Publier une version](#publier-une-version)
- [Partager NEXUS avec quelqu'un](#partager-nexus-avec-quelquun)

## Fichiers du projet

| Fichier | Rôle |
|---|---|
| `installer.bat` | Installe NEXUS : Python privé `runtime\`, dépendances, configuration, raccourci |
| `lancer.bat` | Démarre NEXUS en arrière-plan (icône près de l'horloge) ; `lancer.bat console` : ancienne fenêtre noire |
| `nexus.pyw` / `superviseur.py` | L'icône près de l'horloge : démarre et relance le serveur, mises à jour, LibreHardwareMonitor, journal `logs\nexus.log` |
| `outils\installer_python.ps1` / `outils\python-prive.json` | Installe (ou refait) le Python privé : version, adresse nuget.org et empreinte SHA256 |
| `configurer.bat` / `configurer.py` | Assistant de configuration (crée `config.json`) |
| `preparer_partage.bat` / `outils\preparer_partage.py` | Prépare une copie propre à partager |
| `restaurer_version.bat` | Revient à une version précédente (sauvegardes dans `versions\`) |
| `app.py` | Serveur web (FastAPI) : application, services partagés, sécurité réseau, démarrage du bot |
| `routes\` | Routes du serveur, un module par fonctionnalité (`agenda.py`, `souvenirs.py`, `telephone.py`, `maj.py`…), branchées par `app.py` |
| `stats.py` | Capteurs : CPU, RAM, disques, GPU, températures, ventilateurs, réseau, processus |
| `bot.py`, `deck.py`, `config.py` | Bot Discord, stream deck, lecture de la configuration |
| `audio.py`, `media.py`, `launcher.py`, `lan.py`, `gamemode.py`, `remote.py`, `store.py`, `version.py` | Son, lecture en cours, lanceur, réseau, mode jeu, accès téléphone, stockage, versions |
| `static\` | La page web (HTML, CSS, JavaScript) ; `static\js\profiles.js` et `static\profiles.css` : menu des profils |
| `db.py` | Base SQLite locale `data\nexus.db` : création, migrations numérotées (sauvegarde avant chaque migration) |
| `consommation.py` | Consommation électrique estimée (watts du processeur et de la carte graphique, forfait, prix du kWh) |
| `temperatures.py` | Historique des températures du processeur et de la carte graphique, par heure et par jeu |
| `sauvegardes.py` | Copie quotidienne des données dans `sauvegardes\` (7 gardées) et restauration |
| `alertes.py` | Seuils des alertes : les mêmes pour le bandeau de la page, Windows et Discord |
| `souvenirs.py`, `statistiques.py`, `journal.py` | Mur de souvenirs (photos, notes, disposition par jour), statistiques personnelles (service en arrière-plan, détail d'un jour), journal quotidien |
| `mur.py` | Calculs du mur de souvenirs : grille automatique, tailles mini / maxi (sans base ni fichiers) |
| `static\js\souvenirs.js`, `static\js\mur.js`, `static\js\statistiques.js`, `static\js\journal.js`, `static\perso.css` | Pages de ces trois catégories ; `mur.js` : mur libre et notes |
| `jeux.example.json` | Modèle de `jeux.json` (association processus → nom et catégorie) |
| `agenda.py` | Agenda : évènements, répétitions et exceptions, modification par portée, validation, migration |
| `reminders.py` | Rappels de l'agenda (calcul, envoi panel + Discord, mémoire des rappels envoyés : `data\rappels.json`) |
| `agenda_google.py` | Liaison avec Google Agenda : connexion OAuth (PKCE), copie locale `data\agenda_google.json`, conversions et écriture dans Google (guide : [GOOGLE_AGENDA.md](GOOGLE_AGENDA.md)) |
| `spotify.py` | Playlists Spotify de l'onglet Média : connexion OAuth (PKCE) d'un compte Premium, lecture sur le PC, raccourcis par lien de partage (guide : [SPOTIFY.md](SPOTIFY.md)) |
| `static\js\layout.js`, `static\js\blocs.js` | Blocs déplaçables et redimensionnables : le moteur unique (`layout.js`) et son application à toutes les catégories (`blocs.js`) |
| `static\js\rappels.js`, `static\js\reglages.js`, `static\ui.css` | Bannières de rappel, menu ⚙ Réglages (tailles), styles des blocs et de l'agenda |
| `philibert.py` | Philibert, l'iguane : temps qui passe, jauges, santé, vétérinaire, évolution, boutique, mini-jeux (règles : [PHILIBERT.md](PHILIBERT.md)) |
| `static\js\philibert*.js`, `static\philibert.css` | Philibert en haut de la page, son dessin, son île et ses mini-jeux (l'île n'est chargée qu'à sa première ouverture) |
| `static\js\recherche.js` | Recherche rapide (Ctrl+K) |
| `static\js\menus.js` | Menus de la barre du haut : gardés entiers dans la fenêtre |
| `profiles.py` | Profils visuels : lecture du dossier `profils\`, vérification et nettoyage du CSS, import et export .zip |
| `valider_profil.py` | Vérifie un dossier ou un .zip de profil et explique les erreurs |
| `profils\` | Les profils visuels ; `FORMAT.md` (le format), `_modele\` (modèle à copier) |
| `config.example.json`, `deck.example.json` | Modèles sans aucune donnée réelle |
| `outils\LibreHardwareMonitor.config` | Réglages copiés dans LibreHardwareMonitor (serveur web local, port 8085) |

## config.json

Créé par l'assistant de configuration.

- `discord` : `enabled`, `user_id`, `alert_channel_id`. Le jeton du bot est rangé dans le gestionnaire
  d'identifiants de Windows au démarrage (`token_windows: true` dans `config.json`, `token` vide) ; si le
  gestionnaire est indisponible, il reste dans `token`.
- `alerts` (réglé dans ⚙ Réglages → Alertes) : seuils des alertes, `null` pour en désactiver une — `cpu_temp`, `gpu_temp` (°C), `ram_percent`, `disk_percent` (%),
  `cooldown_minutes` (une alerte par type au plus toutes les X minutes), `check_seconds`.
- `agenda` : `rappels_minutes` (délais des rappels par défaut, en minutes), `heure_reference` (heure des
  rappels pour les évènements sans heure et les anniversaires), `rappels_discord` (`true` / `false`).
- `deck` : `password_hash` (empreinte PBKDF2 du mot de passe : le mot de passe lui-même n'est jamais
  enregistré), `rate_limit_per_minute`.
- `google_agenda` (réglé dans ⚙ Réglages → Google Agenda) : `client_id`, `agenda` (`primary` = agenda
  principal), `cible` (`google` / `nexus` : où vont les nouveaux évènements), `rappels`, `intervalle_minutes`.
  Le code secret du client et le jeton de Google sont dans le gestionnaire d'identifiants de Windows
  (`client_secret` / `jeton` seulement s'il est indisponible).

Sans `config.json`, NEXUS démarre quand même (deck et bot désactivés) et l'indique dans la fenêtre noire.

## Autres réglages

- Seuils des alertes : ⚙ Réglages → Alertes. Température et place libre des disques : dictionnaire `ALERTS` en haut
  de `stats.py`.
- Port de NEXUS (8000) : `PORT` en haut de `app.py`. Port de LibreHardwareMonitor (8085) : `LHM_URL`
  dans `stats.py` et `outils\LibreHardwareMonitor.config`.
- Mode jeu : détection automatique des jeux, panel allégé pendant les parties ; option de changement
  de plan d'alimentation (désactivée par défaut) dans l'onglet PC. Carte « Mode jeu » : **⏸ Désactiver le
  mode jeu** (le panel ne s'allège plus ; la détection continue pour les statistiques, retenu au
  redémarrage) / **▶ Réactiver** ; **✖ Ce n'est pas un jeu** met le programme détecté dans les exceptions.
  Les surcouches (Epic EOSOverlayRenderer, Steam, NVIDIA…) ne sont jamais prises pour des jeux.
- Versions : bouton **vX.Y.Z** en haut (notes de version), sauvegarde automatique dans `versions\`,
  retour arrière avec `restaurer_version.bat` (les 8 versions les plus récentes sont gardées ; les sauvegardes
  faites avant une mise à jour en ligne, dans `sauvegardes-maj\`, sont gardées par 3). Mises à jour en ligne : voir [Mises à jour](UTILISATION.md#mises-à-jour).
- Tiers : polices et bibliothèques, voir [THIRD_PARTY.md](../THIRD_PARTY.md).

## Construire l'application Windows et le portable

Prérequis : Python 3.11 ou 3.12, **Inno Setup 6** pour l'installeur (`winget install JRSoftware.InnoSetup`),
Internet au premier build. Facultatif : gitleaks (`winget install Gitleaks.Gitleaks`).

Une seule commande (ou double-clic sur **`Creer-NEXUS-Portable.bat`**, qui l'appelle) :

```bat
py -3.12 outils\build.py
```

Elle prépare l'environnement de build `.venv-build` (dépendances réinstallées seulement si un `requirements*.txt`
change), nettoie `dist\`, lance le lint (`ruff check`, `ruff format --check`), les tests, l'audit (`pip-audit`,
`gitleaks`), puis fabrique `NEXUS.exe` (PyInstaller, mode dossier : démarrage plus rapide qu'un fichier unique),
le teste au démarrage, construit `NEXUS-X.Y.Z-Setup.exe` (Inno Setup) et `NEXUS-Portable-X.Y.Z.zip`, avec leurs
`.sha256` et `SHA256SUMS.txt`. Options : `--sans-tests`, `--sans-audit`, `--sans-installeur`, `--sans-portable`,
`--sans-lhm`. LibreHardwareMonitor (MPL-2.0) est téléchargé une fois dans `build\tiers\` (version et empreinte
SHA256 fixées dans `outils\build_native.py`) et livré avec l'installeur (option cochée) et le portable.

Le dépôt GitHub à surveiller pour les mises à jour (remote `origin`, ou `--depot proprietaire/nom`) est embarqué
dans l'exe : une installation sait donc toute seule où chercher ses mises à jour. Sur chaque tag `v*`, la CI
(`.github/workflows/build-native.yml`) refait tout sous Windows et publie l'installeur et le portable s'ils manquent.

Tests : `python outils\tests\run_all.py` (`--couverture` pour la couverture, `.coveragerc`).

## Signature de code

L'exe et l'installeur ne sont **pas signés** : seule leur empreinte SHA-256 est vérifiée (publiée avec chaque
release, contrôlée par la mise à jour intégrée). Conséquences : Windows SmartScreen affiche « Windows a protégé
votre ordinateur » au premier lancement d'un fichier téléchargé (*Informations complémentaires → Exécuter quand
même*), et certains antivirus peuvent se méfier d'un exe PyInstaller non signé (faux positifs possibles).

L'étape est prête mais désactivée par défaut. Avec un certificat Authenticode (« code signing », payant ; les
certificats EV suppriment l'avertissement SmartScreen tout de suite, les certificats OV après un temps de
réputation) :

- en local : `py -3.12 outils\build.py --pfx C:\chemin\certificat.pfx` (mot de passe dans la variable
  `NEXUS_PFX_PASSWORD`) ou `--thumbprint <empreinte>` pour un certificat du magasin Windows ; il faut `signtool`
  (Windows SDK). L'exe est signé avant d'être mis dans l'installeur, puis l'installeur est signé ;
- en CI : secrets GitHub `WINDOWS_CERT_PFX_BASE64` (fichier .pfx en base64) et `WINDOWS_CERT_PFX_PASSWORD` ;
- pour signer après coup : `outils\sign_native.ps1`.

Une fois les releases signées, `mises_a_jour.signature` peut passer à `requise` (et `mises_a_jour.certificat` à
l'empreinte SHA1 du certificat) : la mise à jour intégrée refusera alors tout installeur non signé ou signé par
quelqu'un d'autre.

## Publier une version

Le fichier `VERSION` est la source de vérité, `CHANGELOG.md` suit le format *Keep a Changelog*.

1. Note les changements sous `## [Non publié]` dans `CHANGELOG.md` et commite-les.
2. Lance `.venv\Scripts\python.exe outils\release.py correctif --titre "…"` (ou `mineur`, `majeur`, ou un numéro précis).
   Il vérifie que l'arbre Git est propre, lance les tests, `valider_profil.py --tous` et la détection de
   secrets, fait avancer `VERSION`, date la section du CHANGELOG, commite, crée le tag `vX.Y.Z`, fabrique
   `dist\NEXUS-X.Y.Z.zip` (code seulement : ni `data\`, ni configuration réelle, ni journaux, sauvegardes ou
   références) et son `.sha256`, pousse, puis publie la release avec `gh release create`.
   `--sans-publier` s'arrête avant l'envoi.
   Il construit aussi **l'installeur** `NEXUS-X.Y.Z-Setup.exe` (+ `.sha256`), joint à la même release : c'est
   lui que les applications installées téléchargent pour se mettre à jour. Le ZIP portable part dans une
   pré-release `portable-X.Y.Z` à part (jamais dans `vX.Y.Z` : les versions source prennent le dernier `.zip`
   de la release). Il faut `.venv-build` (lancer une fois `Creer-NEXUS-Portable.bat`) et Inno Setup 6 ;
   `--sans-natif` publie seulement l'archive source, mais les applications installées ne pourront alors pas
   se mettre à jour vers cette version.
3. GitHub Actions relance tests, lint, validation des profils et détection de secrets à chaque push et
   pull request (`.github/workflows/ci.yml`) ; sur un tag `v*`, `release.yml` refabrique l'archive et son
   SHA256 et les joint à la release si elle ne les a pas.

## Partager NEXUS avec quelqu'un

Double-clic sur **`preparer_partage.bat`**. Il crée `partage\NEXUS-x.y.z.zip`, une copie **sans
aucune donnée personnelle** : il ne prend que le code et les fichiers d'exemple, puis vérifie la
copie et annule tout s'il y trouve un de tes secrets (jeton, mot de passe, ID Discord, nom
d'utilisateur Windows, nom du PC, chemins personnels, noms d'appareils). Envoie ce zip : la
personne suit [l'installation de la version source](INSTALLATION.md#version-source).

Plus simple encore : envoie le lien de la page **Releases** et dis de prendre `NEXUS-x.y.z-Setup.exe`
(installation en un clic, mises à jour automatiques).

La liste de ce qui ne doit jamais être partagé est dans **`NE_PAS_PARTAGER.md`**.
