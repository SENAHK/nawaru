import type { EffortScale } from '@/db/enums';

const feelLabels = ['Easy', 'Moderate', 'Hard', 'Very hard', 'Max'];

/** Values offered for an effort scale (docs/design-system.md, EffortPicker). */
export function effortValues(scale: EffortScale): number[] {
  switch (scale) {
    case 'rpe':
      return Array.from({ length: 19 }, (_, index) => 1 + index / 2);
    case 'rir':
      return [0, 1, 2, 3, 4, 5];
    case 'feel':
      return [1, 2, 3, 4, 5];
  }
}

const targetNames: Record<EffortScale, string> = { rpe: 'target RPE', rir: 'target RIR', feel: 'target feel' };

/** Stepper props for a target effort, starting from a common training target. */
export function effortStepper(scale: EffortScale) {
  const values = effortValues(scale);
  return {
    label: targetNames[scale],
    min: values[0],
    max: values[values.length - 1],
    step: values[1] - values[0],
    initial: { rpe: 8, rir: 2, feel: 3 }[scale],
    format: (value: number) => formatEffort(scale, value),
  };
}

/** The closest value the scale offers: a typed "2.4" RIR is 2. */
export function snapEffort(scale: EffortScale, value: number): number {
  return effortValues(scale).reduce((best, option) => (Math.abs(option - value) < Math.abs(best - value) ? option : best));
}

/** "RPE 8.5", "2 RIR", "Hard". Feel is stored as 1 (Easy) to 5 (Max). */
export function formatEffort(scale: EffortScale, value: number): string {
  switch (scale) {
    case 'rpe':
      return String(value);
    case 'rir':
      return String(value);
    case 'feel':
      return feelLabels[value - 1] ?? String(value);
  }
}

export const effortTitles: Record<EffortScale, string> = {
  rpe: 'Effort (RPE)',
  rir: 'Reps in reserve',
  feel: 'Feel',
};
