# Installer NEXUS en détail

[← Retour au README](../README.md)

- [Quelle version choisir ?](#quelle-version-choisir-)
- [Application Windows](#application-windows)
- [Version portable](#version-portable)
- [Version source](#version-source)
- [Températures du processeur : LibreHardwareMonitor](#températures-du-processeur--librehardwaremonitor)
- [Bot Discord](#bot-discord)

## Quelle version choisir ?

Tout se télécharge sur la page du dépôt GitHub → **Releases** (colonne de droite). Ne prends jamais
« Source code » : c'est un fichier technique de GitHub.

| | **Application Windows** *(recommandé)* | **Portable** | **Version source** |
|---|---|---|---|
| Fichier | `NEXUS-x.y.z-Setup.exe` (dernière release) | `NEXUS-Portable-x.y.z.zip` (release « version portable ») | `NEXUS-x.y.z.zip` (dernière release) |
| Installation | double-clic, 1 minute | dézipper, c'est tout | `installer.bat`, environ 10 minutes |
| Fenêtre | fenêtre NEXUS à part | fenêtre NEXUS à part | dans ton navigateur |
| Mises à jour | **automatiques** | **automatiques** (dossier modifiable) | automatiques |
| Tes données | `%LOCALAPPDATA%\NEXUS` | dans le dossier du portable (clé USB possible) | dans le dossier de NEXUS |
| Pour qui | tout le monde | une clé USB, un PC où on n'installe rien | modifier NEXUS, développeurs |

Les trois versions ont les mêmes fonctions. Windows 10 ou 11 en 64 bits est nécessaire.

> **Avertissement Windows SmartScreen.** NEXUS n'est pas signé avec un certificat payant : au premier
> lancement, Windows peut afficher « Windows a protégé votre ordinateur ». Clique sur **Informations
> complémentaires** puis **Exécuter quand même**. C'est normal pour un logiciel gratuit téléchargé.

## Application Windows

1. Dans la dernière release, télécharge **`NEXUS-x.y.z-Setup.exe`**.
2. Double-clique dessus (voir l'avertissement SmartScreen ci-dessus). Aucun droit administrateur n'est demandé :
   NEXUS s'installe pour ton compte Windows seulement, dans `%LOCALAPPDATA%\Programs\NEXUS`.
3. Choisis le dossier (celui proposé convient), puis les options : **raccourci sur le Bureau**,
   **LibreHardwareMonitor** (coché : températures du processeur, des disques et ventilateurs ; Windows demandera
   l'autorisation administrateur au lancement de NEXUS) et **lancement au démarrage de Windows** (décoché). Ces
   deux réglages se changent aussi plus tard dans **⚙ Réglages → Démarrage de Windows**, où tu peux aussi choisir
   d'ouvrir la fenêtre de NEXUS au démarrage (sinon, seulement l'icône près de l'horloge).
   Puis **Installer**, et **Lancer NEXUS** à la fin.
4. Au premier lancement, une fenêtre de configuration s'ouvre :
   - **Mot de passe du Deck** (obligatoire) : il protège les boutons qui lancent des applis ou mettent le PC en
     veille, et il est demandé pour installer une mise à jour. **Note-le.**
   - **Bot Discord** (facultatif) : laisse vide si tu n'en veux pas, voir la partie [Bot Discord](#bot-discord).
   - **Dépôt des mises à jour** : n'y touche pas ; même vide, NEXUS surveille le dépôt d'où vient
     l'installeur. Écris `non` seulement si tu ne veux aucune mise à jour.
5. NEXUS s'ouvre dans sa fenêtre et son icône apparaît près de l'horloge.

Ensuite :

- **Mises à jour** : NEXUS vérifie tout seul (au démarrage puis toutes les 6 heures) et te propose la nouvelle
  version. Tu valides avec ton mot de passe : il télécharge l'installeur, vérifie son empreinte SHA-256, sauvegarde
  l'installation, met à jour et redémarre. Si la nouvelle version ne démarre pas, l'ancienne est remise en place.
- **Changer le mot de passe ou Discord** : menu Démarrer → **Configurer NEXUS**.
- **Microsoft Edge WebView2** est nécessaire pour la fenêtre. Il est déjà présent sur Windows 11 et presque tous
  les Windows 10 ; sinon l'installeur te le signale et donne le lien.
- **Désinstaller** : Paramètres Windows → Applications → NEXUS (ou menu Démarrer → Désinstaller NEXUS). Le
  désinstallateur demande s'il faut **garder tes données** (`%LOCALAPPDATA%\NEXUS` : configuration, statistiques,
  photos, journal, Philibert, profils ajoutés) : **Non** par défaut, elles sont gardées et reprises si tu
  réinstalles ; **Oui** les efface définitivement, jeton du bot compris.
- **Températures du processeur** : LibreHardwareMonitor est installé avec NEXUS (option cochée). Si tu l'as
  décoché, voir [LibreHardwareMonitor](#températures-du-processeur--librehardwaremonitor), avec le dossier
  `LibreHardwareMonitor` à créer dans `%LOCALAPPDATA%\Programs\NEXUS`. Sans lui, NEXUS fonctionne (températures
  « indisponibles »).
- **Tu avais déjà NEXUS sur ce PC** (portable, version ZIP avec `lancer.bat`, ancienne version) : menu Démarrer →
  **Importer mes données NEXUS** (ou `NEXUS.exe --importer`). La fenêtre cherche les autres NEXUS sur les disques et
  les clés USB (le plus récemment utilisé d'abord, avec ce qu'il contient), ou te laisse choisir le dossier. Elle
  reprend la configuration (mot de passe du Deck compris), l'agenda, le journal, les statistiques, Philibert, les
  souvenirs, les rappels, les téléphones appairés, le Deck, les actions et les profils ajoutés. Les deux NEXUS
  doivent être fermés : la fenêtre propose de le faire. Les données actuelles de l'application sont **remplacées**,
  après une copie dans `%LOCALAPPDATA%\NEXUS\sauvegardes-import\` ; l'autre NEXUS n'est **jamais modifié**
  (supprime-le quand tu as vérifié). Pas repris : journaux, caches, copies du code (`versions\`, `maj\`),
  LibreHardwareMonitor. Au tout premier lancement, une ancienne version source retrouvée par le raccourci « NEXUS »
  du Bureau est aussi reprise automatiquement (copie, sans rien écraser).
- **Où sont mes données ?** Programme (lecture seule) : `%LOCALAPPDATA%\Programs\NEXUS`. Données :
  `%LOCALAPPDATA%\NEXUS` (`config.json`, `data\` avec la base, les photos et Philibert, `logs\`, `profils\` ajoutés,
  `actions\`, sauvegardes de mise à jour). Jetons (bot Discord, GitHub) : gestionnaire d'identifiants de Windows.

## Version portable

1. Sur la page **Releases**, ouvre la release **« NEXUS x.y.z — version portable Windows »** et télécharge
   **`NEXUS-Portable-x.y.z.zip`**.
2. Clic droit → **Extraire tout…**, vers un dossier où tu peux écrire (Documents, clé USB…). Évite
   `C:\Program Files`.
3. Double-clique sur **`NEXUS.exe`** (ou `Lancer NEXUS.bat`). Au premier lancement, la même fenêtre de
   configuration que l'application Windows s'ouvre.

Tout reste dans ce dossier : configuration, `data\`, journaux, profils. Pour l'emporter ailleurs, déplace le
dossier entier. Il n'y a ni raccourci ni démarrage automatique (crée un raccourci vers `NEXUS.exe` si tu veux).
Pour y reprendre les données d'un autre NEXUS du PC : `NEXUS.exe --importer` (même fenêtre que l'application).

**Mettre à jour le portable** : comme l'application Windows, il se met à jour **tout seul** (depuis la
version 1.9.0). Une nouvelle version allume la pastille de version ; **Installer**, mot de passe du panel, puis
**Valider**. NEXUS télécharge `NEXUS-Portable-x.y.z.zip` (pré-release « version portable »), vérifie son
empreinte SHA256 et son contenu, sauvegarde `NEXUS.exe` et `_internal\` dans `maj\rollback\`, se ferme,
remplace seulement les fichiers du programme et se relance. Tes données (`config.json`, `deck.json`, `jeux.json`,
`data\`, `logs\`, `profils\`, `actions\`) ne sont jamais touchées. Si la nouvelle version ne démarre pas,
l'ancienne revient toute seule ; **↶ Revenir à la version précédente** marche aussi.

Il faut que le dossier du portable soit modifiable (pas une clé verrouillée ni `C:\Program Files`) ; sinon
NEXUS le dit et la mise à jour se fait à la main : ferme NEXUS, télécharge le nouveau ZIP, puis remplace
seulement `NEXUS.exe` et le dossier `_internal\`. C'est aussi le cas une seule fois pour passer d'un portable
antérieur à 1.9.0 à la 1.9.0.

## Version source

Compte environ 10 minutes. **Rien à installer sur Windows** : NEXUS apporte son propre Python (dossier
`runtime\`), indépendant du Python éventuellement installé sur le PC ; une mise à jour ou une désinstallation
de ce dernier ne le dérange jamais. Les parties LibreHardwareMonitor et Bot Discord, plus bas, valent pour les trois versions.

### 1. Dézipper NEXUS

Dans la dernière release, l'encadré **⬇️ Télécharger** donne un lien direct vers `NEXUS-x.y.z.zip`. Tu peux aussi
utiliser le zip qu'on t'a envoyé.

1. Fais un clic droit sur le fichier `NEXUS-x.y.z.zip` → **Extraire tout…** → **Extraire**.
2. Déplace le dossier obtenu à un endroit où tu le garderas, par exemple dans **Documents**.
   (Évite le Bureau synchronisé par OneDrive et les dossiers « Programmes ».)

### 2. Lancer l'installation

1. Dans le dossier de NEXUS, double-clique sur **`installer.bat`**.
   - Si Windows affiche « Windows a protégé votre ordinateur » : clique sur **Informations
     complémentaires** puis **Exécuter quand même** (c'est normal pour un script téléchargé).
2. Une fenêtre noire s'ouvre et installe tout ce qu'il faut (1 à 3 minutes, il faut Internet) : le Python
   privé de NEXUS (14 Mo, paquet officiel de la Python Software Foundation sur nuget.org, empreinte SHA256
   vérifiée) dans `runtime\`, puis ses bibliothèques.
3. Elle affiche ensuite ce qu'elle a trouvé sur ton PC, par exemple :
   - `Carte graphique détectée : …` (NVIDIA, AMD ou Intel), puis la façon dont elle sera lue. Avec une
     carte **AMD ou Intel**, installe [LibreHardwareMonitor](#températures-du-processeur--librehardwaremonitor) pour avoir aussi sa température ;
   - `LibreHardwareMonitor n'est pas installé` : c'est facultatif, voir [plus bas](#températures-du-processeur--librehardwaremonitor).

### 3. Répondre à l'assistant de configuration

Juste après, l'assistant pose quelques questions :

1. **Mot de passe du stream deck** (obligatoire) — il protège les boutons qui peuvent lancer des
   applis ou mettre le PC en veille. Tape-le deux fois (rien ne s'affiche pendant la frappe, c'est
   normal), ou appuie simplement sur **Entrée** pour qu'un mot de passe soit choisi pour toi :
   **note-le**, il ne sera plus jamais affiché.
2. **Bot Discord** (facultatif) — réponds `N` si tu n'en veux pas (tu pourras le faire plus tard).
   Pour le configurer, voir [Bot Discord](#bot-discord).

L'assistant crée le fichier `config.json`. Enfin, l'installateur propose un **raccourci NEXUS sur le
Bureau** : appuie sur `O` pour oui.

## Températures du processeur : LibreHardwareMonitor

*Facultatif.* Windows ne donne pas la température du processeur aux programmes ordinaires. Le logiciel gratuit
**LibreHardwareMonitor** sait la lire ; NEXUS l'utilise s'il est présent.

1. Va sur <https://github.com/LibreHardwareMonitor/LibreHardwareMonitor/releases>, et dans la
   dernière version (section **Assets**), télécharge le fichier **`LibreHardwareMonitor-net472.zip`**
   (ou celui dont le nom ressemble le plus).
2. Dans le dossier de NEXUS, crée un dossier nommé exactement **`LibreHardwareMonitor`** (application Windows :
   dans `%LOCALAPPDATA%\Programs\NEXUS` ; portable : à côté de `NEXUS.exe`).
3. Dézippe le contenu du zip **dans** ce dossier : on doit avoir
   `LibreHardwareMonitor\LibreHardwareMonitor.exe`.
4. C'est tout : au prochain lancement, NEXUS le configure et le démarre tout seul.
   - Windows demande l'**autorisation administrateur** : clique sur **Oui** (sans cela, pas de
     température processeur).
   - Pour ne plus voir cette fenêtre à chaque lancement : **⚙ Réglages → Démarrage de Windows → Démarrer
     LibreHardwareMonitor sans la fenêtre d'autorisation**. Windows demande ton accord **une seule fois** ;
     LibreHardwareMonitor est alors copié dans `C:\Program Files\NEXUS\LibreHardwareMonitor` (que seul un
     administrateur peut modifier : aucun programme ne peut se glisser à sa place pour obtenir les droits) et une
     tâche planifiée `\NEXUS\LibreHardwareMonitor` le lance pour ton compte. Décocher retire la tâche et la copie
     (une autorisation aussi). Il faut un compte administrateur Windows.
   - La toute première fois, LibreHardwareMonitor propose d'installer le pilote **PawnIO** :
     accepte, c'est lui qui lit les capteurs.

Sans LibreHardwareMonitor, NEXUS fonctionne : les températures CPU et disques et les ventilateurs
affichent « indisponible ».

## Bot Discord

*Facultatif : pour recevoir les alertes et lire l'état du PC depuis Discord.*

1. Va sur <https://discord.com/developers/applications> → **New Application** → donne un nom (ex. NEXUS).
2. Onglet **Bot** → **Reset Token** → **Copy** : c'est le **jeton** (garde-le secret).
3. Onglet **OAuth2 → URL Generator** : coche `bot` et `applications.commands`, puis les permissions
   *View Channels*, *Send Messages*, *Embed Links*. Ouvre le lien généré en bas et invite le bot sur
   ton serveur Discord.
4. Dans Discord : **Paramètres → Avancés → Mode développeur** (active-le). Ensuite :
   - clic droit sur ton nom → **Copier l'identifiant** : c'est ton **ID utilisateur** ;
   - clic droit sur le salon où tu veux les alertes → **Copier l'identifiant** : c'est l'**ID du salon**.
5. Version source : double-clic sur **`configurer.bat`**, garde ou change ton mot de passe, réponds `O` à la
   question Discord et colle le jeton, ton ID et l'ID du salon (clic droit dans la fenêtre noire = coller).
   Application Windows : menu Démarrer → **Configurer NEXUS** ; portable : `NEXUS.exe --configure`.
6. Relance NEXUS : le journal (`logs\nexus.log`) affiche `[Discord] Connecté : …`.

Commandes (pour toi seul, dans ce salon seulement) : `/stats`, `/disques`, `/gpu`, `/deck <bouton>`,
et `/command` qui les liste toutes.
