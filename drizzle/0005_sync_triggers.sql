-- Outbox triggers (docs/sync.md §3): every insert or update of a synced table
-- queues the row for upload, except while pulled rows are being applied.
INSERT INTO `sync_state` (`id`) VALUES (1);
--> statement-breakpoint
CREATE TRIGGER `sync_user_profile_insert` AFTER INSERT ON `user_profile`
WHEN (SELECT `applying` FROM `sync_state` WHERE `id` = 1) IS NOT 1
BEGIN
  INSERT INTO `sync_outbox` (`table_name`, `row_id`, `queued_at`)
  VALUES ('user_profile', NEW.`id`, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
  ON CONFLICT (`table_name`, `row_id`) DO UPDATE SET `queued_at` = excluded.`queued_at`;
END;
--> statement-breakpoint
CREATE TRIGGER `sync_user_profile_update` AFTER UPDATE ON `user_profile`
WHEN (SELECT `applying` FROM `sync_state` WHERE `id` = 1) IS NOT 1
BEGIN
  INSERT INTO `sync_outbox` (`table_name`, `row_id`, `queued_at`)
  VALUES ('user_profile', NEW.`id`, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
  ON CONFLICT (`table_name`, `row_id`) DO UPDATE SET `queued_at` = excluded.`queued_at`;
END;
--> statement-breakpoint
CREATE TRIGGER `sync_exercise_favorite_insert` AFTER INSERT ON `exercise_favorite`
WHEN (SELECT `applying` FROM `sync_state` WHERE `id` = 1) IS NOT 1
BEGIN
  INSERT INTO `sync_outbox` (`table_name`, `row_id`, `queued_at`)
  VALUES ('exercise_favorite', NEW.`id`, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
  ON CONFLICT (`table_name`, `row_id`) DO UPDATE SET `queued_at` = excluded.`queued_at`;
END;
--> statement-breakpoint
CREATE TRIGGER `sync_exercise_favorite_update` AFTER UPDATE ON `exercise_favorite`
WHEN (SELECT `applying` FROM `sync_state` WHERE `id` = 1) IS NOT 1
BEGIN
  INSERT INTO `sync_outbox` (`table_name`, `row_id`, `queued_at`)
  VALUES ('exercise_favorite', NEW.`id`, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
  ON CONFLICT (`table_name`, `row_id`) DO UPDATE SET `queued_at` = excluded.`queued_at`;
END;
--> statement-breakpoint
CREATE TRIGGER `sync_coach_athlete_insert` AFTER INSERT ON `coach_athlete`
WHEN (SELECT `applying` FROM `sync_state` WHERE `id` = 1) IS NOT 1
BEGIN
  INSERT INTO `sync_outbox` (`table_name`, `row_id`, `queued_at`)
  VALUES ('coach_athlete', NEW.`id`, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
  ON CONFLICT (`table_name`, `row_id`) DO UPDATE SET `queued_at` = excluded.`queued_at`;
END;
--> statement-breakpoint
CREATE TRIGGER `sync_coach_athlete_update` AFTER UPDATE ON `coach_athlete`
WHEN (SELECT `applying` FROM `sync_state` WHERE `id` = 1) IS NOT 1
BEGIN
  INSERT INTO `sync_outbox` (`table_name`, `row_id`, `queued_at`)
  VALUES ('coach_athlete', NEW.`id`, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
  ON CONFLICT (`table_name`, `row_id`) DO UPDATE SET `queued_at` = excluded.`queued_at`;
END;
--> statement-breakpoint
CREATE TRIGGER `sync_program_insert` AFTER INSERT ON `program`
WHEN (SELECT `applying` FROM `sync_state` WHERE `id` = 1) IS NOT 1
BEGIN
  INSERT INTO `sync_outbox` (`table_name`, `row_id`, `queued_at`)
  VALUES ('program', NEW.`id`, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
  ON CONFLICT (`table_name`, `row_id`) DO UPDATE SET `queued_at` = excluded.`queued_at`;
END;
--> statement-breakpoint
CREATE TRIGGER `sync_program_update` AFTER UPDATE ON `program`
WHEN (SELECT `applying` FROM `sync_state` WHERE `id` = 1) IS NOT 1
BEGIN
  INSERT INTO `sync_outbox` (`table_name`, `row_id`, `queued_at`)
  VALUES ('program', NEW.`id`, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
  ON CONFLICT (`table_name`, `row_id`) DO UPDATE SET `queued_at` = excluded.`queued_at`;
END;
--> statement-breakpoint
CREATE TRIGGER `sync_program_phase_insert` AFTER INSERT ON `program_phase`
WHEN (SELECT `applying` FROM `sync_state` WHERE `id` = 1) IS NOT 1
BEGIN
  INSERT INTO `sync_outbox` (`table_name`, `row_id`, `queued_at`)
  VALUES ('program_phase', NEW.`id`, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
  ON CONFLICT (`table_name`, `row_id`) DO UPDATE SET `queued_at` = excluded.`queued_at`;
END;
--> statement-breakpoint
CREATE TRIGGER `sync_program_phase_update` AFTER UPDATE ON `program_phase`
WHEN (SELECT `applying` FROM `sync_state` WHERE `id` = 1) IS NOT 1
BEGIN
  INSERT INTO `sync_outbox` (`table_name`, `row_id`, `queued_at`)
  VALUES ('program_phase', NEW.`id`, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
  ON CONFLICT (`table_name`, `row_id`) DO UPDATE SET `queued_at` = excluded.`queued_at`;
END;
--> statement-breakpoint
CREATE TRIGGER `sync_planned_session_insert` AFTER INSERT ON `planned_session`
WHEN (SELECT `applying` FROM `sync_state` WHERE `id` = 1) IS NOT 1
BEGIN
  INSERT INTO `sync_outbox` (`table_name`, `row_id`, `queued_at`)
  VALUES ('planned_session', NEW.`id`, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
  ON CONFLICT (`table_name`, `row_id`) DO UPDATE SET `queued_at` = excluded.`queued_at`;
END;
--> statement-breakpoint
CREATE TRIGGER `sync_planned_session_update` AFTER UPDATE ON `planned_session`
WHEN (SELECT `applying` FROM `sync_state` WHERE `id` = 1) IS NOT 1
BEGIN
  INSERT INTO `sync_outbox` (`table_name`, `row_id`, `queued_at`)
  VALUES ('planned_session', NEW.`id`, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
  ON CONFLICT (`table_name`, `row_id`) DO UPDATE SET `queued_at` = excluded.`queued_at`;
END;
--> statement-breakpoint
CREATE TRIGGER `sync_progression_rule_insert` AFTER INSERT ON `progression_rule`
WHEN (SELECT `applying` FROM `sync_state` WHERE `id` = 1) IS NOT 1
BEGIN
  INSERT INTO `sync_outbox` (`table_name`, `row_id`, `queued_at`)
  VALUES ('progression_rule', NEW.`id`, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
  ON CONFLICT (`table_name`, `row_id`) DO UPDATE SET `queued_at` = excluded.`queued_at`;
END;
--> statement-breakpoint
CREATE TRIGGER `sync_progression_rule_update` AFTER UPDATE ON `progression_rule`
WHEN (SELECT `applying` FROM `sync_state` WHERE `id` = 1) IS NOT 1
BEGIN
  INSERT INTO `sync_outbox` (`table_name`, `row_id`, `queued_at`)
  VALUES ('progression_rule', NEW.`id`, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
  ON CONFLICT (`table_name`, `row_id`) DO UPDATE SET `queued_at` = excluded.`queued_at`;
END;
--> statement-breakpoint
CREATE TRIGGER `sync_prescription_insert` AFTER INSERT ON `prescription`
WHEN (SELECT `applying` FROM `sync_state` WHERE `id` = 1) IS NOT 1
BEGIN
  INSERT INTO `sync_outbox` (`table_name`, `row_id`, `queued_at`)
  VALUES ('prescription', NEW.`id`, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
  ON CONFLICT (`table_name`, `row_id`) DO UPDATE SET `queued_at` = excluded.`queued_at`;
END;
--> statement-breakpoint
CREATE TRIGGER `sync_prescription_update` AFTER UPDATE ON `prescription`
WHEN (SELECT `applying` FROM `sync_state` WHERE `id` = 1) IS NOT 1
BEGIN
  INSERT INTO `sync_outbox` (`table_name`, `row_id`, `queued_at`)
  VALUES ('prescription', NEW.`id`, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
  ON CONFLICT (`table_name`, `row_id`) DO UPDATE SET `queued_at` = excluded.`queued_at`;
END;
--> statement-breakpoint
CREATE TRIGGER `sync_enrollment_insert` AFTER INSERT ON `enrollment`
WHEN (SELECT `applying` FROM `sync_state` WHERE `id` = 1) IS NOT 1
BEGIN
  INSERT INTO `sync_outbox` (`table_name`, `row_id`, `queued_at`)
  VALUES ('enrollment', NEW.`id`, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
  ON CONFLICT (`table_name`, `row_id`) DO UPDATE SET `queued_at` = excluded.`queued_at`;
END;
--> statement-breakpoint
CREATE TRIGGER `sync_enrollment_update` AFTER UPDATE ON `enrollment`
WHEN (SELECT `applying` FROM `sync_state` WHERE `id` = 1) IS NOT 1
BEGIN
  INSERT INTO `sync_outbox` (`table_name`, `row_id`, `queued_at`)
  VALUES ('enrollment', NEW.`id`, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
  ON CONFLICT (`table_name`, `row_id`) DO UPDATE SET `queued_at` = excluded.`queued_at`;
END;
--> statement-breakpoint
CREATE TRIGGER `sync_scheduled_session_insert` AFTER INSERT ON `scheduled_session`
WHEN (SELECT `applying` FROM `sync_state` WHERE `id` = 1) IS NOT 1
BEGIN
  INSERT INTO `sync_outbox` (`table_name`, `row_id`, `queued_at`)
  VALUES ('scheduled_session', NEW.`id`, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
  ON CONFLICT (`table_name`, `row_id`) DO UPDATE SET `queued_at` = excluded.`queued_at`;
END;
--> statement-breakpoint
CREATE TRIGGER `sync_scheduled_session_update` AFTER UPDATE ON `scheduled_session`
WHEN (SELECT `applying` FROM `sync_state` WHERE `id` = 1) IS NOT 1
BEGIN
  INSERT INTO `sync_outbox` (`table_name`, `row_id`, `queued_at`)
  VALUES ('scheduled_session', NEW.`id`, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
  ON CONFLICT (`table_name`, `row_id`) DO UPDATE SET `queued_at` = excluded.`queued_at`;
END;
--> statement-breakpoint
CREATE TRIGGER `sync_workout_insert` AFTER INSERT ON `workout`
WHEN (SELECT `applying` FROM `sync_state` WHERE `id` = 1) IS NOT 1
BEGIN
  INSERT INTO `sync_outbox` (`table_name`, `row_id`, `queued_at`)
  VALUES ('workout', NEW.`id`, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
  ON CONFLICT (`table_name`, `row_id`) DO UPDATE SET `queued_at` = excluded.`queued_at`;
END;
--> statement-breakpoint
CREATE TRIGGER `sync_workout_update` AFTER UPDATE ON `workout`
WHEN (SELECT `applying` FROM `sync_state` WHERE `id` = 1) IS NOT 1
BEGIN
  INSERT INTO `sync_outbox` (`table_name`, `row_id`, `queued_at`)
  VALUES ('workout', NEW.`id`, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
  ON CONFLICT (`table_name`, `row_id`) DO UPDATE SET `queued_at` = excluded.`queued_at`;
END;
--> statement-breakpoint
CREATE TRIGGER `sync_exercise_log_insert` AFTER INSERT ON `exercise_log`
WHEN (SELECT `applying` FROM `sync_state` WHERE `id` = 1) IS NOT 1
BEGIN
  INSERT INTO `sync_outbox` (`table_name`, `row_id`, `queued_at`)
  VALUES ('exercise_log', NEW.`id`, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
  ON CONFLICT (`table_name`, `row_id`) DO UPDATE SET `queued_at` = excluded.`queued_at`;
END;
--> statement-breakpoint
CREATE TRIGGER `sync_exercise_log_update` AFTER UPDATE ON `exercise_log`
WHEN (SELECT `applying` FROM `sync_state` WHERE `id` = 1) IS NOT 1
BEGIN
  INSERT INTO `sync_outbox` (`table_name`, `row_id`, `queued_at`)
  VALUES ('exercise_log', NEW.`id`, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
  ON CONFLICT (`table_name`, `row_id`) DO UPDATE SET `queued_at` = excluded.`queued_at`;
END;
--> statement-breakpoint
CREATE TRIGGER `sync_set_log_insert` AFTER INSERT ON `set_log`
WHEN (SELECT `applying` FROM `sync_state` WHERE `id` = 1) IS NOT 1
BEGIN
  INSERT INTO `sync_outbox` (`table_name`, `row_id`, `queued_at`)
  VALUES ('set_log', NEW.`id`, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
  ON CONFLICT (`table_name`, `row_id`) DO UPDATE SET `queued_at` = excluded.`queued_at`;
END;
--> statement-breakpoint
CREATE TRIGGER `sync_set_log_update` AFTER UPDATE ON `set_log`
WHEN (SELECT `applying` FROM `sync_state` WHERE `id` = 1) IS NOT 1
BEGIN
  INSERT INTO `sync_outbox` (`table_name`, `row_id`, `queued_at`)
  VALUES ('set_log', NEW.`id`, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
  ON CONFLICT (`table_name`, `row_id`) DO UPDATE SET `queued_at` = excluded.`queued_at`;
END;
--> statement-breakpoint
CREATE TRIGGER `sync_reference_insert` AFTER INSERT ON `reference`
WHEN (SELECT `applying` FROM `sync_state` WHERE `id` = 1) IS NOT 1
BEGIN
  INSERT INTO `sync_outbox` (`table_name`, `row_id`, `queued_at`)
  VALUES ('reference', NEW.`id`, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
  ON CONFLICT (`table_name`, `row_id`) DO UPDATE SET `queued_at` = excluded.`queued_at`;
END;
--> statement-breakpoint
CREATE TRIGGER `sync_reference_update` AFTER UPDATE ON `reference`
WHEN (SELECT `applying` FROM `sync_state` WHERE `id` = 1) IS NOT 1
BEGIN
  INSERT INTO `sync_outbox` (`table_name`, `row_id`, `queued_at`)
  VALUES ('reference', NEW.`id`, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
  ON CONFLICT (`table_name`, `row_id`) DO UPDATE SET `queued_at` = excluded.`queued_at`;
END;
