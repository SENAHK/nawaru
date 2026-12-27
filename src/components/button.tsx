import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from '@/components/app-text';
import { GlassFill, useGlass } from '@/components/glass-fill';
import { PressableScale } from '@/components/pressable-scale';
import { linearGradient, opacity, radius, size, space, touch, useTheme, type ColorTokens } from '@/theme';

type Variant = 'primary' | 'secondary' | 'ghost' | 'destructive';

const textColors: Record<Variant, keyof ColorTokens> = {
  primary: 'onAccent',
  secondary: 'textPrimary',
  ghost: 'accentText',
  destructive: 'danger',
};

const heights = { md: touch.min, lg: touch.workout } as const;

type ButtonProps = Pick<PressableProps, 'accessibilityActions' | 'onAccessibilityAction'> & {
  title: string;
  variant?: Variant;
  size?: keyof typeof heights;
  icon?: LucideIcon;
  disabled?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  /** False in repeated elements (a card per session): no glass there. */
  glass?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({
  title,
  variant = 'primary',
  size: height = 'md',
  icon: Icon,
  disabled,
  onPress,
  accessibilityLabel,
  glass: glassWanted = true,
  style,
  ...accessibility
}: ButtonProps) {
  const { colors, gradients, film } = useTheme();
  // Ghost buttons stay plain text; the others sit on glass in glass themes.
  const glass = useGlass(glassWanted && variant !== 'ghost');
  const glassTint: Record<Variant, string | undefined> = {
    primary: colors.accent,
    secondary: colors.track,
    ghost: undefined,
    destructive: colors.dangerSubtle,
  };
  return (
    <PressableScale
      {...accessibility}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.root,
        { minHeight: heights[height] },
        disabled && { opacity: opacity.disabled },
        glass && styles.glass,
        film && styles.film,
        !glass && variant === 'primary' && { backgroundImage: linearGradient(gradients.accentFill) },
        !glass && variant === 'secondary' && { backgroundColor: colors.track },
        !glass && variant === 'destructive' && { backgroundColor: colors.dangerSubtle },
        style,
      ]}>
      {glass ? <GlassFill tint={glassTint[variant]} /> : null}
      <View style={styles.content}>
        {Icon ? <Icon size={size.icon.md} strokeWidth={size.iconStroke} color={colors[textColors[variant]]} /> : null}
        <AppText variant={film && height === 'lg' ? 'title3' : 'bodyStrong'} color={textColors[variant]} numberOfLines={1}>
          {title}
        </AppText>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  root: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space[5],
    borderRadius: radius.full,
  },
  glass: { overflow: 'hidden' },
  film: { borderRadius: 18, borderCurve: 'continuous' },
  content: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
});
