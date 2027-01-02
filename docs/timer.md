# Timer V1

> Références : `specs.md` §5 (comportement attendu), `screens.md` S4 (disposition : timer et log sur le même écran), `design-system.md` §2.3 et §8 (couleurs et sons), `data-model.md` §7 (colonnes de dosage). Ce fichier décrit la mécanique : génération des étapes, machine à états, horloge, audio en arrière-plan, reprise, remplissage du log et Live Activity. iOS uniquement.

## 1. Principes

| Principe | Conséquence |
| --- | --- |
| L'horloge murale fait foi | L'état ne stocke jamais un "temps restant" qui décroît, mais l'instant de fin de l'étape en cours. L'affichage et les sons se déduisent de `now`. Un tick en retard ou une app suspendue ne font donc jamais dériver le timer |
| Le timer est une liste d'étapes | La prescription est convertie une fois en liste plate d'étapes. La machine à états ne connaît que cette liste, pas les schémas de dosage |
| Logique pure, effets à part | Génération des étapes et transitions sont des fonctions pures, testables sans appareil. Audio, haptique et persistance sont des effets déclenchés par les transitions |
| Un seul timer actif | Démarrer un timer alors qu'un autre tourne demande d'abord d'arrêter le premier |

## 2. Étapes

### 2.1 Structure

```ts
type Phase = 'prep' | 'on' | 'off' | 'rest' | 'switch';

type Step = {
  phase: Phase;
  durationS: number | null;   // null = étape manuelle (pas de chrono, fin par bouton)
  setIndex: number;           // 1..N : set, tour (circuit) ou créneau (slots)
  repIndex: number | null;    // rep (intervalles) ou montée (circuit avec `off_s`)
  side: 'left' | 'right' | null;
};
```

La phase `done` n'est pas une étape : c'est l'état atteint après la dernière. `paused` est un état de la machine, pas une phase.

### 2.2 Génération par schéma

`P` = préparation (`user_profile.prep_countdown_s`), une seule fois au début. Il n'y a jamais de repos après le dernier set.

| Schéma | Étapes générées | Étape d'effort |
| --- | --- | --- |
| `reps` | `P`, puis par set : `on` manuel → `rest` | Manuelle : nombre de reps affiché, coche `Set done` |
| `isometric` | `P`, puis par set : `on` (`duration_s`) → `rest` | Chronométrée |
| `intervals` | `P`, puis par set : (`on` `on_s` → `off` `off_s`) × `reps`, le dernier `off` du set étant remplacé par `rest` | Chronométrée |
| `circuit` | `P`, puis par tour : `on` manuel → `rest`. Avec `off_s` (un même bloc répété) : par tour, `items_per_round` × (`on` manuel, `repIndex` = montée) séparés par un `rest` de `off_s`, puis `rest` | Manuelle : nombre de blocs affiché, coche `Round done`. Avec `off_s` : numéro de la montée (`2` `OF 3`), coche `Climb done` ; le tour s'appelle `Boulder` |
| `slots` | `P`, puis `sets` × `on` (`slot_duration_s`), enchaînés sans pause | Chronométrée |
| `free_duration` | `P`, puis un seul `on` (`total_duration_s`) | Chronométrée |

`rest` dure `rest_between_sets_s`. Si cette valeur est vide ou nulle, l'étape n'est pas générée.

Libellé affiché pour `on` : `HANG` si l'exercice utilise un hangboard, sinon `GO`.

### 2.3 Unilatéral

| `side` de la prescription | Effet |
| --- | --- |
| `both` | `side = null` sur toutes les étapes |
| `left` ou `right` | Même séquence, le côté est affiché sur chaque étape d'effort |
| `alternate` | Chaque set devient : effort gauche → `switch` (`side_switch_rest_s`, 8 s par défaut) → effort droite → `rest`. Pas de `switch` pour `reps` et `circuit` : l'effort est manuel (une coche le termine), on enchaîne directement l'autre côté. Toujours gauche en premier. À l'écran, `switch` s'affiche comme un repos (`REST`, couleurs du repos, sans main) ; `Up next` annonce la main suivante |

Pour `intervals` en `alternate`, "effort" désigne tout le bloc de reps d'un côté : le dernier `off` du côté gauche est remplacé par `switch`, celui du côté droit par `rest`.

### 2.4 Exemple

`Repeaters 6 × 5 × 7s:3s, repos 3:00`, deux mains, préparation 10s :

```
prep 10 → [on 7 → off 3] × 4 → on 7 → rest 180      (set 1)
        → …                                          (sets 2 à 5)
        → [on 7 → off 3] × 4 → on 7 → done           (set 6)
```

Soit 1 + 6 × 9 + 5 = 60 étapes.

## 3. Machine à états

### 3.1 État

```ts
type TimerState = {
  exerciseLogId: string;
  steps: Step[];
  stepIndex: number;
  status: 'running' | 'paused' | 'done' | 'stopped';
  stepStartedAt: number;        // epoch ms
  stepEndsAt: number | null;    // epoch ms ; null si étape manuelle
  pausedAt: number | null;      // epoch ms
  results: StepResult[];        // une entrée par étape d'effort quittée
};

type StepResult = {
  stepIndex: number;
  completed: boolean;           // false si passée (Skip) ou arrêtée en cours
  skipped?: boolean;            // true si passée (Skip) : pas faite
  elapsedS: number;             // durée réellement tenue
};
```

Temps restant affiché = `stepEndsAt - now` (ou `stepEndsAt - pausedAt` en pause). Une étape manuelle n'affiche pas de chrono.

### 3.2 Transitions

| Événement | Depuis | Effet |
| --- | --- | --- |
| `start` | (aucun) | `stepIndex = 0`, `running`, `stepEndsAt = now + durée` |
| `tick(now)` | `running` | Tant que `stepEndsAt <= now` : clôturer l'étape et passer à la suivante, en démarrant la suivante à l'instant de fin **théorique** de la précédente (pas à `now`). S'arrête sur une étape manuelle ou à la fin |
| `completeManual` | `running`, étape manuelle | Clôture l'étape (`completed = true`), passe à la suivante à `now` |
| `pause` | `running` | `paused`, `pausedAt = now` |
| `resume` | `paused` | `running` ; `stepStartedAt` et `stepEndsAt` sont décalés de `now - pausedAt` |
| `skip` | `running` ou `paused` | Clôture l'étape en cours et passe à la suivante à `now`. Une étape d'effort passée est enregistrée `completed = false`, `skipped = true` : sa case reste vide |
| `back` | `running` ou `paused` | Redémarre l'étape en cours à `now`. Dans les 2 premières secondes d'une étape, revient à l'étape précédente et la redémarre. Le résultat déjà enregistré d'une étape d'effort rejouée est remplacé |
| `addRest(30)` | `running` ou `paused`, phase `rest` | `stepEndsAt += 30 000` |
| `stop` | `running` ou `paused` | `stopped` ; l'étape d'effort en cours est enregistrée `completed = false` |
| `setsChanged` | `running` ou `paused` | `Skip set` ou `Add set` depuis le log : les étapes situées après le set en cours sont régénérées avec le nouveau nombre de sets ; l'étape en cours n'est pas touchée |
| fin de la dernière étape | `running` | `done` |

Le rattrapage en boucle de `tick` est ce qui recale le timer après une suspension : au retour au premier plan, un seul `tick(now)` traverse toutes les étapes écoulées. Les sons des étapes traversées en rattrapage ne sont pas rejoués.

### 3.3 Boucle d'horloge

- Un intervalle JS de 100 ms appelle `tick(Date.now())` tant que le statut est `running`.
- L'écran n'est re-rendu que si la seconde affichée, la phase ou l'étape changent.
- `AppState` qui repasse à `active` déclenche un `tick` immédiat.

## 4. Sons et haptique

### 4.1 Déclencheurs

Les sons sont calculés à partir du temps restant de l'étape en cours ; chaque déclencheur ne joue qu'une fois par étape.

| Son | Moment |
| --- | --- |
| `tick` | À 3, 2 et 1 s de la fin de toute étape suivie d'un `on` (`prep`, `off`, `rest`, `switch`, ou créneau précédent en `slots`) |
| `go` | Début d'un `on` |
| `stop` | Fin d'un `on` chronométré (pas après une étape manuelle) |
| `switch` | Début d'un `switch` |
| `rest_end_warning` | À 10 s de la fin d'un `rest`, seulement si le repos dure au moins 30 s |
| `exercise_done` | Passage à `done` |

En `slots`, la fin d'un créneau et le début du suivant coïncident : seul `go` est joué.

Haptique (si `haptics_enabled`, au premier plan seulement) : impact moyen à chaque changement de phase, notification succès à `done`.

### 4.2 Configuration `expo-audio`

| Réglage | Valeur | Raison |
| --- | --- | --- |
| Plugin `enableBackgroundPlayback` | `true` (défaut) | Ajoute le mode d'arrière-plan `audio` |
| Plugin `microphonePermission` | `false` | L'app n'enregistre rien |
| `shouldPlayInBackground` | `true` | Sons écran verrouillé |
| `playsInSilentMode` | `true` | Sons malgré le commutateur silencieux |
| `interruptionMode` | `'mixWithOthers'` | Les bips se superposent à la musique de l'athlète sans la couper |

Conséquence de `mixWithOthers` : pas de commandes audio système sur l'écran verrouillé (elles exigent `doNotMix`). Ce rôle est tenu par la Live Activity (§8), qui ne coupe pas la musique de l'athlète.

Lecture :

- Un `AudioPlayer` par son, créé avec `createAudioPlayer` à l'ouverture du timer et libéré à sa fermeture.
- Rejouer un son : `seekTo(0)` puis `play()`.
- `volume` = `timer_volume / 100`. Si `timer_sounds_enabled` est faux, aucun player n'est créé.

### 4.3 Rester actif écran verrouillé

iOS suspend l'app, et donc la boucle JS, quelques secondes après le passage en arrière-plan, sauf si elle joue de l'audio. Des bips espacés de 3 minutes ne suffisent pas à la maintenir éveillée.

**Solution retenue** : pendant qu'un timer est `running`, un player joue en boucle (`loop = true`) un fichier de silence. L'app reste active, la boucle d'horloge continue et les bips sont déclenchés normalement.

| Statut du timer | Boucle de silence |
| --- | --- |
| `running` | Joue |
| `paused` | Arrêtée : rien n'est attendu, l'app peut être suspendue |
| `done`, `stopped` | Arrêtée, players libérés |
| `running` avec sons désactivés | Joue aussi : la Live Activity (§8) n'est mise à jour que si l'app tourne |

Le player de silence est créé avec `keepAudioSessionActive` : sans ça, chaque bip qui se termine demande à iOS de libérer la session audio, et la boucle de silence peut être coupée au passage. L'app s'endort alors, et la Live Activity reste figée sur l'étape en cours.

**Risques, à lever au prototype sur appareil :**

1. La doc d'`expo-audio` ne garantit pas que ce montage tient écran verrouillé pendant une séance entière. C'est le premier test à faire.
2. Apple peut refuser une app qui joue du silence pour rester active. Le risque est modéré pour un timer d'entraînement dont les sons sont la fonction principale, mais il existe.

**Plan B** si l'un des deux échoue : programmer une notification locale avec son personnalisé pour chaque étape à venir. Limites connues : 64 notifications en attente au maximum (un Repeaters complet en demande plus, il faut donc en reprogrammer au fil de l'eau), pas de son en mode silencieux ou Concentration, et tout doit être annulé puis reprogrammé à chaque pause, `Skip` ou `+30s`.

### 4.4 Interruptions

| Situation | Comportement |
| --- | --- |
| Appel téléphonique, Siri | Le timer continue sur l'horloge ; les sons reprennent dès que la session audio est rendue. Pas de pause automatique |
| Casque Bluetooth déconnecté | `expo-audio` arrête la lecture : relancer la boucle de silence au `tick` suivant si le timer est toujours `running` |
| Changement d'heure du téléphone | Non géré en V1 |

## 5. Persistance et reprise

L'état actif est enregistré dans une table locale `active_timer`, à une seule ligne, **non synchronisée** (elle n'a de sens que sur l'appareil).

| Colonne | Type | Notes |
| --- | --- | --- |
| `exercise_log_id` | fk | Exercice chronométré |
| `state_json` | text | `TimerState` sérialisé |
| `updated_at` | timestamp | |

- Écriture à chaque transition (changement d'étape, pause, reprise, skip, `+30s`), jamais à chaque tick.
- La ligne est supprimée quand le log est enregistré ou abandonné.

| Situation au lancement de l'app | Comportement |
| --- | --- |
| Ligne présente, `running` | `tick(now)` rattrape les étapes écoulées. Si le timer est encore en cours, la barre persistante l'affiche et un tap rouvre S4. S'il est arrivé à `done`, S4 s'ouvre avec les sets remplis |
| Ligne présente, `paused` | Barre persistante avec `Paused` ; un tap rouvre S4 |
| Ligne présente, `done` ou `stopped` | Le log n'avait pas été enregistré : S4 s'ouvre avec les sets remplis |
| Rattrapage bloqué sur une étape manuelle | Le timer attend sur cette étape |

## 6. Remplissage du log en direct

Le log est affiché sous le timer (S4) et se remplit au fil des étapes : à chaque set clôturé, `results` met à jour la ligne correspondante. Les sets à venir restent pré-remplis avec les valeurs prescrites ; à `stopped`, ceux qui ne sont pas cochés sont retirés. Charge, prise et bord viennent de la prescription selon l'ordre de `specs.md` §5.

Une valeur modifiée à la main par l'athlète n'est plus écrasée par le timer. Rien n'est écrit dans `set_log` avant `Save` : jusque-là, les lignes vivent dans l'état de l'écran et dans `active_timer`.

Trois états, sans nouvelle valeur en base :

| État | Affichage | Enregistré |
| --- | --- | --- |
| Fait | Coche colorée | La ligne, `success` |
| Raté | Croix rouge | La ligne, `fail`, avec le temps ou les reps tenus |
| Passé | Case vide, ligne grisée | Rien |

Seuls les doigts (suspensions chronométrées) et les blocs peuvent être ratés (`canFail`, `src/lib/can-fail.ts`). Une série de muscu est faite, avec les reps ou le temps obtenus, ou ne l'est pas. Une case vidée à la main pendant le timer le reste ; `Back` sur une série passée la remet à faire. Rouvrir un log montre les séries prévues qui manquent, cases vides.

| Schéma | Une ligne par | Valeurs |
| --- | --- | --- |
| `reps` | Set terminé (`Set done`) | `reps_done` = reps prescrites, `success` |
| `isometric` | Set commencé, pas passé | `duration_s` = temps tenu ; `success` si complet, sinon `fail` pour les doigts |
| `intervals` | Set avec au moins un `on` complet | `reps_done` = nombre de `on` complets ; `success` si toutes les reps, sinon `fail` |
| `circuit` | Bloc de chaque tour terminé (avec `off_s` : chaque montée cochée) | `items_per_round` lignes par tour, `success`, cotation vide. Avec `off_s`, la cotation choisie sur une montée remplit les autres montées du bloc |
| `slots` | Créneau terminé | `success`, cotation vide |
| `free_duration` | (aucune) | La durée écoulée pré-remplit la durée totale ; la liste de blocs reste vide |

En `alternate`, chaque set produit deux lignes (`left`, `right`), chacune selon la règle ci-dessus.

Exemple : arrêt d'un Repeaters pendant la rep 3 du set 4 → sets 1 à 3 avec `5/5` et `success`, set 4 avec `2/5` et `fail`, sets 5 et 6 absents.

## 7. Écran et barre persistante

- La zone timer de S4 lit l'état du timer et applique `timerPhases` ; en pause, la couleur de phase est assombrie.
- La barre de progression affiche `(now - stepStartedAt) / durée` ; elle est masquée sur une étape manuelle.
- `expo-keep-awake` est actif tant que S4 est affiché.
- Commandes visibles par contexte :

| Commande | Visible |
| --- | --- |
| `Back` | Toujours |
| `Pause` / `Resume` | Étapes chronométrées |
| `Skip` | Toujours |
| `Set done` / `Round done` (coche) | Étapes manuelles, à la place de `Pause` ; `Skip` reste disponible et laisse la case du set vide |
| `+30s` | Phase `rest` |
| `Stop and save` | En pause, au-dessus des commandes ; sur une étape manuelle, sous la liste des sets |

- Fermer S4 sans arrêter laisse le timer tourner : la barre persistante affiche la phase et le décompte.

## 8. Live Activity

Tant qu'un timer est `running` ou `paused`, une Live Activity l'affiche sur l'écran verrouillé et dans la Dynamic Island. Elle est réalisée avec `expo-widgets` (layout en `@expo/ui/swift-ui`, `src/features/timer/timer-activity.tsx`), pilotée par `live-activity.ts`. Elle demande un build natif qui inclut le module (version 1.1.0 et suivantes) ; sur un build plus ancien, sur web et sur Android, les appels ne font rien.

| Zone | Contenu |
| --- | --- |
| Écran verrouillé, ligne 1 | Main et phase (`LEFT · HANG`, `REST`, `PAUSED`) à gauche, `Set 1/4 · Rep 2/6` à droite |
| Écran verrouillé, ligne 2 | Nom de l'exercice, décompte en grand |
| Progression | Barre d'avancement de l'étape |
| Bas | `Up next: …` |
| Fond | Couleur de la phase du thème courant (§2.3 de `design-system.md`), le repos entre les côtés comme un repos |
| Dynamic Island compacte | Symbole à gauche, décompte à droite. Pendant un effort, le symbole est celui de la catégorie (fingers : main, climbing : montagne, conditioning : haltère, mobility : étirement, warm-up : flamme) ; sinon celui de la phase (sablier du repos, pause...). En teinte claire (le fond de l'île est noir) |
| Dynamic Island minimale (une autre app partage l'île, par exemple la musique) | Le décompte seul |
| Dynamic Island étendue | Main et phase, contexte, décompte, barre, `Up next` |

Le décompte et la barre sont des vues natives (`Text` et `ProgressView` avec `timerInterval`) : ils avancent seuls, comme un minuteur système, à partir des instants de début et de fin de l'étape. Le libellé de la barre est masqué (`labelsHidden`), sinon iOS ajoute un petit temps écoulé dessous. En pause, le décompte est un texte fixe calculé au moment de la pause (une Live Activity ignore le `pauseTime` d'un `Text` minuté et continue de compter) et la barre affiche l'avancement à cet instant. Une étape manuelle (sans durée) n'a ni décompte ni barre, comme dans l'app : elle affiche ce qu'il faut faire (`4 reps`, `5 climbs`, `2 of 3` ; `×4` ou `2/3` dans la Dynamic Island compacte et minimale) jusqu'à la coche.

Le décompte d'une étape s'arrête à `0:00` : seule une mise à jour de l'app fait passer l'activité à l'étape suivante. Sur iPhone, écran verrouillé, iOS laisse passer les premières mises à jour envoyées en arrière-plan puis ignore la suivante sans erreur : sur un Finger lifts, préparation, main gauche, repos entre les côtés et main droite s'affichaient, puis l'activité restait sur la main droite à `0:00` pendant tout le repos (l'app tournait : le bip de fin de la main droite jouait). D'où les deux règles ci-dessous : pas de mise à jour inutile, et des renvois après chaque changement. Une `staleDate` à la fin de l'étape ne sert pas de relais : testé sur simulateur iOS 26, le système ne redessine pas l'activité quand elle passe en `stale`.

Cycle de vie (`syncTimerActivity`, appelé à chaque transition du store) :

| Moment | Appel |
| --- | --- |
| Démarrage du timer | `start(props, 'nawaru://log/<exerciseLogId>')` : un tap rouvre l'écran du log |
| Chaque transition (étape, pause, reprise, `+30s`, sets ajoutés) | `update(props)` |
| `done`, `stopped`, log enregistré ou fermé | `end('immediate')` |
| Transition qui ne change pas ce qu'affiche l'activité | Rien : chaque mise à jour envoyée en arrière-plan compte |
| App en arrière-plan, après chaque changement | La dernière mise à jour est renvoyée 4 s, 12 s, 30 s et 60 s après le changement, au cas où iOS l'aurait ignorée |
| Retour dans l'app | `update(props)` à nouveau, même sans changement |
| Mise à jour refusée (activité fermée par l'athlète ou par le système) | Une nouvelle activité démarre |
| Premier appel après un lancement de l'app | Les activités laissées par le processus précédent sont fermées, une nouvelle démarre |

Les appels à ActivityKit passent par une file : deux transitions rapprochées ne démarrent jamais deux activités. Pas de mise à jour à chaque seconde. Pas de boutons pour l'instant : les événements d'une Live Activity n'atteignent le JS que si l'app est vivante, ce qui n'est pas garanti en pause (§4.3).

## 9. Organisation du code

```
src/features/timer/
  types.ts            # Step, TimerState, StepResult, Cue
  build-steps.ts      # dosage + réglages → Step[]                  (pur)
  machine.ts          # (state, événement, now) → state             (pur)
  cues.ts             # (state avant, state après, now) → sons      (pur)
  rows.ts             # lignes du log et remplissage par le timer   (pur)
  labels.ts           # textes du timer : phase, main, Up next      (pur)
  audio.ts            # players expo-audio
  store.ts            # session en cours, boucle d'horloge, persistance
  timer-panel.tsx     # zone timer (vue partagée et mode focus)
  set-row.tsx         # ligne de set du log
  timer-activity.tsx  # layout de la Live Activity (runtime widget)
  live-activity.ts    # démarrage, mises à jour et fin de la Live Activity
tests/timer/          # tests unitaires des fichiers purs (npm test)
```

Les fichiers purs sont couverts par des tests unitaires (`npm test`, lanceur de tests de Node via `tsx`). La boucle de silence est dans `audio.ts` (`keepAwakeWithSilence`, `stopSilence`, fichier `assets/sounds/silence.wav`) : lancée quand le timer passe en `running` avec les sons activés, relancée à chaque `tick` si iOS l'a arrêtée, arrêtée en pause, à la fin et quand les sons sont coupés. La Live Activity est dans `timer-activity.tsx` (layout) et `live-activity.ts` (cycle de vie) ; les textes partagés avec l'écran (phase, main, `Up next`, contexte) sont dans `labels.ts`.

## 10. À valider au prototype

Le développement a commencé dans Expo Go, où le timer fonctionne au premier plan seulement (sons compris) et se recale au retour dans l'app. Les points ci-dessous demandent le development build (compilé localement avec Xcode et un Apple ID gratuit : `npx expo run:ios --device`, bundle `app.nawaru.ios`, à réinstaller tous les 7 jours) et sont à valider dans cet ordre, sur un iPhone réel :

1. Un Repeaters complet (environ 20 min), écran verrouillé : tous les bips jouent, à l'heure.
2. Idem avec de la musique en lecture dans une autre app : les bips se superposent, la musique ne s'arrête pas.
3. Commutateur silencieux activé : les bips jouent.
4. Appel entrant pendant un repos : les sons reprennent après l'appel.
5. App tuée pendant un repos, puis relancée : le timer est recalé.
6. Chiffres en cellules de largeur fixe à 96 et 160 pt : le décompte ne "saute" pas en largeur, et `10:00` tient sur la largeur d'un iPhone SE.
7. Live Activity : décompte qui avance seul, mise à jour à chaque changement de phase écran verrouillé, boutons `Skip rest` et `Pause`.
