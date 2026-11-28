import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { radius, size, useTheme } from '@/theme';

/** The athlete's initial in a circle, at the left of a tab header. */
export function Avatar({ name }: { name: string | null | undefined }) {
  const { colors } = useTheme();
  const initial = name?.trim().charAt(0).toUpperCase() || '·';
  return (
    <View
      accessible
      accessibilityLabel={name ? `Profile of ${name}` : 'Profile'}
      style={[styles.root, { backgroundColor: colors.accentSubtle }]}>
      <AppText variant="bodyStrong" color="accentText" maxFontSizeMultiplier={1}>
        {initial}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: size.avatar,
    height: size.avatar,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
  },
});
