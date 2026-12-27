-- Written by hand: the generated version rebuilt user_profile, which drops
-- its sync triggers (0005). SQLite cannot change a column CHECK in place, so
-- the column is swapped for one with the new constraint; the table, its rows
-- and its triggers stay.
ALTER TABLE `user_profile` ADD `palette_next` text DEFAULT 'sage' CONSTRAINT "user_profile_palette_check" CHECK("palette_next" in ('sage', 'lavender', 'midnight', 'film'));--> statement-breakpoint
UPDATE `user_profile` SET `palette_next` = `palette`;--> statement-breakpoint
ALTER TABLE `user_profile` DROP COLUMN `palette`;--> statement-breakpoint
ALTER TABLE `user_profile` RENAME COLUMN `palette_next` TO `palette`;
