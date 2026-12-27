<p align="center"><img src="docs/banniere.svg" alt="NEXUS, le tableau de bord de ton PC" width="100%"></p>

<p align="center">
  <a href="https://github.com/Aeldor08/nexus-panel/releases/latest"><b>⬇️ Télécharger</b></a> ·
  <a href="docs/UTILISATION.md">Guide d'utilisation</a> ·
  <a href="docs/DEPANNAGE.md">Dépannage</a> ·
  <a href="CHANGELOG.md">Nouveautés</a>
</p>

NEXUS affiche l'état de ton PC Windows en direct et regroupe tes outils du quotidien au même endroit. Tout reste **sur ton
PC** : pas de compte, pas de cloud.

## Ce que tu peux faire

| | |
|---|---|
| 🖥️ **PC** | Processeur, mémoire, carte graphique, températures, disques, processus |
| 🎵 **Média** | Piloter la musique et la vidéo en cours, régler le son de chaque appli |
| 🎮 **Lanceur** | Lancer tes jeux et tes applis |
| ▦ **Deck** | De gros boutons d'actions, protégés par mot de passe |
| 📶 **Réseau** | Débit du PC et de la box, ping, appareils de la maison |
| 📊 **Statistiques** | Temps de jeu, consommation et températures sur 24 h, 7 ou 30 jours |
| 📅 **Agenda** | Évènements, rappels, tâches et notes, avec Google Agenda si tu veux |
| 📷 **Souvenirs et journal** | Un mur de photos et une page par jour |
| 🎨 **Profils visuels** | Une dizaine d'ambiances, de Sakura à JARVIS |
| 🦎 **Philibert** | Un iguane qui vit en haut de la page, avec son île |

En option : l'accès depuis ton **téléphone**, un **bot Discord** qui t'envoie les alertes.

## Installer

Il faut Windows 10 ou 11, en 64 bits.

1. Télécharge **`NEXUS-x.y.z-Setup.exe`** dans la [dernière version](https://github.com/Aeldor08/nexus-panel/releases/latest).
2. Double-clique dessus et suis les étapes. Aucun droit administrateur n'est demandé.
3. Au premier lancement, choisis un **mot de passe** et note-le : il protège le Deck et les mises à jour.

> [!NOTE]
> Windows peut afficher « Windows a protégé votre ordinateur », car NEXUS n'a pas de certificat payant. Clique sur
> **Informations complémentaires**, puis **Exécuter quand même**.

NEXUS se met ensuite à jour tout seul, avec ton accord à chaque fois.

Tu préfères une clé USB, ou le code source ? Voir [les autres façons d'installer](docs/INSTALLATION.md), avec les
températures du processeur et le bot Discord.

## Utiliser

| Pour… | Fais ceci |
|---|---|
| Trouver un jeu, une page ou un réglage | **Ctrl+K**, puis tape son nom |
| Changer les couleurs et l'ambiance | **🎨** en haut |
| Déplacer ou agrandir un bloc | Glisse son titre, ou le coin **◢** |
| Choisir quand tu es alerté | **⚙ Réglages → Alertes** |
| Retrouver des données effacées | **⚙ Réglages → Sauvegardes** (une copie par jour, 7 gardées) |
| Ouvrir NEXUS sur ton téléphone | **📱 Téléphone**, puis scanne le code |
| Comprendre ce qui ne marche pas | **✚ Santé** en haut |
| Arrêter NEXUS | Clic droit sur l'icône près de l'horloge → **Quitter NEXUS** |

Tout le reste est dans le [guide d'utilisation](docs/UTILISATION.md).

## Tes données

- Elles restent sur ton PC, dans `%LOCALAPPDATA%\NEXUS` (application Windows) ou dans le dossier de NEXUS (portable, source).
- Personne d'autre ne peut ouvrir NEXUS, sauf les téléphones que tu autorises.
- NEXUS contacte seulement GitHub, pour les mises à jour (désactivable). Discord, Google Agenda, Spotify et le test de débit
  n'utilisent Internet que si tu t'en sers.

## Toute la documentation

| Guide | Contenu |
|---|---|
| [Installation](docs/INSTALLATION.md) | Les trois versions, LibreHardwareMonitor, bot Discord, import de données |
| [Utilisation](docs/UTILISATION.md) | Chaque page en détail |
| [Profils visuels](docs/PROFILS.md) | Choisir, partager ou créer une ambiance |
| [Dépannage](docs/DEPANNAGE.md) | Les problèmes courants |
| [Google Agenda](docs/GOOGLE_AGENDA.md) · [Spotify](docs/SPOTIFY.md) · [Android](android/LISEZMOI.md) | Les liaisons, pas à pas |
| [Technique](docs/TECHNIQUE.md) | Fichiers, configuration, construction et publication |

## Licence

NEXUS est sous licence [MIT](LICENSE) : libre d'utilisation, de modification et de partage. LibreHardwareMonitor et les
bibliothèques utilisées ont [leurs propres licences](THIRD_PARTY.md).
