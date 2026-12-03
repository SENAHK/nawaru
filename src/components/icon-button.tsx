import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet } from 'react-native';

import { GlassFill, useGlass } from '@/components/glass-fill';
import { PressableScale } from '@/components/pressable-scale';
import { radius, size, touch, useTheme } from '@/theme';

type IconButtonProps = {
  icon: LucideIcon;
  label: string;
  size?: 'md' | 'timer';
  /** `plain` has no background (inside a card or a row). */
  variant?: 'round' | 'plain';
  /** Overrides the icon colour (timer phases). */
  color?: string;
  /** False in repeated elements (a button per list row): no glass there. */
  glass?: boolean;
  onPress?: () => void;
};

const sizes = { md: touch.min, timer: touch.timer } as const;

export function IconButton({ icon: Icon, label, size: dimensionKey = 'md', variant = 'round', color, glass: glassWanted = true, onPress }: IconButtonProps) {
  const { colors } = useTheme();
  const glass = useGlass(glassWanted && variant === 'round');
  const dimension = sizes[dimensionKey];
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[
        styles.root,
        { width: dimension, height: dimension },
        variant === 'round' && (glass ? styles.glass : { backgroundColor: colors.cardTranslucent }),
      ]}>
      {glass ? <GlassFill /> : null}
      <Icon size={size.icon.lg} strokeWidth={size.iconStroke} color={color ?? colors.textPrimary} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.full },
  glass: { overflow: 'hidden' },
});
