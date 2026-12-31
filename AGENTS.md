This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Data lives in Supabase, not in the code

The app has authenticated users and syncs with a Supabase backend (project NAWARU, `lysjsoloyursvfqmcqek`). The phone's SQLite database is an offline cache: the server is the source of truth. Read `docs/sync.md` before touching data.

When the user asks to change **data** (a program, a session, a prescription, an exercise, a log, a profile), the change is made **in the database**, not only in a `.ts` file:

1. **Write it on the server** with the Supabase connector (`execute_sql`). Inspect the rows first (`list_tables`, `SELECT`), change the existing rows instead of creating new ones, and set `updated_at` to the current time in ms (`(extract(epoch from now()) * 1000)::bigint`) on every row you touch: a phone keeps its own copy of a row whose pulled `updated_at` is older than its own. Never hard delete: set `deleted_at`. The phones get the change at their next sync.
2. **Report it in the matching `.ts` file**, so the code keeps a readable record:
   - Coach program of a tester: `scripts/simone/program.ts`, `scripts/simone/program-2.ts` (update the header comment too). These files only describe a program; `scripts/supabase/assign-program.ts` creates a **new** program from them, so never rerun it to apply a change.
   - Exercise library (catalog): `src/db/seed/catalog.ts` (copy used by fresh offline installs). `npx tsx scripts/supabase/catalog-sql.ts` prints the SQL that aligns the server with this file.
3. Say in the reply which rows were changed on the server.

Editing only a `.ts` file changes nothing for the users. Schema changes go through a migration in `supabase/migrations/` (applied with `apply_migration`, then `get_advisors`) and a Drizzle migration for SQLite (`npm run db:generate`).

## Design: the Film theme only

Film is the only theme of the app. Sage, Lavender and Midnight are deprecated and will be removed. For any prototype, mockup or new feature:

- Design and build for Film only, in both modes (light, the default, and dark). Do not propose, mock up or check variants for the other themes.
- Read the Film entry in `docs/design-system.md` §2.0 first, and reuse the existing Film parts: `src/features/film/`, `filmTypography`, `CutText`, `KeyFigure`. Colors come from `useTheme()`, never hardcoded.
- Do not add a classic version of a new screen, nor a new `film ? … : …` branch for the sake of the other themes. When a screen has both versions, change the Film one only.
- Until the old themes are removed, their code only has to compile and pass the tests: if a shared type requires a new token, give them the simplest valid value.
- Do not remove the old themes as a side effect of another task: the removal is its own task (profiles store the theme in `user_profile.palette`).

## Climbing hold images

The holds of the Film theme (`assets/images/film/holds/`) are drawn by code, in `scripts/holds/`. To make, change or add one, read `docs/holds.md` first: it holds the visual rules and the steps. Never use an image generator or another style.

The boulders of the Film theme (`assets/images/film/boulders/`) work the same way: `scripts/boulders/`, `docs/boulders.md`.

## Git

The default branch is `master`; there is no `main`. Use `master` as the base of branches, diffs and pull requests (`origin/master`).

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
