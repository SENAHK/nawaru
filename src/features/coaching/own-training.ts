// The athlete's side of the program editor: what they follow and did, read
// from this phone, and writing their own program to it.

import { uuidv7 } from '@/db/ids';
import { getExerciseInfo } from '@/db/queries/coaching';
import { getOwnLogs, getOwnPrograms, saveOwnProgram } from '@/db/queries/own-programs';
import { requireAthlete } from '@/db/queries/profile';
import { addDays, today } from '@/lib/dates';

import type { CoachRow } from './api';
import { buildHistory, type ClientHistory } from './history';
import { canMoveStartDate, draftFromRows, programRows, type ProgramDraft } from './program-draft';

const YEAR_DAYS = 365;

/** Same answer as `loadTraining` for a client, without the network. */
export function readOwnTraining(): { rows: CoachRow[]; history: ClientHistory } {
  const since = addDays(today(), -YEAR_DAYS);
  const { rows } = getOwnPrograms();
  const current = new Set(rows.filter(({ t }) => t === 'enrollment').map(({ r }) => r.id));
  const history = buildHistory(getOwnLogs(since), since, today());
  return {
    rows,
    // Only the enrollment compared: a program followed twice would count its weeks twice.
    history: { ...history, sessions: history.sessions.filter(({ program, enrollmentId }) => !program || current.has(enrollmentId)) },
  };
}

/** One of the athlete's own programs, to edit. Their coach's programs are refused. */
export function readOwnProgram(programId: string): { draft: ProgramDraft; canMoveStart: boolean } {
  const { rows, loggedEnrollments } = getOwnPrograms();
  const program = rows.find(({ t, r }) => t === 'program' && r.id === programId);
  if (!program) throw new Error('This program no longer exists.');
  if (program.r.owner_id !== requireAthlete().id) throw new Error('Only your coach can change this program.');
  const draft = draftFromRows(programId, rows);
  return { draft, canMoveStart: canMoveStartDate(draft, rows, loggedEnrollments) };
}

/** Writes a program of the athlete, new or changed, with its sessions on the calendar. */
export function writeOwnProgram(draft: ProgramDraft): void {
  const { id } = requireAthlete();
  const { rows: existing, logged } = getOwnPrograms();
  const rows = programRows(draft, {
    link: { coachProfileId: id, athleteProfileId: id },
    exercises: getExerciseInfo(),
    existing,
    now: Date.now(),
    today: today(),
    newId: uuidv7,
    logged,
    followShift: true,
  });
  if (rows.length > 0) saveOwnProgram(rows);
}
