// This file is required for Expo/React Native SQLite migrations - https://orm.drizzle.team/quick-sqlite/expo

import journal from './meta/_journal.json';
import m0000 from './0000_init.sql';
import m0001 from './0001_exercise_log_dosage.sql';
import m0002 from './0002_reset_pre_onboarding_data.sql';
import m0003 from './0003_exercise_load_on_bodyweight.sql';
import m0004 from './0004_sync_tables.sql';
import m0005 from './0005_sync_triggers.sql';
import m0006 from './0006_catalog_cursor.sql';
import m0007 from './0007_theme_palette.sql';
import m0008 from './0008_theme_midnight.sql';
import m0009 from './0009_theme_film.sql';
import m0010 from './0010_exercise_skipped.sql';

  export default {
    journal,
    migrations: {
      m0000,
m0001,
m0002,
m0003,
m0004,
m0005,
m0006,
m0007,
m0008,
m0009,
m0010
    }
  }
  