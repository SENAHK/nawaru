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
| Catalogue | `muscle`, `equipment`, `exercise`, `exercise_muscle`, `exercise_equipment`, `exercise_measure`, `exercise_media` | Non. Livré dans le code (`src/db/seed/catalog.ts`), identifiants **déterministes** (`ex:max-hang`, `mu:lats`...), copié tel quel sur le serveur par script pour les clés étrangères |
| Données utilisateur | `user_profile`, `exercise_favorite`, `coach_athlete`, `program`, `program_phase`, `planned_session`, `progression_rule`, `prescription`, `enrollment`, `scheduled_session`, `workout`, `exercise_log`, `set_log`, `reference` | Oui, dans les deux sens |
| Local | `active_timer`, `sync_outbox`, `sync_state` | Non |

## 3. Appareil

- **File d'envoi** : des triggers SQLite ajoutent `(table, id)` à `sync_outbox` à chaque insertion ou modification d'une table synchronisée, sauf pendant l'application d'un tirage (`sync_state.applying = 1`). Aucune requête de l'app n'a à y penser.
- **Cycle** : envoi de la file (`sync_push`), puis tirage depuis `sync_state.pull_cursor` (`sync_pull`), appliqué dans une seule transaction (clés étrangères différées). Une ligne tirée remplace la ligne locale si son `updated_at` est plus récent ou égal.
- **Quand** : au lancement, au retour au premier plan, après l'enregistrement d'un log, et à la demande (Settings). Sans réseau : on réessaie au cycle suivant, l'app ne bloque jamais.
- **Première connexion sur un appareil** : si le serveur a déjà un profil pour ce compte, les données locales sont remplacées par celles du serveur ; sinon les données locales (onboarding déjà fait) sont toutes mises en file et envoyées.
- **Changement de compte / déconnexion** : les données utilisateur locales sont effacées après un dernier envoi.

## 4. Serveur (Supabase)

- Tables identiques à SQLite (mêmes colonnes en `snake_case`), plus `account_id uuid` et `server_xid xid8`. Booléens en `boolean` (0/1 côté SQLite).
- **RLS** : chaque table utilisateur n'est visible et modifiable que si `account_id = auth.uid()`. Catalogue lisible par tout utilisateur connecté, modifiable seulement par la clé secrète.
- **RPC** : `sync_push(changes jsonb)` (upsert par ligne, dernière écriture gagne, `account_id` forcé à `auth.uid()`), `sync_pull(since bigint)` (lignes du compte écrites depuis le curseur, et le curseur suivant). Une RPC = une transaction.
- Migrations SQL dans `supabase/migrations/`. Le schéma des tables est généré depuis `src/db/schema.ts` ; un test vérifie que les deux restent alignés.

## 5. Comptes

- Connexion par **code reçu par email** (6 à 10 chiffres selon le réglage du projet ; 8 sur NAWARU) (`signInWithOtp` puis `verifyOtp`), une seule fois par appareil ; la session est gardée dans `expo-sqlite/localStorage`. Pas de mot de passe.
- L'app utilise la clé **publishable** ; la clé **secrète** ne sert qu'aux scripts du Mac (`.env`, ignoré par git).
- Dashboard Supabase : modèle d'email « Magic Link » avec `{{ .Token }}` pour envoyer le code.

## 6. Coach (V1 de test)

Pas d'interface coach : les programmes des testeurs sont écrits dans Postgres par des scripts (`scripts/supabase/`), avec la clé secrète et l'`account_id` du testeur. Ils arrivent sur le téléphone au tirage suivant.

## 7. Projet et outils

- Projet Supabase **NAWARU** (`lysjsoloyursvfqmcqek`, eu-west-1). URL et clé publishable dans `src/sync/config.ts` (publiques par nature ; surchargeables par `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`).
- Les agents travaillent sur le projet via le **connecteur Supabase** (MCP) : `apply_migration` pour chaque fichier de `supabase/migrations/`, `execute_sql` pour les données, `get_advisors` après chaque changement de schéma. Aucune clé secrète n'est nécessaire.

| Outil | Rôle |
| --- | --- |
| `npm run supabase:schema` | Régénère `supabase/migrations/20261128120000_schema.sql` depuis `src/db/schema.ts` (schéma initial ; ensuite, une migration écrite à la main par changement, appliquée par le connecteur) |
| `npx tsx scripts/supabase/catalog-sql.ts` | SQL qui aligne le catalogue du serveur sur le code, à exécuter avec `execute_sql` après chaque modification du catalogue |
| `npm run supabase:catalog`, `npm run supabase:program` | Mêmes opérations avec la clé secrète (`.env`, modèle `.env.example`), si un agent n'a pas le connecteur |

Les tests (`tests/sync/`) font tourner les migrations Supabase sur PGlite (Postgres dans Node) avec deux « appareils » SQLite.

## 8. Réglages du tableau de bord (hors SQL)

- Authentication → Emails : les modèles « Magic Link » et « Confirm signup » doivent contenir `{{ .Token }}` (le code à 6 chiffres) ; un nouveau compte reçoit le second.
- Le service d'email intégré de Supabase est limité (peu d'envois par heure, destinataires restreints) : configurer un SMTP (ex. Resend) avant d'inviter des testeurs.
