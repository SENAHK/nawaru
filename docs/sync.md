# Synchronisation et comptes

> Backend : Supabase (Postgres + Auth), offre gratuite. Le téléphone garde sa base SQLite : l'app marche hors ligne, la synchro rattrape au retour du réseau. Remplace les sauvegardes JSON comme protection des données et comme moyen d'écrire des programmes depuis le Mac.

## 1. Principes

| Règle | Détail | Pourquoi |
| --- | --- | --- |
| Hors ligne d'abord | Les écrans lisent et écrivent SQLite, jamais le réseau | Séances en salle sans réseau |
| Un compte = un jeu de données | Chaque ligne synchronisée porte côté serveur un `account_id` (le compte Supabase). Un appareil ne contient que les données d'un compte | Règles d'accès simples : `account_id = auth.uid()` |
| Dernière écriture gagne | Par ligne, sur `updated_at` (ms, horloge de l'appareil qui écrit) | Un utilisateur, peu d'appareils ; le coach (scripts) écrit des tables que l'athlète ne modifie presque pas |
| Rien n'est supprimé | `deleted_at` se propage comme une modification | Une suppression physique ne pourrait pas se synchroniser |
| Curseur serveur | Chaque écriture serveur note sa transaction (`server_xid`) ; un tirage reprend au « xmin » du tirage précédent | Ne dépend pas des horloges des appareils, et une transaction validée en retard n'est jamais sautée (au pire une ligne revient deux fois) |

## 2. Tables

| Groupe | Tables | Synchro |
| --- | --- | --- |
| Catalogue | `muscle`, `equipment`, `exercise`, `exercise_muscle`, `exercise_equipment`, `exercise_measure`, `exercise_media` | **Descendant uniquement**, le même pour tous les comptes. Le serveur fait foi. Identifiants **déterministes** (`ex:max-hang`, `mu:lats`...) |
| Données utilisateur | `user_profile`, `exercise_favorite`, `coach_athlete`, `program`, `program_phase`, `planned_session`, `progression_rule`, `prescription`, `enrollment`, `scheduled_session`, `workout`, `exercise_log`, `set_log`, `reference` | Oui, dans les deux sens |
| Local | `active_timer`, `sync_outbox`, `sync_state` | Non |

### Catalogue

- **Le serveur est la référence.** Ajouter, modifier ou retirer un exercice est une écriture en base : les téléphones la reçoivent au cycle suivant, **sans mise à jour de l'app**. Un programme qui utilise un nouvel exercice peut être écrit dans la même foulée : le catalogue est tiré avant les données du compte.
- **Le code garde une copie** (`src/db/seed/catalog.ts`) pour qu'une installation neuve marche hors ligne. Au lancement, l'app l'aligne sur cette copie **tant qu'elle n'a jamais reçu le catalogue du serveur** ; ensuite, elle ne fait qu'ajouter les lignes manquantes, sans rien modifier ni retirer.
- **Rien n'est supprimé** : une ligne retirée prend un `deleted_at`, qui voyage comme une modification. Les exercices ne sont jamais retirés (des logs pointent vers eux) ; les liens (muscles, matériel, mesures) peuvent l'être, et les requêtes de l'app les ignorent.
- **Limites** : les valeurs fermées (catégories, schémas de dosage, mesures, types de prise) sont des contraintes en base et dans le code de l'app. En ajouter une demande encore une mise à jour de l'app.

## 3. Appareil

- **File d'envoi** : des triggers SQLite ajoutent `(table, id)` à `sync_outbox` à chaque insertion ou modification d'une table synchronisée, sauf pendant l'application d'un tirage (`sync_state.applying = 1`). Aucune requête de l'app n'a à y penser.
- **Cycle** : envoi de la file (`sync_push`), puis tirage du catalogue depuis `sync_state.catalog_cursor` (`catalog_pull`, la version du serveur remplace toujours la locale), puis tirage des données du compte depuis `sync_state.pull_cursor` (`sync_pull`). Chaque tirage est appliqué dans une seule transaction (clés étrangères différées). Une ligne de compte tirée remplace la ligne locale si son `updated_at` est plus récent ou égal.
- **Quand** : au lancement, au retour au premier plan, après l'enregistrement d'un log, et à la demande (Settings). Sans réseau : on réessaie au cycle suivant, l'app ne bloque jamais.
- **Première connexion sur un appareil** : le catalogue est tiré d'abord ; puis, si le serveur a déjà un profil pour ce compte, les données locales sont remplacées par celles du serveur ; sinon les données locales (onboarding déjà fait) sont toutes mises en file et envoyées.
- **Changement de compte / déconnexion** : les données utilisateur locales sont effacées après un dernier envoi.

## 4. Serveur (Supabase)

- Tables identiques à SQLite (mêmes colonnes en `snake_case`), plus `account_id uuid` et `server_xid xid8` sur les tables de compte, et `server_xid` seul sur le catalogue. Booléens en `boolean` (0/1 côté SQLite).
- **RLS** : chaque table utilisateur n'est visible et modifiable que si `account_id = auth.uid()`. Catalogue lisible par tout utilisateur connecté, modifiable seulement par la clé secrète ou le connecteur.
- **RPC** : `sync_push(changes jsonb)` (upsert par ligne, dernière écriture gagne, `account_id` forcé à `auth.uid()`, catalogue refusé), `sync_pull(since bigint)` (lignes du compte écrites depuis le curseur, et le curseur suivant), `catalog_pull(since bigint)` (lignes du catalogue écrites depuis le curseur, les mêmes pour tous). Une RPC = une transaction.
- Migrations SQL dans `supabase/migrations/`. Le schéma des tables est généré depuis `src/db/schema.ts` ; un test vérifie que les deux restent alignés.

## 5. Comptes

- Connexion par **code reçu par email** (6 à 10 chiffres selon le réglage du projet ; 8 sur NAWARU) (`signInWithOtp` puis `verifyOtp`), une seule fois par appareil ; la session est gardée dans `expo-sqlite/localStorage`. Pas de mot de passe.
- **Connexion avec Apple** (iOS, builds 1.2.0 et suivants) : `src/sync/apple-sign-in.ts` ouvre la feuille native, puis échange le jeton d'Apple contre une session (`signInWithIdToken`, avec un nonce). Apple ne donne le nom qu'à la première connexion : il est gardé dans `user_metadata.full_name` et préremplit l'onboarding. Supabase relie la connexion au compte existant si l'adresse est la même ; avec « Masquer mon adresse e-mail », c'est un nouveau compte.
  - Dashboard Supabase : Authentication → Providers → Apple activé, `app.nawaru.ios` dans « Client IDs » (pas de clé secrète pour le flux natif).
  - Apple Developer : capability « Sign in with Apple » sur l'App ID, et domaine d'envoi enregistré dans « Sign in with Apple for Email Communication » pour écrire aux adresses masquées.
- **Compte de review Apple** : `reviewAccountEmail` (`src/sync/config.ts`, `review@nawaru.app`) est la seule adresse qui se connecte par **mot de passe** (`signInWithPassword`), car le testeur d'Apple ne peut pas lire un code envoyé par email. L'écran de connexion n'envoie pas de code à cette adresse et demande le mot de passe à la place. L'utilisateur est créé dans le dashboard Supabase (Authentication → Users → Add user, mot de passe, « Auto Confirm User »).
- L'app utilise la clé **publishable** ; la clé **secrète** ne sert qu'aux scripts du Mac (`.env`, ignoré par git).
- Dashboard Supabase : modèle d'email « Magic Link » avec `{{ .Token }}` pour envoyer le code.

## 6. Coach (V1 de test)

### Coaching entre deux comptes (en cours)

Migration `supabase/migrations/20261220120000_coaching.sql`, testée dans `tests/sync/coaching.test.ts`. Écrans : `screens.md`, C0 à C3 et S16 à S19.

- **Invitation** : le coach appelle `create_coach_invite()` (code à 8 caractères, usage unique, valable 7 jours) ; l'athlète appelle `accept_coach_invite(code)`. Les deux doivent avoir fini l'onboarding.
- L'acceptation crée une ligne `coach_link` (serveur seulement, pas synchronisée) et écrit **dans le compte de l'athlète** un profil coach (`is_coach`, nom du coach) et une ligne `coach_athlete`, comme pour les coachs scriptés. Le profil athlète du coach n'est jamais passé en `is_coach` : l'app s'en sert pour trouver le profil athlète.
- **Écriture** : `coach_push(athlete, changes)` (même format que `sync_push`) écrit `program`, `program_phase`, `planned_session`, `progression_rule`, `prescription`, `enrollment`, `scheduled_session` dans le compte de l'athlète. Chaque ligne doit appartenir, avant et après l'écriture, à un programme dont le propriétaire est le profil coach du lien ; sinon tout le lot est refusé. Changer `enrollment.start_date` est aussi refusé dès qu'une séance de l'inscription est commencée ou loguée (`20261222120000_coach_start_date.sql`). Le téléphone de l'athlète reçoit ces lignes par son `sync_pull` habituel.
- **Lecture** : `coach_pull(athlete)` rend les programmes du coach pour cet athlète, tout ce qu'ils contiennent et les deux profils (sans curseur, en ligne seulement : un téléphone ne contient qu'un compte), plus `logged_enrollments` : les inscriptions dont une séance est déjà commencée ou loguée. `coach_clients()` liste les athlètes du coach.
- **Logs** : `coach_logs(athlete, since)` (`20261222180000_coach_logs.sql`) rend tout ce que l'athlète a logué depuis une date, séances libres et autres programmes compris (la charge n'a de sens que sur l'ensemble), ses séances prévues ensuite, les exercices concernés et ses tests. Lecture seule, refusé sans lien actif ou si `coach_athlete.logs_visible` est faux. Rien n'est gardé sur le téléphone du coach. `src/features/coaching/history.ts` en tire les mêmes chiffres que les stats de l'athlète.
- **Brouillons** : `coach_program_draft` (`20261231120000_coach_drafts.sql`), serveur seulement, une ligne par programme pas encore envoyé, dans le compte **du coach** et visible de lui seul (RLS). `content` est le `ProgramDraft` de l'éditeur en JSON (avec la prise, `gripType`, et pour une copie les colonnes que l'éditeur n'affiche pas, `kept`) ; `athlete_account_id` est facultatif. L'app lit et écrit la table directement, sans RPC. Dernière écriture gagne (un trigger ignore un `updated_at` plus ancien), suppression par `deleted_at`. Chaque modification est d'abord gardée sur le téléphone (`src/features/coaching/draft-box.ts`, `localStorage`) jusqu'à la réponse du serveur, et renvoyée à la modification suivante, à l'ouverture de C2 ou au lancement ; la déconnexion est refusée tant qu'il en reste. L'envoi passe par `coach_push` avec le même identifiant de programme, puis supprime le brouillon.
- **Brouillons d'un athlète pour lui-même** : même table, avec `athlete_account_id` égal à son propre compte ; l'espace Coach ne les montre pas. La dernière liste reçue reste sur le téléphone pour le hors ligne (effacée à la déconnexion). Une fois démarré, le programme est écrit dans SQLite et part par `sync_push`, avec l'athlète comme propriétaire et comme athlète.
- **Fin** : `end_coach_link(link_id)`, depuis l'un ou l'autre côté. Les programmes restent chez l'athlète, le coach n'y a plus accès. Un nouveau code réactive le lien avec le même profil coach.

### Coachs scriptés

Pas d'interface coach : les programmes des testeurs sont écrits dans Postgres par des scripts (`scripts/supabase/`), avec la clé secrète et l'`account_id` du testeur. Ils arrivent sur le téléphone au tirage suivant.

**Créer** un programme : le décrire dans `scripts/simone/` (ou un dossier par testeur), puis `npm run supabase:program` (`scripts/supabase/assign-program.ts`). Le script crée un **nouveau** programme avec de nouveaux identifiants : le relancer ferait un doublon.

**Modifier** un programme déjà assigné (ou toute autre donnée d'un compte) :

1. Sur le serveur, avec `execute_sql` : retrouver les lignes (`program` → `planned_session` → `prescription`, filtrées par `account_id`), les modifier sur place et mettre `updated_at` à l'heure courante en ms (`(extract(epoch from now()) * 1000)::bigint`). Un retrait remplit `deleted_at`, jamais de `DELETE`. Ajouter une séance demande aussi ses lignes `scheduled_session` pour chaque inscription (date : `data-model.md` §6).
2. Reporter le changement dans le fichier du programme (`scripts/simone/program*.ts`, en-tête compris), qui reste la trace lisible du programme.

Les logs déjà créés ne bougent pas : un `exercise_log` copie son dosage à la création du workout (`data-model.md` §10).

## 7. Projet et outils

- Projet Supabase **NAWARU** (`lysjsoloyursvfqmcqek`, eu-west-1). URL et clé publishable dans `src/sync/config.ts` (publiques par nature ; surchargeables par `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`).
- Les agents travaillent sur le projet via le **connecteur Supabase** (MCP) : `apply_migration` pour chaque fichier de `supabase/migrations/`, `execute_sql` pour les données, `get_advisors` après chaque changement de schéma. Aucune clé secrète n'est nécessaire.

| Outil | Rôle |
| --- | --- |
| `npm run supabase:schema` | Régénère `supabase/migrations/20261128120000_schema.sql` depuis `src/db/schema.ts` (schéma initial ; ensuite, une migration écrite à la main par changement, appliquée par le connecteur) |
| `npx tsx scripts/supabase/catalog-sql.ts` | SQL qui aligne le catalogue du serveur sur `src/db/seed/catalog.ts`, à exécuter avec `execute_sql` après chaque modification de ce fichier. N'écrit que les lignes qui changent ; un lien absent du code prend un `deleted_at`. Un exercice peut aussi être ajouté directement en SQL : il faut alors le reporter dans `catalog.ts` pour que les installations neuves hors ligne l'aient aussi |
| `npm run supabase:catalog`, `npm run supabase:program` | Mêmes opérations avec la clé secrète (`.env`, modèle `.env.example`), si un agent n'a pas le connecteur |

Les tests (`tests/sync/`) font tourner les migrations Supabase sur PGlite (Postgres dans Node) avec deux « appareils » SQLite.

## 8. Réglages du tableau de bord (hors SQL)

- Authentication → Emails : les modèles « Magic Link » et « Confirm signup » doivent contenir `{{ .Token }}` (le code à 6 chiffres) ; un nouveau compte reçoit le second.
- Le service d'email intégré de Supabase est limité (peu d'envois par heure, destinataires restreints) : configurer un SMTP (ex. Resend) avant d'inviter des testeurs.
