// Writes a coach program for a tester on the server and enrolls them: it
// reaches their phone at the next sync (docs/sync.md §6).
//
//   npm run supabase:program -- --email tester@example.com --program simone --start 2026-12-07
//   npm run supabase:program -- --email tester@example.com --program simone-2 --start 2026-11-30
//
// The tester must have signed in and finished onboarding once (their athlete
// profile must be on the server). --start is a Monday.

import { parseArgs } from 'node:util';

import { assertValidDosage } from '../../src/db/dosage';
import { uuidv7 } from '../../src/db/ids';
import { exercises } from '../../src/db/seed/catalog';
import { catalogId } from '../../src/db/seed/catalog-rows';
import { assertMonday, scheduledDate } from '../../src/features/schedule/schedule';
import { programColors } from '../../src/theme/tokens';
import * as simone from '../simone/program';
import * as simone2 from '../simone/program-2';
import { accountIdOf, adminClient, upsert } from './admin';

const programs = { simone, 'simone-2': simone2 } as const;

const { values: args } = parseArgs({
  options: {
    email: { type: 'string' },
    program: { type: 'string', default: 'simone' },
    start: { type: 'string' },
  },
});

async function main() {
  const { email, start } = args;
  const definition = programs[args.program as keyof typeof programs];
  if (!email || !start || !definition) {
    throw new Error(`Usage: --email <email> --program <${Object.keys(programs).join('|')}> --start <YYYY-MM-DD Monday>`);
  }
  assertMonday(start);

  const client = adminClient();
  const accountId = await accountIdOf(client, email);
  const now = Date.now();
  const stamp = { created_at: now, updated_at: now, account_id: accountId };

  const { data: athletes, error } = await client
    .from('user_profile')
    .select('id, display_name')
    .eq('account_id', accountId)
    .eq('is_coach', false)
    .is('deleted_at', null);
  if (error) throw new Error(error.message);
  const athlete = athletes?.[0];
  if (!athlete) throw new Error(`${email} has not finished onboarding yet (no athlete profile on the server).`);

  const { data: coaches } = await client
    .from('user_profile')
    .select('id')
    .eq('account_id', accountId)
    .eq('is_coach', true)
    .eq('display_name', definition.coach.displayName)
    .is('deleted_at', null);
  const coachId = coaches?.[0]?.id ?? uuidv7();
  if (!coaches?.[0]) {
    await upsert(client, 'user_profile', [{ id: coachId, display_name: definition.coach.displayName, is_coach: true, ...stamp }]);
    await upsert(client, 'coach_athlete', [{ id: uuidv7(), coach_id: coachId, athlete_id: athlete.id, ...stamp }]);
  }

  // First colour not used by another running enrollment, as in the app.
  const { data: running } = await client
    .from('enrollment')
    .select('color')
    .eq('account_id', accountId)
    .in('status', ['active', 'paused'])
    .is('deleted_at', null);
  const used = new Set((running ?? []).map((row) => row.color));
  const color = programColors.find((candidate) => !used.has(candidate)) ?? programColors[0];

  const schemes = new Map(exercises.map((seed) => [seed.slug, seed.scheme]));
  const programId = uuidv7();
  const planned: Record<string, unknown>[] = [];
  const prescriptions: Record<string, unknown>[] = [];
  const scheduled: Record<string, unknown>[] = [];
  const enrollmentId = uuidv7();

  for (let week = 1; week <= definition.program.weeks; week++) {
    for (const session of definition.sessions) {
      const plannedId = uuidv7();
      planned.push({ id: plannedId, program_id: programId, week_index: week, day_of_week: session.day, name: session.name, ...stamp });
      scheduled.push({
        id: uuidv7(),
        enrollment_id: enrollmentId,
        planned_session_id: plannedId,
        scheduled_date: scheduledDate(start, week, session.day),
        ...stamp,
      });
      session.prescriptions.forEach(({ exercise: slug, ...values }, sort) => {
        const scheme = schemes.get(slug);
        if (!scheme) throw new Error(`Unknown exercise "${slug}"`);
        assertValidDosage(scheme, values);
        prescriptions.push({
          id: uuidv7(),
          planned_session_id: plannedId,
          exercise_id: catalogId.exercise(slug),
          sort,
          effort_scale: scheme === 'circuit' || scheme === 'free_duration' ? 'feel' : 'rir',
          sets: values.sets,
          reps: values.reps,
          duration_s: values.durationS,
          on_s: values.onS,
          off_s: values.offS,
          rest_between_sets_s: values.restBetweenSetsS,
          rounds: values.rounds,
          items_per_round: values.itemsPerRound,
          slot_duration_s: values.slotDurationS,
          total_duration_s: values.totalDurationS,
          load_mode: values.loadMode ?? 'none',
          load_value: values.loadValue,
          grip_type: values.gripType,
          finger_count: values.fingerCount,
          side: values.side,
          edge_mm: values.edgeMm,
          tempo: values.tempo,
          target_effort: values.targetEffort,
          is_test: values.isTest ?? false,
          notes: values.notes ?? '',
          ...stamp,
        });
      });
    }
  }

  await upsert(client, 'program', [
    {
      id: programId,
      owner_id: coachId,
      athlete_id: athlete.id,
      name: definition.program.name,
      description: definition.program.description,
      duration_days: definition.program.weeks * 7,
      ...stamp,
    },
  ]);
  await upsert(client, 'planned_session', planned);
  await upsert(client, 'prescription', prescriptions);
  await upsert(client, 'enrollment', [
    { id: enrollmentId, athlete_id: athlete.id, program_id: programId, start_date: start, color, ...stamp },
  ]);
  await upsert(client, 'scheduled_session', scheduled);

  console.log(
    `${definition.program.name} assigned to ${athlete.display_name} (${email}) from ${start}: ` +
      `${planned.length} sessions, ${prescriptions.length} prescriptions.`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
