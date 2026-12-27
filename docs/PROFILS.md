# Profils visuels

[← Retour au README](../README.md) · Créer un profil : [profils/FORMAT.md](../profils/FORMAT.md)

Un **profil** change l'apparence du mode en cours (couleurs, polices, fond, formes, effets) sans rien
changer au fonctionnement ni aux données. Chaque mode (Terminal, Sentinelle) a son propre profil, et
chaque appareil retient le sien : le PC et le téléphone peuvent avoir des profils différents.

**Choisir un profil :** clique sur **🎨** en haut → choisis dans la liste. Le changement est immédiat,
sans recharger la page. La liste ne montre que les profils compatibles avec le mode en cours, avec
leurs couleurs. **Défaut** (l'apparence d'origine) est toujours là et ne peut pas être supprimé ; NEXUS y
revient tout seul si un profil est cassé ou a disparu.

Fournis en exemple : **Pure** (tout en pastel : fond menthe, cartes et onglets teintés par catégorie, les deux modes), **Ardoise** (sombre sobre, les deux modes), **Néon Minuit** (néon années 80,
Sentinelle), **Phosphore** (vieux terminal vert, Terminal), **Sakura** (cerisier en fleurs, les deux modes),
**Pluie d'étoiles** (ciel cosmique, voie lactée, étoiles filantes, nuages aux bords ambrés et montagnes
dans la brume ; polices libres Cinzel et Inter incluses avec leurs licences ; les deux modes) et **Dés du
destin** (salle de donjon rouge et or : murs de pierre, torches, braises et brume, grands dés rouges aux
chiffres dorés, runes qui s'allument, jauges de lave ; polices libres Uncial Antiqua et Inter incluses ; les
deux modes). Son intro : un dé rouge roule, s'arrête sur 20, la salle s'éclaire en écarlate, les runes
s'allument et le logo NEXUS apparaît dans un éclat. Petit clin d'œil : quand toutes les alertes sont
résolues, un 20 doré apparaît un instant dans le coin ; à une nouvelle alerte critique, un 1 rouge.
Avec Sakura, la page de garde a sa propre intro : un cerisier pousse puis fleurit, et le logo NEXUS apparaît
porté par les pétales. « Passer l'intro », un clic ou une touche la passe. Au clic sur NEXUS, on s'envole
à travers les pétales jusqu'au sommaire.

**JARVIS et ULTRON (profils « IA ») :** deux profils animés par NEXUS lui-même (style « inspiré de », tout
en CSS, SVG et Web Audio, polices libres Orbitron et Rajdhani incluses avec leurs licences ; les deux modes).
**JARVIS** : interface holographique cyan, alvéoles et particules, panneaux de verre à crochets, jauges
cerclées d'anneaux qui tournent plus vite quand le PC est chargé, chiffres qui défilent, démarrage
« NEXUS // INITIALISATION DES SYSTÈMES… » puis panneaux qui se déploient un par un, salutation tapée
(« Bonjour, monsieur »), onde au clic. **ULTRON** : rouge et orange, coins biseautés, anneaux fragmentés,
glitchs aléatoires (aberration, tranches décalées, texte corrompu, tremblement, bruit) plus fréquents quand le
PC est chargé, messages hostiles (liste modifiable dans `profils/ultron/profil.json` → `effets.messages`),
démarrage qui se fait pirater. Réglages (sur cet appareil) : ⚙ Réglages → « Effets JARVIS et ULTRON » : glitchs,
intensité (faible, moyenne, forte), sons (coupés par défaut), **intrusion** (coupée par défaut : avec JARVIS,
de temps en temps, un système hostile prend la main 2 à 3 s puis « MENACE NEUTRALISÉE ») et sa fréquence.
Pour tester : **Ctrl+Alt+G** glitch, **Ctrl+Alt+I** intrusion, **Ctrl+Alt+B** démarrage. Tout s'arrête quand
NEXUS est caché, en mode jeu ou avec « Réduire les animations » de Windows (rien ne bouge, aucun éclat).

**Passage au sommaire :** au clic sur NEXUS, Sakura, Pluie d'étoiles et Dés du destin s'ouvrent EN ROND
depuis le logo (anneau rose, bleu glacier ou de feu). ⚙ Réglages → Page de garde → « Passage au sommaire » permet de choisir
une autre fin **pour le profil visuel en cours** : ouverture en rond, vieille télé qui s'allume, simple fondu,
ou « celui du profil ». Chaque profil garde son propre choix (ex. Sakura en télé, Pluie d'étoiles en fondu),
retenu sur cet appareil, même après un changement de profil ou un redémarrage. (Le profil Défaut a sa propre
intro, sans ce réglage.)

**Couper les intros des profils :** ⚙ Réglages → Page de garde → décoche « Jouer l'intro animée des profils visuels »
(retenu sur cet appareil) : la page de garde s'affiche directement, avec le bouton NEXUS.

**Changer de profil en douceur :** au choix d'un profil dans 🎨, NEXUS affiche un bref écran de transition
(logo, « Chargement du profil … », version, barre) pendant qu'il précharge le profil et toutes ses images
et polices ; le nouveau thème n'apparaît, en fondu, qu'une fois tout prêt (≈ 1,5 s la première fois, ≈ 1 s
ensuite). Un clic pendant la transition est ignoré ; si tu en choisis plusieurs à la suite, c'est le dernier
qui s'applique. Si un profil ne se charge pas, NEXUS revient au précédent et te le dit. Sans animation : un
simple fondu court.

**Du bouton NEXUS au sommaire :** avec Sakura, Pluie d'étoiles et Dés du destin, la fin de l'animation et
l'apparition du sommaire se chevauchent (la page de garde s'efface pendant que le sommaire, préparé à
l'avance, se révèle) : feuilles qui passent encore au premier plan, étoiles qui restent en fond, souffle chaud
qui se dissipe.

Un profil peut animer la page de garde sans JavaScript : le panel indique l'étape en cours sur
`<body data-etat="intro | reconnexion | pret | veille | transition | arrivee | panel">`, et `profil.json`
peut régler la durée de l'intro et de la transition (champ `animations`). Pendant un changement de profil :
`<body data-profil-etat="changement | pret">` ; couleur d'accent d'un profil : variable `--accent-profil`.
Pour les alertes, le panel pose aussi `<body data-alerte="aucune | normale | critique">` et, pendant 3 s,
`data-alerte-evenement="nouvelle-critique | resolue"`. Tout est décrit dans `profils\FORMAT.md`, § 4.6.

**Ajouter un profil à la main :** dépose son dossier dans `profils\`, puis 🎨 → **⟳ Actualiser**. Un
profil invalide n'est pas proposé : il apparaît en bas du menu dans « profil(s) ignoré(s) » avec la liste
de ses erreurs. Pour le vérifier :

```bash
runtime\python.exe valider_profil.py profils\nom-du-profil
```

**Le créer avec Claude Code :** ouvre Claude Code dans le dossier de NEXUS et demande par exemple :
« *Crée-moi un profil style océan calme en suivant profils/FORMAT.md* ». Le fichier `profils\FORMAT.md`
décrit tout le format (fichiers, champs, variables CSS, sélecteurs, interdits, limites), et
`profils\_modele\` est un point de départ à copier. Quand tu modifies le `style.css` du profil actif, la
page se met à jour toute seule en quelques secondes.

**Légèreté :** les fichiers d'un profil (CSS, images, polices) restent en cache dans le navigateur : au
rechargement, seul le strict nécessaire repasse par le réseau, et une modification du profil est vue tout
de suite (l'adresse change avec le contenu). Les pages et les données du panel ne sont jamais gardées en
cache. Quand l'onglet du navigateur est caché, les animations sont mises en pause et le panel interroge le
PC moins souvent.

**Partager un profil :** 🎨 → bouton **⤓** sur le profil → un fichier `profil-xxx.zip`. De l'autre côté :
🎨 → **⤒ Importer…** et choisir le .zip, ou glisser-déposer le .zip ou le dossier sur le menu. NEXUS vérifie
le profil avant de l'installer ; si un profil du même nom existe, il demande s'il faut **remplacer**
l'existant ou **garder les deux** (le nouveau prend un suffixe, ex. `-2`). 🗑 supprime un profil.

**Sécurité :** un profil ne contient que du JSON, du CSS et des images ou polices (5 Mo maximum). NEXUS
refuse à l'import, et retire au chargement : `@import`, toute adresse Internet, `data:`, les chemins
absolus ou avec `..`, `expression()`, `javascript:`, les balises HTML, les SVG avec script. Rien n'est
jamais chargé depuis Internet. Les profils sont soumis à la même protection que le reste du panel :
ce PC, ou un téléphone appairé.
