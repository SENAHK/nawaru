import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { PressableScale } from '@/components/pressable-scale';
import { border, linearGradient, radius, space, useTheme } from '@/theme';

type CardProps = {
  children: ReactNode;
  selected?: boolean;
  /** Background of a highlighted card: the soft colour of its category or program. */
  tint?: string;
  /** Lavender to rose glow, for the one card to notice on a screen. */
  glow?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

export function Card({ children, selected, tint, glow, onPress, accessibilityLabel, style }: CardProps) {
  const { colors, gradients, film } = useTheme();
  const look = [
    styles.root,
    {
      backgroundColor: tint ?? colors.card,
      borderColor: selected ? colors.accent : (tint ?? (film ? colors.card : colors.border)),
      borderWidth: selected ? border.selected : glow ? 0 : border.hairline,
    },
    glow && { backgroundImage: linearGradient(gradients.glow, 100) },
    style,
  ];
  if (!onPress) return <View style={look}>{children}</View>;
  return (
    // No button role without a label: a card often wraps its own button.
    <PressableScale
      accessibilityRole={accessibilityLabel ? 'button' : undefined}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={look}>
      {children}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  root: { padding: space[4], gap: space[3], borderRadius: radius.lg, borderCurve: 'continuous' },
});
