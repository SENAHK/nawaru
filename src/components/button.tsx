import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from '@/components/app-text';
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

type ButtonProps = {
  title: string;
  variant?: Variant;
  size?: keyof typeof heights;
  icon?: LucideIcon;
  disabled?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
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
  style,
}: ButtonProps) {
  const { colors, gradients } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.root,
        { minHeight: heights[height] },
        disabled && { opacity: opacity.disabled },
        variant === 'primary' && { backgroundImage: linearGradient(gradients.accentFill) },
        variant === 'secondary' && { backgroundColor: colors.track },
        variant === 'destructive' && { backgroundColor: colors.dangerSubtle },
        style,
      ]}>
      <View style={styles.content}>
        {Icon ? <Icon size={size.icon.md} strokeWidth={size.iconStroke} color={colors[textColors[variant]]} /> : null}
        <AppText variant="bodyStrong" color={textColors[variant]} numberOfLines={1}>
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
  content: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
});
