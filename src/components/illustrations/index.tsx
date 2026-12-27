import Svg, { Circle, G, Path } from 'react-native-svg';

import type { Category } from '@/db/enums';
import { CategoryPhoto } from '@/features/film/parts';
import { useTheme } from '@/theme';

// Original line drawings with a stippled grain (engraving / risograph feel),
// on a 120 × 120 canvas. Strokes take the text colour of the theme, sparks
// the accent, so they follow light and dark.

export type IllustrationName = 'hold' | 'chalk' | 'mountain' | 'spark';

const STROKE = 2.2;
const GRAIN = 1.25;

/** Deterministic pseudo-random numbers: the grain is the same on every render. */
function randomSource(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

type Region = { cx: number; cy: number; rx: number; ry: number; count: number };

/**
 * Dots scattered in an ellipse, denser towards its lower right edge so the
 * grain reads as a shadow. Returned as one path of zero-length round strokes.
 */
function stipple(seed: number, regions: Region[]): string {
  const random = randomSource(seed);
  let path = '';
  for (const { cx, cy, rx, ry, count } of regions) {
    let placed = 0;
    for (let tries = 0; placed < count && tries < count * 30; tries++) {
      const x = random() * 2 - 1;
      const y = random() * 2 - 1;
      if (x * x + y * y > 1) continue;
      // Keep more dots where x + y is large.
      if (random() > 0.15 + 0.85 * ((x + y + 1.42) / 2.84) ** 2) continue;
      path += `M${(cx + x * rx).toFixed(1)} ${(cy + y * ry).toFixed(1)}h0`;
      placed++;
    }
  }
  return path;
}

/** Four-point star centred on (x, y). */
const star = (x: number, y: number, r: number) => {
  const k = r * 0.22;
  return `M${x} ${y - r}Q${x + k} ${y - k} ${x + r} ${y}Q${x + k} ${y + k} ${x} ${y + r}Q${x - k} ${y + k} ${x - r} ${y}Q${x - k} ${y - k} ${x} ${y - r}Z`;
};

/** Six-branch asterisk centred on (x, y). */
const asterisk = (x: number, y: number, r: number) =>
  [0, 60, 120]
    .map((angle) => {
      const dx = Math.cos((angle * Math.PI) / 180) * r;
      const dy = Math.sin((angle * Math.PI) / 180) * r;
      return `M${(x - dx).toFixed(1)} ${(y - dy).toFixed(1)}L${(x + dx).toFixed(1)} ${(y + dy).toFixed(1)}`;
    })
    .join('');

const drawings: Record<IllustrationName, { lines: string; grain: string; sparks: string; sparkLines: string; bolts?: [number, number][] }> = {
  // A jug hold bolted to the wall.
  hold: {
    lines:
      'M30 66C24 46 36 28 58 26C80 24 98 36 98 56C98 70 90 78 80 84C68 91 52 96 40 90C34 87 32 76 30 66Z' +
      'M44 58C48 46 60 40 72 42C80 43 86 50 85 58',
    grain: stipple(11, [
      { cx: 68, cy: 64, rx: 28, ry: 24, count: 150 },
      { cx: 60, cy: 104, rx: 30, ry: 4, count: 46 },
    ]),
    bolts: [[62, 62]],
    sparks: star(100, 22, 9),
    sparkLines: asterisk(20, 30, 6),
  },
  // A chalk bag with a cloud of chalk.
  chalk: {
    lines:
      'M38 52C36 72 38 92 46 100C54 106 70 106 78 100C86 92 88 72 86 52Z' +
      'M34 52C34 46 90 46 90 52C90 58 34 58 34 52Z' +
      'M50 46C48 36 54 30 62 30C70 30 76 36 74 46' +
      'M86 62C96 62 100 70 96 78',
    grain: stipple(23, [
      { cx: 64, cy: 80, rx: 22, ry: 22, count: 130 },
      { cx: 60, cy: 18, rx: 26, ry: 12, count: 60 },
    ]),
    sparks: star(22, 34, 8),
    sparkLines: asterisk(100, 28, 6),
  },
  // Two summits, snow on the higher one.
  mountain: {
    lines:
      'M10 98L46 34L62 60L74 44L110 98Z' +
      'M36 52L42 58L48 50L54 58L57 52' +
      'M67 54L72 60L78 53L83 58',
    grain: stipple(37, [
      { cx: 62, cy: 82, rx: 20, ry: 16, count: 90 },
      { cx: 92, cy: 86, rx: 14, ry: 12, count: 60 },
      { cx: 60, cy: 106, rx: 46, ry: 4, count: 50 },
    ]),
    sparks: star(92, 24, 9),
    sparkLines: asterisk(22, 26, 6),
  },
  // A burst of sparks around a carabiner.
  spark: {
    lines:
      'M48 40C48 30 58 26 66 30L80 38C88 43 90 52 86 62L76 86C72 96 60 98 54 90C50 84 48 76 48 66Z' +
      'M58 44L58 72',
    grain: stipple(53, [
      { cx: 70, cy: 66, rx: 18, ry: 26, count: 110 },
      { cx: 62, cy: 106, rx: 26, ry: 4, count: 40 },
    ]),
    sparks: star(98, 30, 10) + star(26, 78, 6),
    sparkLines: asterisk(24, 30, 7) + asterisk(100, 84, 5),
  },
};

type IllustrationProps = {
  name: IllustrationName;
  size?: number;
  /** Line colour; the primary text colour by default. */
  color?: string;
};

/** The Film theme shows its photos instead of the drawings. */
const photos: Record<IllustrationName, Category> = {
  hold: 'fingers',
  chalk: 'strength',
  mountain: 'climbing',
  spark: 'warmup',
};

const DEFAULT_SIZE = 120;

export function Illustration({ name, size = DEFAULT_SIZE, color }: IllustrationProps) {
  const { colors, film } = useTheme();
  if (film) return <CategoryPhoto category={photos[name]} width={size} height={size} />;
  const drawing = drawings[name];
  const line = color ?? colors.textPrimary;
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120" aria-hidden>
      <G fill="none" strokeLinecap="round" strokeLinejoin="round">
        <Path d={drawing.grain} stroke={line} strokeWidth={GRAIN} opacity={0.75} />
        <Path d={drawing.lines} stroke={line} strokeWidth={STROKE} />
        {drawing.bolts?.map(([x, y]) => (
          <G key={`${x}-${y}`}>
            <Circle cx={x} cy={y} r={7} stroke={line} strokeWidth={STROKE} />
            <Circle cx={x} cy={y} r={2} fill={line} />
          </G>
        ))}
        <Path d={drawing.sparkLines} stroke={line} strokeWidth={STROKE} />
        <Path d={drawing.sparks} fill={color ?? colors.accent} />
      </G>
    </Svg>
  );
}
