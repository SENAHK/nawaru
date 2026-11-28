import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Illustration, type IllustrationName } from '@/components/illustrations';
import { PressableScale } from '@/components/pressable-scale';
import { linearGradient, radius, space, useTheme } from '@/theme';

type BannerProps = {
  title: string;
  subtitle?: string;
  illustration?: IllustrationName;
  /** Extra content under the text: a progress bar, a button. */
  children?: ReactNode;
  accessibilityLabel?: string;
  onPress?: () => void;
};

const ILLUSTRATION_SIZE = 96;

/** Glowing card, lavender to powder rose, with a line drawing on the right. */
export function Banner({ title, subtitle, illustration, children, accessibilityLabel, onPress }: BannerProps) {
  const { gradients } = useTheme();
  const text = { color: gradients.glowText };
  const body = (
    <>
      <View style={styles.row}>
        <View style={styles.text}>
          <AppText variant="title2" style={text} numberOfLines={2}>
            {title}
          </AppText>
          {subtitle ? (
            <AppText variant="bodySm" style={text} numberOfLines={2}>
              {subtitle}
            </AppText>
          ) : null}
        </View>
        {illustration ? (
          <Illustration name={illustration} size={ILLUSTRATION_SIZE} color={gradients.glowText} />
        ) : null}
      </View>
      {children}
    </>
  );
  const look = [styles.root, { backgroundImage: linearGradient(gradients.glow, 100) }];
  if (!onPress) return <View style={look}>{body}</View>;
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={look}>
      {body}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  root: { padding: space[5], gap: space[4], borderRadius: radius.lg, borderCurve: 'continuous', overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  text: { flex: 1, gap: space[1] },
});
