import { ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from '@/components/app-text';
import { Card } from '@/components/card';
import { size, space, useTheme } from '@/theme';

type SummaryCardProps = {
  title: string;
  /** The key figure; null shows `empty` instead, greyed. */
  value: ReactNode | null;
  /** Long text values (a muscle name) read smaller than a number. */
  textValue?: boolean;
  detail?: string | null;
  /** Shown when there is no value yet. */
  empty: string;
  /** A small visual under the figure: a sparkline. */
  visual?: ReactNode;
  glow?: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
};

/** A topic of the Progress dashboard: its key figure, and a tap to its detail. */
export function SummaryCard({ title, value, textValue, detail, empty, visual, glow, onPress, style }: SummaryCardProps) {
  const { colors } = useTheme();
  const label = [title, typeof value === 'string' ? value : null, value == null ? empty : detail]
    .filter(Boolean)
    .join('. ');
  return (
    <Card glow={glow} onPress={onPress} accessibilityLabel={label} style={[styles.root, style]}>
      <View style={styles.header}>
        <AppText variant="label" color="textSecondary" style={styles.flex} numberOfLines={1}>
          {title}
        </AppText>
        <ChevronRight size={size.icon.sm} strokeWidth={size.iconStroke} color={colors.textTertiary} />
      </View>
      {value == null ? (
        <AppText color="textTertiary">{empty}</AppText>
      ) : (
        <>
          {typeof value === 'string' ? (
            <AppText variant={textValue ? 'title3' : 'metric'} numberOfLines={1} adjustsFontSizeToFit>
              {value}
            </AppText>
          ) : (
            value
          )}
          {detail ? (
            <AppText variant="bodySm" color="textSecondary" numberOfLines={2}>
              {detail}
            </AppText>
          ) : null}
          {visual}
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  root: { gap: space[1] },
  header: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  flex: { flex: 1 },
});
