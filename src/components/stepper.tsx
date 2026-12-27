import { Minus, Plus } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { haptic } from '@/lib/haptics';
import { opacity, radius, size, touch, useTheme } from '@/theme';

type StepperProps = {
  label: string;
  value: number | null;
  onChange: (value: number) => void;
  step?: number;
  min?: number;
  max?: number;
  /** Value used for the first press when the field is empty. */
  initial?: number;
  format?: (value: number) => string;
  /** Pre-filled values read as secondary until the athlete changes them. */
  muted?: boolean;
  /** Unit typed in the keyboard entry, e.g. "kg", "seconds or m:ss". */
  inputHint?: string;
  /** Narrower − and + buttons (full height kept), for steppers side by side in a set row. */
  compact?: boolean;
};

const REPEAT_DELAY_MS = 350;
const REPEAT_EVERY_MS = 80;
// Narrow buttons keep the full 48 pt height.
const COMPACT_WIDTH = 36;
// The small round buttons of the Film theme are pressed on 48 pt too.
const ROUND_SLOP = { top: 7, bottom: 7, left: 4, right: 4 };

/** "2:30" → 150, "12.5" → 12.5, "−5" → -5. */
function parseInput(text: string): number | null {
  const clean = text.trim().replace(',', '.').replace('−', '-');
  if (clean.includes(':')) {
    const [minutes, seconds] = clean.split(':').map(Number);
    return Number.isFinite(minutes) && Number.isFinite(seconds) ? minutes * 60 + seconds : null;
  }
  const value = Number(clean);
  return clean !== '' && Number.isFinite(value) ? value : null;
}

// Tap the value to type it; hold − or + to repeat.
export function Stepper({
  label,
  value,
  onChange,
  step = 1,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
  initial = 0,
  format = String,
  muted,
  inputHint,
  compact,
}: StepperProps) {
  const { colors, film } = useTheme();
  // Film: two round buttons and no block around them.
  const round = film ? [styles.round, { backgroundColor: colors.track }] : null;
  const clamp = (next: number) => Math.min(max, Math.max(min, next));
  // Holding a button keeps changing from the latest value, not the rendered one.
  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  }, [value]);
  const repeat = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopRepeat = () => {
    if (repeat.current) clearInterval(repeat.current);
    repeat.current = null;
  };
  useEffect(() => stopRepeat, []);

  const change = (direction: 1 | -1) => {
    const current = latest.current;
    const next = clamp(current == null ? initial : current + direction * step);
    latest.current = next;
    haptic.light();
    onChange(next);
  };

  const startRepeat = (direction: 1 | -1) => {
    stopRepeat();
    change(direction);
    repeat.current = setInterval(() => change(direction), REPEAT_EVERY_MS);
  };

  const type = () =>
    Alert.prompt(
      label.charAt(0).toUpperCase() + label.slice(1),
      inputHint,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'OK',
          onPress: (text?: string) => {
            const parsed = parseInput(text ?? '');
            if (parsed != null) onChange(clamp(parsed));
          },
        },
      ],
      'plain-text',
      value == null ? '' : String(value),
      'numbers-and-punctuation',
    );

  return (
    // One quiet block: the − and + have no background of their own.
    <View style={[styles.root, film ? null : { backgroundColor: colors.track }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Decrease ${label}`}
        onPress={() => change(-1)}
        onLongPress={() => startRepeat(-1)}
        delayLongPress={REPEAT_DELAY_MS}
        hitSlop={film && compact ? ROUND_SLOP : undefined}
        onPressOut={stopRepeat}
        style={({ pressed }) => [
          styles.button,
          compact && styles.compact,
          round,
          film && compact && styles.roundCompact,
          pressed && styles.pressed,
        ]}>
        <Minus size={size.icon.md} strokeWidth={size.iconStroke} color={colors.textSecondary} />
      </Pressable>
      <Pressable
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: value == null ? 'empty' : format(value) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(event) => change(event.nativeEvent.actionName === 'increment' ? 1 : -1)}
        onPress={type}
        style={styles.valueBox}>
        <AppText
          variant="bodyStrong"
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          color={value == null ? 'textTertiary' : muted ? 'textSecondary' : 'textPrimary'}
          style={styles.value}>
          {value == null ? '–' : format(value)}
        </AppText>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Increase ${label}`}
        onPress={() => change(1)}
        onLongPress={() => startRepeat(1)}
        delayLongPress={REPEAT_DELAY_MS}
        hitSlop={film && compact ? ROUND_SLOP : undefined}
        onPressOut={stopRepeat}
        style={({ pressed }) => [
          styles.button,
          compact && styles.compact,
          round,
          film && compact && styles.roundCompact,
          pressed && styles.pressed,
        ]}>
        <Plus size={size.icon.md} strokeWidth={size.iconStroke} color={colors.textSecondary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    borderCurve: 'continuous',
  },
  button: { width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center' },
  compact: { width: COMPACT_WIDTH },
  round: { width: 44, height: 44, borderRadius: 22 },
  roundCompact: { width: 34, height: 34 },
  pressed: { opacity: opacity.pressed },
  valueBox: { flex: 1, alignSelf: 'stretch', justifyContent: 'center' },
  // No fixed line height: when iOS shrinks the text to fit, a fixed one pushes
  // it below the centre of the box.
  value: { textAlign: 'center', fontVariant: ['tabular-nums'], lineHeight: undefined },
});
