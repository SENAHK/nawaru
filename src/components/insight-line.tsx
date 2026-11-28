import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { size, space } from '@/theme';

/** A short coloured sentence with a small icon, under a highlighted element. */
export function InsightLine({ icon: Icon, text, color }: { icon: LucideIcon; text: string; color: string }) {
  return (
    <View style={styles.root}>
      <Icon size={size.icon.md} strokeWidth={size.iconStroke} color={color} />
      <AppText variant="bodyStrong" style={[styles.text, { color }]}>
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[2] },
  text: { flexShrink: 1, textAlign: 'center' },
});
