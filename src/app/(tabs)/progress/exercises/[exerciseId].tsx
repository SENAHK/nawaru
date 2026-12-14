import { useLocalSearchParams } from 'expo-router';
import { StyleSheet } from 'react-native';

import { Screen } from '@/components/screen';
import { getExerciseName } from '@/db/queries/progress';
import { useDbQuery } from '@/db/use-db-version';
import { ExerciseHistory } from '@/features/progress/exercise-history';
import { space } from '@/theme';

// S12 Progress, history of one exercise (also opened from `See all` in S11b).
export default function ExerciseHistoryScreen() {
  const { exerciseId } = useLocalSearchParams<{ exerciseId: string }>();
  const name = useDbQuery(() => getExerciseName(exerciseId), `name:${exerciseId}`);
  return (
    <Screen scroll title={name ?? 'History'} style={styles.content}>
      <ExerciseHistory exerciseId={exerciseId} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: space[2] },
});
