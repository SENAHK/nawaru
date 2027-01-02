// Texts of the timer, shared by the timer panel and the Live Activity.

import { formatDuration, formatLoad } from '@/lib/format';

import { climbRestS, setCount } from './build-steps';
import { currentStep, nextStep } from './machine';
import type { Step, TimerDosage, TimerState } from './types';

export function phaseLabel(step: Step | null, usesHangboard: boolean): string {
  switch (step?.phase) {
    case 'prep':
      return 'GET READY';
    case 'on':
      return usesHangboard ? 'HANG' : 'GO';
    case 'off':
      return 'OFF';
    case 'rest':
      return 'REST';
    case 'switch':
      // A short rest before the other side: shown as a rest, not as a change.
      return 'REST';
    default:
      return 'DONE';
  }
}

export const sideName = (side: Step['side']) => (side === 'left' ? 'LEFT' : 'RIGHT');

/** What a set is called: a boulder repeated, a circuit round, or a set. */
export function setUnit(dosage: TimerDosage): 'Boulder' | 'Round' | 'Set' {
  if (climbRestS(dosage) != null) return 'Boulder';
  return dosage.scheme === 'circuit' ? 'Round' : 'Set';
}

/** "4 sets", or "3 of 4 sets" when some were not done. */
export function setsDoneLabel(done: number, dosage: TimerDosage): string {
  const unit = setUnit(dosage).toLowerCase();
  const planned = setCount(dosage);
  if (dosage.scheme !== 'free_duration' && done < planned) return `${done} of ${planned} ${unit}s`;
  return `${done} ${unit}${done === 1 ? '' : 's'}`;
}

export type ManualTarget = { count: number; unit: string };

/**
 * What to do on a manual step, which has no clock: "4 reps", "5 climbs". A
 * boulder climbed several times is checked climb by climb: "2 of 3". Null on a
 * timed step.
 */
export function manualTarget(step: Step | null, dosage: TimerDosage): ManualTarget | null {
  if (!step || step.durationS != null) return null;
  if (climbRestS(dosage) != null && step.repIndex != null) {
    return { count: step.repIndex, unit: `of ${dosage.itemsPerRound ?? 0}` };
  }
  return dosage.scheme === 'circuit'
    ? { count: dosage.itemsPerRound ?? 0, unit: 'climbs' }
    : { count: dosage.reps ?? 0, unit: 'reps' };
}

export function upNext(timer: TimerState, usesHangboard: boolean, dosage: TimerDosage): string {
  const step = currentStep(timer);
  const next = nextStep(timer);
  if (!step) return '';
  if (!next) return 'Up next: Done';
  const duration = next.durationS == null ? '' : ` ${formatDuration(next.durationS)}`;
  switch (next.phase) {
    case 'on': {
      const climbs = climbRestS(dosage) != null;
      const set =
        next.setIndex !== step.setIndex
          ? `${setUnit(dosage)} ${next.setIndex} · `
          : climbs && next.repIndex != null
            ? `Climb ${next.repIndex} · `
            : '';
      // Say which hand goes next when it changes, or after the rest between sides.
      const changes = step.phase === 'switch' || next.side !== step.side;
      const side = changes && next.side ? `${sideName(next.side)} · ` : '';
      return `Up next: ${set}${side}${phaseLabel(next, usesHangboard)}${duration}`;
    }
    case 'switch':
      return `Up next: Rest${duration}, then ${sideName(next.side)}`;
    case 'rest':
      return `Up next: Rest${duration}`;
    default:
      return `Up next: ${phaseLabel(next, usesHangboard)}${duration}`;
  }
}

/** "Set 2/4 · Rep 3/6 · +10 kg", "Boulder 2/4 · Climb 1/3": where the athlete is in the exercise. */
export function timerContext(
  session: { dosage: TimerDosage; targetLoadKg: number | null; loadOnBodyweight: boolean },
  step: Step | null,
): string {
  const total = setCount(session.dosage);
  return [
    step && step.setIndex > 0 ? `${setUnit(session.dosage)} ${step.setIndex}/${total}` : null,
    step?.repIndex != null && session.dosage.reps ? `Rep ${step.repIndex}/${session.dosage.reps}` : null,
    step?.repIndex != null && climbRestS(session.dosage) != null
      ? `Climb ${step.repIndex}/${session.dosage.itemsPerRound}`
      : null,
    session.targetLoadKg != null ? formatLoad(session.targetLoadKg, session.loadOnBodyweight) : null,
  ]
    .filter(Boolean)
    .join(' · ');
}
