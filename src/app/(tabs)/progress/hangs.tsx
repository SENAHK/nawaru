import { StyleSheet } from 'react-native';

import { Screen } from '@/components/screen';
import { MaxHangs } from '@/features/progress/max-hangs';
import { useToday } from '@/lib/use-today';
import { space } from '@/theme';

// S12 Progress, "Max hangs".
export default function HangsScreen() {
  const date = useToday();
  return (
    <Screen scroll title="Max hangs" style={styles.content}>
      <MaxHangs date={date} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: space[2] },
});
