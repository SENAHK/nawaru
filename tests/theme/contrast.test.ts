// WCAG contrast of the colour tokens (docs/design-system.md §11).

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  categoryKeys,
  darkCategories,
  darkColors,
  darkGradients,
  lightCategories,
  lightColors,
  lightGradients,
  timerPhases,
} from '../../src/theme/tokens';

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
    .map((value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const TEXT = 4.5;
const GRAPHIC = 3;

function atLeast(fg: string, bg: string, min: number, what: string) {
  const ratio = contrast(fg, bg);
  assert.ok(ratio >= min, `${what}: ${fg} on ${bg} is ${ratio.toFixed(2)}, needs ${min}`);
}

const themes = {
  light: { colors: lightColors, gradients: lightGradients, categories: lightCategories },
  dark: { colors: darkColors, gradients: darkGradients, categories: darkCategories },
};

for (const [name, theme] of Object.entries(themes)) {
  const { colors, gradients, categories } = theme;
  const backgrounds = [colors.bg, colors.surface, colors.card];

  describe(`${name} theme contrast`, () => {
    it('reads text on every surface', () => {
      for (const bg of backgrounds) {
        atLeast(colors.textPrimary, bg, TEXT, 'textPrimary');
        atLeast(colors.textSecondary, bg, TEXT, 'textSecondary');
        atLeast(colors.accentText, bg, TEXT, 'accentText');
        atLeast(colors.success, bg, TEXT, 'success');
        atLeast(colors.danger, bg, TEXT, 'danger');
        atLeast(colors.info, bg, TEXT, 'info');
        // Placeholders, chevrons, missed marks: graphic level.
        atLeast(colors.textTertiary, bg, GRAPHIC, 'textTertiary');
        atLeast(colors.missed, bg, GRAPHIC, 'missed');
      }
    });

    it('reads text on the accent and on an active chip', () => {
      for (const stop of gradients.accentFill) atLeast(colors.onAccent, stop, TEXT, 'onAccent on accentFill');
      for (const stop of gradients.glow) {
        atLeast(gradients.glowText, stop, TEXT, 'glowText');
        atLeast(colors.textSecondary, stop, TEXT, 'textSecondary on glow');
        atLeast(colors.accentText, stop, TEXT, 'accentText on glow');
      }
      atLeast(colors.textInverse, colors.textPrimary, TEXT, 'active chip');
    });

    it('reads primary text at the brightest point of the halo', () => {
      const mix = (index: number) => {
        const over = parseInt(gradients.haloViolet.slice(index, index + 2), 16);
        const under = parseInt(colors.bg.slice(index, index + 2), 16);
        return Math.round(over * gradients.haloOpacity + under * (1 - gradients.haloOpacity))
          .toString(16)
          .padStart(2, '0');
      };
      const peak = `#${mix(1)}${mix(3)}${mix(5)}`;
      atLeast(colors.textPrimary, peak, TEXT, 'textPrimary on halo');
      atLeast(colors.accentText, peak, TEXT, 'accentText on halo');
    });

    it('keeps category tones visible', () => {
      for (const key of categoryKeys) {
        const tone = categories[key];
        for (const bg of backgrounds) {
          atLeast(tone.main, bg, GRAPHIC, `${key}.main`);
          atLeast(tone.text, bg, TEXT, `${key}.text`);
        }
        atLeast(tone.main, tone.soft, GRAPHIC, `${key}.main on soft`);
        for (const stop of tone.fill) atLeast(tone.onFill, stop, GRAPHIC, `${key}.onFill`);
      }
    });
  });
}

describe('timer contrast', () => {
  it('reads the countdown on every phase', () => {
    for (const [phase, colors] of Object.entries(timerPhases)) {
      atLeast(colors.fg, colors.bg, TEXT, phase);
      for (const stop of colors.gradient) atLeast(colors.fg, stop, TEXT, `${phase} gradient`);
    }
  });
});
