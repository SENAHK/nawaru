import { PixelRatio, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppText, MAX_FONT_SIZE_MULTIPLIER } from '@/components/app-text';
import { digitCell, typography, useTheme, type ColorTokens, type DigitCell } from '@/theme';

type DigitsProps = {
  value: string;
  variant?: keyof typeof typography;
  color?: keyof ColorTokens;
  /** Overrides the token colour (timer phases). */
  rawColor?: string;
  /** Overrides the variant's size (timer, fitted to the screen width). */
  fontSize?: number;
  /** False where the size must not follow Dynamic Type (timer). */
  scales?: boolean;
  style?: StyleProp<ViewStyle>;
};

const isDigit = (char: string) => char >= '0' && char <= '9';

function cellEm(char: string, cell: DigitCell): number {
  if (isDigit(char)) return cell.digit;
  if (char === ' ') return cell.space;
  return cell.narrow;
}

/** Width in em of a value laid out by `Digits`, in the given cells (`useTheme().digitCell`). */
export function digitsEm(value: string, cell: DigitCell = digitCell): number {
  return [...value].reduce((sum, char) => sum + cellEm(char, cell), 0);
}

/**
 * A number that changes in place (timer, counters, loads). The font has no
 * tabular figures, so every character sits in a fixed-width cell and the
 * layout does not shift from one value to the next.
 */
export function Digits({ value, variant = 'bodyStrong', color = 'textPrimary', rawColor, fontSize, scales = true, style }: DigitsProps) {
  const { colors, digitCell: cell } = useTheme();
  const base = fontSize ?? typography[variant].fontSize;
  const scale = scales ? Math.min(PixelRatio.getFontScale(), MAX_FONT_SIZE_MULTIPLIER) : 1;
  const lineHeight = fontSize ?? typography[variant].lineHeight;
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={value} style={[styles.row, style]}>
      {[...value].map((char, index) => (
        <AppText
          key={index}
          variant={variant}
          maxFontSizeMultiplier={scales ? MAX_FONT_SIZE_MULTIPLIER : 1}
          style={{
            fontSize: base,
            lineHeight,
            // Letters and signs keep their own width; digits and separators get a cell.
            width: isDigit(char) || char === ':' || char === ' ' ? base * scale * cellEm(char, cell) : undefined,
            textAlign: 'center',
            color: rawColor ?? colors[color],
          }}>
          {char}
        </AppText>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'baseline' },
});
