-- Written by hand: the generated version rebuilt user_profile, which drops
-- its sync triggers (0005) and copied a column the old table does not have.
-- Adding the column keeps the table, its rows and its triggers.
ALTER TABLE `user_profile` ADD `palette` text DEFAULT 'sage' CONSTRAINT "user_profile_palette_check" CHECK("palette" in ('sage', 'lavender'));
