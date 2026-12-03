import { View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

// Dot-matrix figures drawn as squares, read from the Doto font (`pixelFont`)
// so they match the key figures set in it. Doto's own colon is a pair of
// crosses; here it is two dots, like the dots of the digits.
// Rows top to bottom, 5 columns.
const GLYPHS: Record<string, readonly string[]> = {
  '0': ['..#..', '.#.#.', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  '1': ['..#..', '.##..', '#.#..', '..#..', '..#..', '..#..', '#####'],
  '2': ['.###.', '#...#', '....#', '..##.', '.#...', '#....', '#####'],
  '3': ['#####', '....#', '...#.', '..##.', '....#', '#...#', '.###.'],
  '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  '5': ['#####', '#....', '#.##.', '##..#', '....#', '#...#', '.###.'],
  '6': ['..##.', '.#...', '#....', '#.##.', '##..#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '...#.', '..#..', '.#...', '.#...'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#..##', '.##.#', '....#', '...#.', '.##..'],
  ':': ['.', '.', '#', '.', '#', '.', '.'],
};

/** Grid units per em, as in the font (100 font units per dot). */
const UNITS_PER_EM = 10;
const ROWS = 7;
/** Dot size within its cell, as in the font. */
const DOT = 0.82;
/**
 * Advance of a character, in dots: a digit then a one-dot gap; a colon gets
 * two dots of air on each side (with the gap of the digit before it).
 */
const ADVANCE = { digit: 6, colon: 4 } as const;
const COLON_OFFSET = 1;

/** Whether `PixelDigits` can draw every character of the value. */
export function canDrawPixels(value: string): boolean {
  return [...value].every((char) => char in GLYPHS);
}

/** Width in em of a value drawn by `PixelDigits`. */
export function pixelDigitsEm(value: string): number {
  return [...value].reduce((sum, char) => sum + (char === ':' ? ADVANCE.colon : ADVANCE.digit), 0) / UNITS_PER_EM;
}

type PixelDigitsProps = {
  value: string;
  /** Size of the em; the figures are 0.7 em tall, like the font's. */
  fontSize: number;
  color: string;
};

/** Digits and colons in square dots, laid out in a line box of `fontSize`. */
export function PixelDigits({ value, fontSize, color }: PixelDigitsProps) {
  const unit = fontSize / UNITS_PER_EM;
  const dots: { x: number; y: number }[] = [];
  let left = 0;
  for (const char of value) {
    GLYPHS[char]?.forEach((row, y) =>
      [...row].forEach((cell, x) => {
        if (cell === '#') dots.push({ x: left + (char === ':' ? COLON_OFFSET : 0) + x, y });
      }),
    );
    left += char === ':' ? ADVANCE.colon : ADVANCE.digit;
  }
  // The trailing gap is not drawn: the row stays centred.
  const width = Math.max(0, left - 1) * unit;
  const height = ROWS * unit;
  const inset = ((1 - DOT) / 2) * unit;
  return (
    <View style={{ height: fontSize, justifyContent: 'center' }}>
      <Svg width={width} height={height}>
        {dots.map(({ x, y }) => (
          <Rect
            key={`${x}-${y}`}
            x={x * unit + inset}
            y={y * unit + inset}
            width={DOT * unit}
            height={DOT * unit}
            fill={color}
          />
        ))}
      </Svg>
    </View>
  );
}
