# Écrans et navigation V1

> Références : `data-model.md` (tables), `design-system.md` (tokens, composants, formats). Les libellés d'interface sont en anglais, comme dans l'app. Tous les écrans fonctionnent hors ligne : ils lisent et écrivent la base SQLite du téléphone, synchronisée en arrière-plan avec Supabase (`sync.md`), donc il n'y a pas d'état de chargement réseau. Seule la connexion demande le réseau.

> Film est l'unique thème de l'app (`design-system.md` §2.0). Les descriptions des « thèmes classiques » concernent des écrans voués à disparaître : une nouvelle fonctionnalité ne se conçoit et ne se décrit que pour Film.

## 1. Navigation

### 1.1 Onglets (TabBar)

La TabBar est la barre d'onglets native d'iOS (`NativeTabs` d'Expo Router, effet verre sur iOS 26). Elle prend des images, pas des composants React : ses icônes sont donc des icônes lucide exportées en PNG (`assets/images/tab-*.png`, 26 pt en 1x, 2x et 3x, trait 2, et 2.75 une fois l'onglet actif), teintées par la barre comme le logo de Home (`src/components/tab-icons.ts`).

| Onglet | Icône (lucide) | Écran racine |
| --- | --- | --- |
| `Home` | logo, en contour puis plein une fois l'onglet actif | S1 Home |
| `Calendar` | `calendar-days` | S2 Calendar |
| `Programs` | `layers` | S7 Programs |
| `Library` | `book-open` | S11 Library |
| `Progress` | `chart-line` | S12 Progress |

Les réglages (S13) s'ouvrent depuis l'icône `settings` en haut à droite de Home, ou depuis le profil (S13a).

**Deux espaces.** L'app a un espace Athlète (la TabBar ci-dessus, groupe `(tabs)`) et un espace Coach (`coach/`, TabBar teintée `success`) :

| Onglet coach | Icône (lucide) | Écran racine |
| --- | --- | --- |
| `Activity` | `activity` | C0 Activity |
| `Clients` | `users` | C1 Clients |
| `Programs` | `layers` | C2 Programs |
| `Library` | `book-open` | C3 Library |

- L'avatar en haut à gauche des racines (Home, Activity, Clients, Programs, Library de l'espace Coach) ouvre le profil (S13a), où l'on change d'espace.
- L'espace courant est gardé sur le téléphone (`src/features/coaching/space.ts`, `localStorage` d'expo-sqlite), pas synchronisé. Le changement passe par les `Stack.Protected` de `src/app/_layout.tsx` : un seul des deux espaces est atteignable à la fois.
- Le choix d'espace apparaît (`coachEnabled`) dès que le serveur répond que le compte a au moins un client actif (vérifié au lancement et à chaque ouverture de C0 ou C1), ou une fois l'espace Coach ouvert depuis `Coach athletes` dans le profil. L'avatar porte alors un badge. Se déconnecter remet l'espace Athlète sans choix.
- Plus tard : un profil « coach uniquement » (choix Train / Coach / Both à l'onboarding) qui n'aurait que l'espace Coach.

### 1.2 Arborescence (Expo Router)

```
src/app/
  _layout.tsx                    # Theme, fonts, DB init, sync, sign-in and onboarding gates
  welcome.tsx                    # S0c Welcome
  intro/week.tsx                 # S0c Your week
  intro/timer.tsx                # S0c Timer
  intro/coach.tsx                # S0c Coached or solo
  sign-in.tsx                    # S0a Sign in
  onboarding.tsx                 # S0
  onboarding-coach.tsx           # S0b Coach code
  profile.tsx                    # S13a Profile (sheet)
  (tabs)/
    _layout.tsx                  # TabBar (athlete space)
    index.tsx                    # S1 Home
    calendar.tsx                 # S2 Calendar
    programs.tsx                 # S7 Programs
    library/index.tsx            # S11 Library
    library/[group].tsx          # S11a Library page (thème Film)
    progress/index.tsx           # S12 Progress (dashboard)
    progress/load.tsx            # S12 Training load
    progress/hangs.tsx           # S12 Max hangs
    progress/pyramid.tsx         # S12 Pyramid
    progress/balance.tsx         # S12 Balance (muscles, grips, failed sets)
    progress/exercises/index.tsx         # S12 Exercises
    progress/exercises/[exerciseId].tsx  # S12 Exercise history
  session/[scheduledSessionId].tsx   # S3 Session (planned)
  day/[date].tsx                     # S2 Calendar, jour à plusieurs séances
  workout/[workoutId].tsx            # S3 Session (free workout)
  session-done/[workoutId].tsx       # S3b Session done (modal, thème Film)
  log/[exerciseLogId].tsx            # S4 Exercise (timer + log) et S5 Log (modal)
  program/draft.tsx                  # S9 Program draft (own)
  program/[programId]/index.tsx      # S8 Program detail
  program/[programId]/edit.tsx       # S9 Program editor
  program/[programId]/grid.tsx       # S9b Grid view
  program/[programId]/stats.tsx      # S8b Program stats
  exercise/[exerciseId].tsx          # S11b Exercise detail
  add-exercise.tsx                   # S6 Add exercise (modal)
  settings.tsx                       # S13
  coach/_layout.tsx                  # TabBar (coach space)
  coach/activity/index.tsx           # C0 Activity
  coach/clients/index.tsx            # C1 Clients
  coach/programs/index.tsx           # C2 Programs
  coach/library/index.tsx            # C3 Library
  coach/library/[group].tsx          # S11a Library page (thème Film)
  coaching/join.tsx                  # S14 My coach
  coaching/client/[athleteId].tsx    # S16 Client
  coaching/load.tsx                  # S18 Training load (coach)
  coaching/log.tsx                   # S19 Session log (coach)
  coaching/program.tsx               # S17 Program editor (coach)
  coaching/session.tsx               # S17b Session (coach)
  coaching/draft.tsx                 # S17c Program draft (coach)
```

S6 est une route présentée en modal (feuille native iOS) : elle enchaîne deux étapes (recherche, puis dosage) et se remplace par S4 à la fin, ce qui est plus simple avec Expo Router qu'une feuille non routée.

Bottom sheets (non routées, `Sheet` = feuille native `pageSheet`) : `GripSheet` et `GradeSheet` (S5 ; `GradeWall` en thème Film, un `Modal` transparent car glisser vers le bas y change la cotation), `PrescriptionSheet` (S10), `EnrollSheet`, `ShiftSheet`, `FilterSheet`.

### 1.3 Règles globales

| Règle | Détail |
| --- | --- |
| Séance en cours | Une séance n'a ni début ni fin à déclarer : elle est en cours dès qu'un exercice est lancé ou logué, et faite quand tous le sont (§3.2). Pour la reprendre : `Continue session`, sur sa carte (S1) ou son écran (S3). |
| Timer actif | Si un timer tourne, une barre persistante au-dessus de la TabBar affiche l'exercice, la phase et le décompte ; un tap rouvre S4. Elle survit à la fermeture de l'app. C'est le `BottomAccessory` natif de la TabBar (iOS 26+), qui se réduit dans la TabBar quand on fait défiler ; avant iOS 26, un bouton `Resume` en haut de Today le remplace. Un timer terminé mais pas encore enregistré affiche `Tap to save`. Lancer un autre exercice pendant ce temps demande confirmation (le timer et ses sets seraient perdus). |
| Modifications non enregistrées | Quitter un éditeur ou un log modifié ouvre une confirmation `Discard changes?` (`Discard` / `Keep editing`). |
| Suppression | Toujours confirmée ; suppression douce (`deleted_at`). |
| Orientation | Portrait uniquement. |
| Écran allumé | `expo-keep-awake` actif sur S4 et S5. |

## 2. Écrans

Parcours d'un nouveau compte : S0c (4 pages) → S0a → S0 → S0b → Home. Tout est au thème Film, clair : c'est le défaut tant qu'il n'y a pas de profil. Les gardes sont dans `src/app/_layout.tsx` ; `entry` y nomme l'écran d'arrivée, car sans `redirectTo` Expo Router ouvre la première route atteignable par ordre alphabétique.

### S0c Présentation (avant la connexion)

Quatre pages qui présentent l'app (`src/features/film/intro.tsx`). Affichées seulement si l'appareil n'a ni compte ni profil : une session expirée ouvre directement S0a.

| Page | Contenu | Boutons |
| --- | --- | --- |
| Welcome | `PLAN`, `HANG`, `SEND` et leur promesse, pile de prises en couleur | `Get started`, `I already have an account` (va à S0a) |
| Your week, stacked | Quatre jours, une photo de catégorie et deux exercices chacun ; les photos tombent en noir et blanc puis prennent leur couleur, une fois | `Continue`, `Back` |
| You hang, we count | Timer de démonstration (10 s d'effort, 5 s de repos), une prise par seconde restante ; en pause quand la page n'est pas visible | `Continue`, `Back` |
| Coached or solo | La séance envoyée par un coach, puis le retour de l'athlète | `Continue` (va à S0a), `Back` |

Les scènes sont dessinées pour 390 pt de large puis mises à l'échelle de la place disponible : leur texte ne suit pas la taille de texte du système, celui des pages oui. Avec les animations réduites, elles sont fixes. Un lecteur d'écran lit une phrase par scène.

### S0a Sign in

Écran de connexion tant que l'appareil ne contient pas les données du compte connecté. Deux étapes : email, puis code reçu par email (`signInWithOtp` puis `verifyOtp`, voir `sync.md` §5). Sur iOS, la première étape propose aussi `Continue with Apple`, avec un rappel : masquer son adresse crée un nouveau compte. Une fois connecté, la synchro tire les données du compte (ou envoie celles de l'appareil), puis l'app passe d'elle-même à l'onboarding si le compte n'a pas encore de profil, sinon à Today. La logique est dans `useSignIn` ; la version Film et la version classique (session expirée d'un profil avec un autre thème) n'en sont que l'affichage.

### S0 Your setup (premier lancement d'un compte)

Un seul écran, défilant.

| Champ | Composant | Défaut | Obligatoire |
| --- | --- | --- | --- |
| Name | Champ texte | Nom donné par Apple, sinon vide | Oui |
| Weight | Deux options `kg` / `lbs` | `kg` | Oui |
| Boulders | Deux options `Font` / `V-scale` | `Font` | Oui |
| Routes | Deux options `French` / `YDS` | `French` | Oui |
| Bodyweight | Stepper décimal | vide | Non |

Action : `Continue` crée le `user_profile` (thème Film, mode clair) et ouvre S0b, ou Home sans backend. Le seed (bibliothèque d'exercices) est déjà dans la base du téléphone au premier lancement de l'app. Les programmes sont ensuite écrits par un coach et arrivent par la synchro (`sync.md` §6).

### S0b Coach code

Juste après S0, une seule fois (état en mémoire, `src/features/onboarding/coach-step.ts` : fermer l'app à cette étape la saute). Pas de retour, le profil existe déjà.

- Champ `Coach code` et `Join my coach` : mêmes règles et mêmes erreurs que S14 (`useJoinCoach`). Le profil est envoyé au serveur avant le code.
- `I coach climbers` : ouvre l'espace Coach.
- `Not now, start training` : Home. Le code reste possible plus tard, dans S14.

### S1 Home

**En-tête** : date du jour (`Mon 12 Jan`, style `title1`), icône réglages.

**Contenu, de haut en bas :**

0. **Barre des jours** (`WeekRings`) : un cercle par jour, la date dedans. Titre `This week` + `1 / 4 sessions`. Hiérarchie, du plus visible au moins visible : aujourd'hui (disque plein `textPrimary`, libellé `Today` ; vert `success` une fois tout fait), fait (anneau `success` épais sur `successSubtle`), en partie fait (arc `success`), prévu (anneau fin `textTertiary`), manqué (anneau fin en pointillés `missed`), repos (date seule). Ni points ni légende : le détail (séances, programmes) est dans le calendrier. Scroll horizontal par semaine (3 semaines passées, 1 à venir) avec pagination ; hors de la semaine courante, un bouton `Today` y ramène. Tap sur un jour : ouvre directement sa séance (S3), ou l'écran intermédiaire `day/[date]` s'il en a plusieurs, comme dans la vue mois de S2 (`openDay`) ; un jour de repos n'ouvre rien. Seul l'ancien Home (thèmes dépréciés) ouvre encore S2 sur ce jour (paramètres `date` et `at`).
1. **Programs** (`ProgramsCard`, visible dès qu'un programme est actif ou en pause) : une ligne par programme, avec sa couleur, son nom et `58%` (part des séances faites sur tout le programme, arrondie en dessous). La barre a un segment par semaine, rempli selon la part de séances faites ; le reste de la semaine en cours est plus clair (`trackStrong`). Dessous, à gauche `Week 5 of 8 · Force` (la phase seulement si le programme en a) ; à droite ce qui vient : `Paused`, `Starts Mon 4 Jan`, la prochaine phase (`Deload in 2 wk`), sinon la fin (`Ends Sun` cette semaine, `Ends 14 Mar` plus loin, `Ended 10 Jan`). Tap sur une ligne : stats du programme ; `All` : onglet Programs.
2. **Today's sessions** : une carte par `scheduled_session` du jour, triées par programme puis `sort`.
   - Ligne 1 : `ProgramDot`, nom du programme (ou `Free session`), progression (`2 / 3`, coche verte une fois tout logué) ou badge `Missed` (§3.2), puis `Badge` `Week 3`. Pas de badge `Today` (le titre de section le dit) ni de numéro de jour.
   - Ligne 2 : nom de la séance (ou "Session" si vide), badge `TEST` si `is_test`.
   - Liste des exercices : pastille de catégorie (une coche verte une fois l'exercice logué), nom, `DosageSummary`, charge résolue à droite.
   - Bouton : `Start session`, `Continue session` ou `View` (faite). Il lance directement l'exercice, avec les mêmes règles que le bouton principal de S3. L'écran de la séance (S3) s'ouvre d'abord, puis l'exercice par-dessus une fois la transition finie (ensemble, iOS n'afficherait pas la barre du haut de la séance) : fermer ou enregistrer l'exercice y mène, pas à Home.
   - Tap sur la carte : ouvre S3.
   - Thème Film : le bouton est en bas de la carte de la séance, juste au-dessus de `Add exercise` (rien ne flotte au-dessus de la barre d'onglets).
3. **Free session** : si un workout libre existe aujourd'hui, carte du même format.
4. Bouton secondaire `Add exercise` : ouvre S6, ajoute au workout libre du jour (créé si besoin).
5. **Missed** (section repliée par défaut, visible seulement s'il y en a) : séances manquées des 7 derniers jours. Un tap ouvre S3.
6. **This week** : deux petites stats côte à côte, `Sessions` (`3 / 5` faites / prévues cette semaine) et `Last max hang` (valeur et prise de la dernière référence, ou `No test yet`).

**État vide** (aucune séance aujourd'hui ; sinon la carte de séance suit directement la carte Programs) : le titre `Rest day` et le texte `Next: Wed 14 Jan · Finger strength`, ou `No session planned` s'il n'y a rien à venir. Le bouton `Add exercise` reste visible. Dans le thème Film, une tente illustre le jour de repos, en bas à droite du titre (pas l'état sans programme).

**Aucun programme actif** : le titre `Start a program`, le texte `Create your own or follow one from your coach.` et le bouton `Go to programs`.

### S2 Calendar

Sert surtout à voir les séances de la semaine et du mois, et à les ouvrir. Pas de statistiques ici (S12).

**En-tête** : pas d'en-tête natif. Titre de la période en lettres découpées (`12–18 Jan`, `January`, avec l'année si ce n'est pas l'année en cours) ; pas de flèches, on change de période en glissant. À droite, le bouton rond du filtre et, hors de la période courante, `Today`. En dessous, SegmentedControl `Week` / `Month`.

**Filtre** : sheet `Show`, une case par programme actif + `Free sessions`. Tout est coché par défaut ; le bouton passe en citron dès qu'une source est masquée.

**Bande de séance** (`CutBar`, `sessionPieces`) : un morceau par catégorie, long comme son nombre de sets, découpé à la main comme les titres. Plein = fait, contour = à faire, pointillés gris = manqué (ou laissé dans une séance terminée). Une catégorie en partie faite donne deux morceaux. La découpe dépend de l'id de la séance : elle ne change pas d'un affichage à l'autre.

**Vue semaine** (défaut) : 7 lignes, lundi en premier, les dates dans la marge.
- Une carte par séance (`SessionCard`), la même tous les jours et sur l'écran `day/[date]`. En haut, le titre en texte normal et, à droite, l'état : tag `Done` (le même que sur Home), `Missed` (carte sans fond, contour en pointillés) ou `3/6 done`. Puis la bande. En bas, les catégories à gauche et le volume à droite, toujours. Le chevron est au bord droit, centré en hauteur.
- Aujourd'hui : seule la date change, sur citron. Jour de repos : ligne basse, `Mon, rest`.
- Jour ouvert depuis l'ancien Home (thèmes dépréciés) : sa date est cerclée.
- Tap sur une séance : S3. Tap sur un jour vide : rien.
- Glisser horizontalement (semaine et mois) : la page suit le doigt et la période voisine apparaît à côté (`SwipePager`, geste interactif `usePanGesture`). Au relâchement, au-delà de la moitié de l'écran ou avec un geste rapide, la page tourne avec une vibration légère ; sinon elle revient en place (geste annulé). Les périodes voisines sont déjà montées. Avec un lecteur d'écran, le titre propose les actions `Previous week` / `Next week`.
- Une séance loguée reste à sa date prévue ; un workout libre apparaît à sa date de réalisation.

**Vue mois** : grille de 7 colonnes (L à D).
- Chaque case : numéro du jour, et une bande par séance (3 au plus). Aujourd'hui sur citron, bandes à l'encre.
- Tap sur un jour : ouvre directement S3. S'il a plusieurs séances, un écran intermédiaire (`day/[date]`) les liste avec les mêmes cartes. Tap sur un jour de repos : rien.

### S3 Session

Même écran pour une séance prévue (`scheduled_session`) et pour un workout libre.

**En-tête** : nom du programme et `ProgramDot`, `Week 3 · Day 2`, date prévue, progression (§3.2). Pour un workout libre : `Free session` et la date.

**Bandeau de date** (si la séance est loguée ou en cours) : `Performed on Thu 14 Jan`, modifiable avec le `DatePicker` natif (`@expo/ui/swift-ui`, dates futures exclues ; défaut = aujourd'hui).

**Liste des exercices** : une `Card` par prescription, dans l'ordre.

| Élément | Contenu |
| --- | --- |
| Titre | Pastille catégorie, nom de l'exercice, `TEST` si test. Un tap sur la ligne ouvre S11b (détail de l'exercice : consignes, historique) |
| Résumé | `DosageSummary` complet : dosage, bord, prise, côté |
| Charge | Résolue selon §3.1 |
| Note | Note de l'auteur, en `bodySm` italique, si présente |
| État | `To do`, `Done` (coche `success`), `Partial` (moins de sets que prévu : `3 of 4 sets` ; ou des sets échoués, doigts et blocs seulement) |
| Actions | `Start` (ouvre S4 et lance le timer) ; `Log` (ouvre S5, sans timer) est toujours accessible via le menu de la carte |

En bas de liste : `Add exercise` (S6, ajoute un exercice libre à ce workout).

**Bouton principal** : il lance directement un exercice (S4, timer démarré).

| Libellé | Quand | Action |
| --- | --- | --- |
| `Start session` | Aucun exercice lancé ni logué | Lance le premier exercice (le workout est créé) |
| `Continue session` | Un exercice est lancé ou logué, il en reste | Rouvre l'exercice dont le timer n'est pas enregistré, sinon lance le premier exercice non logué de la liste |
| Aucun bouton | Tous les exercices sont logués | |

Enregistrer le dernier exercice d'une séance prévue termine la séance : célébration et toast `Session done`.

**Règles :**

| Situation | Comportement |
| --- | --- |
| Logguer ou lancer un exercice depuis sa carte | Possible dans n'importe quel ordre ; le workout est créé automatiquement et le bouton principal devient `Continue session` |
| Séance passée (manquée) | Loguable normalement ; `performed_on` = aujourd'hui, modifiable ; la séance reste à sa date prévue dans le calendrier |
| Séance future | Loguable aussi ; confirmation `Log this session early?` |
| Exercice sauté | La séance reste en cours (`Continue session`). Dans les décomptes hebdomadaires, elle compte comme faite une fois son jour passé |
| Séance terminée | Les exercices restent modifiables (réouvrir S5) |
| Supprimer le workout | Icône corbeille de l'en-tête (`Delete log`, confirmée) : supprime workout, exercise_logs, set_logs et les références qu'ils ont créées ; la séance redevient `planned` ou `missed` et peut être loguée à nouveau. Un workout libre supprimé ferme l'écran |
| Retirer un exercice ajouté (thème Film) | Corbeille de S5, sur tout exercice sans prescription, logué ou non : `Remove exercise` le retire de la séance avec ses sets et références ; s'il est logué, `Clear log only` n'efface que le log. La carte de l'exercice en cours (`Up now`) a aussi son propre menu `…`, en haut à droite, avec `Remove exercise` (caché pendant son timer) ; le menu `…` de l'en-tête ne garde que les actions sur la séance entière. Retirer le dernier exercice d'une séance libre supprime la séance et revient aux onglets. Un exercice du programme ne se retire pas, seul son log s'efface (`Clear log`) |

### S3b Session done (thème Film)

Mise en page propre au thème Film (docs/design-system.md §2.0). S'ouvre après le dernier exercice logué, ou par `Finish session` dans le menu `…` de la séance (proposé dès un exercice logué, tant qu'il en reste ; un timer en cours demande confirmation).

- Anneau de séance `7/9`, `Session done` ou `Session finished` (arrêtée avant la fin).
- Chiffres : sets, minutes de grimpe ou exercices, effort (RPE). Puis `New best` (records battus, jamais une première fois), `Not done` (exercices restants, ouvre la séance) et l'avancement du programme avec la prochaine date.
- `Done` revient aux onglets ; `Review` ouvre la séance ; `Resume` rouvre une séance arrêtée (`ended_at` remis à `null`).

Dans la séance Film, `Change date` n'existe pas. Dans l'exercice Film, les séries forment un tableau (reps ou temps, charge, coche) dont les `−` / `+` sont toujours visibles (un seul bloc discret par valeur, sans fond propre aux boutons) ; un tap sur la coche passe de à faire à faite, puis ratée (doigts et blocs seulement), puis à faire, aussi pendant le timer. Une série passée avec `Skip` a sa case vide en pointillés et sa ligne grisée ; elle n'est pas enregistrée. Le timer Film occupe le haut de l'écran (compte à rebours de 156 pt) et garde dessous les mêmes blocs prise, edge, charge et séries, modifiables en cours de route. Dès qu'une série est cochée, `Save exercise` n'enregistre que les séries cochées, sinon `Log all N sets` les enregistre toutes.

### S4 Exercise (timer + log)

Modal plein écran. Le timer et le log partagent **un seul écran** : le timer en haut, les sets en dessous, pour corriger une valeur pendant un repos sans changer d'écran. La mécanique (machine à états, audio, reprise) est décrite dans `timer.md`.

**Zone timer** (haut de l'écran, environ 40 % de la hauteur, fond de la couleur de la phase). Elle flotte au-dessus du log, coins bas arrondis : les sets défilent dessous. Dès iOS 26 son fond est du verre (Liquid Glass) teinté de la couleur de la phase à 60 % (`timerGlassTint`), pour deviner le log dessous ; avant, il reste opaque :

| Élément | Contenu | Style |
| --- | --- | --- |
| Barre haute | Bouton fermer (`chevron-down`), phase (`GET READY`, `HANG`, `OFF`, `REST`, `SWITCH`, `DONE`), bouton son (`volume-2` / `volume-x`) | `title2`, couleur de texte de la phase |
| Côté (si unilatéral) | `LEFT` ou `RIGHT` avec une flèche, à gauche du décompte | `displayM` |
| Décompte | Temps restant (`7`, `2:41`). Sur une étape manuelle (exercice à reps, tour de circuit), pas de chrono : le nombre à faire en grand (`5`) avec son unité dessous (`REPS`, `CLIMBS`) | `timerCompact` (96 pt) |
| Commandes | `Back` (étape précédente), `Pause` / `Resume` (centre, 64 pt), `Skip` (étape suivante) ; `+30s` pendant `REST`. Sur une étape manuelle, le bouton central devient une coche (`Set done` / `Round done`), entre `Back` et `Skip` | `IconButton` |
| Progression | Barre fine (3 pt) sur toute la largeur : avancement de l'étape en cours | `fg` de la phase à 40 % |
| Suivant | `Up next: OFF 3s`, `Up next: Set 4 · HANG 7s`, `Up next: Rest 3:00` | `bodySm`, sur `surfaceRaised` |

- Fondu de 320 ms entre les couleurs de phase.
- Le bouton son coupe ou rétablit les sons du timer (même réglage que `Sounds` dans S13).
- **Mode focus** : un tap sur le décompte agrandit la zone timer en plein écran (décompte en `timer` 160 pt, phase et côté en `displayL`, contexte `Set 3/6 · Rep 2/5`, charge, prise, bord). Un nouveau tap revient à la vue partagée. C'est le mode à utiliser quand le téléphone est posé loin de la poutre.

**Zone log** (tout l'écran, défilante sous la zone timer) : les mêmes blocs que S5 (en-tête d'exercice, paramètres, sets, effort, notes), avec ces particularités pendant que le timer tourne :

| Élément | Comportement |
| --- | --- |
| En-tête d'exercice | Pastille de catégorie, nom, `DosageSummary` ; repliable pour gagner de la place |
| Set en cours | `SetRow` avec bordure 2 pt `accent` ; la liste défile automatiquement pour le garder visible |
| Set terminé | Numéro du set sur pastille pleine `success` ; valeurs réelles inscrites par le timer (reps complètes, durée tenue) |
| Set à venir | Valeurs pré-remplies en `textSecondary` |
| Modification | Toutes les lignes restent modifiables pendant le timer ; une valeur modifiée à la main n'est plus écrasée par le timer |
| `Skip set` | Retire le dernier set à venir ; le timer s'adapte |
| `Add set` | Ajoute un set après le dernier ; le timer s'adapte |

**Bouton principal** : `Save` (bas d'écran, fixe). Pendant que le timer tourne, il devient `Stop and save` avec confirmation `Stop timer?` (`Stop and save` / `Keep going`).

**Fin et fermeture :**

| Situation | Comportement |
| --- | --- |
| Fin normale | Phase `DONE` pendant 2s, puis la zone timer se replie : l'écran devient S5, avec les sets déjà remplis. L'athlète ajuste, saisit l'effort, puis `Save` |
| Fermer (`chevron-down`) pendant le timer | Le timer continue ; la barre persistante affiche la phase et le décompte, un tap rouvre S4 |
| Écran verrouillé ou app en arrière-plan | Une Live Activity affiche le timer (voir `timer.md` §8) |

### S5 Log exercise

Même écran et même route que S4, sans la zone timer : c'est l'état de S4 quand aucun timer ne tourne pour cet exercice. Ouvert depuis S3 (`Log`, ou réouverture d'un exercice déjà logué), depuis S6 pour un schéma sans timer, ou atteint à la fin du timer.

**En-tête** : nom de l'exercice, résumé de la prescription (`Prescribed: 6 × 5 × 7s:3s · +5 kg`) ou `Free exercise`.

**Bloc paramètres** (affiché seulement pour les mesures déclarées par l'exercice) : prise (`GripPicker`), bord (`Stepper` mm), charge (`Stepper` en unité de l'utilisateur). La charge modifiée ici s'applique aux sets encore à faire ; si des sets sont déjà faits, un bouton `Apply to all sets` l'applique aussi à ceux-là. Le support (`support_label`) est conservé depuis la prescription mais pas encore modifiable.

**Stepper** : un tap sur la valeur ouvre une saisie au clavier (`2:30` accepté pour les durées) ; un appui long sur − ou + répète.

**Bloc sets** : dépend du schéma.

| Schéma | Disposition |
| --- | --- |
| `reps` | Une `SetRow` par set : reps (Stepper), charge (Stepper), résultat (toggle ✓ / ✗) |
| `isometric` | Une `SetRow` par set : durée tenue (Stepper s), charge, résultat |
| `intervals` | Une `SetRow` par set : reps réussies sur la cible (`5/5`, Stepper), charge, résultat |
| `circuit` | Grille tours × blocs : chaque case = cotation (sélecteur) + ✓ / ✗ ; bouton `Add round`. Avec un repos entre les montées (`off_s`), un tour est un même bloc : titre `Boulder N`, montées `Climb 1..N`, une cotation pour tout le bloc, bouton `Add boulder` |
| `slots` | Une ligne par créneau : cotation + ✓ / ✗ ; boutons `Skip slot` / `Add slot` |
| `free_duration` | Durée totale (Stepper min) ; liste facultative de blocs réussis (cotation), bouton `Add climb`, pas de limite. Un bloc se retire depuis sa feuille de cotation (`Remove climb`) |

Cotations : `GradeSheet`, grille de pastilles dans le système de bloc de l'athlète (`Font` ou `V-scale`), puisque les exercices d'escalade de la bibliothèque sont des blocs. Un tap sur la cotation choisie l'efface.

Dans un circuit où les mêmes blocs reviennent à chaque tour, les cotations sont pré-remplies avec celles du premier tour de la dernière fois (même système), comme la charge : elles restent grisées tant que le bloc n'est pas fait ou modifié, et sont enregistrées avec lui. Changer une cotation la reporte sur les tours suivants, sauf ceux déjà faits ou modifiés à la main (`pickGrade`).

En thème Film, une ligne de bloc montre la prise et la cotation, avec `−` / `+` pour un petit écart ; `As last time` ou `As round N` dit d'où viennent les cotations d'un tour. Un tap sur la prise ouvre `GradeWall` à la place de `GradeSheet` : l'échelle est une voie sur une roche brune (Font : une prise par niveau ; V-scale : une prise toutes les quatre notes ; toutes de forme différente). Glisser n'importe où monte ou descend d'une note tous les 20 pt, un tap sur une prise va à sa note, `Use 6B+` enregistre. L'aide `Slide, or tap a hold` disparaît au premier mouvement, et ne revient plus après trois utilisations. La corbeille efface la cotation (ou retire le bloc en durée libre). Prises et tracé : `src/features/film/grade-route.ts`.

- Unilatéral alterné : les lignes vont par paires `L` / `R` pour chaque set, avec un peu plus d'espace entre deux sets (`1R` et `2L`) qu'entre les deux côtés d'un même set.
- Boutons `Skip set` (retire le dernier set non fait) et `Add set` sous la liste.
- Pas de suppression par glissement pour l'instant : `Skip set` la remplace.

**Effort** : `EffortPicker` sur l'échelle de la prescription (ou celle par défaut de l'exercice) : une rangée de pastilles défilante (RPE 1 à 10 par 0.5, RIR 0 à 5, Feel stocké de 1 = Easy à 5 = Max). Un tap sur la pastille choisie l'efface.

**Notes** : champ texte facultatif.

**Bouton principal** : `Save`. Il enregistre `exercise_log` (prise, bord, effort, notes) + `set_log`, ferme le modal, revient à S3 et affiche le toast `Exercise logged`. Fermer avec `X` ne demande `Discard changes?` que si quelque chose a changé.

**Test** : si la prescription est un test, l'enregistrement crée une `reference` à partir du meilleur set réussi, puis affiche le toast `New reference: +24 kg · 20 mm · 4F HC`.

**Validation :**

| Champ | Contrainte |
| --- | --- |
| Reps | 0 à 100 |
| Durée | 0 à 3600 s |
| Charge | −100 à +200 kg |
| Bord | 4 à 60 mm |
| Effort | Dans la plage de l'échelle |

### S6 Add exercise (modal)

Ouvert depuis Home (workout libre du jour), depuis S3 (`Add exercise` en bas de liste : ce workout, créé si besoin) ou depuis S11b (`Add to today`, qui passe directement à l'étape 2).

1. Recherche dans la bibliothèque : la liste de S11 en mode sélection, avec recherche, filtres, groupement et favoris. En thème Film, le sommaire et les pages de S11a dans la feuille (`FilmLibraryPicker`), un tap choisit l'exercice.
2. Après sélection : formulaire de dosage rapide (identique à S10, sans les options de test ni de progression), pré-rempli avec la dernière réalisation de cet exercice (dosage et meilleure charge réussie), sinon avec des valeurs par défaut par schéma (§3.3). La ligne d'aide indique `Pre-filled from your last time` ou `Default values`. `Back` revient à la liste, là où on l'avait laissée.
3. Deux boutons : `Add` crée un `exercise_log` sans prescription dans le workout ciblé, ferme la feuille et affiche le toast `Pull-ups added` ; `Add and start` le crée puis ouvre S4 et lance le timer.

### S7 Programs

C'est ici qu'un athlète écrit ses propres programmes, avec le même éditeur qu'un coach (S9). L'espace Coach ne sert qu'aux clients.

| Section | Contenu | Actions par ligne |
| --- | --- | --- |
| `Active` | Inscriptions actives : nom, auteur (`by Mike` ou `by you`), progression `Week 3 of 8` (semaine prévue de la dernière séance passée, donc juste après un décalage ; `Starts Mon 23 Nov` avant le début), barre de progression | Icône `chart-column` : S8b de cette inscription. Bouton `…` : feuille d'actions native `Edit program` (S9, si je suis l'auteur), `Shift weeks`, `Pause` (ou `Resume` si en pause, avec un badge `PAUSED`), `Stop` (confirmé) |
| `Drafts` | Mes brouillons : la frise des derniers programmes puis du brouillon, et une ligne par brouillon | Tap : S9 |
| `My programs` | Programmes dont je suis l'auteur, sans inscription active | `Enroll`, et `…` : `Edit program`, `Stats` (S8b), `Delete` (confirmé ; les séances loguées restent) |
| `Archived` | Inscriptions arrêtées à des programmes de coach (repliée) | Icône `chart-column` (S8b de cette inscription), `Enroll again` |

**New program** (`+` en haut, et bouton de l'écran vide) : feuille `new-draft-sheet.tsx`, copie d'un programme suivi (celui d'un coach compris) ou d'un brouillon, ou `Start empty`. Sans rien à copier, ouvre directement un brouillon vide. L'ouverture de S8 au tap sur une ligne reste à faire.

**EnrollSheet** : pastilles des 9 prochains lundis (`This week · Mon 16 Nov`, puis les suivants ; le lundi qui vient par défaut, ou aujourd'hui si on est lundi), choix de la couleur (la première non utilisée par défaut), bouton `Enroll`. Il crée l'`enrollment` et ses `scheduled_session`. Une seule inscription active ou en pause par programme.

**ShiftSheet** : `From week` (pastilles des semaines du programme, défaut = semaine en cours), `Shift by` (Stepper, de −4 à +8 semaines), aperçu `Week 4 will start on Mon 2 Feb`, bouton `Shift`. Toutes les séances non loguées de cette semaine et des suivantes bougent, y compris celles déjà passées (c'est ce qui permet de rattraper une pause) ; les séances déjà loguées ne bougent pas.

**Pause / Resume** : `Pause` garde l'inscription et enregistre `paused_at` = aujourd'hui. Les séances non loguées à partir de cette date sont masquées dans Home et Calendar, ne passent jamais en `missed` et ne comptent pas dans l'assiduité. `Resume` ouvre la `ShiftSheet` pré-remplie : `From week` = semaine de la mise en pause, `Shift by` = nombre de semaines entières écoulées depuis (sans le plafond de +8). L'athlète peut ajuster ; avec 0, le programme reprend à sa place et les séances sautées pendant la pause apparaissent `missed`.

**Stop** : `Stop` passe l'inscription en `archived` et supprime ses `scheduled_session` futures sans workout.

### S8 Program detail

- **En-tête** : nom, auteur, durée (`8 weeks`), description.
- **Phases** : bande horizontale proportionnelle aux semaines, une couleur par phase, avec son nom ; les phases test portent le badge `TEST`.
- **Semaines** : liste repliable (`Week 1` à `Week N`). Dépliée, une semaine affiche ses 7 jours ; chaque jour liste ses séances avec leurs exercices (`DosageSummary`).
- **Actions** : `Edit` (S9, si je suis l'auteur), `Grid view` (S9b), `Enroll` (si non inscrit).
- **Programme d'un coach** : lecture seule pour l'athlète, sans bouton `Edit` ; `Duplicate` permet d'en faire une copie personnelle.

### S8b Program stats

Ouvert depuis S7 (icône `chart-column`). Titre : nom du programme. Calculs : §3.5.

- **Sélecteur** (si le programme a été suivi) : une pastille par inscription (`From 2 Nov 2026`, point de la couleur du programme), plus récente en premier, puis `Plan`. Par défaut : l'inscription ouverte depuis S7, sinon la plus récente, sinon `Plan`. Sous le sélecteur : `2 Nov 2026 to 29 Nov 2026` (première et dernière séance) ou `What the program plans, week by week.`
- **Planned vs done** (inscription seulement), tuiles :
  - `Sessions` : faites / total, détail `2 missed · 5 to come` (ou `All done`). Mêmes règles de pause que le calendrier.
  - `Volume` : sets effectifs faits / prescrits pour les séances déjà dues ou loguées, en %, détail `42 of 50 planned sets so far`.
  - `Target loads` (si des exercices ont une charge visée) : part des exercices où un set réussi atteint la charge visée, détail `12 of 15 reached · avg −0.5 kg` (écart moyen meilleure charge − charge visée).
- **Week by week** : `WeeklyChart` des semaines 1 à N du programme, les séances rattachées par leur semaine prévue (donc justes après un décalage). Les phases sont dessinées en bande sous les barres (phase test en `accentSubtle`) ; la lecture d'une semaine de décharge dit `Week 6, deload`. Métriques `Sets` / `Load` / `Effort` / `Fails` (seulement `Sets` pour le plan). Semaine en cours sélectionnée par défaut.
- **Volume and intensity** (`Planned volume` pour le plan) : `FamilyTiles`. Sans rien de logué : `Nothing logged yet in this program.`
- **Before and after** (inscription seulement) : pour chaque combinaison testée (exercice × prise × bord × durée × côté), premier et dernier résultat entre 4 semaines avant le début et 2 semaines après la fin : `+20 kg → +26 kg`, écart `+6 kg` (`· +9% BW` si poids de corps), vert si positif, rouge sinon. Sans paire : `Log a test at the start and at the end of the program to compare.`
- **Muscles**, **Grips**, **Failed sets** : `DistributionSections` (voir S12), avec la même période (`Per week`, la semaine touchée dans `Week by week`, `Total`) ; pour le plan, pas d'échecs.

### S9 Program editor (athlète)

Le même éditeur que le coach (S17, S17b, S17c), pour soi : formulaire, séances, autosave, copie et comparaison sont partagés (`src/features/coaching/`). Seules les différences sont décrites ici.

- **Brouillon** (`src/app/program/draft.tsx`) : pas de client à choisir. `Start program` crée le programme, son inscription et ses séances au calendrier, puis supprime le brouillon.
- **Programme commencé** (`src/app/program/[programId]/edit.tsx`) : `Save changes`, toast `Changes apply to upcoming sessions`. La date de début reste modifiable tant que rien n'est commencé ni logué. Une séance commencée ou loguée ne bouge pas et n'est pas retirée du calendrier. Une séance ajoutée suit le décalage de sa semaine. Un programme arrêté se modifie sans toucher au calendrier. Le programme d'un coach est refusé.
- **Compare** : références = tous les programmes suivis, ceux des coachs compris, avec le prévu et le fait (tout est sur le téléphone), et les autres brouillons. Un programme suivi deux fois ne compte que son inscription en cours, sinon la dernière.
- **Hors ligne** : lecture et écriture dans SQLite (`src/db/queries/own-programs.ts`, `own-training.ts`), puis synchro habituelle. Brouillons : `sync.md` §6.
- **Charge en % d'un test** : écrite par script, conservée par une copie et affichée `85% of test`. L'éditeur peut seulement l'enlever ou la remplacer par des kg.

Pas encore faits : phases (sauf la décharge, S17), `Apply progression`, glisser-déposer, `Duplicate to…`.

### S9b Grid view

Vue tableau pour ajuster rapidement la progression.

- **Lignes** : une par couple (jour de la semaine, exercice), par exemple `Mon · Repeaters`.
- **Colonnes** : les semaines.
- **Cellule** : valeur clé de la prescription (charge, ou sets × reps si pas de charge) ; vide si absente cette semaine-là.
- Un tap sur une cellule ouvre S10 pour cette prescription. Défilement horizontal, première colonne figée.

### S10 Prescription editor (sheet)

Champs affichés selon le schéma de l'exercice et ses mesures déclarées :

| Groupe | Champs |
| --- | --- |
| Dosage | Selon §7 de `data-model.md` (Steppers) |
| Charge | SegmentedControl `None` / `Absolute` / `Added` / `Assisted` / `% ref`, puis Stepper |
| Prise | `GripPicker` |
| Support | Bord (mm), libellé de support |
| Côté | Pas de champ : déduit de l'exercice (`alternate` si `unilateral_allowed`, sinon `both`) |
| Autres | Tempo, cotation cible, effort cible (si déclarés) |
| Effort | Échelle (`RPE` / `RIR` / `Feel`) |
| Test | Toggle `Test` (si `is_testable`) |
| Note | Texte libre |

Un aperçu `DosageSummary` est affiché en haut et mis à jour en direct. Le bouton est `Save`.

### S11 Library

> Description des thèmes classiques. En thème Film, l'onglet et le mode sélection ont leurs propres écrans (S11a).

- **Barre de recherche** (nom, insensible aux accents et à la casse).
- **Filtres** : bouton à icône à droite de la recherche (badge du nombre de valeurs actives) qui ouvre `FilterSheet` : favoris, catégorie, schéma (`Structure`), muscles, équipement ; seuls les muscles et équipements utilisés par la bibliothèque sont proposés. Filtres cumulables (ET entre groupes, OU à l'intérieur d'un groupe). Bouton `Clear` dans la feuille.
- **Groupement** : SegmentedControl `Category` / `Muscle` / `A–Z`. Par muscle, un exercice apparaît sous chacun de ses muscles principaux (`Other` s'il n'en a pas).
- **Ligne** : pastille catégorie, nom, schéma et équipement en `bodySm`, étoile favori à droite (un tap l'active ou la retire, sans ouvrir le détail).
- **Mode sélection** (depuis S6 / S17b) : même liste (composant `LibraryList`), un tap sélectionne l'exercice au lieu d'ouvrir le détail.
- Changer la recherche, les filtres ou le groupement remonte la liste en haut, pour que les premiers résultats restent visibles.
- Recherche, filtres et groupement ne sont pas mémorisés d'une ouverture à l'autre.

**État vide** (aucun résultat) : `No exercises match` + bouton `Clear filters` (vide aussi la recherche).

> Favoris : table `exercise_favorite (user_id, exercise_id)` du modèle de données.

### S11a Library, thème Film

Deux niveaux (`src/features/film/library.tsx`), avec le retour natif entre les deux. Ni toggle de groupement ni `FilterSheet`.

**Sommaire** (racine de l'onglet) :
- Titre en lettres découpées, puis la **recherche** : nom, muscle principal, zone du corps ou équipement. Les résultats remplacent le sommaire, en deux groupes : `In the name`, puis `Muscle or gear`.
- `Favorites` et `Recent` (les 10 derniers exercices logués, le plus récent d'abord), avec leur nombre.
- Une ligne par catégorie : photo, nom, nombre d'exercices. `Conditioning`, de loin la plus grande, a en plus un raccourci par zone du corps (`Back`, `Chest`, `Shoulders`, `Arms`, `Core`, `Legs`).

**Page** (`library/[group]`, paramètre `region` facultatif) : une catégorie, les favoris ou les récents.
- Titre, nombre d'exercices et photo de la catégorie.
- `Conditioning` : puces `All` et zones du corps. Sous `All`, une carte par zone. Un exercice apparaît dans la zone de chacun de ses muscles principaux ; il n'est compté qu'une fois dans le total.
- **Ligne** : nom, muscles principaux, étoile favori. L'équipement n'est pas affiché, pour garder l'écran léger ; il est sur S11b.
- Bouton de filtre dans l'en-tête : une feuille `Gear` avec un seul choix, `No gear` compris. Absent quand la page n'offre pas de choix.

**États vides** : `No favorites yet`, `Nothing logged yet`, `No exercises match` (avec un bouton pour effacer).

### S11b Exercise detail

Média (emplacement réservé, ratio 16:9), nom, catégorie, schéma, description, instructions, muscles (principaux puis secondaires), équipement. Étoile favori dans l'en-tête, bouton `Add to today` (ouvre S6 à l'étape du dosage).

Sections dynamiques :
- **History** : les 5 dernières réalisations (date, préhension, nombre de sets, charge), la courbe ne reprenant que la préhension du dernier log, et `See all` qui ouvre l'onglet Progress sur l'historique de cet exercice.
- **References** (si `is_testable`) : dernières références par combinaison.

### S12 Progress

**Tableau de bord** (`progress/index.tsx`) : il tient sur un écran, avec une carte par thème. Chaque carte donne un chiffre clé, et un tap ouvre son détail dans la pile de l'onglet. Une carte sans données affiche une ligne grisée (`No hangs yet`) ; l'état vide illustré est dans le détail.

| Carte | Chiffre clé | Détail |
| --- | --- | --- |
| `Training load` (pleine largeur, carte lumineuse) | Ratio aiguë / chronique et zone (icône et mot), `This week 2 / 3 sessions` (ou le nombre de séances sans plan), courbe de la charge des 8 semaines. `Not enough history` avant trois semaines | Training load |
| `Max hangs` | Meilleure charge de la combinaison la plus utilisée, la combinaison, courbe des 12 derniers jours logués | Max hangs |
| `Pyramid` | Cote max réussie sur 12 mois, profil (`Building`…) et nombre de blocs réussis | Pyramid |
| `Balance` | Muscle le plus travaillé sur 8 semaines, prise la plus travaillée, taux d'échec | Balance |
| `Exercises` | Nombre d'exercices logués, `Last: <exercice>` | Exercises |

Les quatre dernières cartes forment une grille 2 × 2 sous `Training load`.

**Training load** (`progress/load.tsx`), si au moins un set a été logué sur les 8 dernières semaines (calculs : §3.5), sinon `No training yet` :

- `LoadRatioCard`, carte lumineuse. Ratio charge aiguë / chronique (`1.12`), zone avec icône et mot (`Low`, `Optimal`, `Caution`, `High risk`, jamais la couleur seule), jauge à quatre zones et marqueur, phrase d'explication. Ligne de bas de carte : `Last 7 days 1,240 · weekly average over 4 weeks 1,050`, et `2 sessions without effort count as RPE 6.` si besoin. Moins de trois semaines d'historique : `Not enough history`.
- **Last 8 weeks** : `WeeklyChart` des 8 semaines calendaires (lundi à dimanche), métriques `Sets` / `Load` / `Effort` / `Fails`, puis `FamilyTiles`.
- **Consistency** : barres hebdomadaires sur les 8 dernières semaines : séances prévues en contour, faites en plein. Un tap sur une semaine affiche `Week of 16 Nov: 2 / 3 sessions` (semaine en cours par défaut). Masqué s'il n'y a aucune séance prévue sur la période.

**Max hangs** (`progress/hangs.tsx`) :
- Sélecteur de combinaison : prise × bord × durée (par défaut, la plus utilisée), en pastilles ; une seule combinaison s'affiche en texte. La durée est celle de la prescription (`exercise_log.duration_s`).
- Graphique en courbe : charge dans le temps (tous les sets réussis des exercices isométriques de cette combinaison, meilleur set par jour), avec les références marquées par un losange. Un tap (ou un glissé) sur le graphique affiche le jour le plus proche : date, valeur, et la référence de ce jour s'il y en a une ; la lecture reste jusqu'au tap suivant. Légende sous le graphique.
- Toggle `kg` / `% BW` (visible seulement si le poids de corps est renseigné). `% BW` = (poids de corps + charge ajoutée) / poids de corps.
- Sous le graphique, deux tuiles : `Best` (valeur et date) et `Last 8 weeks` (dernier point moins le premier point des 8 dernières semaines ; `Not enough data` avec moins de deux points).
- État vide : `No hangs logged yet` + `Log a max hang test to start tracking.`

**Pyramid** (`progress/pyramid.tsx`) : répartition des blocs réussis par cotation sous la cote max.
- Période : `SegmentedControl` `3 months` / `12 months` (défaut 12 mois).
- Blocs comptés : chaque bloc logué avec une cotation de l'échelle (les cotations inconnues sont ignorées). Un bloc répété dans un circuit compte une fois : avec un repos entre les montées (`off_s` > 0, finger transfer), un tour est un bloc ; sinon (4x4), chaque position dans le tour est un bloc. Un bloc répété est réussi si une de ses montées l'est, à la plus haute cotation loguée. Cotations dans le système de bloc de l'athlète (V converti en Font et inversement).
- Construction : le sommet est la cote max réussie sur la période, puis 3 étages en dessous, un demi-degré chacun en Font (un degré en V), objectifs 1 / 2 / 4 / 8. Seules les réussites à la cote exacte de l'étage comptent.
- Affichage : une ligne par étage, sommet en haut ; cote à gauche ; barre centrée dont le contour a la largeur de l'objectif (base = 100 %), remplie (couleur `climbing`) par les réussites, plafonnée au contour ; à droite `3 / 4` et `1 more` (ou `Full` en `success`).
- Diagnostic sous un filet, icône et mot puis une phrase : `Peak` si un étage inférieur est rempli à moins de 50 % (`Your 7A rests on a narrow base. Consolidate 6C before pushing higher.`, l'étage le moins rempli) ; `Plateau` si tous les étages inférieurs ont au moins le double de leur objectif et moins de 3 blocs tentés sans succès au-dessus du max (`Wide base, but 1 attempt above 7A over the period: …`) ; `Balanced` si tous les étages sont remplis (`Every level is full: ready to aim for 7A+.`) ; sinon `Building` (`5 more boulders to fill this pyramid.`).
- `Next pyramid: 7A+` (carte repliée) : la pyramide de la cote suivante, sommet en pointillé avec `Goal`, puis `Fill the levels below before working 7A+ seriously.` Absente en haut de l'échelle.
- Légende : `Boulders sent, each level twice the one above. A boulder repeated in a circuit counts once.`
- État vide : `No graded boulders yet` + `Log grades in your climbing sessions to build your pyramid.`
- Plus tard : style de réussite (flash / après travail, deux pyramides), salle ou falaise, ratio réglable.

**Balance** (`progress/balance.tsx`) : **Muscles**, **Grips**, **Failed sets** (`DistributionSections`, 8 dernières semaines). Au-dessus de `Muscles` (ou de `Grips` s'il est seul), un `SegmentedControl` règle la période des muscles et des prises :
- `Per week` (défaut) : total ÷ semaines couvertes. Dans Progress, 8 semaines, ou moins si le premier set logué date de moins de 8 semaines (semaines calendaires depuis son lundi). Pour un suivi de programme, les semaines du programme écoulées à la date de fin (ou aujourd'hui) ; pour un plan, toutes ses semaines.
- Une semaine : dans Balance, `One week` affiche un sélecteur `‹ This week ›` (`Week of 7 Dec` pour les précédentes). Dans les stats d'un programme (S8b), c'est la semaine touchée dans `WeeklyChart` (`Week 3`) ; pour un plan, ce que la semaine prévoit. Semaine vide : `Nothing that week.`
- `Total` : toute la période.

Sous chaque bloc, la période en clair (`Weekly average over 5 weeks`, `Week of 7 Dec`, `Week 3: the week selected in the chart`, `Total over 5 weeks`). Les échecs restent toujours le total.
- `Muscles` : barres horizontales des sets effectifs par muscle (primaire = 1, secondaire = 0,5), les 6 premiers puis `Show all N`.
- `Grips` : temps sous tension par type de prise, puis par nombre de doigts (si plus d'un).
- `Failed sets` : `8% of hangs and climbs failed (12 / 150)`, puis les exercices qui ont des échecs, par taux décroissant (`Max hang · 3 / 18`). Doigts et blocs seulement : la muscu et les durées libres ne comptent pas.

État vide : `No sets yet`.

**Préhension** : les charges ne se comparent qu'à préhension égale. Une préhension = type de prise × nombre de doigts × réglette (`exercise_log.grip_type`, `finger_count`, `edge_mm`), ex. `3F Drag · 20 mm` et `4F HC · 20 mm` sont deux historiques distincts du même exercice. Le côté (L / R) n'en fait pas partie.

**Exercises** (`progress/exercises/index.tsx`) : chaque exercice avec au moins un set logué, le plus récemment logué en premier : icône de catégorie, nom, `4F HC · 20 mm · +1 grip · 5 logs · last 7 Dec` (préhension du dernier log, autres préhensions), et pour un exercice chargé la courbe des 12 dernières meilleures charges et la meilleure charge, sur la préhension du dernier log. Un tap ouvre son historique. État vide : `Nothing logged yet`.

**Exercise history** (`progress/exercises/[exerciseId].tsx`, titre = nom de l'exercice, ouvert aussi par `See all` dans S11b) : avec plusieurs préhensions, des pastilles en choisissent une (par défaut celle du dernier log, puis par dernier usage) ; une seule s'affiche en texte. Puis, pour cette préhension : courbe de la meilleure charge, et toutes ses réalisations avec au moins un set (plus récentes en premier) : date, dosage, nombre de sets et d'échecs, meilleure charge réussie, badge `PR` sur la première fois où la meilleure charge de la préhension a été atteinte. Un tap ouvre le log (S5).

Les graphiques sont dessinés avec `react-native-svg` (courbe) et des vues (barres), sans bibliothèque de graphiques.

### S13 Settings

| Section | Réglages |
| --- | --- |
| Profile | Name (enregistré à la fin de la saisie), Bodyweight (facultatif, Stepper 0.5 kg, bouton `Clear bodyweight`) |
| Units | Weight `kg` / `lbs`, Boulder grades, Route grades. Avec `lbs`, l'aide `Loads still show in kg for now` rappelle que la conversion n'est pas encore faite |
| Appearance | Theme `Dark` / `Light` / `System` (défaut `Dark`), appliqué immédiatement. Il force aussi le style d'interface iOS de l'app (`Appearance.setColorScheme`), pour que la barre d'onglets, les alertes, les sélecteurs et les feuilles natives suivent le thème choisi et non celui du téléphone |
| Timer | Get ready countdown (5 à 30 s, défaut 10), Side switch rest (5 à 30 s, défaut 10), Sounds on/off, Sound volume (curseur par pas de 5 %, enregistré 300 ms après le dernier mouvement), Haptics on/off. Les réglages s'appliquent au prochain exercice ouvert |
| Account | `Signed in as` (email), `Last sync` (date et heure, `Syncing…`, nombre de changements à envoyer, dernière erreur), `Sync now`, `Sign out` (confirmation `Sign out?` : les données restent sur le serveur). Sans backend configuré : `Not connected to a server` |
| Data | `Export backup` (fichier JSON de toutes les données via la feuille de partage iOS), `Import backup` (remplace les données après confirmation) |
| About | Version (`expo.version` de `app.json`) |

Chaque réglage est enregistré dès qu'il change, dans `user_profile`. Interrupteurs et curseur sont les contrôles natifs de `@expo/ui`, teintés avec l'accent.

**Sauvegarde** (`src/db/backup.ts`) : l'export écrit `nawaru-backup-AAAA-MM-JJ.json` (toutes les tables sauf `active_timer`, avec le nombre de migrations appliquées) et ouvre la feuille de partage (`expo-sharing`) : `Save to Files`, AirDrop, mail… L'import passe par le sélecteur de documents (`expo-document-picker`), vérifie le fichier (application, format, version de schéma pas plus récente, tables et colonnes connues) puis demande `Replace all data?` avec le nom du fichier, sa date et le nombre de lignes. Le remplacement se fait en une transaction, clés étrangères vérifiées à la fin : au moindre problème, rien ne change. Un timer en cours est fermé.

> La protection des données est la synchro Supabase (`sync.md`). L'export / import JSON reste une copie de secours, et la seule protection si l'app tourne sans backend.

### S13a Profile

Feuille ouverte par l'avatar (`src/app/profile.tsx`), à la hauteur de son contenu (`formSheet`, `fitToContents`) : l'écran d'où l'on vient reste visible derrière.

- **Identité** : avatar, nom, croix.
- **Espaces** (si `coachEnabled`, `src/features/profile/space-cards.tsx`) : deux cartes côte à côte. Là où l'on est : dessin en couleur sur jaune, contour et coche ; l'autre en gris. Un tap ferme la feuille et change d'espace.
  - `Athlete` : la semaine en papier découpé, une colonne par jour (hauteur = séries, couleur = catégorie principale ; fait en couleur, à faire en pointillés, sinon un trait). Dessous, `Max strength today`, `2 sessions today` ou `Rest day`.
  - `Coach` : un anneau par client avec son initiale, rempli selon ses séances faites cette semaine (trois au plus, puis `+2`). Dessous, `Training 3 clients` ou `No clients yet`. La dernière réponse du serveur reste sur le téléphone pour le hors ligne ; `My clients` tant qu'il n'y en a jamais eu.
- **Sans espace Coach** : une carte `Coach athletes` ouvre l'espace Coach (masquée sans backend).
- `My coach` (noms des coachs, ou `Join with a code` ; masqué sans backend) ouvre S14, `Settings` ouvre S13.

### S14 My coach

Côté athlète (`src/app/coaching/join.tsx`).

- **Your coaches** (si au moins un) : coachs des lignes `coach_athlete` actives, bouton `Leave` (confirmation `Stop working with Mike?` : ses programmes restent, il ne peut plus les changer ni en ajouter). Un coach ajouté par script n'a pas de lien serveur et ne peut pas être quitté depuis l'app.
- **Join a coach** : champ code `XXXX-XXXX` (8 caractères hexadécimaux, majuscules, tiret ajouté à l'affichage), bouton `Join`. Succès : synchro, toast `Mike is now your coach`, retour. Erreurs du serveur affichées sous le champ (`Invalid or expired code`, `Finish onboarding first`...). Le texte prévient que le coach verra tout l'entraînement : séances, charges et notes, y compris passées et libres.

### C0 Activity

Accueil de l'espace Coach (`src/app/coach/activity/index.tsx`, `src/features/coaching/activity-week.tsx`), en ligne uniquement (`coach_clients` puis `coach_logs` pour chacun). Une semaine de tous les clients.

- **Semaine** : titre `21–27 Dec`, pages glissées avec aimantation comme S2 (même `SwipePager`), bouton `Today` (actions `Previous week` / `Next week` pour les lecteurs d'écran). Huit semaines chargées ; en remontant plus loin, huit de plus à la fois.
- **Résumé** : `8 / 14 planned sessions done`, puis `Plus 1 free session`.
- **Un bloc par client** : nom, charge de la semaine, ratio aigu : chronique avec sa zone (icône et mot ; à la date du jour pour la semaine en cours, au dimanche pour une semaine passée, rien pour une semaine à venir), et sept jours. Jour fait : fond vert et contour, charge du jour ; séance libre : fond sans contour ; prévu : contour ; manqué : pointillés gris, jamais rouge ; repos : un point. Une séance apparaît le jour où elle a été faite, et compte dans la semaine où elle était prévue.
- Tap sur le nom : S16. Tap sur un jour fait : S19, ou la section `Sessions` de S16 s'il y a plusieurs séances.
- **Latest logs** (`Logs` hors semaine en cours) : séances faites cette semaine-là, la plus récente d'abord ; tap = S19.
- Vide : `No clients yet`, bouton vers C1. Un client dont les logs ne se chargent pas n'empêche pas de voir les autres : la raison remplace ses chiffres. Aucune alerte.

### C1 Clients (ex S15 My clients)

`src/app/coach/clients/index.tsx`, en ligne uniquement (mêmes données que C0).

- **Bouton `+`** : feuille `Invite a client`. `Create a code` affiche le code en grand, `Valid 7 days, for one client`, `Share code` (le message dit au client de passer par son profil, puis `My coach`) et `New code`.
- **Une carte par client** : programme en cours et sa semaine, sept points pour la semaine, `3 / 4 sessions`, ratio et zone, charge des 8 dernières semaines en barres, dernier log. Tap = S16. Vide : `No clients yet` et le bouton d'invitation.

### C2 Programs

Espace Coach (`src/app/coach/programs/index.tsx`), en ligne uniquement :

- **Une section par client actif** (`coach_clients` puis `coach_pull` pour chacun), avec `Week 5 of 6` du programme en cours. Une carte : la frise des derniers programmes (terminés, fait et à venir, puis le brouillon), les brouillons pour ce client (le dernier modifié en premier, tap = S17c), puis les programmes envoyés (tap = S17), étiquetés `Draft`, `Now`, `Next`, `Paused` ou `Ended`, avec `4 weeks, 3 sessions a week`.
- `New draft for Léa` : feuille **New draft** (`new-draft-sheet.tsx`), copie d'un programme ou d'un brouillon du client, ou `Start empty`. La copie garde tout (prises et champs non affichés compris) et commence le lundi qui suit la fin du dernier programme, si ce lundi est proposé. Sans rien à copier, ouvre directement un brouillon vide.
- **Ideas** : les brouillons sans client. `+` en haut en crée un. Vide : `No clients yet`.

### C3 Library

Espace Coach (`src/app/coach/library/index.tsx`) : les mêmes écrans que S11 et S11a, un tap ouvre S11b.

### S16 Client

Côté coach (`src/app/coaching/client/[athleteId].tsx`), en ligne uniquement (`coach_pull` et 12 mois de `coach_logs`). Trois sections :

- **Overview** : anneaux de la semaine (comme S1), ratio de charge et `See week by week` (S18), dernière séance avec la note du client, `Planned vs done` pour chaque programme du coach en cours (séances, volume, charges cibles, comme S8b), puis `Programs` (mêmes lignes que C2 ; tap = S17, `New draft` = feuille de C2).
- **Sessions** : semaine par semaine, la plus récente d'abord, avec séances faites sur prévues et charge. Faites : RPE, charge, `3 / 5 exercises` s'il en reste, icône si le client a laissé une note, tap = S19. `Planned` et `Missed` en gris. `Show earlier weeks` en ajoute quatre.
- **Progress** : max hangs par combinaison de prise (même graphique que S12), pyramide des blocs réussis sur 12 mois, exercices avec leur tendance.

Menu `…` : `Stop coaching` (confirmation : les programmes restent chez le client, le coach n'a plus accès ni à eux ni aux logs).

### S18 Training load (coach)

`src/app/coaching/load.tsx`. Ratio du jour, 8 semaines en barres (charge, séries, effort, échecs), chiffres par famille de la semaine choisie, et ratio à la fin de chaque semaine sur la zone optimale.

### S19 Session log (coach)

`src/app/coaching/log.tsx`, lecture seule. Charge, effort, séries faites sur prévues, note du client. Par exercice : cible, effort, séries (une seule ligne si elles sont toutes identiques et réussies, sinon une ligne par série avec `Done` ou `Failed`, ce dernier pour les doigts et les blocs seulement), `3 of 4 sets` s'il en manque, blocs en pastilles de cotation, `Not logged` si rien n'a été noté. `Last time` ouvre la fois précédente de la même séance.

### S17 Program editor (coach, version simple)

Côté coach (`src/app/coaching/program.tsx` et `session.tsx`), en ligne uniquement. Version réduite de S9 : pas de phases (sauf la décharge), de progression automatique, de vue grille ni de glisser-déposer. S17 modifie un programme **déjà envoyé** : les changements vivent en mémoire tant que l'écran est ouvert, quitter sans enregistrer les abandonne. Un programme pas encore envoyé est un brouillon (S17c). Les deux partagent le formulaire (`src/features/coaching/program-form.tsx`) et S17b.

- **Program** : une carte `Léa, 4 weeks from 11 Jan` ; `Edit` ouvre les réglages en feuille : nom (obligatoire), description, `Length` (Stepper 1 à 52 ; réduire supprime les séances des semaines retirées après confirmation), `Starts on` (lundis proposés comme dans l'EnrollSheet, défaut : lundi qui vient) pour un nouveau programme, et ensuite tant que le client n'a logué aucune séance de ce programme (inscription active). La date déjà enregistrée reste proposée même si elle est passée. Dès la première séance commencée ou loguée, la date est fixe (`Started on 21 Dec`).
- **Semaines** : une case par semaine avec son nombre de séries, en barre et en chiffre. Dessous, les séances de la semaine choisie : jour, nom ou `Session`, une bande en papier découpé par exercice (couleur de la famille, largeur = séries), `3 exercises · 14 sets`. `Add a session` prend le premier jour libre. `Copy to next weeks` remplace les semaines suivantes par une copie (confirmation).
- **Décharge** : l'interrupteur `Deload week` de la semaine choisie la signale à l'athlète, et sa case porte `Deload`. C'est seulement une indication : rien n'est allégé ni proposé, l'auteur ajuste lui-même les séances. Copier une semaine ne copie pas l'indication. Enregistré dans `program_phase` (`is_deload`), une ligne par suite de semaines. Côté athlète : `Deload in 2 wk` puis `Week 6 of 6, Deload` sur la carte du programme (S1), étiquette `Deload` sur la carte de la séance, et une ligne d'explication dans la séance (S3) tant qu'elle n'est pas finie.
- **Séance** (S17b) : nom facultatif, jour (`Mon` à `Sun`) et notes pour le client, en feuille ; exercices dans l'ordre, une ligne chacun (`5 × 10s · RPE 9 · Half crimp`), un seul ouvert à la fois avec les champs de dosage de son schéma (mêmes Steppers que S6, valeurs par défaut de §3.3), charge cible si l'exercice mesure la charge (`No target load` pour l'enlever ; négative = assistance sur un exercice au poids du corps), effort cible facultatif sur l'échelle de l'exercice (`Target RIR`, `Target RPE` ou `Target feel` ; vide par défaut, `No target RIR` pour l'enlever), **prise** si l'exercice la mesure (six prises dessinées ; un second tap l'enlève), notes, monter / descendre / retirer. Dans un brouillon comparable, le bas de l'écran montre ce que l'exercice ouvert change sur une semaine moyenne : sa prise et ses muscles principaux. `Add an exercise` ouvre la bibliothèque en feuille. `Delete session`.
- **Enregistrer** : `Save changes` (S17) ou `Send to Léa` (S17c), désactivé tant qu'il manque un nom, une séance, ou un exercice dans une séance (messages au-dessus du bouton). Envoie par `coach_push` seulement les lignes nouvelles ou changées : programme, séances, prescriptions, inscription (à la création, couleur libre parmi celles du coach chez ce client) et séances planifiées. En modification, l'inscription n'est pas touchée (le client a pu décaler ou mettre en pause), sauf nouvelle date de début : toutes les séances, passées comprises, reprennent alors leur jour prévu à partir de cette date, ce qui annule un décalage fait par le client. Sinon, une séance déplacée décale ses dates à venir du même nombre de jours, une séance retirée garde ses dates passées, une séance ajoutée n'est planifiée que si sa date n'est pas passée. Les champs que la version simple n'affiche pas (réglette, nombre de doigts, tempo...) sont conservés. Toast `Program sent` / `Program saved`.

### S17c Program draft (coach)

`src/app/coaching/draft.tsx`. Tout nouveau programme commence en brouillon ; le coach peut en garder autant qu'il veut, le client n'en voit rien avant l'envoi.

- **Enregistrement automatique** à chaque changement (un brouillon ouvert et laissé vide n'est pas créé). Une ligne dit où il en est, en bas, ou en haut sans réseau : `Saved as you go…`, `Saving…`, ou `Saved on this phone only…` sans réseau (`sync.md` §6).
- Même formulaire que S17, plus **Client** : `No client yet` ou un des clients actifs, modifiable jusqu'à l'envoi.
- Une date de début passée depuis la dernière modification est remplacée par le lundi proposé par défaut.
- `Send to Léa` : mêmes conditions que S17, plus un client choisi. Le programme part chez le client et le brouillon disparaît.
- **Plan / Compare** en haut. Sous Plan, `Each week, next to Strength block` résume l'écart (séries, minutes de doigts, effort) ; tap = Compare.
- Menu `…` : `Duplicate` (copie indépendante `Fingers block (copy)`, ouverte aussitôt : une variante, ou le même programme pour un autre client) et `Delete draft` (confirmation).

**Compare** (`compare-view.tsx`, calculs dans `compare.ts`) met le brouillon à côté d'un programme du client :

- **Référence** : par défaut le programme en cours, sinon le plus récent. `Compare with` propose tous les programmes envoyés par ce coach, les autres programmes du client s'il a logué dedans (le plan d'un autre coach reste privé : seulement ce qui a été fait), et les autres brouillons pour ce client.
- **Ce qui est compté** : `Did` (les séances loguées, défaut) ou `Had planned`. Une séance manquée fait baisser la moyenne ; une semaine pas encore finie ne compte pas ; les séances libres non plus. Sans partage des logs, seulement le prévu.
- Tout est une **moyenne par semaine**, semaines légères comprises : des programmes de durées différentes restent comparables. Séries effectives de S8 (muscle principal 1, secondaire 0,5), temps sous tension pour les prises (`m:ss`), effort ramené en RPE et pondéré par les séries. Les écarts sous 0,25 série, 3 s ou 0,05 RPE sont `Same`.
- De haut en bas : une ou deux phrases (`More sets for lats.`, `No more sets for abs.`), trois chiffres, **Muscles** puis **Grips** en barres (gardé en couleur, ajouté en jaune, retiré en pointillés ; le plus gros écart d'abord ; `Grip not set` pour les exercices de doigts sans prise), et **Week by week** (séries, temps de doigts ou effort ; semaines à venir en pointillés ; tap sur un programme = nouvelle référence).
- Tap sur une barre : valeur dans chaque programme, et `What changes it` exercice par exercice.
- Vides : `No client yet`, `Nothing to compare with yet`, `This draft is empty`.

## 3. Règles transverses

### 3.1 Résolution de la charge affichée

| `load_mode` | Affichage |
| --- | --- |
| `none` | Valeur pré-remplie du dernier log si elle existe (`+5 kg · last`), sinon rien |
| `absolute` | `40 kg` |
| `added` | `+5 kg` |
| `assisted` | `−10 kg` |
| `percent_reference` | Avec référence : `+19 kg (80% ref)` ; sans référence : `80% ref · no test yet` |

Les calculs en % sont arrondis à 0.5 kg (ou à 1 lb).

### 3.2 Progression d'une séance

Le statut est interne (bouton, anneaux, totaux) ; l'écran montre seulement la progression, partout pareil (S1, S2, S3).

| Statut interne | Condition | Affichage |
| --- | --- | --- |
| `planned` | Date ≥ aujourd'hui, rien de logué | Aucun (ou `TODAY`) |
| `in_progress` | Au moins un exercice logué, mais pas tous. À l'écran, un timer lancé suffit | Exercices logués sur le total : `2 / 3` (accent) |
| `done` | Tous les exercices du workout sont logués, ou séance terminée à la main (`workout.ended_at`) avec au moins un exercice logué | Coche `success` |
| `missed` | Date < aujourd'hui, rien de logué | `MISSED` (`missed`, gris) |

Les séances masquées par une pause (S7) n'ont aucun statut tant que l'inscription est en pause.

### 3.3 Valeurs par défaut d'un exercice libre (sans historique)

| Schéma | Défaut |
| --- | --- |
| `reps` | 3 × 8, repos 2:00 |
| `isometric` | 6 × 10s, repos 3:00 |
| `intervals` | 6 × 5 × 7s:3s, repos 3:00 |
| `circuit` | 4 tours × 4 blocs, repos 4:00 |
| `slots` | 10 × 3:00 |
| `free_duration` | 60:00 |

### 3.5 Calcul des statistiques

Le code est dans `src/features/stats/metrics.ts` (pur) et `src/db/queries/stats.ts`.

| Notion | Calcul |
| --- | --- |
| Set effectif | Unité commune de volume : un set (les deux côtés d'un set alterné comptent une fois), un tour de circuit, un créneau ; une durée libre compte 1 par 10 min. Les sets échoués comptent |
| Temps sous tension | `isometric` : somme des durées tenues (ou prescrites) ; `intervals` : reps × `on_s` |
| Tonnage | Exercices de force à reps : reps × charge déplacée. Charge déplacée = poids de corps + charge si `load_on_bodyweight` (inconnue sans poids de corps), sinon la charge |
| Effort en RPE | RPE tel quel ; RIR → 10 − RIR (borné 1 à 10) ; Feel 1 à 5 → 5, 6.5, 8, 9, 10. Effort d'un exercice : effort global, sinon moyenne des sets |
| Effort de séance | Déduit des logs, rien à saisir en plus : effort de chaque exercice (RIR, RPE ou Feel, converti en RPE) pondéré par ses sets effectifs ; sans aucun effort logué, RPE 6 supposé (signalé dans `LoadRatioCard`) |
| Temps de travail | Estimé depuis ce qui a été logué (travail + repos de chaque set fait, 1 min par bloc de circuit, durée du créneau). Sert seulement à calculer la charge, jamais affiché : une séance n'a pas de chronomètre |
| Charge de séance | Temps de travail (min) × effort de séance (méthode de Foster) |
| Ratio aigu / chronique | Charge des 7 derniers jours ÷ (charge des 28 derniers jours ÷ 4). Zones : < 0,8 `Low`, 0,8 à 1,3 `Optimal`, 1,3 à 1,5 `Caution`, > 1,5 `High risk`. Affiché à partir de 21 jours depuis le premier set logué |
| Cotations | Moyenne et maximum des blocs réussis (`circuit`, `slots` des exercices `climbing`) ; V-scale converti en Font pour comparer, affiché dans le système de l'athlète |
| Volume prévu | Chaque prescription devient les sets qu'elle demande (tous réussis, charge en kg si `absolute`, `added` ou `assisted`) et suit les mêmes calculs |

**WeeklyChart** : barres par semaine ; tap = lecture (`Week 3: 24 / 28 sets` puis le détail par catégorie). `Sets` : barres empilées par catégorie dans l'ordre Fingers, Conditioning, Climbing, Other (mobilité et échauffement réunis, pour garder quatre couleurs distinctes), 2 pt d'écart entre segments, sets prévus en contour ; légende sous le graphique. `Load`, `Effort` (RPE moyen, échelle 0 à 10), `Fails` (% de sets échoués) : une barre par semaine, la semaine sélectionnée en dégradé `accent`.

**FamilyTiles** (n'affiche que les familles présentes) : `Session load` (total, détail séances · RPE moyen), `Hang time` (temps sous tension des exercices `fingers`, détail sets · charge ajoutée moyenne des suspensions réussies · % BW), `Conditioning reps` (détail sets · tonnage · RPE moyen), `Climbs` (détail réussis · cotation moyenne · max).

### 3.4 Toasts standard

| Événement | Texte |
| --- | --- |
| Log enregistré | `Exercise logged` |
| Séance terminée | `Session saved` |
| Nouvelle référence | `New reference: +24 kg · 20 mm · 4F HC` |
| Programme modifié avec inscription | `Changes apply to upcoming sessions` |
| Décalage | `Program shifted by 2 weeks` |
| Export | `Backup exported` |
