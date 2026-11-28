import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from '@/components/app-text';
import { IconCircle } from '@/components/icon-circle';
import { PressableScale } from '@/components/pressable-scale';
import { border, radius, size, space, touch, useTheme, type Tone } from '@/theme';

type ListItemProps = {
  title: string;
  subtitle?: string;
  /** Round pastel icon on the left. */
  icon?: LucideIcon;
  /** Colour family of the icon, or of the dot when there is no icon. */
  tone?: Tone;
  /** Secondary info at the top right: a time, a period. */
  meta?: string;
  /** Shown under the meta, e.g. a sparkline; or alone on the right. */
  right?: ReactNode;
  /** `card` stands alone; `row` sits inside a card with other rows. */
  variant?: 'card' | 'row';
  /** Highlighted card: background tinted with the tone. */
  highlighted?: boolean;
  accessibilityLabel?: string;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
};

export function ListItem({
  title,
  subtitle,
  icon,
  tone,
  meta,
  right,
  variant = 'card',
  highlighted,
  accessibilityLabel,
  onPress,
  style,
}: ListItemProps) {
  const { colors } = useTheme();
  const look = [
    styles.root,
    variant === 'card' && [
      styles.card,
      {
        backgroundColor: highlighted && tone ? tone.soft : colors.card,
        borderColor: highlighted && tone ? tone.soft : colors.border,
      },
    ],
    style,
  ];
  const body = (
    <>
      {icon ? (
        <IconCircle icon={icon} tone={tone} />
      ) : tone ? (
        <View style={[styles.dot, { backgroundColor: tone.main }]} />
      ) : null}
      <View style={styles.text}>
        <AppText variant="bodyStrong" numberOfLines={2}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="bodySm" color="textSecondary" numberOfLines={2}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {meta || right || onPress ? (
        <View style={styles.side}>
          {meta || onPress ? (
            <View style={styles.meta}>
              {meta ? (
                <AppText variant="label" color="textSecondary">
                  {meta}
                </AppText>
              ) : null}
              {onPress ? (
                <ChevronRight size={size.icon.sm} strokeWidth={size.iconStroke} color={colors.textTertiary} />
              ) : null}
            </View>
          ) : null}
          {right}
        </View>
      ) : null}
    </>
  );
  if (!onPress) return <View style={look}>{body}</View>;
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={look}>
      {body}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    minHeight: touch.workout,
    paddingVertical: space[2],
  },
  card: {
    padding: space[4],
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    borderWidth: border.hairline,
  },
  dot: { width: size.dot, height: size.dot, borderRadius: radius.full },
  text: { flex: 1, gap: space[1] / 2 },
  side: { alignItems: 'flex-end', gap: space[2] },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
});
