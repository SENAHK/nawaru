// Bars cut out of paper by hand, in the manner of the Film lettering. Pure
// (tests/film/strips.test.ts).

import { randomSource } from './glyphs';

export type Strip = { amount: number };

/** Outline of each piece of a bar: slanted cuts, uneven edges, always the same for a `seed`. */
export function cutStrips(strips: readonly Strip[], width: number, height: number, seed: string): string[] {
  if (strips.length === 0) return [];
  const shake = randomSource(seed);
  const count = strips.length;
  // Room for the outline, which must not be clipped.
  const pad = 1;
  const gap = count > 1 ? Math.min(height > 14 ? 5 : 3, (width * 0.3) / (count - 1)) : 0;
  const room = width - gap * (count - 1);
  const total = strips.reduce((sum, { amount }) => sum + amount, 0);
  // A short piece stays wide enough to be seen.
  const least = Math.min(height * 0.75, (room / count) * 0.6);
  const widths = strips.map(({ amount }) => least + ((room - least * count) * amount) / total);
  const lean = Math.min(height * 0.3, 5, Math.min(...widths) * 0.4);
  // One slant per cut, shared by the two pieces it parts, and never upright.
  const cuts = Array.from({ length: count + 1 }, (_, index) => {
    const slant = shake(lean);
    const size = lean * 0.45 + Math.abs(slant) * 0.55;
    if (index === 0) return size * 0.6;
    if (index === count) return -size * 0.6;
    return slant < 0 ? -size : size;
  });
  const clamp = (value: number, max: number) => Math.min(max - pad, Math.max(pad, value));

  let left = 0;
  return widths.map((own, index) => {
    const right = left + own;
    const [start, end] = [cuts[index] / 2, cuts[index + 1] / 2];
    const lift = shake(height * 0.07);
    const steps = Math.max(1, Math.round(own / (height * 2.7)));
    const edge = (from: number, to: number, y: number) =>
      Array.from({ length: steps + 1 }, (_, step) => {
        const inside = step > 0 && step < steps;
        return [from + ((to - from) * step) / steps + (inside ? shake(height * 0.4) : 0), y + lift + shake(height * 0.14)];
      });
    const points = [
      ...edge(left + start, right + end, height * 0.15),
      ...edge(right - end, left - start, height * 0.85),
    ];
    left = right + gap;
    return `M${points.map(([x, y]) => `${clamp(x, width).toFixed(1)} ${clamp(y, height).toFixed(1)}`).join('L')}Z`;
  });
}
