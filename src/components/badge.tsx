import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { radius, space, useTheme, type ColorTokens } from '@/theme';

type Look = { text: keyof ColorTokens; bg: keyof ColorTokens };

const variants = {
  neutral: { text: 'textSecondary', bg: 'track' },
  today: { text: 'textSecondary', bg: 'track' },
  in_progress: { text: 'accentText', bg: 'accentSubtle' },
  done: { text: 'success', bg: 'successSubtle' },
  // Grey, never red: a missed session is not a fault.
  missed: { text: 'textSecondary', bg: 'missedSubtle' },
  paused: { text: 'textSecondary', bg: 'missedSubtle' },
  test: { text: 'info', bg: 'infoSubtle' },
  pr: { text: 'accentText', bg: 'accentSubtle' },
} as const satisfies Record<string, Look>;

export function Badge({ variant, label }: { variant: keyof typeof variants; label: string }) {
  const { colors } = useTheme();
  const look = variants[variant];
  return (
    <View style={[styles.root, { backgroundColor: colors[look.bg] }]}>
      <AppText variant="label" color={look.text}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    alignSelf: 'flex-start',
    paddingVertical: space[1] / 2,
    paddingHorizontal: space[2] + space[1] / 2,
    borderRadius: radius.full,
  },
});
