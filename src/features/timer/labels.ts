// Texts of the timer, shared by the timer panel and the Live Activity.

import { formatDuration, formatLoad } from '@/lib/format';

import { setCount } from './build-steps';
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

export function upNext(timer: TimerState, usesHangboard: boolean): string {
  const step = currentStep(timer);
  const next = nextStep(timer);
  if (!step) return '';
  if (!next) return 'Up next: Done';
  const duration = next.durationS == null ? '' : ` ${formatDuration(next.durationS)}`;
  switch (next.phase) {
    case 'on': {
      const set = next.setIndex !== step.setIndex ? `Set ${next.setIndex} · ` : '';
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

/** "Set 2/4 · Rep 3/6 · +10 kg": where the athlete is in the exercise. */
export function timerContext(
  session: { dosage: TimerDosage; targetLoadKg: number | null; loadOnBodyweight: boolean },
  step: Step | null,
): string {
  const total = setCount(session.dosage);
  return [
    step && step.setIndex > 0 ? `Set ${step.setIndex}/${total}` : null,
    step?.repIndex != null && session.dosage.reps ? `Rep ${step.repIndex}/${session.dosage.reps}` : null,
    session.targetLoadKg != null ? formatLoad(session.targetLoadKg, session.loadOnBodyweight) : null,
  ]
    .filter(Boolean)
    .join(' · ');
}
