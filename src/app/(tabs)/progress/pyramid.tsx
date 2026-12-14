import { StyleSheet } from 'react-native';

import { Screen } from '@/components/screen';
import { BoulderPyramid } from '@/features/progress/boulder-pyramid';
import { useToday } from '@/lib/use-today';
import { space } from '@/theme';

// S12 Progress, "Pyramid".
export default function PyramidScreen() {
  const date = useToday();
  return (
    <Screen scroll title="Pyramid" style={styles.content}>
      <BoulderPyramid date={date} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: space[2] },
});
