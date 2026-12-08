# Philibert, l'iguane de NEXUS — conception

Philibert est un petit iguane vert qui vit dans NEXUS : il se promène le long de la barre du haut et, quand on
clique sur lui, on rejoint son île au milieu de la mer pour s'occuper de lui. C'est un compagnon façon
« tamagotchi-like », entièrement original (dessins SVG, sons de synthèse, noms et règles écrits pour NEXUS).

Deux principes guident toutes les règles :

- **A — Philibert ne meurt jamais.** Aucun « game over », aucun texte culpabilisant. Au pire, une tortue
  vétérinaire vient le chercher en barque pour qu'il se repose ; il revient en forme avec une carte postale qui
  explique gentiment ce qui lui a manqué.
- **B — C'est un vrai iguane vert** : herbivore (il refuse insectes, viande et croquettes) et lézard à sang froid
  (jauge de CHALEUR, soleil, lampe chauffante). Les fiches « Le savais-tu ? » ne contiennent que des faits vrais
  et simples, jamais de conseil vétérinaire réel.

## 1. Fichiers

| Fichier | Rôle |
|---|---|
| `docs/PHILIBERT-REGLES.md` | Toutes les règles chiffrées, pour l'administrateur (jauges par heure, chaleur selon la météo, soleil ou lampe, soins, jeux) |
| `philibert.py` | Moteur du jeu : temps qui passe, jauges, santé, vétérinaire, évolution, boutique, mini-jeux, succès. Aucune dépendance au reste de NEXUS (horloge et notifications injectables) |
| `routes\philibert.py` | Routes `/api/philibert…` (minces : tout est calculé par le moteur) |
| `data/philibert.json` | État de Philibert (sur ce PC uniquement, hors Git, listé dans `NE_PAS_PARTAGER.md`) |
| `static/js/philibert.js` | Philibert qui se promène en haut de la page + sa bulle |
| `static/js/philibert-dessin.js` | Le dessin SVG de Philibert (stade, variante, humeur, accessoires, pose), d'après l'anatomie de l'iguane vert |
| `static/js/philibert-textures.js` | Textures générées par le code (écailles en relief), sans image à télécharger (§ 16, version 5) |
| `static/js/philibert-moteur.js` | Moteur d'animation commun de l'île : calcul, cinématique inverse, position à l'écran, cerveau, repères, une seule boucle pour toutes les créatures (§ 16, version 6) |
| `static/js/philibert-crabes.js` | Les crabes de l'île (fantôme et violoniste) : dessin, 8 pattes à pieds posés, cerveau (§ 16, version 6) |
| `static/js/philibert-cocotier.js` | La couronne du cocotier : palmes en chaînes d'os à ressorts, vent et rafales (§ 16, version 6) |
| `static/js/philibert-vagues.js` | La houle de l'île (calque canvas) : crêtes en perspective, vague qui déferle à l'horloge du ressac (§ 16, version 6) |
| `static/js/philibert-oiseaux.js` | Les goélands de l'île : en vol (ailes à deux os) et posé sur la plage (pattes posées), cerveau (§ 16, version 6) |
| `static/js/philibert-squelette.js` | Le squelette : le même dessin animé par des os (marche aux pieds posés, queue souple, tête, fanon, paupière), à la place des animations CSS (§ 16, version 4) |
| `static/js/philibert-nature.js` | Les éléments de nature réalistes partagés par l'île et les mini-jeux (cocotier, nuages, goélands en vol et posés, frégate, crabe fantôme, crabe violoniste, papillons, rocher, noix de coco, feuilles, hibiscus, scarabée) |
| `static/js/philibert-meteo.js` | Les effets de météo de l'île : étoiles filantes, éclairs de chaleur au large, coups de vent, voile de chaleur sur la mer, rayons sous les nuages, brume du matin, arc-en-ciel de lune, orage (conditions en tête du fichier ; animés par le moteur commun) |
| `static/js/philibert-ile.js` | L'île (fenêtre), les soins, la boutique, la garde-robe, le carnet, les réglages |
| `static/js/philibert-jeux.js` | Les quatre mini-jeux |
| `static/js/philibert-icones.js` | Les icônes dessinées de l'île (actions, jauges, météo, saisons, son) |
| `static/js/home.js` | La tuile « Philibert » du sommaire (humeur, besoin, âge, coquillages, accès directs) |
| `static/philibert.css` | Styles (l'île garde son propre univers de couleurs, lisible avec tous les profils) |
| `outils/tests/test_philibert.py` | Tests sans navigateur (horloge simulée), inscrits dans `run_all.py` |

## 2. Le temps

- L'état est **calculé par le serveur** à partir des horodatages : NEXUS fermé, le temps passe quand même.
  À chaque lecture, le moteur rejoue le temps écoulé par pas de 10 minutes (au plus 3 jours rejoués : au-delà,
  Philibert est déjà en pension, voir § 6).
- Heure **réelle locale** du PC. Phases du ciel : aube 6 h–8 h, jour 8 h–18 h, coucher 18 h–21 h, nuit 21 h–6 h.
  Philibert **dort de 21 h à 7 h** en haut du palmier.
- **Vitesse** : normale (×1) ou lente (×0,5 : jauges et âge avancent deux fois moins vite).
- **Rythme ralenti la nuit** : pendant son sommeil, faim et bonheur baissent trois fois moins vite.
- **Absence** : si personne ne s'est occupé de lui depuis plus de 8 h, tout baisse deux fois moins vite et les
  jauges ont des **planchers** (faim 20, bonheur 25, propreté 20, chaleur 20, énergie 20 ; santé jamais sous 5).
- **Une saison à la fois, plusieurs météos par jour** (chiffres complets dans `docs/PHILIBERT-REGLES.md`) :
  - **Les saisons** : printemps, été, saison des pluies, saison fraîche, qui se suivent **dans l'ordre**, comme une
    année en accéléré : **3 à 6 jours chacune** (au hasard, reproductible ; chaque île commence à une saison
    différente). Chacune a sa recette de météo, sa chaleur, ses deux produits de saison et son décor (fleurs et
    papillons au printemps, ponte des tortues l'été, laisse de sargasses en saison des pluies) ; fiches « Le
    savais-tu ? » de saison, succès « Les quatre saisons ».
  - **La météo** : déterministe (même météo sur le PC et le téléphone), tirée par tranches de 2 h selon la saison,
    elle alterne dans la journée : soleil, nuages, pluie, orage, brume, grand vent, arc-en-ciel. Jamais deux tranches
    mouillées de suite ; brume seulement la nuit et le matin ; arc-en-ciel la tranche qui suit une pluie, quand le
    soleil est levé (la nuit, seulement par pleine lune : un arc-en-ciel de lune, pâle). L'en-tête montre la météo,
    la saison et les prochains changements (« Ensuite : … vers 16 h ») ; succès « Toutes les météos ».
- **Sieste sur le rocher** : fatigué en plein soleil, il fait sa sieste à plat ventre sur le rocher chaud et s'y
  réchauffe ; des « z z Z » montent au-dessus de sa tête dès qu'il dort (sable, rocher ou palmier).
- **Mutations de couleur** : à chaque mue, sa peau peut changer selon sa vie (alimentation, soleil, bains, jeux,
  froid, maladies soignées trop tard, nuits réveillées…) : Émeraude, Orangé, Doré, Turquoise, Mélanique, Cendré,
  Arlequin, Lunaire, et le très rare Leucique ; trois intensités ; onglet « Couleurs » du carnet.
- **Marques** : d'autres mutations, qui **s'ajoutent** à la couleur du corps, une par partie du corps — fanon (orangé,
  rouge, bleu, rayé), crête (orangée, bicolore), queue annelée, yeux (rubis, azur), motif de la peau (moucheté, rayé,
  dégradé). Elles apparaissent aussi à une mue selon sa vie (au plus une nouvelle par mue), avec une rareté (commune,
  rare, très rare : il faut alors en plus un peu de chance). Elles se voient partout où il est dessiné, dans l'album,
  et dans l'onglet « Couleurs » du carnet (découvertes, rareté, indices) ; succès « Un iguane unique » (une marque sur
  chaque partie du corps).

## 3. Les jauges (0 à 100)

| Jauge | Baisse (par heure, éveillé, vitesse normale) | Remonte avec |
|---|---|---|
| Faim (100 = rassasié) | −5 (−2,5 s'il a froid : il digère lentement) | repas de verdure, légumes, fleurs, fruits |
| Bonheur | −3 (−2 s'il est bien chaud) | jeux, caresses, félicitations, bain de mer, fleurs, friandises |
| Énergie | −4 éveillé ; +14/h en dormant (+7 si la lumière reste allumée) | sommeil, sieste |
| Propreté | −1,5, et −2 de plus par crotte présente | nettoyer, bain |
| Santé | voir § 5 | bons soins, remède, repos au chaud |
| Chaleur | tend vers la température de l'endroit où il est (§ 4) | rocher au soleil, lampe chauffante |

Autres valeurs : **corpulence** (50 = idéale ; « ventre rond » au-dessus de 75), d'où un **poids** affiché en
grammes selon le stade ; **âge** en jours (le temps chez le vétérinaire ou en pension ne compte pas) ;
**discipline** (0–100) ; **UV** (cachée : soleil reçu ces derniers jours).

## 4. Sang froid : la chaleur

La chaleur se rapproche de la « température cible » de l'endroit où il est (vite quand il se réchauffe, plus
lentement quand il refroidit) :

| Endroit | Soleil | Nuages | Pluie | Nuit |
|---|---|---|---|---|
| Rocher chaud (« Chauffer ») | 95 | 70 | 45 | 30 |
| Plage (par défaut le jour) | 62 | 52 | 38 | 25 |
| Palmier (il y dort) | — | — | — | 28 |
| Sous la lampe chauffante allumée | au moins 76 le jour, 72 la nuit | | | |

- **Chauffer** : il va sur le rocher, se met à plat ventre et revient à la plage tout seul quand il a assez chaud
  (≥ 92) ou au bout de 2 h. À l'aube et au coucher, le rocher au soleil donne 65.
- **Lampe chauffante** (boutique, 40 coquillages) : à céramique, elle chauffe sans éclairer — il peut dormir
  dessous. Indispensable les jours de pluie et les nuits.
- **Froid** (chaleur < 35) : lent, peu d'appétit (un repas ne nourrit qu'à 60 %), tombe malade plus facilement.
  Il fonce un peu de couleur (comme un vrai iguane qui absorbe mieux la chaleur).
- **Chaud** (≥ 70) : actif, joueur (bonheur qui baisse moins vite, jeux un peu plus généreux).
- **UV** : chaque heure au soleil sur le rocher la recharge (+25/h, +10 sous les nuages). Elle baisse de 1,2/h ;
  sous 25, la santé baisse doucement (« il manquait de soleil » : le soleil aide à des os solides).

## 5. Santé, maladie, vétérinaire (principe A)

États progressifs, toujours visibles dans la liste « Ce qui ne va pas » :
**en forme → fatigué / grognon → malade → parti se reposer chez le vétérinaire**.

- **Santé** : +1,5/h quand tout va (faim ≥ 35, propreté ≥ 35, chaleur ≥ 40, corpulence ≤ 75, UV ≥ 25).
  Baisse : faim < 20 (−2,5/h), propreté < 25 (−1,5/h), chaleur < 35 (−2/h), ventre rond > 78 (−0,8/h),
  UV < 25 (−0,6/h), énergie < 15 (−1/h). Chaque baisse est comptée dans des **causes** (froid, fruits, faim,
  propreté, soleil, fatigue) qui servent aux explications et à la carte postale.
- **Malade** quand la santé passe sous 35 (ou 5 friandises en 24 h : indigestion ; la santé descend alors à 34). La maladie porte le nom de la
  cause principale : rhume (froid), indigestion (fruits), faiblesse (faim), petite infection (propreté),
  os fragiles (soleil), épuisement (fatigue). Il tousse, devient vert pâle, bouge peu.
- **Guérir** : le **remède** (boutique, 8 coquillages) donne +25 de santé et guérit s'il est au chaud
  (chaleur ≥ 50) ; au froid il n'agit qu'à moitié (« réchauffe-le d'abord »). Le **repos au chaud** (chaleur ≥ 60,
  endormi ou énergie ≥ 40) fait remonter la santé de 1,2/h ; guéri tout seul à 60.
- **Vétérinaire** : malade pendant 18 h cumulées (ou santé au plancher pendant 3 h) → la tortue vétérinaire
  arrive en barque et l'emmène. Panneau « Philibert se repose chez le vétérinaire — retour dans X h ».
  Durée : 12 h + 4 h par cause importante, **24 h au plus**. Pendant ce temps, rien ne baisse.
- **Retour** : jauges remises à un bon niveau (faim 70, bonheur 65, énergie 80, propreté 90, santé 85,
  chaleur 75, ventre ramené vers l'idéal), et une **carte postale de la tortue** qui explique les deux causes
  principales et donne un conseil. Coût : 15 coquillages au plus, **jamais bloquant** (sans coquillages, la tortue
  offre la consultation).
- **Conséquence douce** : deux séjours ou plus orientent l'évolution vers « Philibert le Convalescent »
  (toujours mignon, avec son petit pansement). Un séjour empêche seulement « le Royal » ; tous les succès restent
  possibles.

## 6. Absences, pension, vacances

- **Mode vacances** (réglages) : Philibert part en pension chez la voisine (sa cabane est sur l'île d'à côté, à l'horizon).
  Tout est en pause : jauges, âge, maladie. On le fait revenir quand on veut.
- **Pension automatique** : si personne ne s'est occupé de lui depuis 3 jours (s'il est malade à ce moment-là, la
  tortue vétérinaire passe d'abord), ou s'il revient du vétérinaire sans que personne soit passé entre-temps, la
  voisine le prend en pension et s'occupe bien de lui : il t'attend en forme (jauges remontées à un niveau correct). Il n'y a donc jamais plusieurs séjours chez
  le vétérinaire d'affilée pendant une longue absence : **même après des semaines, Philibert va bien**.

## 7. Régime alimentaire (principe B)

| Catégorie | Aliments (prix en coquillages) | Effet |
|---|---|---|
| Repas du quotidien | trèfle de l'île (gratuit, illimité, +15), feuilles de pissenlit (2), feuilles de mûrier (3), chou vert (2), courge (3), haricots verts (3) | faim +25 à +32, santé +1, corpulence +1,5 à +2 |
| Fleurs | hibiscus (4), fleur de pissenlit (3, il adore) | faim +8/+12, bonheur +12/+15 |
| Friandises | mangue (5), papaye (5), figue (5), banane (8, rarement) | bonheur +20, faim +10, corpulence +6 à +8 |
| Refusés (jamais en boutique) | grillon, ver de farine, croquettes pour chat, jambon, poisson | il refuse avec une mimique et une astuce |

- **Variété** : au moins 3 verdures différentes dans ses 6 derniers repas → santé +3 en bonus.
- **Trop de fruits** : ventre rond, santé qui baisse, indigestion à 5 friandises en 24 h.
- Les aliments refusés n'apparaissent que comme **pièges** : insectes qui tombent dans « Pluie de feuilles », et
  évènements de l'île (un touriste oublie des croquettes, une mouette lâche un poisson). Les proposer à Philibert
  ne fait aucun mal : il refuse, et on débloque une fiche « Le savais-tu ? ».
- Il n'a plus faim au-dessus de 95 : il ne mange pas (rien n'est dépensé).
- **Crottes** : environ 3 h après un repas (au plus 4 au sol). S'il prend un bain juste avant, il la fait dans
  l'eau (vrai comportement d'iguane) : on change l'eau, rien à ramasser.

## 8. Autres soins

- **Bain tiède** (flaque) : propreté +35, santé +2 (une fois par jour), aide la mue. **Bain de mer / nager** :
  propreté +25, bonheur +10, énergie −10, chaleur −15, il compte pour « le Nageur ». 20 min entre deux bains.
- **Mue** : tous les 2 jours d'âge (bébé, juvénile), 5 jours (adulte), 7 jours (sage). Il pèle par morceaux,
  ça le gratte (bonheur −0,5/h) ; un bain la termine, sinon elle finit seule au bout de 30 h.
- **Lumière / dodo** : de 21 h à 7 h il dort en haut du palmier. Il faut **éteindre la lumière** (sinon il dort
  mal : énergie +7/h au lieu de +14, bonheur −0,5/h). La lumière se rallume à 7 h. Le réveiller (nourrir, bain,
  caresser) le rend **grognon** pendant 1 h (bonheur −8). On ne joue pas la nuit.
- **Sieste** : le jour, s'il tombe sous 15 d'énergie, il fait une sieste jusqu'à 50.
- **Attention / discipline** : il appelle (« ! » dans sa bulle) soit pour un **vrai besoin** (une jauge sous 30,
  malade, crottes, mue, froid), soit par **caprice** (de temps en temps, moins souvent quand la discipline monte).
  « Il veut jouer / il réclame de l'attention » (le besoin *ennui* et les caprices) n'apparaît **que si son bonheur
  est à 30 ou moins** (`SEUIL_ATTENTION`) : un caprice en cours disparaît dès qu'il est plus heureux ; la page applique
  la même règle (bulle « ! », pastille « Il t'appelle »).
  *Gronder (doucement)* un caprice : discipline +10. Gronder un vrai besoin : il est triste, et on lui montre ce qui
  ne va pas. *Féliciter* juste après une bonne action (repas de verdure, bain, retour du rocher) : discipline +4,
  bonheur +6. Ignorer un caprice deux heures : discipline +3 ; ignorer un vrai besoin : bonheur −5.
- **Caresser** : bonheur +4 (effet toutes les 2 min au plus), il agite son fanon.

## 9. Évolution

| Stade | Âge (jours de vie) | Apparence |
|---|---|---|
| Œuf | 10 premières minutes | œuf dans le sable chaud |
| Bébé | 0 à 2 j | grosse tête, petite queue |
| Juvénile | 2 à 7 j | plus long, crête qui pousse |
| Adulte | 7 à 30 j | variante choisie selon les soins |
| Vieux sage | 30 j et plus | même variante, teinte plus douce, barbichette de fanon |

Variante, décidée en devenant adulte (dans cet ordre) :
1. **le Convalescent** — 2 séjours ou plus chez le vétérinaire (petit pansement, écharpe) ;
2. **le Royal** — santé moyenne ≥ 80, bonheur moyen ≥ 70, ≤ 20 % de friandises, aucun séjour (couleurs orangées de parade des mâles : crête, fanon, pattes) ;
3. **le Gourmand** — ≥ 30 % de friandises ou ventre rond (tout rond, joues pleines) ;
4. **le Nageur** — au moins 8 bains de mer (crête bleutée, rayures marines) ;
5. **l'Insulaire** — sinon (le vert classique de l'île).

## 10. Mini-jeux (coquillages + bonheur)

Il faut qu'il soit éveillé, pas malade, avec au moins 15 d'énergie. Chaque partie : **énergie −8 prise au
lancement**, corpulence −2. On peut **abandonner** une partie (bouton « Abandonner », ou ✕) : aucun gain, et l'énergie
dépensée pour la lancer ne revient pas. Toutes les règles chiffrées : `docs/PHILIBERT-REGLES.md`.

Chaque jeu devient **plus difficile au fil de la partie** et affiche son **palier** (ou son étape) ; il se termine
tout seul en cas d'échec (vies, erreurs). Une bonne partie dure **2 à 3 minutes**, et la récompense grandit avec le
palier atteint (donc la durée) et le score. Les règles des paliers viennent du serveur (`FEUILLES`, `COURSE`,
`DEVIN`, `tempo_rythme` dans `philibert.py`), qui s'en sert aussi pour borner les scores.

1. **Pluie de feuilles** (3 min au plus) : déplacer Philibert (souris, doigt ou flèches) pour attraper les feuilles
   (+1) et fleurs (+2) qui tombent du palmier. Toutes les 20 s, un **palier** de plus (9 au plus) : ça tombe plus
   vite, plus dru, avec plus d'insectes. **5 vies** : attraper un insecte, ou rater 6 feuilles, coûte une vie.
   Pendant la partie, la souris reste dans le cadre (verrouillage du pointeur du navigateur ; Échap, Alt+Tab ou la
   touche Windows la libèrent). Si le navigateur le refuse, la souris reste libre et un message le dit.
2. **Gauche ou droite ?** (partie courte : **5 manches, 3 vies**) : deviner de quel côté il va tourner la tête.
   **Aucun indice** : le serveur tire le côté au moment du choix. Chaque erreur coûte une vie ; à la 3ᵉ, la partie
   s'arrête. Le but : la **partie parfaite** (5 sur 5 sans perdre de vie), qui rapporte le plus de coquillages.
3. **En rythme** (jeu de mémoire et de rythme) : Philibert « parle » avec trois gestes, ceux d'un vrai iguane vert
   — petit hochement, grand hochement, fanon déployé ; il faut reproduire **toute** sa suite, hochements de tête et
   fanon (boutons, ← → ↓ ou 1 2 3). À chaque réussite (un palier de plus), le serveur tire **une nouvelle suite au
   hasard**, plus longue d'un geste (de 3 à 14, jamais trois fois le même geste d'affilée), et **tous** ses gestes,
   tête comme fanon, vont **de plus en plus vite** (un temps passe de 0,78 s à 0,30 s ; la vitesse est affichée). Le
   serveur refuse une réponse donnée avant la fin de la démonstration.
4. **Course au rocher chaud** (10 étapes, 4 min au plus) : il court vers le rocher ; on saute (Espace, ↑, clic,
   doigt) par-dessus les crabes et les noix de coco ; **3 vies** (un choc = −1). À chaque étape, il court plus vite
   et les obstacles sont plus serrés (jamais au point d'être impossibles à enchaîner). Les rayons de soleil le
   réchauffent (+1 point, il court plus vite), l'ombre des nuages le refroidit. Il part avec **sa vraie chaleur du
   moment**. Arrivé : il finit étalé sur le vrai rocher de l'île (chaleur +10) ; succès « Coureur du soleil »
   (arriver avec 60 rayons).

**Récompenses** (avant le bonus « bien au chaud » × 1,25) :

| Jeu | Coquillages | Plafond par partie | Partie courte (≈ 30 s) | Bonne partie (2–3 min) |
|---|---|---|---|---|
| Pluie de feuilles | score ÷ 8 + 2 × (palier − 1) | 30 | palier 2, 28 points → 5 | palier 8, 140 points → 30 |
| Course au rocher chaud | rayons ÷ 6 + 2 × (étape − 1) + 6 si arrivé | 30 | étape 2, 8 rayons → 3 | arrivé, 80 rayons → 30 |
| Gauche ou droite ? | selon les vies perdues : 0 → 15, 1 → 8, 2 → 4 ; les 3 perdues : 1 par bonne réponse | 15 | perdue (2 bonnes) → 2 | parfaite (5 sur 5) → 15 |
| En rythme | 2 × (longueur − 2) + (palier − 1) | 25 | suite de 4, puis erreur → 6 | suite de 14 → 25 |

**Anti-triche** : partie ouverte par le serveur (jeton à usage unique), durée minimale (10 s) vérifiée, score,
palier, distance et rayons bornés par la **durée réelle** de la partie — un résultat impossible est **refusé** (la
partie est close, rien n'est gagné) —, récompense calculée par le serveur, **120 coquillages par jour au plus**
gagnés aux jeux.

## 11. Coquillages, boutique, garde-robe

- On commence avec 20 coquillages. On en gagne aux mini-jeux, en **ramassant** sur la plage (1 à 3, toutes les
  3 h), avec certains évènements et les succès.
- **Boutique** : aliments, remède (8), lampe chauffante (40, une fois), 23 accessoires et 9 décorations. Chaque objet
  a une **rareté** (`RARETES`) : *commun*, *rare*, *très rare*, *légendaire*. Les pièces rares sont faites à la main
  par les artisans de l'île voisine, en un seul exemplaire : c'est ce qui justifie leur prix.

  | Emplacement | Communs | Rares et plus |
  |---|---|---|
  | Tête | fleur de frangipanier 12, chapeau de paille 25, couronne d'hibiscus 30, bob de pêcheur 35, chapeau melon 40 | tricorne de pirate 180 et haut-de-forme 200 (rares), couronne d'or 450 (très rare), diadème de nacre 800 et couronne de corail 850 (légendaires) |
  | Yeux | lunettes de soleil 20, lunettes rondes 28, lunettes en cœur 45 | monocle doré 150 (rare), lunettes d'or 380 (très rare) |
  | Cou | foulard 15, collier de fleurs 18, nœud papillon 30 | dent de requin 140 et collier de perles 220 (rares), médaille d'or 400 et collier de jade 420 (très rares), cape royale 900 (légendaire, posée sur le dos) |
  | Île | château de sable 12, coquillages 10, bouée 15, parasol 20, hamac 30 | statue tiki 120 et petit phare 260 (rares), coffre au trésor 500 (très rare), bénitier et sa perle 750 (légendaire) |

  **Gains et dépenses** (ordres de grandeur) :

  | Gains | Par jour | Dépenses | Prix |
  |---|---|---|---|
  | Mini-jeux (≈ 4 bonnes parties) | **120 au plus** | nourriture | 0 (trèfle) à 10 |
  | Ramasser sur la plage (toutes les 3 h) | ≈ 8 | remède | 8 |
  | Noix de coco, piège jeté ou refusé | +2 à +4, de temps en temps | vétérinaire | 15 au plus |
  | Succès | 0 à 20, une fois chacun | accessoires et déco communs | 10 à 45 |
  | | | lampe chauffante | 40 (une fois) |
  | | | pièces rares, très rares, légendaires | 120 à 900 |

  Chaque partie coûte 8 d'énergie : on fait 4 ou 5 bonnes parties par jour, pas plus. Avec ≈ 100 coquillages par
  jour (jeux et ramassages), une pièce légendaire demande environ une semaine.
  Les **soins essentiels ne sont jamais bloqués** : remède et nourriture restent à 10 coquillages au plus, le trèfle
  est gratuit et un séjour chez la vétérinaire ne demande jamais plus que ce qu'on a. Succès « Pièce de collection »
  pour un premier objet légendaire. Dans la boutique : ruban et bordure de couleur (bleu, violet, or ; reflet doré
  qui passe sur les pièces légendaires).
  **Chaque objet y est montré tel qu'il est en jeu** (`vignette()` dans `philibert-ile.js`) : un accessoire est porté
  par le Philibert du joueur (son stade, ses couleurs, ses marques ; un œuf est montré en bébé), cadré sur la tête
  entière pour un chapeau, au plus près de l'objet pour les lunettes et les colliers, sur tout le dos pour la cape. La
  lampe chauffante et les 9 objets de déco sont repris du dessin même de l'île (`decor()` les range chacun dans un
  groupe `data-deco`), au soleil de 11 h de la saison en cours, puis recadrés sur l'objet. Les cadres sont mesurés une
  fois dans un calque caché puis gardés. Les aliments et le remède gardent leur icône (la même qu'au repas).
- **Garde-robe** : un accessoire par emplacement (tête, yeux, cou), visible sur l'île et en haut de la page. Placement
  vérifié sur chaque stade (bébé, juvénile, adulte, vieux sage) et chaque posture (debout, à plat au soleil,
  endormi) : chapeaux et couronnes posés sur le crâne, derrière les yeux ; colliers et foulard derrière l'écaille
  de la joue puis sous la gorge (un peu plus bas sur le vieux sage, à cause de ses bajoues) ; la cape se pose sur le
  dos, sous les pattes de devant, et suit la marche ; la médaille est plus petite sur le bébé.

## 12. Carnet

Historique (naissance, éclosion, maladies, séjours chez le vétérinaire, mues, évolutions… 300 lignes au plus),
statistiques (repas, friandises, bains, jeux, refus, séjours, saisons…), **succès** (27), **cartes postales** reçues,
fiches **« Le savais-tu ? »** débloquées (20), âge en jours.

**Album** : une photo de chaque étape de sa vie (éclosion, juvénile, adulte avec sa variante, vieux sage) et
les **Philibert d'avant** : quand on recommence avec un nouvel œuf, l'ancien part vivre sur une île voisine et
garde sa place dans l'album (portrait, dates, âge, repas, parties, mues, succès, séjours chez la tortue ; 30 au
plus). Un œuf qui n'a pas éclos n'y entre pas.

**Tuile du sommaire** : humeur, besoin principal, âge et coquillages, avec des accès directs (Nourrir, Jouer,
Boutique, Carnet). Elle reste là même si Philibert est masqué en haut de la page : c'est toujours une entrée vers
son île.

## 13. Notifications et réglages

- **Sur le PC seulement** : depuis le téléphone (accès réseau), Philibert n'apparaît pas (ni en haut, ni île, ni tuile,
  ni réglage) et le serveur refuse `/api/philibert…` (« réservé au PC »), comme les mises à jour.

- **Bulle** sur Philibert en haut de la page quand il a vraiment besoin de soin (« ! »), cœur quand il est
  heureux, « Zzz » la nuit, nuage gris quand il est malade.
- **Notification Windows** (facultative, via le navigateur, comme les alertes de NEXUS) quand il tombe malade ou
  part chez le vétérinaire — jamais en mode jeu. **Discord** (facultatif) via le bot de NEXUS s'il est configuré.
- **Bruits de l'île** (réglage *ambiance*, et bouton dans l'en-tête de l'île) : houle et écume toujours, vent par
  ciel couvert ou en saison fraîche, goélands le jour au soleil, grillons et petites grenouilles la nuit (synthétisés,
  Web Audio) ; **pluie et orage : de vrais enregistrements libres de droit** (`static/sons/`, voir « Crédits des
  sons ») : une averse enregistrée dehors au bord de l'océan, en boucle sans couture, qui monte doucement, et pendant les orages (parfois sous les averses de la saison des pluies) un vrai
  coup de tonnerre qui roule et s'éteint, de hauteur et de force un peu différentes à chaque fois (plus fréquent
  et plus fort pendant un orage). Les fichiers ne sont chargés qu'à la première averse. Seulement quand l'île est
  ouverte, l'onglet visible, hors mode jeu et avec les petits sons activés ; coupés avec « réduire les animations ».
- **Volumes** (réglages `volume_ambiance` et `volume_jeux`, de 0 à 100, 60 par défaut = le volume d'origine) : un
  curseur pour les bruits de l'île et un pour les petits sons et les mini-jeux, dans les Réglages ; le volume des
  mini-jeux a aussi son petit curseur dans l'en-tête de chaque jeu. Le changement s'entend tout de suite (sans
  relancer les bruits de l'île), puis il est enregistré.
- **Couleurs de l'interface** (bouton lune/soleil dans l'en-tête de l'île, qui bascule entre clair et sombre, ou
  réglage *theme*) : *automatique* (sombre si le fond du profil du panel est sombre ou
  s'il fait nuit sur l'île), *clair* ou *sombre*. Contrastes vérifiés : texte ≥ 12 : 1, texte secondaire ≥ 7 : 1,
  pastilles et encadrés ≥ 7 : 1, rubans de rareté ≥ 5,8 : 1. La scène, elle, suit toujours l'heure de l'île.
  Le rafraîchissement automatique (toutes les 30 s) attend qu'on ait fini de choisir dans une liste ou une case d'un
  panneau ouvert (sinon la liste se refermait).
- **Réglages** : afficher/masquer Philibert en haut, vitesse (normale / lente), sons, volumes (bruits de l'île ;
  petits sons et mini-jeux), notifications Windows, Discord, mode vacances, recommencer avec un nouvel œuf (double
  confirmation).

### Crédits des sons

Les deux enregistrements de `static/sons/` sont sous licence **CC0** (domaine public : libres de droit, aucune
attribution obligatoire) ; on les cite par politesse.

| Fichier | Origine | Licence |
|---|---|---|
| `pluie.mp3` | « Outdoor Rain with Distant Ocean » par Jeff Final Boss, RouteNote Licensing : une averse enregistrée dehors, l'océan qui gronde au loin ; extrait de 50 s (de 19,8 s à 70,4 s, découpé sans réencodage), bouclé à la lecture par un fondu de 2,5 s | CC0 |
| `orage.ogg` | « Rain + Long Thunder », OpenGameArt (`rain-thunder.ogg`) ; on en joue le passage du tonnerre (à partir de 20 s) | CC0 |

## 14. Données (`data/philibert.json`)

Un seul objet JSON (version `v: 1`), écrit de façon atomique : jauges, corpulence, UV, discipline, position,
lumière, lampe, crottes (+ crottes à venir), mue, maladie (+ causes), vétérinaire, vacances, appel, évènement,
coquillages, inventaire, accessoires, déco, statistiques, moyennes de soins, carnet, cartes, succès, fiches,
réglages, mini-jeu en cours. Le fichier n'est jamais envoyé ailleurs, jamais dans Git.

## 15. API

| Route | Rôle |
|---|---|
| `GET /api/philibert` | État calculé (jauges, humeur, besoins, météo, position…) |
| `GET /api/philibert/catalogue` | Aliments, boutique, succès, nombre de fiches |
| `GET /api/philibert/carnet` | Historique, statistiques, succès, cartes postales, fiches débloquées |
| `POST /api/philibert/action` | `{action, …}` : nourrir, chauffer, lampe, lumiere, bain, nettoyer, soigner, caresser, feliciter, gronder, ramasser, acheter, porter, retirer, evenement, carte_lue, vu, vacances, reglages, recommencer |
| `POST /api/philibert/jeu/debut` | `{jeu}` → jeton, graine, durée (ou première suite) |
| `POST /api/philibert/jeu/coup` | `{jeton, choix}` (gauche/droite) ou `{jeton, reponse}` (hochements) |
| `POST /api/philibert/jeu/fin` | `{jeton, score, insectes}` → récompense calculée par le serveur |

Toutes les valeurs (jauges, coquillages, durées) sont calculées par le serveur : le navigateur n'envoie que des
intentions. Journal d'activité (catégorie « Philibert ») : éclosion, évolutions, départ et retour du
vétérinaire, vacances, nouvel œuf — pas les repas (pas de spam).

## 16. Animations et design (version 2)

Inspirations (principes seulement, rien n'est repris) : cycle de marche des quadrupèdes en 4 temps (pose, appui,
lever, passage) avec des pattes décalées ; posture étalée des lézards (pattes de côté, en deux segments) ; interfaces
« cosy » (icônes plutôt que texte, coins arrondis, couleurs douces, cohérence) ; animations web en transform/opacity,
courbes douces pour les déplacements et à rebond pour ce qui apparaît.

- **Dessin** : ombrage en dégradé, reflets, rangées d'écailles, épines du fanon, yeux plus expressifs (deux
  reflets), pattes en deux segments à cinq doigts, queue en deux parties.
- **Marche** : paires diagonales, genou plié pendant le passage, corps qui ondule, queue en S ; vitesse accordée au
  rythme des pattes (il ne « glisse » plus). Il regarde toujours là où il va : s'il change de sens, il fait d'abord
  demi-tour (0,3 s), puis il part (en haut de la page comme sur l'île). En haut de la page : quelques images par pas seulement (léger).
- **Île** : palmes qui ondulent au vent le jour, écume qui respire autour de l'île, reflets sur la mer, soleil et
  ses rayons qui tournent lentement, étoiles qui scintillent, lucioles la nuit, papillons au printemps et en été,
  crabes qui trottinent ; Philibert respire au repos et se déplace par `transform` (unités de conteneur `cqw`).
- **Effets** : cœurs (caresse), miettes et aliment qui part vers sa bouche (repas), gouttes (bain), étoiles
  (félicitations, guérison, succès), coquillages (gains).
- **Bain** : il marche jusqu'au bord de l'eau (mer ou flaque), y entre avec un « plouf » et des éclaboussures, plonge
  un peu puis nage comme un vrai iguane vert : pattes repliées, seuls la tête et le haut du dos dépassent, la queue
  ondule, des ronds s'élargissent à la surface ; puis il ressort, revient sur le sable en marchant et s'ébroue.
- **Palmier** : le soir, il marche jusqu'au pied du palmier, se dresse contre le tronc, grimpe le long du tronc courbe
  (pattes en mouvement) jusqu'à la couronne et s'installe sur sa palme pour dormir ; le matin, il redescend la tête la
  première. (Seulement si l'île est ouverte à ce moment-là ; rien avec « réduire les animations ».)
- **Lanterne et lampe chauffante** : allumer ou éteindre ne redessine plus le décor (les deux états y sont déjà, on
  montre le bon) : les vagues, crabes, oiseaux et nuages continuent sans repartir de zéro, et la pénombre change en
  douceur.
- **Interface** : en-tête avec médaillon, puces météo et saison ; jauges en cartes avec icône colorée (qui pulse
  doucement quand elle est basse) ; bulle de paroles de Philibert ; tuiles d'actions à icônes dessinées
  (`philibert-icones.js`, une seule famille d'icônes au lieu d'émojis) ; **palette de nuit** (bleu nuit) quand il
  fait nuit sur l'île.

### Version 3 : un dessin réaliste (16/11/2026)

Chaque élément a été redessiné d'après des descriptions et des photos réelles (principes seulement, aucun dessin
repris) : fiches d'espèces de l'iguane vert (zoo d'Honolulu, IUCN Iguana Specialist Group, Animal Diversity Web,
université de Floride), du cocotier (Kew, CTAHR Hawaï), du crabe fantôme de l'Atlantique et des crabes violonistes
(études des signes de la grosse pince), du vol des goélands (battement, aile fléchie au poignet) ; descriptions de lagons
et de plages des Caraïbes ; conseils de peintres pour le ciel et les cumulus.

- **Philibert** : silhouette naturaliste de profil — tête haute aux joues fortes, **grande écaille ronde et pâle
  sous l'oreille** (subtympanique), tympan, arcade sourcilière, iris doré à pupille ronde, narine, rangées d'écailles
  des lèvres, œil pariétal ; **fanon** bordé de petites épines ; **crête** d'épines fines penchées vers l'arrière,
  plus hautes sur la nuque, prolongée sur la base de la queue ; **queue** très longue, effilée et **annelée** ;
  pattes musclées (genou vers l'avant, coude vers l'arrière) et longs doigts griffus. Volume par dégradés (dos
  sombre, flancs verts, ventre pâle) et fine texture d'écailles granuleuses (omise sur le petit Philibert du haut).
  Couleurs vraies : le **froid l'assombrit** (un lézard fonce pour capter la chaleur), la maladie le pâlit, le
  vieux sage devient gris-olive, le Royal prend l'**orange de parade** ; les joues roses « dessin animé » ont
  disparu. L'œuf est un œuf de reptile, souple et cabossé, à moitié enfoui dans son nid de sable.
- **Ciel** : dégradé du zénith vers un **horizon clair et voilé** ; soleil sans rayons dessinés, avec son halo ;
  **lune à sa vraie phase** (calculée sur le mois lunaire) avec ses mers sombres ; Voie lactée discrète ;
  **cumulus** au sommet éclairé et à la base plate et grise, plus petits et plus plats vers l'horizon.
- **Mer** : bleu profond voilé à l'horizon, texture de vagues **en perspective** (plus serrées au loin), voile de
  crêtes qui miroite, **colonne de reflets** sous le soleil ou la lune, **lagon** turquoise sur le sable blanc avec
  des reflets de lumière au fond (caustiques), patates de corail, **dentelle d'écume** le long du rivage.
- **Plage** : sable mouillé plus sombre au bord, sable grainé, laisse de mer, coquillages, galets, herbes des dunes à
  épis, **liseron de mer** (feuilles en cœur, fleurs roses) ; **cocotier** au stipe annelé et renflé, aux palmes
  pennées dont les folioles retombent, avec une palme sèche et ses noix ; **rocher** volcanique à facettes
  (éclairé du côté du soleil) avec lichens et air qui tremble au-dessus quand il chauffe ; flaque bordée de galets ;
  **ombres portées** à l'opposé du soleil, plus longues le matin et le soir ; crottes d'iguane avec leur partie
  blanche (comme chez tous les reptiles).
- **Faune** (d'après des photos et des vidéos de goélands argentés, de crabes fantômes et de crabes violonistes) :
  - **goélands** : tête blanche, bec jaune épais à tache rouge, œil jaune pâle cerclé d'orange, manteau gris, bouts
    d'ailes noirs à miroirs blancs, pattes roses ; en vol, chaque aile a un bras et une main articulés : vrai cycle de
    battement (en remontant, la main se replie au poignet ; en descendant, l'aile s'étend), puis un long plané avec de
    petits ajustements ; l'un d'eux vient **se poser** sur la plage (pattes sorties), **marche** (pattes en
    alternance, la tête qui avance et recule), regarde autour de lui, picore le sable et repart ;
  - **crabes fantômes** : carapace presque carrée couleur sable, granuleuse, très longs pédoncules aux gros yeux
    sombres, pinces blanches inégales, pattes à trois articles ; ils filent de côté (pattes en alternance), s'arrêtent
    net, dressent les yeux, agitent la pince, **s'enfouissent** dans le sable (grains projetés), laissent dépasser les
    yeux, puis ressortent ; actifs aussi la nuit ;
  - **crabe violoniste** : petite carapace bleu-vert tachetée, pédoncules fins, **énorme pince orange** aux doigts
    blancs qu'il lève et rabaisse pour faire signe ;
  - frégate qui plane, papillons julia et soufré.
- **Couleurs du moment** : palmes plus chaudes au coucher, ternes sous la pluie (brume au loin), Philibert dans la
  pénombre la nuit (moins quand la lanterne est allumée).
- **Objets et aliments** dessinés comme les vrais (mangue dégradée vert-jaune-rouge, papaye ouverte et ses graines,
  feuille de mûrier dentée, trèfle à chevrons, chou vert nervuré, flacon de remède ambré…), carte postale avec une
  tortue verte à écailles, pancarte en planche de bois.
- **Taille** : fenêtre plus grande (jusqu'à 1600 px de large) et **scène sur toute la largeur** (plus de bandes
  unies sur les côtés) ; si l'écran est bas, seul le haut du ciel est rogné (20 % en général, 25 % au plus) et le
  soleil et la lune passent toujours plus bas que cette marge ; textes, jauges (3 × 2) et tuiles un peu plus grands
  dans une grande fenêtre ; le Philibert qui se promène en haut est 20 % plus grand (115 × 58 px, 86 × 43 sur
  téléphone).
- **Mini-jeux** : mêmes dessins que l'île (palmes au-dessus de la pluie de feuilles, vraies feuilles nervurées,
  hibiscus, scarabée ; cocotiers en parallaxe, crabes, noix qui roulent, rocher, nuages et leurs ombres dans la
  course) ; le fond de plage est peint une seule fois sur un canevas hors écran.

### Version 4 : le squelette (28/11/2026, phase 1 du plan « visuels et animations »)

Le dessin ne change pas : il est découpé en morceaux (`morceaux()` dans `philibert-dessin.js`) et posé sur des os
animés en JavaScript (`philibert-squelette.js`), au lieu de règles CSS sur des morceaux figés.

- **Os** : tronc (pivot 62,48 : respiration, ondulation de la marche, posé à plat) ; cou et tête (86,37) ; fanon
  (94,40.4, il se déploie) ; paupière (un vrai clignement, toutes les 3,5 à 8 s) ; **queue** en chaîne de 8 os (chaque
  point de la forme d'origine suit ses deux os les plus proches : au repos, la queue est exactement celle du dessin) ;
  **pattes** : hanche ou épaule sur le tronc, cuisse et jambe placées par **cinématique inverse** depuis le pied
  (genou des pattes arrière vers l'avant, coude des pattes avant vers l'arrière, comme chez les lézards).
- **Marche** : paires diagonales ; un **pied posé reste à sa place à l'écran** pendant que le corps avance (sa position
  est retenue avec `getScreenCTM`), il ne glisse jamais — en haut de la page, sur l'île, en grimpant au palmier
  (Philibert tourné de 70°) ou retourné ; le rythme des pas suit la distance réellement parcourue (une foulée = 13
  unités du dessin) ; le pied levé décolle, doigts relevés, et se repose plus loin ; la tête reste stable quand le
  corps ondule ; la queue ondule avec un léger retard (ressorts).
- **Poses** : à plat (soleil, sommeil) : corps posé, genoux à hauteur de hanche, pieds à plat sur le sable (une patte
  écartée sur le côté se voit de profil plus courte : ses os raccourcissent un peu) ; nage : pattes tendues vers
  l'arrière le long du ventre. Quand l'île remplace le dessin (il se met au soleil, entre dans l'eau…), le nouveau
  squelette reprend l'état du précédent : **le passage d'une pose à l'autre est progressif**.
- **Comportements** : les mêmes classes que le dessin classique sur le conteneur `.phb-anim` (marche, hoche,
  hoche-petit, hoche-grand, fanon, mange, refus, triste, regarde, plat, dort, nage, grimpe, malade, cligne), avec les
  mêmes durées (et la vitesse `--phb-t` du jeu « En rythme ») ; une classe retirée puis remise aussitôt relance
  l'animation. Ce qui bouge tout le dessin (saut, plongeon, frisson, nage) reste en CSS.
- **Accessoires** : chapeaux, couronnes et lunettes sont accrochés à l'os de la tête, colliers à mi-chemin entre la
  tête et le tronc, la cape au tronc : ils suivent tous les mouvements.
- **Interrupteur** : Réglages de l'île, « Animations naturelles » (coché par défaut, mémorisé dans ce navigateur) ;
  décoché, c'est l'ancien dessin animé en CSS, toujours là. La course (images fixes des pattes) garde le dessin classique.

### Version 4, suite : des gestes d'iguane (phase 2)

D'après le comportement des iguanes verts (principes seulement) :

- **Bouche et langue** : une mâchoire qui pivote à la commissure (la gorge rouge sombre apparaît entre les lèvres) et
  une langue charnue et rouge, non fourchue. Il donne de petits **coups de langue** pour « goûter » l'air ou le sable ;
  au repas, un coup de langue sur l'aliment, puis la bouche s'ouvre quand la tête descend et se referme d'un coup (il
  croque) ; **trop chaud** (chaleur au-dessus de 85, classe `chaud`) : il garde la bouche grande ouverte un moment
  pour se rafraîchir, comme les vrais iguanes.
- **Yeux** : c'est la **paupière du bas** qui monte pour cligner ; la **pupille suit** ce qu'il regarde.
- **Regard** : il suit des yeux la souris quand elle bouge près de lui, et sur l'île les crabes, le crabe violoniste,
  les goélands et les papillons qui passent devant lui (la tête se relève ou s'abaisse un peu vers eux).
- **Fanon** : il **ballotte** avec un léger retard quand la tête bouge, et se déploie vers le bas et un peu vers
  l'avant. Le hochement de l'île (fierté, guérison, bonjour) devient une **parade** : fanon à moitié déployé et avant
  du corps relevé.
- **Bain de soleil** : pattes avant posées à plat, **pattes arrière étirées vers l'arrière** le long de la queue,
  plante vers le ciel.
- **Petits gestes spontanés** au repos (toutes les 7 à 17 s) : coup de langue, coup d'œil vers le haut ou le bas, fanon
  qui frémit, bout de la queue qui se relève. Jamais endormi, en marchant ni à la nage.
- **Mini-jeux** : gestes purs, comme avant (ni parade, ni geste spontané, ni regard), pour qu'on reconnaisse chaque
  hochement et chaque fanon du jeu « En rythme ».

### Version 4, phase 3 : le rendu du corps

- **Lumière** : un éclairage orienté vers la source (`o.lumiere` : direction, force, teinte) sur le corps, la tête, la
  queue et le fanon, en plus des couleurs naturelles (dos sombre, ventre pâle). Sur l'île, elle vient du **soleil ou
  de la lune** (`lumierePerso`) : chaude le jour, orangée à l'aube et au coucher, bleutée la nuit, plus faible sous
  les nuages ou la pluie ; ailleurs, d'en haut et un peu à gauche. Le **reflet de l'œil** se place du côté de la
  lumière ; quand Philibert se retourne, le squelette retourne l'éclairage et le reflet (la lumière reste du même
  côté de l'écran).
- **Écailles par zone** : gros **tubercules coniques sur la nuque** (éclairés comme de petits cônes), écailles plus
  grosses le long du dos, fines écailles granuleuses des flancs, plaques sur le dessus de la tête, et la grande écaille
  ronde sous l'oreille **nacrée** (reflets rosés, bleutés, verts).
- **Bandes et taches** : bandes sombres irrégulières, un peu penchées vers l'arrière, marquées en haut et qui
  s'estompent vers le ventre ; quelques mouchetures chez l'adulte et le vieux sage.
- **Mue** : lambeaux de vieille peau translucides et ternes, aux bords irréguliers qui se soulèvent (liseré clair et
  fine ombre dessous), sur le corps et la tête.
- **Ombres de contact** (squelette) : sous chaque pied, nette quand il est posé et plus pâle quand la patte se lève ;
  sous le ventre quand il est à plat.
- **Peau mouillée** : en sortant du bain, reflets brillants le long du dos, de la tête et de la queue, et des gouttes ;
  tout sèche en une vingtaine de secondes (classe `mouille`, fondu CSS).
- Correctif du squelette : après un demi-tour, il retient bien son nouveau sens (avant, ses pieds ne se reposaient
  plus en marchant jusqu'au dessin suivant).

### Version 4, phase 4 : une île vivante et cohérente

- **Un seul vent** (`vent(e)`) : un sens et une force selon la météo (soleil 0,3, nuages 0,5, pluie 0,8 ; +0,45 pendant
  un orage ou par grand vent ; plus calme la nuit), qui tourne d'une heure à l'autre. Variables CSS `--vd` (sens) et `--vf`
  (force) sur `.phb-decor` : les palmes s'inclinent et ondulent plus vite quand il souffle fort, les herbes des dunes
  plient du même côté, la pluie tombe en biais dans le même sens, les nuages filent dans ce sens et plus vite.
- **Ressac** : une lame d'eau translucide monte sur le sable, y laisse une ligne d'écume et se retire (cycle de 6,5 s) ;
  le sable mouillé fonce quand elle arrive, puis sèche.
- **Traces** : à chaque pied posé sur le sable, le squelette signale le pas (évènement `phb-pas`, coordonnées d'écran)
  et l'île y laisse une **empreinte** qui s'efface en 25 s (rien dans la flaque, dans l'eau ni en grimpant) ; en levant
  le pied, il projette parfois un peu de **sable** vers l'arrière (`phb-sable`) ; les crabes laissent de petites traces
  quand ils filent (12 s) ; des **ronds** s'élargissent quand il entre dans l'eau. 70 marques au plus à la fois.
- **Pluie** : des gouttes **rebondissent** sur le sable et dans la flaque (petites couronnes) ; la **flaque se remplit**
  peu à peu (elle grandit pendant une minute).
- **Chaleur** : par grand soleil (astre haut), l'air tremble au-dessus du sable, en plus du rocher.
- Tout est en CSS (transform, opacity) ; rien en mode jeu, ni avec « réduire les animations » (île calme, pas de traces).

### Version 4, phases 5 et 6 : partout pareil, et la qualité

- **Mini-jeux** : la course n'utilise plus 3 images du dessin classique, mais **8 images d'un vrai cycle de marche** et le
  **saut** (pattes repliées, museau levé), tirées du squelette (`PhilibertSquelette.images(o, n)`, même marche que
  l'animation, le sol défile sous lui) ; dans la pluie de feuilles, il **marche** quand il se déplace et se tourne du
  côté où il va ; « En rythme » et « Gauche ou droite » utilisent le squelette animé. Le petit Philibert du haut garde
  la version allégée (sans textures, 30 images/s au plus).
- **Dessin en image** (canevas des jeux, sans le CSS de la page) : la peau mouillée et la paupière sont cachées dans le
  dessin lui-même (`opacity="0"`, paupière à hauteur nulle) ; le CSS de la page les montre quand il le faut.
- **Vérifié** (copie de test) : 144 poses (4 stades × debout, à plat, nage, 8 images de marche, saut, avec chapeaux
  hauts et cape) restent dans le cadre du dessin ; gestes extrêmes (bouche grande ouverte, grand hochement, regard
  vers le haut) aussi, sauf le fanon du vieux sage qui dépasse d'1,3 unité au grand hochement, comme le dessin
  classique (l'île et le haut de la page ne coupent pas le dessin) ; chaque accessoire est porté par le bon os
  (chapeau et lunettes : tête ; collier : cou ; cape : tronc) ; pieds posés : 0 px de glissement en marchant et en
  grimpant ; durées du jeu « En rythme » identiques ; aucun geste spontané ni regard dans les jeux.
- **Mesuré** : au repos 0,24 ms par image (la position à l'écran n'est lue que 2 à 3 fois par seconde, pour le regard et
  les demi-tours) ; en marche 0,9 ms (lue à chaque image, pour poser les pieds).

### Version 5 : les textures (T1 et T2 : la peau)

Textures **générées par le code** (`philibert-textures.js`), sans aucune image à télécharger ni droit à gérer :

- **Moteur** : chaque texture est une carte de relief en gris neutre, posée sur les couleurs en mode « incrustation »
  (`mix-blend-mode: overlay`) : les bosses éclairées éclaircissent la couleur, les joints la foncent, la couleur reste
  celle de Philibert (variantes, mutations, marques, froid). Écailles : cellules de Voronoï pavables (rangées décalées
  comme des écailles imbriquées), dôme au centre, joint au bord, ombrage par la normale du relief (lumière d'en haut),
  fin grain. Générées une seule fois, d'avance quand le navigateur est libre (≈ 47 ms pour les cinq en 128 px).
- **Dans la page** : motifs partagés (un `<defs>` caché, `url(#phbt-…)`) ; **dessin utilisé comme image** (course) :
  motifs intégrés, en 64 px (`texturesIntegrees: true`).
- **Peau** : fines écailles granuleuses des flancs et des pattes, grosses écailles le long du dos, plaques en travers du
  ventre, plaques du crâne, écailles en anneaux de la queue. Le petit Philibert du haut (version allégée) garde les
  anciens motifs légers.

### Version 5, T3 : les matières de l'île

- **Nouvelles textures générées** (bruit fractal pavable, alvéoles, fibres) : **sable** (grain fin et rides douces et
  irrégulières laissées par le vent), **roche** (roche patinée : grandes ondulations, grain fin, fissures fines, rares petits creux ; depuis le 29/11/2026, plus de basalte poreux), **écorce** (fibres du stipe),
  **eau** (vaguelettes allongées). ≈ 0,1 ms une fois générées (elles le sont d'avance, quand le navigateur est libre).
- **Sur l'île** : le sable de toute l'île, le **fond du lagon** vu à travers l'eau (rides de sable), le rocher
  (`N.rocher(…, { texture })`) et le tronc du cocotier (`N.stipe({ texture })`) ; la mer a deux calques de
  **vaguelettes** en perspective (plus fines au loin) qui glissent d'un motif exactement, dans le sens du vent
  (immobiles avec « réduire les animations »). Toujours en incrustation sur les couleurs (jour, coucher, nuit, pluie).
- Les images des mini-jeux n'emportent que les textures de la peau (plus légères).
- **Mesuré**, panneau affiché, île ouverte avec toutes ses animations : 165 images/s au repos comme en marche, aucune
  image de plus de 25 ms.

### Version 5, T4 : le ciel et l'ambiance

- **Nuages en volume** : texture générée en « bourrelets » (somme de |2 × bruit − 1| à plusieurs échelles, comme les
  choux-fleurs d'un cumulus), éclairée d'en haut, posée en incrustation sur chaque nuage (`N.nuage(…, { texture })`) :
  sommets éclairés, creux ombrés, aux couleurs du moment (blanc le jour, rose au coucher, gris sous la pluie).
- **Brume atmosphérique** : l'horizon se voile de la couleur du ciel (`.phb-horizon`, plus épaisse sous les nuages et
  la pluie, légère la nuit) ; l'île voisine et la mer au loin s'y estompent.
- **Nuit** : une poussière de 90 étoiles très fines qui scintillent doucement (plus serrées le long de la Voie lactée),
  en plus des 64 étoiles ; un **grain** très léger sur toute la scène (texture générée, en incrustation).
- **Mesuré** (panneau affiché) : 165 images/s sous la pluie, la nuit et au coucher, aucune image lente.

### Version 5, T5 : les matières des accessoires

- **Matières générées**, à l'échelle des accessoires : **paille tressée** (brins dessus-dessous et leurs fibres :
  chapeau de paille), **toile** tissée fine (bob, foulard), **feutre** duveteux (melon, tricorne ; à peine sur la soie du
  haut-de-forme), **or brossé** à stries (couronne d'or, médaille), **nacre** en couches ondulées (diadème), **velours**
  (cape), **jade** nuageux veiné (disque du collier de jade), **corail** poreux (bandeau de la couronne de corail).
  Posées en incrustation sur leurs couleurs (`mt(d, matière)` dans `accessoires`), discrètes aux tailles réelles.
- Correctif : l'écaille nacrée de la joue (phase 3) avait le même identifiant de dégradé que le diadème (`-na`) : le
  diadème prenait le dégradé translucide de la joue. La joue utilise maintenant `-nc`.
- Les images des mini-jeux emportent la peau et les matières des accessoires (en 48 à 64 px) : ≈ 120 Ko par image,
  générées en ≈ 30 ms pour la course.
- Non fait : les icônes de la boutique (aliments, objets) gardent leur dessin, une texture s'y verrait à peine.
  (Depuis, accessoires, lampe et déco y sont montrés avec leur vrai dessin, matières comprises : voir § 11.)

### Version 5, T6 : vérification d'ensemble (28/11/2026)

Sur une copie isolée, panneau du navigateur affiché :

- **Île** : tous les panneaux (carnet et ses 7 onglets, garde-robe, boutique, réglages, jeux) s'ouvrent sans erreur ;
  portraits, médaillon et album corrects.
- **Mini-jeux** : les quatre démarrent (« Gauche ou droite » et « En rythme » avec le squelette animé, pluie de
  feuilles et course sur leur canevas avec les images du squelette et leurs textures).
- **Mémoire** : après 10 ouvertures et fermetures de l'île, 2 squelettes actifs seulement (haut de la page et île),
  textures définies une seule fois.
- **Mode jeu** : animations CSS de l'île arrêtées, squelette figé (mis à jour seulement quand son état change).
- **Ancienne animation** (Réglages, « Animations naturelles » décoché) : île et haut de la page reviennent au dessin
  classique, et inversement.
- **Fluidité** : 165 images/s sur l'accueil (Philibert du haut au repos et en promenade) et sur l'île (repos, marche,
  pluie, nuit, coucher), aucune image de plus de 25 ms ; aucune erreur dans la console.

### Version 6, O1 : le moteur commun de la faune

Ce qui servait au squelette de Philibert est sorti dans `philibert-moteur.js` pour les crabes, les goélands et les
palmes à venir : outils de calcul (matrices, images clés, ressorts avec amortissement réglable), **cinématique inverse
à deux os** (`ik2`), **position à l'écran** (`ecran`, pour poser un pied sans glisser), **une seule boucle** pour toutes
les créatures (chacune donne sa cadence ; lectures avant écritures ; figé en mode jeu et avec « réduire les
animations » ; une erreur n'arrête que la créature en cause), un **petit cerveau** (états à durées, enchaînés au hasard,
interruptibles) et des **repères partagés** (la souris ; Philibert publie sa position sur l'île). Philibert passe par ce
moteur sans changer : mêmes mesures qu'avant (pieds posés, gestes, durées du jeu « En rythme », 165 images/s).

### Version 6, O3 : les crabes

- **Dessin** (vus de face, `PhilibertCrabes.svg`) : crabe fantôme (carapace couleur sable granuleuse, texture générée,
  sillon en H ; longs pédoncules dont le bout est presque tout œil ; pinces blanches inégales ; pattes fines et
  poilues, articulations marquées) et crabe violoniste (carapace bleu-vert tachetée, pince énorme orange aux doigts
  blancs).
- **Squelette** : 8 pattes en trois articles ; du corps à la cheville par cinématique inverse (genou vers le haut), puis
  le dactyle jusqu'au bout posé, qui penche selon l'écart à sa place. Le bout d'une patte posée reste à sa place à
  l'écran (0,03 px mesuré) : marche de côté par deux groupes de quatre pattes en diagonale, rythme réglé sur la
  distance (foulée de 14 unités pour le fantôme, 11 pour le violoniste), le corps se balance et penche vers où il va.
- **Cerveau** : il trottine, sprinte (démarrage vif, arrêt net), guette (yeux tendus, corps levé), et le fantôme creuse
  et **s'enfouit** (seuls les yeux dépassent du trou, grains de sable projetés) avant de ressortir ; le violoniste
  **fait signe** en levant sa grosse pince. Il **fuit** quand Philibert approche (sa position est publiée par son
  squelette). Chacun reste sur son bout de plage (`data-min`, `data-max`, en largeurs de crabe).
- Sur l'île : `<div class="phb-crabe js" data-crabe="fantome">`, animés par `PhilibertCrabes.animer` ; cadence 12
  images/s au repos, 30 en marche, 60 en sprint. Avec « Animations naturelles » décoché : les anciens crabes animés
  en CSS. La course utilise le nouveau crabe (dessin fixe) comme obstacle.

### Version 6, O2 : les goélands

- **Dessin** (goéland argenté, de profil) : corps et tête blancs, manteau gris avec texture de plumes (modèle
  `plumes` des textures générées), bec jaune à tache rouge, œil jaune pâle cerclé d'orange, pattes roses palmées.
- **En vol** (`PhilibertOiseaux.svgVol`) : chaque aile a deux os (bras, main) projetés à l'écran (vue de profil un peu
  d'en haut : la corde reste horizontale, l'aile proche passe devant le ventre) et sa forme est recalculée à chaque
  image : bout noir frangé par les rémiges, deux miroirs blancs, bord de fuite blanc. Battement d'environ 2 par
  seconde : le bras descend de +64° à −26° main tendue, remonte main repliée au poignet ; le corps monte quand les
  ailes descendent. Plané : ailes en « M » avec de petits ajustements. Il vole plutôt face au vent (plus lent) ; dans
  le vent, il fait demi-tour plus souvent ; demi-tour en douceur (il s'aplatit puis repart).
- **Posé** (`PhilibertOiseaux.svgSol`) : pattes en deux articles par cinématique inverse, cheville pliée vers
  l'arrière ; les pieds posés reculent dans le dessin autant que le corps avance (aucun glissement), une foulée de 7
  unités ; la tête reste en place puis rattrape le corps (hochement des oiseaux).
- **Cerveau** du goéland de la plage : absent, arrive en planant (freine en battant, pattes sorties), se pose, se
  repose, marche, picore (la tête descend jusqu'au sable), regarde autour, crie (tête rejetée en arrière, bec
  ouvert), repart en courant puis en battant fort ; il s'envole aussi quand Philibert approche (à moins de 4,5
  largeurs de goéland), du côté opposé, et revient plus tard. Les goélands du ciel alternent battements et planés.
- Sur l'île : `<div class="phb-mouette js" data-oiseau="vol">` et `<div class="phb-goeland-sol js" data-oiseau="sol">`,
  positions en % de la scène (`data-x`, `data-y`), animés par `PhilibertOiseaux.animer` ; cadence 20 à 40 images/s
  (0,06 ms par image pour les trois). Avec « Animations naturelles » décoché : les anciens goélands animés en CSS. La
  frégate reste animée en CSS.

### Version 6, O4 : le cocotier

- **Palmes en chaînes d'os** (`PhilibertCocotier.couronne`, même dessin que l'ancienne couronne) : chaque palme est
  découpée en 6 os le long de sa nervure ; chaque os est un groupe SVG imbriqué (`data-o` = son articulation) qui
  tourne autour de son articulation et emporte ses folioles et la suite de la palme. Un ressort peu amorti par os,
  plus souple vers la pointe : la palme ploie, dépasse, se rattrape.
- **Vent** (`--vd`, `--vf` de l'île) : chaque os prend l'angle qui le déplace dans le sens du vent (les palmes dressées
  se couchent, les palmes pendantes s'écartent), plus un lent mouvement de haut en bas pour les palmes horizontales.
  **Rafales** au hasard, plus fréquentes et plus fortes par vent fort (montée 0,5 s, retombée 1,8 s), qui atteignent
  d'abord les palmes au vent (décalage selon la position, 350 unités/s). Les folioles de la moitié extérieure
  frémissent ; la palme sèche est plus raide ; les noix se balancent ; toute la couronne penche un peu.
- **Philibert sur la couronne** : les palmes dont la moitié extérieure passe sous son corps sont freinées (jusqu'à
  un quart du mouvement).
- Sur l'île : `<svg class="phb-l phb-palmes js" data-cocotier>`, animé par `PhilibertCocotier.animer` ; 30 images/s
  (20 par vent faible), 0,24 ms de calcul par image. Figé en mode jeu et avec « réduire les animations » (pose
  couchée par le vent moyen). Avec « Animations naturelles » décoché : l'ancienne couronne balancée en CSS. Le
  cocotier du mini-jeu reste l'ancien dessin fixe.

### Version 6, O5 : la houle

- Un calque `<canvas class="phb-houle" data-houle>` entre la mer et l'écume (`PhilibertVagues`), 30 images/s, au
  plus 1,5 pixel d'écran par pixel CSS ; 0,9 ms de dessin par image.
- **Crêtes de houle** : six visibles à la fois, de l'horizon au bas de la scène en perspective (y ∝ avancée^2,1 :
  serrées, fines et pâles au loin ; espacées, épaisses et contrastées près de nous). Chacune : dos clair (le ciel s'y
  reflète), face sombre vers nous, crête éclairée ; groupes de vagues (plus hautes par endroits, interrompues
  ailleurs), dérive avec le vent. Dans le lagon (eau peu profonde), elles s'effacent.
- **La vague qui déferle** autour de l'île : le contour de la plage agrandi qui se resserre (de ×1,06 / ×1,2 à ×1,022),
  creux sombre devant, bande d'eau soulevée, ligne d'écume frangée, embruns poussés par le vent ; elle passe la main
  à la lame du ressac. **Synchronisée** : la houle lit l'horloge de l'animation CSS `.phb-lame` (cycle de 6,5 s) ;
  elle déferle de 5,2 s à la fin du cycle et s'efface pendant que la lame monte (0 à 0,9 s). Une vague par cycle.
- Couleurs en `data-*` (crête claire, creux = mer profonde, écume ; plus discret la nuit). Figé en mode jeu et avec
  « réduire les animations ». Avec « Animations naturelles » décoché : pas de calque (la mer d'avant).
- **Mode repos** : le moteur commun s'arrête tout à fait en mode repos de NEXUS (`html.nx-repos`, js/repos.js), comme
  les animations CSS, et repart à l'évènement `nexus:repos` ; avant, Philibert et la faune continuaient de s'animer.

### Version 6, O6 : vérification d'ensemble (29/11/2026)

Sur une copie isolée, panneau du navigateur affiché :

- **Ambiances** : aube, jour, coucher, nuit ; soleil, nuages, pluie, arc-en-ciel ; printemps, été, automne, hiver ;
  saisons des tempêtes et des brumes : 165 images/s partout, aucune image de plus de 25 ms, aucune erreur. 10
  créatures animées le jour (Philibert du haut et de l'île, 3 crabes, 2 goélands en vol, 1 goéland de plage,
  cocotier, houle), 7 la nuit et sous la pluie (pas de goélands).
- **Mémoire** : après 10 ouvertures et fermetures de l'île, toujours 10 créatures (aucune en double), mémoire stable.
- **Mode jeu** : toutes les créatures figées (0 calcul par seconde), ressac CSS en pause. **Mode repos** : boucle
  arrêtée, reprise au retour. **Écran de téléphone** (375 px) : 165 images/s, houle à la bonne taille.
- **Mini-jeux** : « Course au rocher chaud » (avec le nouveau crabe) et « En rythme » démarrent sans erreur.
- **Corrigé pendant la vérification** :
  - pendant un mini-jeu, la faune de la scène (cachée derrière le jeu) continuait de s'animer : la scène porte
    `data-phb-pause` tant qu'un jeu est ouvert, et `PhilibertMoteur.visible(el)` saute les créatures qui s'y trouvent
    (Philibert du haut et le squelette du jeu continuent) ;
  - décocher « Animations naturelles » ne changeait que Philibert ; le décor restait animé jusqu'au redessin
    suivant : il est maintenant redessiné tout de suite (dans les deux sens) ;
  - la nuit, les crabes restaient clairs sur le sable sombre ; au coucher et à l'aube, crabes et goélands restaient
    blancs : ils prennent maintenant les mêmes filtres de lumière que Philibert (lanterne allumée comprise).

### Version 6 : pied du cocotier et boucle des vagues (29/11/2026)

- **Pied du cocotier** (`PhilibertNature.stipe` avec `o.sol`, île seulement ; le cocotier du mini-jeu garde ses
  racines) : le bas du tronc assombri (jusqu'à 12 % de sa hauteur), quelques grains de sable collés, 9 racines fines
  rouge-brun qui sortent du renflement et plongent dans le sable, et une butte de sable qui recouvre le bas du tronc
  et le bout des racines. La butte a exactement le remplissage de la plage (même dégradé en coordonnées de la scène,
  même grain, même texture), fondue vers le bas par un masque, avec un côté éclairé (soleil) et un côté ombré.
- **Boucle des vagues** : chaque crête de houle porte un numéro qui ne change pas tant qu'elle est visible (cycles
  du ressac comptés), donc son dessin ne saute plus quand le ressac recommence (écart d'image mesuré au
  recommencement : 0,21, comme un pas ordinaire, contre 2,96 avant) ; la frange d'écume de la vague qui déferle garde
  le même dessin de part et d'autre du recommencement ; la houle passe à 60 images/s pendant qu'elle déferle et que
  la lame monte (de 5 s à 1 s du cycle), 30 sinon ; l'écume fixe autour de l'île (`.phb-ecume.sync`) respire sur
  le même cycle de 6,5 s que le ressac (elle s'écarte quand la vague déferle) au lieu de 5 s.

### Version 6 : décorations intégrées au sable et à l'eau (29/11/2026)

- **Sur la plage** : `butte(x, y, r, h)` (js/philibert-ile.js) pose au pied d'un objet une petite butte de sable au
  dessus aplati, avec exactement le remplissage de la plage (`phbd-sable-u` : le dégradé de la plage en coordonnées
  de la scène, plus le grain et la texture) : on ne voit que sa crête éclairée et son côté à l'ombre (opposé au
  soleil). Lanterne, piquet du hamac, mât du parasol, tiki et château y sont plantés ; le coffre est enfoui dans une
  butte plus haute (il est « à moitié enfoui ») ; les coquillages ont une ombre de contact. Le parasol, dont le mât
  tombait dans la flaque, est décalé sur le sable (+42, +12).
- **Dans l'eau**, au rythme du ressac (6,5 s) : `ronds(x, y, rx, ry)` (deux ronds qui s'élargissent, décalés d'un
  demi-cycle) et un clapot d'écume (`.phb-clapot`) à la ligne de flottaison.
  - Phare : sur un rocher à facettes texturé (`N.rocher`), base mouillée, petits rochers autour ; reflet tremblé
    dans la mer (copie retournée, fondue par un masque, rayée de vaguelettes) ; tour détaillée (porte, fenêtre,
    garde-corps, reflet du côté du soleil) ; la nuit, le faisceau balaie la mer (`.phb-faisceau`, 9 s).
  - Bouée : elle flotte (`.phb-flotte` : monte, descend et se balance, deux fois par cycle) ; la partie sous la
    ligne de flottaison est découpée et vue à travers l'eau (moins opaque), avec son ombre dans l'eau.
  - Bénitier : ronds, clapot et eau peu profonde sur le bas de la coquille.
- Ces animations s'arrêtent avec « réduire les animations », en mode jeu et en mode repos (animations CSS).

### Version 6 : effets de lumière (29/11/2026)

- **Calque de lumière** (`lumiereScene`, js/philibert-ile.js), par-dessus le décor et sous la pénombre de nuit (pas
  sur Philibert, qui a sa propre lumière) :
  - sens de la lumière : un dégradé de l'astre vers le côté opposé, chaud et clair côté astre, froid de l'autre,
    en mélange « lumière douce » ; force 0,7 à l'aube et au coucher, 0,25 à 0,45 le jour (plus quand le soleil est
    bas), 0,35 la nuit (lune bleutée) ; × 0,5 sous les nuages, × 0,2 sous la pluie ;
  - lueur autour du soleil (mélange « écran »), large (rayon 520) quand il est bas ;
  - rais de soleil quand il est bas et dégagé : 7 faisceaux flous partant du soleil, sur deux calques qui
    respirent en décalé (9 s) ; seule l'opacité des calques est animée (pas de redessin).
- **Ombres portées** : à l'opposé du soleil selon la position de chaque objet (courtes quand le soleil est
  au-dessus), en deux couches (longue et pâle, courte et dense : plus sombres au pied).
- **Lanterne** la nuit : halo et flaque de lumière plus larges, flamme qui vacille (`.phb-flamme`, par à-coups).
- **Philibert la nuit** : éclairé par la lanterne selon sa distance (`--lux` de 0 à 1 sur `.phb-perso` : luminosité
  0,6 → 0,92, teinte chaude) ; tout près, la lumière de son dessin vient de la lanterne (chaude, de côté).

### Version 6 : roches patinées (29/11/2026)

- Texture générée `roche` (motif 44 × 44) : grandes ondulations (bruit fractal), grain fin, fissures fines (bruit
  « en arête » : 1 − |2b − 1| à la puissance 22) et seulement de rares petits creux peu profonds ; ombrage plus doux
  (relief 1,05). Elle habille le rocher de l'île et celui du phare.
- Rocher sans texture générée (`PhilibertNature.rocher` sans `o.texture`, comme dans la course au rocher chaud) :
  le motif de points (qui faisait des trous) est remplacé par de légères stries claires et foncées.

### Version 6, décorations de l'île — plan

Rendre plus belles les décorations de l'île (textures dans la DA légère : générées, en incrustation à 30-50 % sur
leurs couleurs, sans contour lourd) et mieux les lier à l'environnement (vent, ressac de 6,5 s, lumière), surtout en
CSS ; tout s'arrête en mode jeu, en mode repos et avec « réduire les animations ».

| Étape | Contenu |
|---|---|
| D1 | Matières communes (textures générées) |
| D2 | Bois et tissus de la plage : hamac, parasol, lanterne, tiki |
| D3 | Sable et trésors : château de sable, coquillages, coffre |
| D4 | Dans l'eau : bouée, phare, bénitier, radeau du vétérinaire |
| D5 | Équipement et saisons : lampe chauffante, décor de saison (la guirlande de décembre est retirée) |
| D6 | Vérification d'ensemble |

### Version 6, D1 : matières des décorations

Nouvelles textures générées (unités du décor, motifs partagés `phbt-…`) :

| Matière | Motif | Relief |
|---|---|---|
| `bois` | 18 × 54 | veines verticales qui ondulent, fibres fines, un nœud autour duquel les veines s'écartent (tourner le motif pour des planches) |
| `corde` | 4 × 4 | deux torons torsadés en biais, fibres |
| `sablemoule` | 26 × 26 | sable humide tassé au seau : strates, grain, miettes en relief |
| `ceramique` | 24 × 24 | émail lisse et fine craquelure (bords de cellules de Voronoï, plus marquée par endroits) |
| `verre` | 30 × 30 | longues ondulations douces et rares petites bulles |

`f1(c, n, graine, bords)` sait maintenant rendre la distance au bord de la cellule (d2 − d1), pour la craquelure.
Les 25 textures prennent environ 120 ms à générer : elles sont faites une ou quelques-unes par moment libre du
navigateur (`requestIdleCallback`, jamais d'un seul bloc), puis posées dans la page.

### Version 6, D2 : bois et tissus de la plage

- Outils (js/philibert-ile.js) : `motifL(id, nom, transformation)` reprend un motif partagé en le tournant ou
  l'agrandissant (`phbd-m-bois`, `phbd-m-toile` × 3,2, `phbd-m-corde` × 0,7, `phbd-m-verre` × 0,6) ;
  `matiere(chemin, motif, opacité)` le pose en incrustation sur la forme (opacité × 0,6 la nuit).
- **Hamac** : piquet en bois veiné avec un reflet du côté du soleil ; attaches d'un vrai hamac : une corde fine nouée
  deux fois autour du tronc (et du piquet), puis un éventail de cinq cordelettes très fines jusqu'au bout froncé de
  la toile ; toile tissée, un pli clair, et un ombrage qui reste dans la toile (plus sombre au creux) ; au sol, une
  ombre douce de la forme du hamac, décalée à l'opposé du soleil. La toile, l'anneau et les cordelettes
  se balancent au vent (`.phb-hamac-b` : inclinaison et léger affaissement autour de la ligne des attaches, y = 303,
  donc les points d'attache ne bougent pas et rien ne se décroche ; plus ample et plus rapide quand le vent forcit).
- **Parasol** : mât en bois (au lieu d'un mât gris), reflet du côté du soleil ; toile tissée ; franges festonnées
  sous le bord qui flottent au vent (`.phb-franges`, inclinaison selon le sens et la force du vent).
- **Lanterne** : poteau en bois veiné, vitres en verre avec un reflet du côté du soleil ; la nuit, lanterne allumée,
  deux papillons de nuit tournent autour (`.phb-pn`, ailes qui battent).
- **Tiki** : bois veiné, creux de sculpture plus marqués, reflet du côté du soleil, mousse et lichen à son pied.
- Ces animations s'arrêtent avec « réduire les animations », en mode jeu et en mode repos.

### Version 6, D3 : sable et trésors (choisis en quatre tours)

Chaque objet a été choisi parmi trois propositions, puis affiné en trois tours de trois variantes (planches de choix
sur la copie de test), avec les retouches demandées à chaque tour.

- **Château de sable** (au seau, ombres douces) : trois tours moulées au seau (cerclages en relief, meurtrières,
  créneaux), remparts, porte surmontée d'un coquillage, douves en eau (rides qui glissent au rythme du ressac), sable
  humide plus foncé en bas, texture de sable moulé limitée à la silhouette (`clipPath` posé sur chaque calque : un
  groupe découpé isolerait le mélange). Ombres qui suivent la lumière de l'île : chaque tour et le rempart se teintent
  de bleu du côté opposé au soleil (ou à la lune) ; l'ombre au sol est la silhouette du château projetée à l'opposé
  de l'astre (`matrix`, courte à midi, longue au coucher, très légère la nuit, floue). Drapeau à bande blanche au vent.
  Dessin local 160 × 100 posé à l'échelle 0,5 (base des tours à y = 473 sur la plage).
- **Coquillages décoratifs** : un cœur traversé d'une flèche (pointe et empennage), tracés dans le sable avec le
  bâton posé à droite : sillon marron foncé seulement, épaisseur et petite tremblote de la main, marques où le bâton
  est entré et s'est levé ; 14 coquillages le long du cœur (ombre de contact), étoile de mer au milieu (un bras qui
  bouge), éclats de nacre au soleil. Échelle 0,55.
- **Coffre au trésor** : tout est rectangle, vu de face un peu d'en haut (caisse en planches cerclées de métal, coins
  renforcés, serrure dorée ; couvercle rabattu en arrière, sa face intérieure, son épaisseur, ses charnières). Pleine :
  un tas de pièces aplati presque à ras bord, des rangs de pièces du fond vers l'avant posés les uns sur les autres
  (positions tirées d'une suite fixe : même dessin à chaque fois), quelques pièces sur le bord avant, une qui a glissé
  contre la caisse, une pierre rouge, lueur dorée qui respire (`.phb-lueur`). Le bas dépasse un peu de la butte de sable
  (`butte`, sable exact de la plage) ; tas de sable creusé avec la pelle plantée dedans (le haut du fer dépasse) ;
  petite carte au trésor dont le coin se soulève au vent (`.phb-coin-carte`) ; pièces qui scintillent ; sable qui glisse
  du tas. Échelle 0,7, à gauche du rocher (le chemin de Philibert vers le palmier reste libre) ; le parasol est
  reculé (translate(−15 −40)) et le cœur de coquillages remonté de 11.
- **Bas de l'île** : le sable mouillé et le ressac sont tracés sur `PLAGE` (le bord de la plage seul, contour ouvert) et
  non plus sur `ILE` (fermé par le bas de la scène), dont le trait faisait une barre foncée tout le long du bas.

### Version 6, D4 : dans l'eau (choisis en quatre tours)

- **Bouée** : un flamant rose gonflable, vu au ras de l'eau : l'anneau est un boudin gonflé posé tout entier sur l'eau
  (dessus clair, flanc plus sombre, reflet blanc, ligne d'eau tout autour, l'eau visible dans le trou) ; le cou part du
  milieu du boudin sur le bord droit, cou et tête dans le même plastique (même dégradé, même reflet), bec jaune au bout
  noir. Il flotte et se balance (`.phb-fl-flotte`), son reflet tremblé suit (`.phb-fl-reflet`), vaguelettes en
  pointillé qui respirent (`.phb-vaguelette`) et ronds. Dessin local 160 × 100, échelle 0,8.
- **Tortue vétérinaire** (quand Philibert est chez elle) : elle nage vers l'île, vue de côté : carapace qui affleure (le
  dessous découpé sous la surface, plus pâle), tête dehors ; la grande nageoire avant bat comme une aile
  (`.phb-to-av`), la petite arrière gouverne (`.phb-to-ar`), petite poussée à chaque battement ; trousse à croix rouge
  sur la carapace ; petit bourrelet d'écume sous le menton qui file vers l'arrière (jamais devant la tête) et sillage
  en V. Échelle 0,9.
- **Phare** : des anneaux d'écume en trait continu naissent au pied du rocher au rythme du ressac (`.phb-anneau`,
  trois décalés sur 6,5 s) et s'élargissent vers le large en s'effaçant : ils sont dessinés derrière la roche, la
  moitié du fond passe derrière elle, ils ne montent jamais dessus ; un liseré clair au pied à chaque départ
  (`.phb-lechee`). Le clapot
  posé sur le pied du rocher est retiré.
- **Bénitier** géant (Tridacna), vu de face et un peu d'au-dessus : la fente entre les deux valves fait un grand
  zigzag ; chaque pli est éclairé d'un côté et ombré de l'autre, petites écailles sur les plis du bas ; le manteau vert
  et doré à taches bleu vif remplit la fente et déborde sur la lèvre, un reflet passe dessus (`.phb-bn-reflet`) ; pas
  de perle ; le bas de la coquille est dans l'eau. À sa gauche (la plage est à droite) : une algue ruban verte, deux
  plumes rouges et des herbes articulées segment par segment (`.phb-seg`, chaque segment tourne autour de sa base dans
  le groupe du segment du dessous) ; deux petits poissons nagent devant, aller et retour (`.phb-pq1`, `.phb-pq2`,
  corps et queue qui battent). Coquille à l'échelle 0,8.

### Version 6, D5 : la lampe chauffante (choisie en quatre tours)

- **Lampe chauffante** : une vraie lampe de terrarium. Pied en métal, câble noir enroulé autour (un tour devant, un
  tour derrière : les passages derrière sont dessinés avant le pied), réflecteur gris uni avec sa rangée de trous
  d'aération et sa douille en laiton. L'émetteur en céramique est rentré dans le réflecteur : seul son bout dépasse
  du bord (découpé au plan de l'ouverture). Elle vise Philibert dans la cime (tête tournée de −45°, échelle 1,7).
  Allumée (`.phb-si-lampe`), le bout et l'intérieur du réflecteur braisent (`.phb-braise`) et des ondes de chaleur
  montent vers lui (`.phb-onde`) : céramique, elle chauffe sans éclairer. Le câble passe derrière le socle jusqu'à la
  batterie (interrupteur rouge, voyants vert et orange, posée contre le panneau solaire), puis derrière le panneau
  pour s'y brancher. Panneau et batterie sont à droite du pied (à gauche, c'est l'eau).
- **Guirlande de décembre** : retirée.
- **Décor des saisons du calendrier** (choisis en quatre tours), dessinés en unités locales (repère 160 × 100 des
  planches, `DecorSaison`) et placés sur l'île par translation et échelle ; la nuit, assombris (`.phb-s-nuit`).
  Printemps : buisson d'hibiscus aux trois couleurs (rouge, rose, jaune au cœur rouge), feuilles dentelées en dégradé,
  ombres douces sous les fleurs, boutons et fleurs fanées, à droite de la plage (il ne gêne plus la lampe). Été : la
  grande et la petite étoile de mer en relief (picots éclairés), dollar des sables, coquillage, galet, sable mouillé
  irrégulier. Saison des pluies : noix de coco qui germe au pied du palmier, laisse de mer, flaque de pluie (ronds
  seulement quand il pleut) et sable criblé de petits creux. Saison fraîche : branche de bois flotté blanchie aux
  veines adoucies, avec son ombre et deux coquillages, en bas à gauche.
- **Décor de la plage selon la saison et la météo** (choisis en quatre tours, `DecorIle`) : au printemps, des pétales (rose, rouge,
  blanc), des fleurs d'hibiscus et de frangipanier tombés, éparpillés sur toute la plage (grille lâche, hors de la
  flaque), quelques pétales qui arrivent avec le vent (`.phb-i-petale`) ; en saison des pluies, une laisse de sargasses
  à petits flotteurs dorés avec son ombre, une noix de coco, des coquillages rejetés et des paquets d'écume qui
  respirent (`.phb-i-ecume`), en bas à droite ; par temps de brume, des nappes de brume douces faites de voiles qui se
  recouvrent, au ras du sable (`.phb-i-brume`) ; l'été (ponte des tortues), des traces creusées
  (chaque marque de nageoire a son bord ombré et son bourrelet clair, sillon du plastron), effacées près de l'eau, et
  un nid de sable retourné fondu dans la plage avec du sable projeté ; la nuit, la tortue pond sur le nid.

### Version 6 : la nuit réaliste (choisie en quatre tours, 30/11/2026)

D'après le comportement réel de la lumière la nuit au bord de la mer (chemin de lune, reflets des lampes, faisceau
visible grâce à l'humidité de l'air, lumière qui baisse vite autour d'une lampe) :

- **Mer de nuit** (calque de houle, `Houle.prototype.dessinerNuit`) : 46 rangées de petites rides en perspective
  (tirées une fois), chacune avec son clair et son sombre, qui ondulent chacune à son rythme ; plus claires vers
  l'horizon.
- **Chemin de lune** : des éclats posés sur les rides, répartis autour de la verticale de la lune (gaussienne),
  continus près de l'horizon, plus larges et séparés vers nous, plus étroits quand la lune est basse ; tirage renouvelé
  environ dix fois par seconde (scintillement) ; les plus vifs ont une petite lueur ; lueur douce en éventail sous la
  lune. Force selon la phase réelle de la lune et les nuages (rien sous la pluie). Le chemin fixe d'avant (`glit`,
  `.phb-reflets`) ne sert plus que si le calque de houle est coupé.
- **Phare** : deux faisceaux opposés qui tournent en 8 s (`.phb-fx-rot`, raccourcis quand ils viennent vers nous),
  en trois couches floues (cœur, corps, voile), plus visibles quand l'air est humide (nuages, pluie) ; halo diffus ;
  éclair en étoile quand un faisceau nous fait face (`.phb-fx-eclair`) ; sa longue traînée dorée sur les rides, qui
  s'allume avec l'éclair (le calque de houle lit l'horloge de l'animation du faisceau).
- **Lune** : auréole en plusieurs couches (`.phb-aureole`) ; **ombre du poteau de la lanterne** à l'opposé de la lune.
- **Ambiance** : coins de l'image un peu plus sombres la nuit (`.phb-vignette`).
- **60 images/s au plus** : la boucle du moteur de l'île (`js/philibert-moteur.js`) passe par `nxImage` (index.html,
  bridé à 60) au lieu de `requestAnimationFrame` ; les animations CSS en boucle de l'île sont déjà avancées à 60 images/s
  par `js/fps60.js`.

### Version 6 : les crabes refaits (choisis en quatre tours, 30/11/2026)

D'après l'anatomie et le comportement des vrais crabes (crabe fantôme Ocypode, crabe violoniste Uca) :

- **Dessin** (`js/philibert-crabes.js`) : membres d'un seul tenant (`membre`) — contour lisse autour de la ligne des
  articles, qui s'affine jusqu'à la griffe pointue, avec un reflet fin ; plus de ronds aux articulations, ni granules
  ni poils. Chaque patte a sa cinématique inverse à deux os (genou vers le haut) ; les pattes passent derrière le
  corps. Vraies pinces articulées (`pince`) : bras épaule → coude → poignet, paume, doigt fixe, doigt mobile qui
  s'ouvre ; main tournée d'un angle continu (jamais retournée d'un coup).
- **Démarche** : marche de côté en deux groupes de quatre pattes alternés (pied levé en arc, puis planté) ; la phase
  du pas suit l'avancée réelle du crabe (un tour de pas pour une foulée).
- **Crabe fantôme** (« lisse ») : carapace dorée, pinces blanches repliées devant la bouche, pédoncules couchés pour
  courir et dressés pour guetter (pinces levées, il se pince les doigts) ; creuse et s'enfouit, puis ressort.
- **Crabe violoniste** : la grande pince se déplie d'un seul geste, en douceur ; chaque vague tire sa durée
  (2,2 à 3,6 s), sa hauteur, le nombre d'ouvertures de la pince en haut (1 à 3) et la pause qui suit ; nouvel état
  « mange » (la petite pince porte le sable à la bouche).
- Le dessin est recalculé à chaque image du crabe (cadence 12 à 60 images/s selon ce qu'il fait).

### Version 6, D6 : vérification d'ensemble (30/11/2026)

- Les 80 ambiances (4 moments de la journée × 4 saisons de l'année × 5 états de saison de l'île, météo tournante :
  soleil, nuages, pluie, arc-en-ciel) se dessinent sans erreur ni coordonnée invalide, toutes décorations posées.
- Fluidité avec tout le décor (environ 3 200 éléments, lampe allumée) : 160 images/s de jour et la nuit sous la pluie,
  140 au coucher avec la brume ; aucune image longue.
- Mode jeu, mode repos et « réduire les animations » arrêtent toutes les nouvelles animations (règles globales sur
  `.phb-dlg *`, `body.gamemode *` et `html.nx-repos *`).
