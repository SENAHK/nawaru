-- Colour theme of the app (sage or lavender), next to the light / dark mode.
-- Nullable on purpose: an app older than this column pushes profiles without
-- it, and null reads as the default theme on the device.
alter table "user_profile" add column "palette" text default 'sage'
  constraint "user_profile_palette_check" check ("palette" in ('sage', 'lavender'));
