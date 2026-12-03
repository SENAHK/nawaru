-- Midnight colour theme: deep black, periwinkle blue, glass actions.
alter table "user_profile" drop constraint "user_profile_palette_check";
alter table "user_profile" add constraint "user_profile_palette_check"
  check ("palette" in ('sage', 'lavender', 'midnight'));
