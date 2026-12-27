import { StyleSheet } from 'react-native';

import { AppText } from '@/components/app-text';
import { space, useTheme } from '@/theme';

/** Centred section heading. */
export function SectionTitle({ children }: { children: string }) {
  const { film } = useTheme();
  return (
    <AppText variant="title2" accessibilityRole="header" style={[styles.root, film && styles.film]}>
      {children}
    </AppText>
  );
}

const styles = StyleSheet.create({
  root: { textAlign: 'center', marginTop: space[4], marginBottom: space[1] },
  film: { textAlign: 'left', marginLeft: space[1] },
});
