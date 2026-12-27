import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { GlassFill, useGlass } from '@/components/glass-fill';
import { PressableScale } from '@/components/pressable-scale';
import { haptic } from '@/lib/haptics';
import { radius, space, touch, useTheme } from '@/theme';

type SegmentedControlProps<T extends string> = {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** Smaller text, for four options or more. */
  dense?: boolean;
};

export function SegmentedControl<T extends string>({ options, value, onChange, dense }: SegmentedControlProps<T>) {
  const { colors } = useTheme();
  // In glass themes the track is glass; the selected segment stays solid.
  const glass = useGlass();
  return (
    <View
      accessibilityRole="radiogroup"
      style={[styles.root, glass ? styles.glass : { backgroundColor: colors.track }]}>
      {glass ? <GlassFill tint={colors.track} /> : null}
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <PressableScale
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => {
              if (!selected) haptic.selection();
              onChange(option.value);
            }}
            style={[styles.option, dense && styles.dense, selected && { backgroundColor: colors.textPrimary }]}>
            <AppText
              variant="bodyStrong"
              color={selected ? 'textInverse' : 'textSecondary'}
              numberOfLines={1}
              style={dense && styles.denseText}>
              {option.label}
            </AppText>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', padding: space[1], borderRadius: radius.full },
  glass: { overflow: 'hidden' },
  option: {
    flex: 1,
    minHeight: touch.min - space[1],
    paddingHorizontal: space[2],
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
  },
  dense: { paddingHorizontal: space[1] },
  denseText: { fontSize: 14 },
});
