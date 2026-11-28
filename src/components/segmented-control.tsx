import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { PressableScale } from '@/components/pressable-scale';
import { haptic } from '@/lib/haptics';
import { radius, space, touch, useTheme } from '@/theme';

type SegmentedControlProps<T extends string> = {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
};

export function SegmentedControl<T extends string>({ options, value, onChange }: SegmentedControlProps<T>) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="radiogroup" style={[styles.root, { backgroundColor: colors.track }]}>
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
            style={[styles.option, selected && { backgroundColor: colors.textPrimary }]}>
            <AppText variant="bodyStrong" color={selected ? 'textInverse' : 'textSecondary'} numberOfLines={1}>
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
  option: {
    flex: 1,
    minHeight: touch.min - space[1],
    paddingHorizontal: space[2],
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
  },
});
