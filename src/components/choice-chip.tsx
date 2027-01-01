import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { PressableScale } from '@/components/pressable-scale';
import { haptic } from '@/lib/haptics';
import { border, radius, space, touch, useTheme } from '@/theme';

type ChoiceChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** Program colour, shown as a dot before the label (calendar filter). */
  dotColor?: string | null;
  /** On a card, where the card colour would not show. */
  onCard?: boolean;
};

/** Selectable pill used by filters and pickers (grip, grade, effort). */
export function ChoiceChip({ label, selected, onPress, dotColor, onCard }: ChoiceChipProps) {
  const { colors, film } = useTheme();
  return (
    <PressableScale
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={() => {
        haptic.selection();
        onPress();
      }}
      style={[styles.root, { backgroundColor: selected ? colors.textPrimary : onCard ? (film?.step ?? colors.track) : colors.card }]}>
      {dotColor ? (
        <View
          style={[styles.dot, { backgroundColor: dotColor, borderColor: selected ? colors.textInverse : dotColor }]}
        />
      ) : null}
      <AppText variant="bodyStrong" color={selected ? 'textInverse' : 'textPrimary'}>
        {label}
      </AppText>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  root: {
    minWidth: touch.min,
    minHeight: touch.min,
    paddingHorizontal: space[4],
    flexDirection: 'row',
    gap: space[2],
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
  },
  dot: { width: space[3], height: space[3], borderRadius: radius.full, borderWidth: border.hairline },
});
