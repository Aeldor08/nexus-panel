# Dépannage

[← Retour au README](../README.md)

**Premier réflexe :** ouvre **✚ Santé**, en haut de NEXUS. Chaque partie y affiche son état et ses dernières erreurs.

| Problème | Solution |
|---|---|
| L'installation signale « Python prive de NEXUS n'a pas pu etre installe » | Vérifie la connexion Internet (NEXUS télécharge son Python une seule fois) et que le dossier n'est pas en lecture seule, puis relance `installer.bat`. |
| « Ce site est inaccessible » / `ERR_CONNECTION_REFUSED` | NEXUS ne tourne pas. Lance-le (raccourci NEXUS ou `lancer.bat`) : son icône apparaît près de l'horloge et le navigateur s'ouvre tout seul dès qu'il est prêt. S'il ne démarre pas : clic droit sur l'icône → **Ouvrir le journal**, ou lance `lancer.bat console` pour voir les messages en direct, et fais une capture d'écran de l'erreur (« [ERREUR] », « Traceback ») pour demander de l'aide. |
| « Le port 8000 est déjà utilisé » | NEXUS est déjà ouvert (regarde les icônes près de l'horloge, ou une ancienne fenêtre noire NEXUS), ou un autre programme utilise ce port : redémarre le PC. |
| Températures CPU « indisponibles » | Voir [l'installation](INSTALLATION.md#températures-du-processeur--librehardwaremonitor). LibreHardwareMonitor doit tourner (icône près de l'horloge Windows) et avoir été autorisé en administrateur. Test : <http://127.0.0.1:8085/data.json> doit afficher du texte. |
| GPU « indisponible » ou incomplet | NEXUS détecte tout seul la carte graphique (NVIDIA, AMD ou Intel) et l'affiche dans la même carte « GPU ». Les cartes **NVIDIA** sont lues entièrement par leur pilote. Les cartes **AMD et Intel** sont lues entièrement par [LibreHardwareMonitor](INSTALLATION.md#températures-du-processeur--librehardwaremonitor) ; sans lui, NEXUS affiche quand même la charge et la mémoire vidéo (via Windows), mais pas la température. La ligne « lu par … » sous la carte indique la source utilisée. Si rien n'apparaît, mets à jour le pilote de la carte graphique. |
| Le bot Discord ne répond pas | Lis le message `[Discord]` dans le journal (clic droit sur l'icône → Ouvrir le journal) ; relance `configurer.bat` et vérifie le jeton et les deux ID. |
| La page a un affichage bizarre après une mise à jour | Ctrl+F5 dans le navigateur. |
| J'ai effacé quelque chose par erreur | **⚙ Réglages → Sauvegardes** : choisis une copie d'avant, puis **Restaurer** (voir [Sauvegardes](UTILISATION.md#sauvegardes)). |
