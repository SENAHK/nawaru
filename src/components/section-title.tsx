import { StyleSheet } from 'react-native';

import { AppText } from '@/components/app-text';
import { space } from '@/theme';

/** Centred section heading. */
export function SectionTitle({ children }: { children: string }) {
  return (
    <AppText variant="title2" accessibilityRole="header" style={styles.root}>
      {children}
    </AppText>
  );
}

const styles = StyleSheet.create({
  root: { textAlign: 'center', marginTop: space[4], marginBottom: space[1] },
});
