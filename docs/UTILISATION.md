# Utiliser NEXUS

[← Retour au README](../README.md) · Profils visuels : [PROFILS.md](PROFILS.md) · Un souci : [DEPANNAGE.md](DEPANNAGE.md)

- [Au quotidien](#au-quotidien)
- [Recherche rapide](#recherche-rapide)
- [Alertes](#alertes)
- [Sauvegardes](#sauvegardes)
- [Média : lecture en cours](#média--lecture-en-cours)
- [Agenda : évènements, anniversaires, rappels](#agenda--évènements-anniversaires-rappels)
- [Souvenirs, statistiques personnelles, journal](#souvenirs-statistiques-personnelles-journal)
- [Santé, journal d'activité, processus, focus](#santé-journal-dactivité-processus-focus)
- [Stream deck](#stream-deck)
- [Accès depuis le téléphone](#accès-depuis-le-téléphone)
- [Réorganiser l'interface (toutes les catégories)](#réorganiser-linterface-toutes-les-catégories)
- [Tailles de l'interface](#tailles-de-linterface)
- [Unité des débits réseau](#unité-des-débits-réseau)
- [Mises à jour](#mises-à-jour)
- [Philibert, l'iguane de NEXUS](#philibert-liguane-de-nexus)

## Au quotidien

*Application Windows et portable : NEXUS s'ouvre dans sa propre fenêtre ; fermer la fenêtre le laisse tourner près
de l'horloge (clic droit sur l'icône → **Quitter NEXUS** pour l'arrêter). Le reste de cette section concerne la
version source.*

- **Ouvrir NEXUS :** double-clic sur le raccourci **NEXUS** du Bureau (ou sur `lancer.bat`).
  NEXUS tourne en arrière-plan, **sans fenêtre noire** : son **icône** apparaît près de l'horloge et le
  navigateur s'ouvre tout seul sur `http://127.0.0.1:8000`. Clique sur **NEXUS** pour entrer.
- **L'icône près de l'horloge** (si elle est cachée : la petite flèche ^) : clic = ouvrir NEXUS ; clic droit
  = **Redémarrer NEXUS**, **Ouvrir le journal** (les messages du serveur, `logs\nexus.log`), **Quitter NEXUS**.
  Survole-la pour voir son état (en marche, mise à jour en cours…). Si le serveur plante, elle le relance
  toute seule (5 fois d'affilée au plus, puis une notification).
- **Fermer NEXUS :** clic droit sur l'icône → **Quitter NEXUS**.
- **Dépanner avec l'ancienne fenêtre noire :** `lancer.bat console` (messages du serveur en direct).
- **Changer le mot de passe ou Discord :** `configurer.bat`, puis clic droit sur l'icône → Redémarrer NEXUS.
- **Changer de mode :** bouton **◐** en haut (Terminal rouge / Sentinelle orange et bleu).
- **Changer de profil visuel :** bouton **🎨** en haut (voir [PROFILS.md](PROFILS.md)).
- **Mettre à jour :** remplace les fichiers par ceux d'une version plus récente **sans toucher** à
  `config.json`, `deck.json` et au dossier `data\` (tes réglages et tes données).

## Recherche rapide

**Ctrl+K** (ou le bouton **🔍** en haut, aussi sur le téléphone) ouvre une barre de recherche : tape le nom d'un jeu,
d'une appli, d'une page ou d'un réglage, choisis avec ↑ et ↓, puis **Entrée**. Les accents ne comptent pas.

## Alertes

**⚙ Réglages → Alertes** (depuis le PC) : coche les alertes que tu veux et choisis à partir de quelle valeur elles se
déclenchent. Par défaut : processeur 85 °C, carte graphique 83 °C, mémoire 92 %, disque 95 %. Tu choisis aussi le délai
entre deux rappels (30 min par défaut).

- Les mêmes valeurs servent au bandeau en haut de la page, aux notifications Windows et à Discord.
- Dans le bandeau, l'alerte devient « critique » un peu au-dessus de ta valeur (5 °C pour le processeur, 4 °C pour la
  carte graphique, 4 % pour la mémoire, 2 % pour un disque).
- L'alerte du disque se déclenche aussi quand il reste moins de 10 Go.
- **Ignorer** cache une alerte jusqu'à la prochaine ouverture de NEXUS ou son prochain démarrage ; elle revient si le
  souci persiste.

## Sauvegardes

NEXUS copie tes données **une fois par jour** et garde les **7 dernières copies**, dans le dossier `sauvegardes\` à côté
de `data\`. Rien à faire : la copie se fait une minute après le démarrage.

- **Restaurer :** ⚙ Réglages → **Sauvegardes** → **Restaurer** à côté de la date voulue (depuis le PC). Tes données
  actuelles sont copiées juste avant : tu peux donc revenir en arrière.
- **Copier maintenant** fait une copie tout de suite (les 3 dernières sont gardées).
- **Ce qui est copié :** journal, souvenirs et photos, agenda, statistiques, Philibert, lanceur, Deck et `jeux.json`.
- **Ce qui ne l'est pas :** la configuration, les mots de passe et jetons, les téléphones appairés, tes évènements Google.
- Les photos ne prennent pas de place en plus tant que le disque est en NTFS (le cas normal sous Windows).
- Ce que tu effaces dans NEXUS reste dans les copies jusqu'à leur remplacement.
- Ces copies sont **sur le même disque** : contre une panne, copie de temps en temps le dossier `sauvegardes\` ailleurs.

## Média : lecture en cours

L'onglet **Média** affiche et pilote (⏮ ⏯ ⏭, clic sur la barre pour avancer) tout ce qui joue dans le panneau
multimédia de Windows :
- **applications** : Spotify, Deezer, Apple Music, iTunes, Tidal, Amazon Music, Qobuz, VLC, foobar2000, MusicBee,
  AIMP, Winamp, le Lecteur multimédia de Windows, Plex… ;
- **tous les navigateurs** : Opera GX, Opera, Chrome, Edge, Firefox (et LibreWolf, Waterfox, Floorp, Zen…),
  Brave, Vivaldi, Arc, Yandex… — avec le site deviné quand la page l'indique (Deezer, YouTube, SoundCloud…).

Les boutons réagissent au clic, sans attendre l'application, et l'écran suit les changements (piste suivante
lancée depuis Spotify, pause depuis le clavier…) dès que Windows les signale. Deezer, Apple Music, Tidal… sont
comptés en « Musique » dans les statistiques, même dans un navigateur.

**Playlists Spotify :** la carte **Playlists** de l'onglet Média.
- **Tout compte (gratuit compris)** : colle le lien de partage d'une playlist, d'un album ou d'un artiste
  (Spotify : ⋯ → Partager → Copier le lien) → **+ Ajouter**. Un clic sur le raccourci l'ouvre dans l'appli Spotify
  du PC (ou dans le navigateur si l'appli n'est pas installée).
- **Compte Premium** : ⚙ Réglages → **Spotify** relie ton compte ; toutes tes playlists s'affichent, un clic les lance
  directement sur le PC (NEXUS ouvre l'appli Spotify si besoin). Mise en place unique (5 minutes, ta propre appli sur
  developer.spotify.com, gratuit) : [SPOTIFY.md](SPOTIFY.md).

Ça marche aussi depuis le téléphone : la musique part sur le PC. L'accès donné par Spotify est rangé dans le
gestionnaire d'identifiants de Windows ; la liaison du compte ne se règle que depuis le PC.

## Agenda : évènements, anniversaires, rappels

**Ajouter :** onglet **Agenda** → clique sur un jour du calendrier → remplis le formulaire de la fenêtre du
jour (titre, date, heure, durée en minutes, description, répétition, date de fin, rappels) → **Ajouter**.
Sans heure, l'évènement dure toute la journée. Coche **🎂 C'est un anniversaire** pour un anniversaire :
il revient chaque année, toute la journée, avec l'âge si tu donnes l'année de naissance.

**Modifier ou supprimer :** dans la fenêtre du jour, **✎** sur l'évènement (le formulaire se remplit) puis
**Enregistrer**, ou **✕** pour supprimer. Si l'évènement se répète (un anniversaire aussi), NEXUS demande :

| Choix | Effet |
|---|---|
| **Cet évènement seulement** | seule cette date change (ou disparaît) ; toutes les autres restent comme avant |
| **Cet évènement et les suivants** | la série s'arrête la veille ; une nouvelle série commence à cette date avec tes changements. Le passé ne bouge pas |
| **Tous les évènements de la série** | toute la série change (ou est supprimée). Changer la date décale toutes les occurrences |

La répétition elle-même (tous les jours, semaines…) ne se change pas pour une seule date : choisis l'un des
deux autres. Les champs mal remplis (date impossible, durée négative…) sont signalés en rouge sous le champ.

**Fêtes et jours fériés :** le calendrier affiche tout seul les 11 jours fériés français (numéro du jour en
couleur, comme un calendrier papier) et les dates classiques : Épiphanie, Chandeleur, Saint-Valentin, Mardi
gras, Pâques, Pentecôte, fêtes des mères, pères et grands-parents, Fête de la musique, Halloween, réveillon,
Saint-Sylvestre et changements d'heure. Les dates mobiles (Pâques, Ascension, fête des mères…) sont calculées
sur ton PC, sans connexion. Le menu en haut du calendrier choisit **Fêtes et jours fériés**, **Jours fériés
seulement** ou **Sans les fêtes** (retenu sur cet appareil). Ce ne sont pas des évènements : pas de rappel.

**Rappels :** par défaut, 1 h puis 30 min avant chaque évènement. Ils s'affichent dans le panel (bannière en
haut à droite, avec un petit son), en notification Windows si les notifications sont activées, et sur Discord
si le bot est configuré. Ils sont calculés par NEXUS même si aucune page n'est ouverte.
- **Pour un évènement :** dans le formulaire, « Rappels » → **Personnalisés** → par exemple `1440, 60, 10`
  (1 jour, 1 h et 10 min avant). Vide = aucun rappel.
- **Pour tous :** dans `config.json`, section `agenda` :
  ```json
  "agenda": { "rappels_minutes": [60, 30], "heure_reference": "09:00", "rappels_discord": true }
  ```
  `heure_reference` sert de « début » aux évènements sans heure et aux anniversaires (rappels à 08:00 et
  08:30 avec les valeurs par défaut). Relance NEXUS après une modification.
- **Son :** ⚙ Réglages → Rappels de l'agenda → « Jouer un son à chaque rappel » (par appareil), et **♪ Tester le son**.
- Un rappel n'est jamais envoyé deux fois, même si NEXUS redémarre. Si NEXUS était fermé à l'heure d'un
  rappel, il envoie au redémarrage le plus récent rappel manqué, si l'évènement n'a pas encore commencé.
  Un évènement créé 45 min avant son début ne reçoit que le rappel de 30 min. Si tu changes l'heure d'un
  évènement, ses rappels sont recalculés.

**Google Agenda (dans les deux sens) :** ⚙ Réglages → **Google Agenda**. Une fois relié, l'Agenda affiche
aussi les évènements de ton Google Agenda (bord bleu, pastille **G**, lien **↗** vers Google) et le formulaire
propose **Agenda : Google Agenda / NEXUS (sur ce PC seulement)**. Les évènements déjà dans NEXUS partent
tout seuls dans Google Agenda puis sont retirés de NEXUS, sans doublon (case « Envoyer automatiquement… », sauf
ceux gardés « sur ce PC seulement »). Créer, modifier (une occurrence, les suivantes, toute la série) ou
supprimer un évènement Google depuis NEXUS le change dans Google Agenda ; les changements faits dans Google
arrivent toutes les 10 minutes (réglable) ou tout de suite avec **⟳ Relire**, sous le calendrier. Les invitations
et les anniversaires de tes contacts sont en lecture seule. Les rappels de NEXUS (bannière, Discord) marchent
aussi pour les évènements Google. Mise en place unique (10 minutes, ton propre identifiant client sur Google
Cloud, gratuit) : [GOOGLE_AGENDA.md](GOOGLE_AGENDA.md). Le code secret et l'accès donné par Google
sont rangés dans le gestionnaire d'identifiants de Windows ; les réglages ne se changent que depuis le PC.

**Déplacer et redimensionner les fenêtres :** comme dans toutes les catégories, voir
[Réorganiser l'interface](#réorganiser-linterface-toutes-les-catégories).

**Ancien format :** au passage au format actuel, l'agenda d'avant est copié dans
`data\backups\agenda-avant-format2-….json` avant d'être converti. Les anniversaires deviennent des
évènements « toute la journée » (l'ancienne heure est gardée dans le fichier, champ `ancienne_heure`).

## Souvenirs, statistiques personnelles, journal

Ces trois catégories gardent tout **sur ce PC**, dans `data\` : les photos dans `data\souvenirs\`, et le
reste dans la base `data\nexus.db`. Rien n'est envoyé sur Internet, et le bot Discord n'y a pas accès.
Une nouvelle installation démarre avec les trois catégories vides (et des dispositions par défaut propres).
Les notes du mur et sa disposition sont dans la base, jamais dans l'export d'un profil visuel ni dans la
copie à partager ; le bot Discord ne lit ni les notes, ni les photos, ni les dispositions, ni le détail des
statistiques. Avant chaque mise à jour de la base, une copie est faite dans `data\backups\`.

### Souvenirs (mur de photos)

- **Ajouter des photos :** onglet **Souvenirs** → glisse tes photos sur le cadre « Ajouter des photos », ou
  touche-le pour les choisir. Ça marche aussi depuis le **téléphone**, quand l'accès téléphone est activé :
  la galerie ou l'appareil photo s'ouvre. Choisis le jour du souvenir (aujourd'hui par défaut) et, si tu
  veux, une légende.
- Formats : **JPG, PNG, WebP**, 25 Mo maximum. Le vrai contenu du fichier est vérifié.
- **Métadonnées :** par défaut, NEXUS retire les informations cachées de la photo (appareil, date de prise
  de vue, **position GPS**). Coche « Garder les métadonnées » pour conserver le fichier d'origine tel quel.
- **Naviguer :** flèches ◀ ▶, « Aujourd'hui », choix d'une date, calendrier du mois (les jours avec des photos
  sont numérotés), frise des derniers jours. **Ce jour-là** montre la même date les années précédentes.
  **▶ Diaporama** fait défiler au hasard tes anciens souvenirs.
- Sur une photo : **✎** pour la légende, **📅** pour la déplacer vers un autre jour, **🗑** pour la supprimer du PC.

**Réorganiser le mur (chaque jour a le sien) :**
- **Déplacer** une photo ou une note : attrape sa poignée **⠿** en haut et fais-la glisser (à la souris, tu
  peux aussi glisser la photo elle-même ; un simple clic l'agrandit toujours).
- **Redimensionner :** coin **◢** en bas à droite (taille minimale et maximale pour rester lisible).
- Le dernier élément touché **passe devant** : photos et notes peuvent se superposer volontairement.
  Un aimant léger les aligne sur une grille ; garde **Alt** enfoncée pour le couper.
- **Au clavier :** Tab jusqu'à la poignée ⠿, puis flèches = déplacer, Maj + flèches = redimensionner.
- La disposition est **enregistrée par jour** : revenir sur un ancien jour affiche le mur exactement comme tu
  l'avais arrangé. Un jour jamais arrangé reçoit une grille propre ; une photo ajoutée se range sous les autres.
- **▦ Réorganiser automatiquement** remet le mur du jour en grille ; **↶ Annuler la dernière modification**
  revient en arrière (déplacements, tailles, rangement), tant que la page reste ouverte.
- Sur le **téléphone**, le même mur s'affiche réduit (jamais sous 55 %) ; s'il est plus large que l'écran,
  il défile de côté dans son cadre. Les poignées y sont plus grandes.

**Ajouter une note (post-it) :** bouton **＋ Ajouter une note** : une note sans photo apparaît sur le mur du
jour affiché, déjà ouverte en **édition** : écris directement dessus, c'est **enregistré pendant que tu écris**.
En édition, en bas de la note : **✓** pour terminer, **🎨** pour les couleurs, la **police**, **A− / A+** pour la
taille du texte, **📌** pour l'épingler et **🗑** pour la supprimer.
- **🎨 Couleurs :** 16 **fonds** (6 pastels accordés au mode et au profil visuel, 6 pastels fixes — menthe, ciel,
  lavande, corail, sable, blanc — et 4 papiers foncés — kraft, ardoise, nuit, bordeaux) et 9 couleurs
  d'**écriture** (automatique = foncée sur fond clair, claire sur fond foncé ; noir, sépia, bleu marine, bordeaux,
  vert forêt, violet, blanc, or).
- **Police :** celle du thème, les titres du thème (Uncial pour Dés du destin, Cinzel pour Pluie d'étoiles…), ou
  une police de Windows : sans empattement, avec empattement, manuscrite, plume, feutre, machine à écrire,
  élégante (sur un téléphone qui ne l'a pas : une police proche).
Une fois terminée (**✓**, **Échap**, **Ctrl + Entrée** ou un clic ailleurs), la note n'affiche plus que son texte
et un petit **✎** dans l'angle en haut à droite : un clic dessus (ou un double-clic sur le texte) la rouvre en
édition, avec toutes les options. Elle se déplace et se redimensionne comme une photo.
- **Note épinglée :** la même note s'affiche aussi sur tous les jours **suivants** (« 📌 depuis le … »). La
  modifier la change partout ; chaque jour garde sa propre place pour elle. Désépinglée, elle ne reste que
  sur son jour d'origine. La supprimer depuis n'importe quel jour la supprime partout (NEXUS te prévient).

### Statistiques personnelles

NEXUS mesure toutes les 10 s, sans ralentir les jeux :
- le temps actif et inactif, d'après le dernier évènement clavier ou souris ; un jeu au premier plan compte
  comme actif, pour la manette ;
- tes sessions, du début à la fin ;
- le temps par jeu, par appli et par catégorie ;
- la charge CPU et GPU, par heure ;
- la consommation électrique estimée, par heure et par appli ;
- la température du processeur et de la carte graphique, par heure et par jeu.

L'onglet **Statistiques** affiche aujourd'hui, 7 jours ou 30 jours : camembert par catégorie, classement des
jeux, activité par heure ou par jour, et pics de CPU et GPU.

**Consommation estimée :** sur 24 heures, 7 ou 30 jours, le total en kWh, la part du processeur et de la carte
graphique, et la consommation de chaque jeu ou appli. Les watts du processeur (LibreHardwareMonitor) et de la carte
graphique sont mesurés ; le reste du PC est une valeur fixe (50 W, réglable). L'écran n'est pas compté, ni le temps où
NEXUS ne tourne pas. La consommation du moment va à l'appli au premier plan ; celles qui ne sont pas dans `jeux.json`
sont regroupées dans « Autres applis ». **Coût en euros** : à activer dans ⚙ Réglages → **Statistiques**, avec le prix
du kWh de ta facture.

**Températures :** choisis la durée dans la carte : 1, 5, 12 ou 24 heures, 7 ou 30 jours. La courbe montre le maximum de
chaque minute (1 h), de 5 ou 10 minutes (5 h et 12 h), de chaque heure ou de chaque jour, pour le processeur et la carte
graphique, puis le maximum et la moyenne pour chaque jeu. Un trou dans la courbe veut dire « pas de mesure ». La
température du processeur demande LibreHardwareMonitor.

**Consulter un ancien jour :** cadre **Détail du jour**, sous le graphique. Choisis le jour avec ◀ ▶, le
calendrier (champ date) ou **en cliquant sur une barre** de « Activité par jour » (7 ou 30 jours) ;
« Aujourd'hui » y revient. Tu y vois l'heure de début et de fin, le temps actif et inactif, une **frise par
heure** (barres = temps actif, trait = charge CPU), la charge moyenne et les pics CPU et GPU, et le temps par
catégorie, par jeu, en musique et médias, et par appli. Un jour sans mesure l'indique clairement.

**Seuls des noms de processus et des durées sont enregistrés :** jamais de titre de fenêtre, d'historique de
navigation, de frappe ni de contenu d'écran.

**Configurer `jeux.json`** (créé au premier lancement à partir de `jeux.example.json`, à la racine de NEXUS) :

```json
{ "processus": {
    "valorant-win64-shipping.exe": { "nom": "Valorant", "categorie": "jeu" },
    "spotify.exe": { "nom": "Spotify", "categorie": "musique" } } }
```

- La clé est le nom du **.exe**, en minuscules ; tu le trouves dans le Gestionnaire des tâches, onglet Détails.
- Catégories : `jeu`, `musique`, `video`, `navigation`, `travail`, `autre`.
- Les changements sont pris en compte dans la minute, sans relancer NEXUS.
- Les jeux reconnus par le mode jeu sont comptés même s'ils ne sont pas dans la liste.
- **Jeux Java** (`java.exe` / `javaw.exe`) : le nom du processus ne dit pas quel jeu tourne. NEXUS regarde
  son dossier et sa ligne de commande (sans les enregistrer) : **Wakfu** et **Minecraft** sont reconnus ; une
  autre appli Java n'est pas comptée comme un jeu.
- Comment chaque catégorie est comptée :
  - **jeu :** tant qu'il tourne ;
  - **musique et vidéo :** seulement quand Windows indique qu'une lecture est en cours ;
  - **autres catégories :** quand l'appli est au premier plan et que tu es actif ;
  - **avec `"mode": "ouverte"` :** tant que l'appli est **ouverte** (même en arrière-plan) **et** que tu es actif
    (rien pendant l'inactivité).

**Déclarer une appli de travail (ex. Claude) :** ajoute une ligne dans `jeux.json` :

```json
"claude.exe": { "nom": "Claude", "categorie": "travail", "mode": "ouverte" },
"notion.exe": { "nom": "Notion", "categorie": "travail", "mode": "ouverte" }
```

`claude.exe` est le vrai nom du processus de l'application de bureau Claude (vérifié dans le Gestionnaire
des tâches) ; il est déjà dans `jeux.json`. La ligne Notion est un exemple à adapter : remplace-la par le .exe
de ton appli. **Limite :** NEXUS ne voit que les **applications installées**. Claude utilisé dans un
**onglet du navigateur** n'est pas détectable : il faudrait lire les titres des fenêtres, ce que NEXUS ne
fait jamais. Ce temps-là compte en « navigation ».

**Mettre en pause :** bouton **⏸ Mettre en pause** (puis ▶ Reprendre). **Conservation :** liste « Garder »,
de 30 jours à 5 ans ; les données plus anciennes sont effacées toutes seules. **Tout effacer :**
**🗑 Tout effacer**, puis tape `EFFACER` pour confirmer.

### Journal quotidien

- Chaque jour : une **humeur**, des **activités** à cocher et un texte libre. Tout est **enregistré
  pendant que tu écris** (« enregistré ✔ »).
- **Naviguer :** flèches, « Aujourd'hui », choix d'une date, **vue mois** (l'humeur de chaque jour écrit),
  **recherche** dans les textes. Les anciennes entrées se relisent et se modifient.
- **Activités proposées :** dans `config.json`, section `journal` → `activites` (liste de
  `{"emoji": "🎮", "nom": "Jeu"}`). Relance NEXUS après une modification.
- **Mot de passe :** coche « Demander le mot de passe du panel pour ouvrir le Journal » (c'est le mot de
  passe du stream deck). Le Journal se reverrouille après 15 min sans activité ; 🔒 le reverrouille tout de suite.
- **Exporter :** boutons **⤓ Markdown** et **⤓ Texte** : le fichier est téléchargé sur l'appareil qui le demande.
- **Visage du jour :** en haut à droite du jour, l'humeur en grand, avec les émojis des activités cochées en
  petit autour (en arc, ou en cercle s'il y en a beaucoup). Au-delà de 8 activités, un **+N** donne la liste
  au survol (au doigt : touche-le). La **vue mois** montre le même visage en plus petit (4 activités, puis +N).
- La vue mois est plus grande par défaut et suit la taille de son cadre : agrandis-le avec le coin ◢.

## Santé, journal d'activité, processus, focus

- **✚ Santé** (en haut, ou lien du sommaire) : l'état de chaque partie de NEXUS (serveur, bot Discord,
  LibreHardwareMonitor, carte graphique, suivi des statistiques, lecture en cours, mises à jour, base, disque,
  téléphone) et les dernières erreurs du serveur. Une pastille orange ou rouge s'allume sur le bouton quand quelque
  chose ne va pas : c'est le premier endroit à regarder quand un bloc ne s'affiche plus.
- **Journal d'activité** (2e onglet de la fenêtre Santé) : chaque action sensible avec l'heure et l'appareil :
  boutons et connexions du deck, mises à jour, appairage ou refus d'un appareil, fermeture d'un processus,
  sessions de focus. Gardé sur ce PC (`data\activite.jsonl`), jamais de mot de passe ni de jeton dedans.
- **PC → Processus → ▤ Classement** : tous les programmes, du plus gourmand au moins gourmand (processeur ou
  mémoire), avec un champ de **recherche** et **✖ Fermer** (confirmation demandée ; comme « Fin de tâche » ;
  Entrée ferme le programme quand il ne reste qu'un résultat). Les processus vitaux de Windows et
  NEXUS lui-même sont protégés, et la fermeture n'est possible que depuis le PC.
- **⏱ Focus** : minuteur Pomodoro (25 min de travail / 5 min de pause, pause longue toutes les 4 séances, tout est
  réglable). Le temps de travail compte dans **Travail** de tes statistiques, même si tu lis sans toucher au PC.
  Une session oubliée s'arrête toute seule après 2 h sans clavier ni souris (plus si tes séances sont longues), ou si
  le PC est resté éteint ou en veille plus de 30 min.
  Option « profil sobre » : le profil Ardoise s'applique pendant la session, puis ton profil revient.

## Stream deck

Boutons dans `deck.json` (créé à partir de `deck.example.json`), modifiables dans l'onglet Deck
(**✎ Modifier**). Types d'actions en liste fermée :

| Type | Paramètres |
|---|---|
| `app` | `path` : chemin complet d'un `.exe`, `.lnk` ou `.url` ; `args` : liste optionnelle |
| `url` | `url` : adresse `http(s)://` |
| `media` | `key` : `play_pause`, `next`, `prev`, `volume_up`, `volume_down`, `mute` |
| `lock` | aucun (verrouille la session Windows) |
| `script` | `name` : fichier `.bat`, `.cmd`, `.ps1` ou `.py` du dossier `actions\` |
| `power` | `op` : `shutdown`, `restart` (après 15 s), `sleep` — confirmation obligatoire |

Le navigateur n'envoie que l'identifiant du bouton ; l'action est lue dans `deck.json`, vérifiée, et
chaque exécution est notée dans `logs\deck.log`.

## Accès depuis le téléphone

Désactivé par défaut. Bouton **📱 Téléphone** sur le PC → autoriser → scanner le QR code avec le
téléphone (même Wi-Fi).

- **Version source** : Windows demande d'autoriser Python sur les **réseaux privés** : accepte (une fois de plus
  après le passage au Python privé de NEXUS : c'est un autre `python.exe`, celui de `runtime\`).
- **Application Windows et portable** : si le pare-feu bloque, la fenêtre 📱 Téléphone l'indique et propose
  **Autoriser dans le pare-feu** (confirmation administrateur Windows). La règle porte sur le port de NEXUS
  (8765 par défaut), pas sur un programme : elle reste valable si le dossier portable est déplacé.
- L'adresse change d'une version à l'autre (source : port 8000, application/portable : 8765) : un téléphone
  appairé sur une version doit être appairé à nouveau sur l'autre.

- **Appli Android** (sans navigateur, plein écran) : `android\` construit `NEXUS-Android-x.y.z.apk` (≈ 50 Ko,
  seule permission : Internet). Installation et construction : [android/LISEZMOI.md](../android/LISEZMOI.md).

Seuls les appareils appairés passent ; les adresses Internet sont toujours refusées. Chaque nouvel appairage
s'affiche en **notification sur le PC** (et sur Discord si le bot est configuré) : si ce n'est pas toi,
📱 Téléphone → **Révoquer**. Un appareil qui ne s'est **pas connecté depuis 90 jours est oublié tout seul** (vieux
téléphone vendu ou perdu) : il suffit de l'appairer à nouveau. Les deux sont notés dans le journal d'activité.

## Réorganiser l'interface (toutes les catégories)

Dans **chaque catégorie** (Sommaire, PC, Média et mélangeur, Deck, Lanceur, Réseau, Statistiques, Agenda,
Souvenirs, Journal), chaque bloc se déplace et se redimensionne, avec le même fonctionnement partout :
- **Déplacer :** attrape le bloc par son **titre** (ou par la poignée **⠿** des blocs sans titre) et fais-le glisser.
- **Redimensionner :** coin **◢** en bas à droite. Taille minimale pour rester lisible.
- **Au clavier :** Tab jusqu'au titre du bloc, puis **flèches** = déplacer, **Maj + flèches** = redimensionner
  (Ctrl : pas fin).
- **Pas de chevauchement accidentel :** un aimant léger aligne les blocs sur une grille et sur les bords des
  autres (Alt : sans aimant) ; un bloc posé sur un autre pousse celui-ci vers le bas. (Seul le mur des
  souvenirs permet de superposer exprès.)
- **Jamais de barre de défilement sur les pages aux valeurs qui bougent** (Sommaire, PC, Média, Réseau,
  Statistiques) : un bloc trop petit pour son contenu (police plus grande d'un profil, ligne en plus…) grandit
  tout seul à la taille du contenu et pousse les blocs du dessous. Il ne peut pas être réduit sous son contenu.
- Tant que tu ne bouges rien, chaque catégorie garde sa mise en page d'origine.
- La disposition est retenue **par catégorie, sur cet appareil** (le PC et le téléphone ont chacun la leur)
  **et par mode** (Terminal et Sentinelle ont chacun la leur).
- **Bouton de verrouillage** (en haut de chaque catégorie) : il affiche l'**état actuel** de la mise en page.
  **🔓 Déverrouillé** (vert) : les blocs se déplacent et se redimensionnent ; **🔒 Verrouillé** (ambre) : plus
  aucun déplacement ni redimensionnement, pour éviter les accidents au doigt. Un clic passe d'un état à l'autre ;
  l'état est retenu par catégorie, sur cet appareil. (Rien à voir avec le bouton du stream deck qui verrouille
  la session Windows.) **↺ Réinitialiser la disposition** remet la catégorie dans sa mise en page d'origine
  (pour ce mode, sur cet appareil).
- Les profils visuels changent l'apparence des blocs, jamais leur place ; les tailles de ⚙ Réglages
  (80 % à 150 %) agrandissent le contenu des blocs.
- Sur téléphone, les poignées sont plus grandes. Astuce : passe la mise en page en **🔒 Verrouillé** pour faire
  défiler la page sans attraper un bloc par erreur.

## Tailles de l'interface

**⚙ Réglages** (en haut) range les options par catégories : clique sur l'une d'elles pour la déplier.
**Taille de l'interface** → un curseur par partie, de 80 % à 150 % : Lanceur (125 % par défaut), Stream deck
(115 %), Mélangeur de son (115 %), Agenda (105 %). Le changement est immédiat et retenu sur cet appareil.
**↺ Tailles par défaut** remet les valeurs d'origine. Les profils visuels ne peuvent pas annuler ces réglages.

## Unité des débits réseau

**⚙ Réglages** → **Débit réseau** : **Mo/s** (par défaut) ou **Mb/s**, l'unité des abonnements Internet (1 Mo/s = 8 Mb/s).
Le choix vaut pour tous les débits (PC, box, test de débit) et reste sur cet appareil.

## Mises à jour

NEXUS vérifie tout seul s'il existe une nouvelle version : au démarrage, puis toutes les 6 heures
(**⚙ Réglages → Version et mises à jour** : intervalle, désactivation, dépôt surveillé, jeton). Il ne
contacte que l'API des releases de GitHub (`api.github.com`) pour le dépôt configuré.

- Une nouvelle version allume une **pastille** sur le bouton de version et affiche une **notification** sur la
  page de garde et en haut du sommaire (un bandeau sur les autres onglets) : **Mettre à jour** ouvre
  directement l'installation, **Plus tard** repousse le rappel de 24 h.
- Rien ne s'installe sans **le mot de passe du panel** (celui du deck) **et ta validation** : à chaque mise à jour,
  un récapitulatif « Valider la mise à jour vers X ? » s'affiche ; « Annuler » ne touche à rien. Le bot Discord ne peut
  jamais lancer une installation ; il peut seulement te prévenir (option « Me prévenir sur Discord »).
- L'installation : téléchargement depuis le dépôt configuré seulement → contrôle **SHA256** (archive refusée
  si elle ne correspond pas) → **sauvegarde horodatée** du code, de `data\` et de `config.json` dans
  `sauvegardes-maj\` → remplacement du code et des profils officiels (jamais `data\`, `config.json`, ni tes
  profils personnels) → migrations (base et configuration, avec une sauvegarde avant chacune) →
  redémarrage et **test de démarrage**. Si le test échoue, tout est **restauré automatiquement** et un
  bandeau le dit clairement.
- **Revenir à la version précédente** (fenêtre Version) remet le code d'avant la dernière mise à jour.
- Dépôt **privé** : il faut un jeton GitHub en lecture seule limité à ce dépôt, voir [JETON_GITHUB.md](JETON_GITHUB.md).
- Sans connexion, limite de requêtes atteinte ou jeton invalide : un message clair, rien n'est touché.

Un profil peut indiquer `"panel_min_version"` dans `profil.json` : s'il demande une version plus récente,
il est refusé avec un message au lieu de s'afficher de travers.

## Philibert, l'iguane de NEXUS

Un petit iguane vert vit sous la barre du haut : il s'y promène, s'arrête, regarde autour de lui, cligne des yeux,
hoche la tête, se dore au soleil et dort la nuit. Sa bulle dit comment il va (cœur, **!** s'il a besoin de toi,
Zzz, petit nuage s'il est malade). **Clique sur lui** (ou ⚙ Réglages → Philibert → 🦎 Ouvrir son île) pour rejoindre son île :
nourris-le (100 % végétal, les fruits sont des friandises), réchauffe-le sur le rocher chaud (c'est un lézard à
sang froid), baigne-le, nettoie, soigne-le, joue avec lui (quatre mini-jeux qui rapportent des coquillages), achète
de la nourriture, une lampe chauffante, des accessoires et de la déco, et lis son carnet (historique, succès,
cartes postales, fiches « Le savais-tu ? »).

- Tout est dessiné d'après nature : un vrai iguane vert (écaille ronde sous l'oreille, fanon dentelé, crête, queue
  annelée), un cocotier, un lagon turquoise, des crabes fantômes, des cumulus, la lune à sa vraie phase, les ombres
  qui suivent le soleil.
- Sa **boutique** propose aussi des pièces rares et légendaires (couronne d'or, diadème de nacre, cape royale, coffre
  au trésor…), chères mais jamais au détriment des soins. L'île a ses **bruits** selon la météo (vagues, pluie, vent,
  grenouilles la nuit, discrets et coupables) et un **mode sombre** (automatique selon le thème du panel).
- Toutes les règles chiffrées (jauges par heure, chaleur selon la météo, soleil ou lampe…) : [PHILIBERT-REGLES.md](PHILIBERT-REGLES.md).
- **Le temps passe même NEXUS fermé** (heure réelle ; plus lentement la nuit et pendant tes absences).
- Une **tuile Philibert** sur le sommaire montre son humeur et ce dont il a besoin, avec des accès directs.
- L'île vit au rythme des **saisons** (selon le mois réel) et propose quatre mini-jeux, dont la **course au rocher
  chaud**. Le carnet garde un **album** : les étapes de sa vie et les Philibert d'avant.
- **Philibert ne meurt jamais** : malade trop longtemps, la tortue vétérinaire l'emmène se reposer (12 à 24 h) et
  il revient en forme avec une carte postale qui explique ce qui lui a manqué. Si tu t'absentes plusieurs jours,
  la voisine de l'île le prend en pension. **Mode vacances** dans ses réglages : tout est en pause.
- Réglages de Philibert : le voir ou non en haut, vitesse normale ou lente, sons, notification Windows ou
  Discord s'il tombe malade, recommencer avec un nouvel œuf. Règles détaillées : [PHILIBERT.md](PHILIBERT.md).
- **Nouvel An** : compte à rebours le 31 décembre à 23:59:50, puis fête à minuit. Sinon, elle s'affiche une fois par appareil
  à l'ouverture, du 1er au 7 janvier (jamais pendant une partie). Une banderole reste ensuite sous les onglets.
- Ses données restent sur ce PC (`data\philibert.json`, jamais partagé). Il s'immobilise en mode jeu et avec
  « réduire les animations » de Windows.
