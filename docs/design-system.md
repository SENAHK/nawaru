# Design system V1

> Ambiance **outdoor / nature** : tons minéraux chauds (roche, magnésie, lichen), accent **bruyère** (violet des fleurs d'altitude). Thème **sombre par défaut**, thème clair disponible. Le timer colore sa zone par phase, au-dessus du log ; en mode focus, il passe en **plein écran**, lisible de loin depuis la poutre.

> **Film est l'unique thème de l'app.** Sage, Lavender et Midnight sont dépréciés et voués à disparaître : tout prototype ou nouvelle fonctionnalité ne prend en compte que Film, en clair et en sombre. La référence est l'entrée Film du §2.0 ; là où le reste du document décrit les anciens thèmes (ambiance ci-dessus, palettes, halo, verre, Doto), Film l'emporte.

## 1. Principes

| Principe | Traduction concrète |
| --- | --- |
| Lisible en salle, mains pleines de magnésie | Cibles tactiles 48 pt minimum, 56 pt sur les écrans de séance et le timer ; chiffres grands ; peu de saisie clavier (steppers) |
| Le chiffre d'abord | Charges, durées, reps et cotations sont toujours l'élément le plus visible d'une ligne |
| Calme hors séance, intense pendant | Interfaces de navigation sobres (tons pierre) ; couleurs vives réservées au timer et aux actions principales |
| Une couleur = un sens | La bruyère (violet) signale l'action ou l'effort ; les couleurs sémantiques ne servent jamais de décoration |
| Pas d'ombres en sombre | La profondeur passe par des surfaces de plus en plus claires, pas par des ombres |

## 2. Couleurs

### 2.0 Quatre thèmes, deux modes

> Seul **Film** est à prendre en compte. Les trois autres restent décrits ici tant que leur code existe.

Deux réglages indépendants dans Settings > Appearance, tous deux dans le profil (synchronisés) :

| Réglage | Valeurs | Colonne |
| --- | --- | --- |
| `Theme` | Sage, Lavender, Midnight, **Film** (défaut) | `user_profile.palette` (écrit à l'onboarding avec `DEFAULT_THEME_NAME` ; null = défaut, pour les profils écrits par une app plus ancienne ; le défaut de colonne reste `sage`, pour ne pas reconstruire la table) |
| `Mode` | Light (défaut), Dark, System | `user_profile.theme` (écrit à l'onboarding avec `DEFAULT_THEME`) |

- **Sage** : charbon, crème et vert sauge grisé, tiré d'une référence éditoriale sombre ; pas de jaune. Mêmes formes que Lavender (arrondis, pills), **sans halo** (ni écran, ni timer).
- **Lavender** : le thème décrit ci-dessous (lavande, rose poudré, halo).
- **Midnight** : noir pur `#000000` en sombre, blanc pur `#FFFFFF` en clair, accent bleu pervenche (`midnight.blue`, d'une tuile lumineuse bleu nuit), sans halo. Deux traits propres, portés par des drapeaux de `ThemeSet` :
  - `pixel` : les chiffres clés (variantes `timer`, `timerCompact`, `metric`) sont en police matricielle **Doto à points ronds** (`pixelFont` = `DotoRound`, instance ROND 100 / graisse 800 tirée de la police variable, avec point, virgule et deux-points redessinés en points simples ; `assets/fonts/`, licence OFL ; monospace 0,6 em, cellules `pixelDigitCell`). Le compte à rebours est dessiné point par point (`PixelDigits`, mêmes grilles que Doto) pour un deux-points en deux points ronds. Les libellés restent en Figtree. La Live Activity garde la police système.
  - `glass` : les actions principales sont posées sur du Liquid Glass natif (`GlassFill`, `expo-glass-effect`, iOS 26+) : `Button` (primary teinté accent, secondary, destructive), `IconButton` rond, piste du `SegmentedControl`, bouton play/pause du timer en plein écran. Jamais sur un élément répété (carte de séance, ligne de liste, chips, steppers des séries) : ceux-ci passent `glass={false}` ou n'en ont pas. Android, iOS < 26 et web gardent le fond plein.
- **Film** : papier gris et encre (`#EFEFEC` / `#161616`), un seul accent jaune citron `#F3F17C`, photos argentiques par catégorie, teintées et détourées d'un liseré blanc, sans halo (`assets/images/film/`). C'est le seul thème qui a **ses propres mises en page** (`src/features/film/`) : Home, calendrier, séance, exercice, timer, fin de séance, bibliothèque (sommaire et pages) et tout le parcours d'arrivée (présentation, connexion, réglages, code coach). Les écrans concernés lisent `useTheme().film` (`FilmTokens`, `null` dans les autres thèmes) et affichent la version Film ou la version classique ; les autres écrans suivent seulement les tokens.
  - Polices : Inter Tight (titres en 800, approche serrée), IBM Plex Mono en capitales pour les petits libellés (`label`) et en minuscules pour les valeurs de liste (`filmTypography`, `filmMono`). Les grands chiffres et titres courts sont des lettres découpées dessinées en SVG (`CutText`, alphabet dans `glyphs.ts`, contour stable pour un même texte). Le chiffre clé d'une carte passe par `KeyFigure` (`src/components/key-figure.tsx`) : lettres découpées en Film (unité à côté, en `metricUnit`), texte `metric` dans les autres thèmes.
  - Bandes découpées (`CutBar`, `strips.ts`) : barres en morceaux de papier aux bords irréguliers et aux coupes en biais, contour stable pour une même graine. Sur le calendrier (S2), un morceau par catégorie.
  - Teintes de catégorie (`prints`) : anneau de séance (un arc par set), coches. Texte à l'encre dessus.
  - Prises empilées (`HoldPile`, `assets/images/film/holds/` ; comment en dessiner d'autres : `docs/holds.md`) : prises d'escalade en couleur ou en noir et blanc, empilées selon leur hauteur une fois tournées (`pile.ts`). Neuf formes : `edge`, `pinch`, `pocket`, `sloper`, `ridge`, `crescent`, `stump`, `pyramid`, `plank`, chacune en noir et blanc et en 5 couleurs. Chaque cotation a sa propre prise : la couleur dit le niveau, les neuf formes se relaient le long de l'échelle, pour que deux notes proches n'aient jamais la même (`grade-route.ts`). Réservées au parcours d'arrivée.
  - Blocs découpés (`src/features/film/boulders.ts`, `assets/images/film/boulders/` ; comment en dessiner d'autres : `docs/boulders.md`) : six blocs de granit, en ocre et en noir et blanc. La catégorie Climbing utilise `climbingBoulder` (`mandala`).
  - Timer : photo de roche, teintée selon la catégorie de l'exercice comme les photos de catégorie (`timer.webp` pour fingers, `timer-<catégorie>.webp` pour les autres), qui se consume par le haut avec le temps écoulé ; atténuée hors effort.
- Chaque combinaison thème × mode a ses couleurs, dégradés, teintes de catégories et couleurs de timer (`themes` dans `src/theme/tokens.ts`) ; `tests/theme/contrast.test.ts` vérifie le contraste AA des huit.

### 2.1 Palettes de base

**Pierre (neutres chauds)**

| Token | Hex |
| --- | --- |
| `stone.0` | `#FFFDF9` |
| `stone.50` | `#F7F3EE` |
| `stone.100` | `#ECE6DD` |
| `stone.200` | `#D9D1C6` |
| `stone.300` | `#BDB3A6` |
| `stone.400` | `#9C9184` |
| `stone.500` | `#7A6F63` |
| `stone.600` | `#5A5148` |
| `stone.700` | `#3D362F` |
| `stone.800` | `#2C2722` |
| `stone.850` | `#221E1A` |
| `stone.900` | `#1A1714` |
| `stone.950` | `#12100E` |

**Bruyère (accent violet)**

| Token | Hex |
| --- | --- |
| `heather.50` | `#F4F0FA` |
| `heather.100` | `#E6DDF5` |
| `heather.200` | `#CDBDEB` |
| `heather.300` | `#B39CE0` |
| `heather.400` | `#9A7DD4` |
| `heather.500` | `#8263C2` |
| `heather.600` | `#6A4DA8` |
| `heather.700` | `#533B85` |
| `heather.800` | `#3D2C62` |
| `heather.900` | `#2A1F44` |

Le violet reste une couleur "nature" : bruyère, lavande, gentiane. Il est désaturé et légèrement gris pour s'accorder aux tons pierre.

**Nature (sémantique et catégories)**

| Token | Hex | Évoque |
| --- | --- | --- |
| `moss.300` | `#8BAA67` | Mousse claire |
| `moss.500` | `#6F8F4E` | Mousse |
| `moss.700` | `#4F6B3A` | Mousse sombre |
| `moss.900` | `#2F4026` | Sous-bois |
| `sky.300` | `#7FA3C4` | Ciel d'altitude |
| `sky.700` | `#3F6488` | Ardoise bleue |
| `sky.900` | `#2E4459` | Crépuscule |
| `clay.300` | `#E0745A` | Terre cuite claire |
| `clay.600` | `#B4432A` | Terre cuite |
| `clay.900` | `#5A3E2B` | Argile sombre |
| `sand.300` | `#D9C49A` | Sable |
| `sand.600` | `#9C8455` | Grès |

### 2.2 Tokens sémantiques

Les composants n'utilisent **que** ces tokens, jamais les palettes de base.

| Token | Sombre (défaut) | Clair | Usage |
| --- | --- | --- | --- |
| `bg` | `stone.950` | `stone.50` | Fond d'écran |
| `surface` | `stone.900` | `stone.0` | Cartes, listes |
| `surfaceRaised` | `stone.850` | `#FFFFFF` | Bottom sheets, menus |
| `surfaceSunken` | `#0C0B09` | `stone.100` | Champs de saisie, pistes de steppers |
| `border` | `stone.800` | `stone.200` | Séparateurs, contours |
| `borderStrong` | `stone.700` | `stone.300` | Contour focus neutre, cartes sélectionnées |
| `textPrimary` | `stone.50` | `stone.900` | Texte principal, chiffres |
| `textSecondary` | `stone.300` | `stone.600` | Libellés, métadonnées |
| `textTertiary` | `stone.500` | `stone.500` | Placeholders, info désactivée |
| `accent` | `heather.400` | `heather.400` | Fond des boutons principaux, sélection |
| `accentPressed` | `heather.500` | `heather.500` | État pressé |
| `onAccent` | `stone.950` | `stone.950` | Texte sur fond violet (toujours sombre : contraste 5.4:1, le blanc ne passe pas AA) |
| `accentText` | `heather.300` | `heather.700` | Liens, valeurs mises en avant sur fond neutre |
| `accentSubtle` | `heather.400` à 16 % | `heather.400` à 18 % | Fond d'un chip ou d'une ligne sélectionnés |
| `success` | `moss.300` | `moss.700` | Séance faite, set réussi |
| `danger` | `clay.300` | `clay.600` | Set échoué, suppression |
| `info` | `sky.300` | `sky.700` | Informations, repos |
| `missed` | `stone.500` | `stone.500` | Séance manquée (neutre, jamais rouge : pas de culpabilisation) |

### 2.3 Couleurs du timer (identiques dans les deux thèmes)

Chaque phase colore toute la zone timer (le haut de l'écran en vue partagée, tout l'écran en mode focus). Le texte reste à fort contraste.

| Phase | Fond | Texte | Raison |
| --- | --- | --- | --- |
| `prep` (décompte de départ) | `stone.800` | `heather.300` | Neutre, le violet annonce l'effort |
| `on` (effort) | `heather.400` | `stone.950` | Le moment le plus visible |
| `off` (pause entre reps) | `moss.700` | `stone.50` | Respiration courte |
| `rest` (repos entre sets) | `sky.900` | `stone.50` | Calme, long |
| `switch` (repos entre les côtés, 8 s par défaut) | Couleurs de `rest` | Texte de `rest` | Affiché comme un repos (`REST`, sans main) : ce n'est qu'une courte pause avant l'autre côté |
| `done` (exercice terminé) | `moss.500` | `stone.950` | Validation |
| `paused` | Phase en cours, assombrie (overlay noir 50 %) | `stone.50` | On voit où l'on s'est arrêté |

### 2.4 Couleurs de catégories d'exercice

| Catégorie | Couleur |
| --- | --- |
| `fingers` | `heather.400` |
| `strength` (affichée Conditioning) | `clay.300` |
| `climbing` | `moss.300` |
| `mobility` | `sky.300` |
| `conditioning` (retirée) | `sand.300` |
| `warmup` | `stone.400` |

Affichées uniquement en pastille (point de 8 pt) ou en liseré gauche de 3 pt, jamais en fond plein.

### 2.5 Couleurs de programmes

Pour distinguer les programmes suivis en parallèle (champ `enrollment.color`), dans cet ordre d'attribution :
`heather.400`, `sky.300`, `moss.300`, `clay.300`, `sand.300`, `stone.300`.

## 3. Typographie

| Rôle | Police | Remarques |
| --- | --- | --- |
| Interface | **Figtree** (Regular 400, Medium 500, SemiBold 600) | Géométrique et ronde, proche de Circular Std (payante), lisible en petit |
| Titres et chiffres d'affichage | **Figtree** (SemiBold 600, Bold 700) | Une seule famille pour toute l'app |
| Chiffres | Figtree a des chiffres tabulaires (`tnum`) | Le timer et les compteurs placent quand même chaque caractère dans une cellule de largeur fixe (`digitCell` : 0.65 em par chiffre, 0.34 em pour `:`), qui ne dépend pas du support des fonctions de police, et réduit la taille pour tenir dans la largeur de l'écran (`CountdownDigits` dans `src/features/timer/timer-panel.tsx`). |

Chargement via `@expo-google-fonts/figtree` (`useFonts` dans `src/app/_layout.tsx`, graisses 400, 500, 600 et 700).

### Échelle

| Token | Police | Taille / interligne | Graisse | Usage |
| --- | --- | --- | --- | --- |
| `timer` | Figtree | 160 / 160 | 700 | Chiffres du timer en mode focus (taille maximale, réduite pour tenir dans la largeur) |
| `timerCompact` | Figtree | 96 / 96 | 700 | Chiffres du timer en vue partagée (au-dessus du log), réduite si besoin |
| `displayL` | Figtree | 56 / 60 | 700 | Phase du timer ("HANG", "REST"), côté ("LEFT") |
| `displayM` | Figtree | 40 / 44 | 700 | Valeur principale d'un set en cours |
| `title1` | Figtree | 28 / 32 | 600 | Titre d'écran |
| `title2` | Figtree | 20 / 26 | 600 | Titre de section, nom d'exercice |
| `title3` | Figtree | 17 / 22 | 600 | Titre de carte |
| `body` | Figtree | 16 / 22 | 400 | Texte courant |
| `bodyStrong` | Figtree | 16 / 22 | 600 | Valeurs dans une ligne |
| `bodySm` | Figtree | 14 / 20 | 400 | Métadonnées |
| `label` | Figtree | 13 / 16 | 600, majuscules, interlettrage +0.6 | Libellés de champs, en-têtes de colonnes |
| `caption` | Figtree | 12 / 16 | 500 | Notes, horodatage |

Support du texte dynamique iOS, plafonné à 1.3× pour ne pas casser les écrans de séance (le timer n'est pas redimensionné).

## 4. Espacements, rayons, bordures

| Token | Valeur (pt) |
| --- | --- |
| `space.0` | 0 |
| `space.1` | 4 |
| `space.2` | 8 |
| `space.3` | 12 |
| `space.4` | 16 |
| `space.5` | 20 |
| `space.6` | 24 |
| `space.8` | 32 |
| `space.10` | 40 |
| `space.12` | 48 |
| `space.16` | 64 |

- Marge horizontale d'écran : `space.4` (16).
- Espace entre cartes : `space.3` (12). Padding interne de carte : `space.4`.

| Rayon | Valeur | Usage |
| --- | --- | --- |
| `radius.sm` | 6 | Chips, badges |
| `radius.md` | 10 | Champs, boutons |
| `radius.lg` | 16 | Cartes |
| `radius.xl` | 24 | Bottom sheets (coins hauts) |
| `radius.full` | 999 | Pastilles, boutons ronds du timer |

Bordures : 1 pt (`border`), 2 pt pour l'état sélectionné ou focus (`accent`).

## 5. Profondeur

- **Sombre** : aucune ombre ; `bg` < `surface` < `surfaceRaised`.
- **Clair** : une seule ombre douce pour `surfaceRaised` (`0 4 16`, noir à 8 %).
- Bottom sheet : voile `#000` à 50 % derrière.
- **Effet verre** (`expo-glass-effect`, iOS) : éléments de navigation flottants (`TabBar`, barre de séance en cours) et panneau compact du timer. Dans le thème Midnight, aussi les actions principales (§2.0). Jamais sur les cartes ni les listes, ni en verre sur verre.

## 6. Iconographie

- Bibliothèque : **lucide-react-native**, trait 1.75, tailles 20 (listes) et 24 (navigation, actions).
- Couleur par défaut `textSecondary` ; `accent` quand actif.
- Icônes spécifiques escalade (prises, poutre) : SVG maison au même trait, à produire avec la bibliothèque d'exercices.

## 7. Mouvement et retours

| Token | Durée | Usage |
| --- | --- | --- |
| `motion.fast` | 120 ms | Pressé, toggle |
| `motion.base` | 200 ms | Apparition, changement d'onglet |
| `motion.slow` | 320 ms | Bottom sheet, transition de phase du timer (fondu de couleur) |

- **Timer** : à chaque changement d'étape, la phase, le décompte et la suite glissent depuis la droite, ou depuis la gauche avec `Back` (même si l'étape recommence) (`useStepSlide`). En Film, la photo passe en fondu de l'effort au repos.
- **Exercice suivant** (Film) : au retour sur la séance après un log, la carte montre l'exercice avec `Logged`, puis sort à gauche et le suivant entre par la droite (`useNextExercise`).
- Courbe : `easeOut` à l'entrée, `easeIn` à la sortie.
- "Réduire les animations" (iOS) : fondus seulement, aucun déplacement.
- **Haptique** (`expo-haptics`) : impact léger au pas d'un stepper ; impact moyen à chaque changement de phase du timer ; notification succès en fin d'exercice.

## 8. Sons du timer

Fichiers courts (WAV ou CAF), mixés pour être audibles dans une salle bruyante. Ils jouent écran verrouillé (audio en arrière-plan) et en mode silencieux.

| Son | Déclencheur | Caractère |
| --- | --- | --- |
| `tick` | 3, 2, 1 avant chaque phase `on` et avant la fin d'un repos | Bip court, médium |
| `go` | Début de `on` | Bip aigu, plus long |
| `stop` | Fin de `on` (début de `off` ou de `rest`) | Bip grave |
| `switch` | Début du changement de côté | Double bip |
| `rest_end_warning` | 10s avant la fin d'un repos | Bip doux |
| `exercise_done` | Fin de l'exercice | Petit accord ascendant |

Lecture via `expo-audio`. Volume réglable dans les réglages (0 à 100 %, `user_profile.timer_volume`) et interrupteur général (`timer_sounds_enabled`) ; un interrupteur "voix" est réservé à plus tard.

## 9. Composants

Liste fermée pour la V1. Chaque composant consomme uniquement des tokens.

| Composant | Variantes / états | Règles clés |
| --- | --- | --- |
| `Button` | `primary` (fond `accent`), `secondary` (contour `borderStrong`), `ghost`, `destructive` (texte `danger`) ; tailles `md` (48) et `lg` (56) | Un seul `primary` par écran |
| `IconButton` | rond, 48 ou 64 (timer) | |
| `Card` | défaut, sélectionnée (bordure 2 pt `accent`) | Padding `space.4`, `radius.lg` |
| `ListItem` | avec pastille de catégorie, chevron, valeur à droite | Hauteur min 56 |
| `Chip` | filtre (toggle), info (lecture seule) | `radius.sm`, sélection en `accentSubtle` + texte `accentText` |
| `Badge` | `neutral` (information, ex. `Week 4`), `today` (neutre), `progress` (`accent`, ex. `2 / 3`), `missed` (`missed`), `paused` (`missed`), `test` (`info`) | Majuscules, `label` ; une séance `planned` hors du jour courant n'a pas de badge |
| `SegmentedControl` | 2 à 4 options | Bascule semaine / mois, échelle d'effort |
| `Stepper` | entier, décimal (pas 0.5 ou 1 kg ; 1 rep ; 1s) | Boutons 48 pt de chaque côté, appui long = répétition, tap sur la valeur = saisie clavier numérique |
| `GripPicker` | Une feuille : combinaisons récentes en tête (un tap choisit et ferme), puis type de prise et doigts. La main vient du côté de la prescription | Résumé compact : "4F HC", "3F Drag", "L 2FM Pocket" |
| `EffortPicker` | `rpe` (1 à 10, pas 0.5), `rir` (0 à 5), `feel` (Easy / Moderate / Hard / Very hard / Max) | Une rangée de pastilles, une seule sélection |
| `SetRow` | à faire, réussi (numéro sur pastille `success`), échoué, en cours (bordure 2 pt `accent`) | Valeurs pré-remplies en `textSecondary`, modifiées en `textPrimary` |
| `DosageSummary` | texte compact | `6 sets × 5 reps × 7s:3s · 20 mm · 4F HC · +5 kg` |
| `ProgramDot` | 6 couleurs | Distinction des programmes |
| `BottomSheet` | hauteur auto, plein écran | Ajout d'exercice, filtres, sélecteurs |
| `TabBar` | 5 onglets (`Home`, `Calendar`, `Programs`, `Library`, `Progress`) | Icône + libellé, actif en `accent` |
| `EmptyState` | icône, titre, texte, action | |
| `Toast` | info, succès | Bas d'écran au-dessus de la TabBar, 3s ; `showToast(text)` depuis n'importe quel écran |
| `ScreenFooter` | actions de bas d'écran, une `primary` | Boutons flottants sur un dégradé vers le fond ; le scroll réserve `useFooterSpace()`. Pas la toolbar native d'iOS 26 : retirée pendant que le timer couvre l'écran, elle laissait la vue suivante (barre du timer) en haut à gauche |
| `TimerPanel` | `compact` (au-dessus du log), `focus` (plein écran) ; phases §2.3 | Commandes `Back`, `Pause`, `Skip` ; barre de progression de l'étape ; ligne `Up next` |
| `TimerLiveActivity` | écran verrouillé, Dynamic Island | Composants SwiftUI (`@expo/ui/swift-ui`), hors tokens RN : reprendre les couleurs de `timerPhases` |

## 10. Rédaction (interface en anglais)

- Phrases courtes, casse "Sentence case" (`Start session`, pas `Start Session`).
- Vocabulaire fixe : `Program`, `Week`, `Session`, `Exercise`, `Set`, `Rep`, `Rest`, `Hang`, `Log`, `Test`, `Reference`.
- Phases du timer : `GET READY`, `HANG` (ou `GO` pour les exercices hors poutre), `OFF`, `REST` (aussi pour le repos entre les côtés), `DONE`.
- Effort d'un seul côté : la main (`→ RIGHT`) est le titre en haut du timer, la phase (`HANG`, `PAUSED`) est au-dessus du décompte.
- Côtés : `LEFT` / `RIGHT` en `displayL`, accompagnés d'une flèche.
- Formats :

| Donnée | Format |
| --- | --- |
| Charge | `+12.5 kg`, `−10 kg` (délestage), `BW` si nulle ; lbs arrondis à 0.5 |
| Pourcentage | `80% ref` |
| Dosage | Sets d'abord, avec les unités : `3 sets × 15 reps`, `6 sets × 10s`, `6 sets × 5 reps × 7s:3s` (sets × reps × ON:OFF), `4 rounds × 4`, `20 sets × 3:00` |
| Durée | `3:00`, `45s`, `1:00:00` |
| Bord | `20 mm` |
| Cotation | Selon le système choisi : `7A`, `V6`, `7b+`, `5.12a` |
| Date | `Mon 12 Jan` ; semaine de programme : `Week 3 · Day 2` |

## 11. Accessibilité

- Contraste AA minimum (4.5:1 pour le texte courant, 3:1 pour les grands chiffres et les icônes).
- Aucune information portée par la couleur seule : phases du timer toujours nommées, statuts toujours avec un libellé.
- Libellés VoiceOver sur tous les boutons icônes et steppers.

## 12. Tokens (implémentation)

La source est `src/theme/tokens.ts` : palettes, tokens sémantiques des deux thèmes (`themes.sage`, `themes.lavender`) en clair et en sombre, dégradés, teintes de catégories, couleurs du timer, espacements, rayons, mouvement et typographie. Les composants les lisent par `useTheme()` (`src/theme/index.tsx`), jamais en dur.
