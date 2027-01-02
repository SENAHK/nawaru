ALTER TABLE `program_phase` ADD `is_deload` integer DEFAULT false;--> statement-breakpoint
-- A version older than the column may have pulled flagged phases without the
-- flag, and will not pull them again: their name tells.
UPDATE `program_phase` SET `is_deload` = true WHERE `name` = 'Deload';
