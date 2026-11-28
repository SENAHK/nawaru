import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { radius, space, useTheme } from '@/theme';

/** Read-only info chip. */
export function Chip({ label, emphasis = false }: { label: string; emphasis?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.root, { backgroundColor: emphasis ? colors.accentSubtle : colors.card }]}>
      <AppText variant="bodySm" color={emphasis ? 'accentText' : 'textSecondary'}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { paddingVertical: space[1], paddingHorizontal: space[3], borderRadius: radius.full },
});
