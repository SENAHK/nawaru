import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { IconButton } from '@/components/icon-button';
import { touch } from '@/theme';

/** `‹ This week ›`: steps through the weeks of a period, the last one being the current week. */
export function WeekPicker({
  label,
  index,
  count,
  onChange,
}: {
  label: string;
  index: number;
  count: number;
  onChange: (index: number) => void;
}) {
  return (
    <View style={styles.root}>
      {index > 0 ? (
        <IconButton icon={ChevronLeft} label="Previous week" variant="plain" onPress={() => onChange(index - 1)} />
      ) : (
        <View style={styles.placeholder} />
      )}
      <AppText variant="bodyStrong" accessibilityLiveRegion="polite" style={styles.label}>
        {label}
      </AppText>
      {index < count - 1 ? (
        <IconButton icon={ChevronRight} label="Next week" variant="plain" onPress={() => onChange(index + 1)} />
      ) : (
        <View style={styles.placeholder} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', alignItems: 'center' },
  label: { flex: 1, textAlign: 'center' },
  placeholder: { width: touch.min, height: touch.min },
});
