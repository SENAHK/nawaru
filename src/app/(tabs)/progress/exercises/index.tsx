import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Card } from '@/components/card';
import { categoryIcons } from '@/components/category-icon';
import { EmptyState } from '@/components/empty-state';
import { Enter } from '@/components/enter';
import { ListItem } from '@/components/list-item';
import { Screen } from '@/components/screen';
import { Sparkline } from '@/components/sparkline';
import { getLoggedExercises } from '@/db/queries/progress';
import { useDbQuery } from '@/db/use-db-version';
import { formatLoad, formatShortDate } from '@/lib/format';
import { space, useTheme } from '@/theme';

// Rows beyond this one appear together.
const MAX_STAGGER = 6;

// S12 Progress, "Exercises": every exercise with a history, most recent first.
export default function ExercisesScreen() {
  const { categories } = useTheme();
  const exercises = useDbQuery(getLoggedExercises, 'logged-exercises');

  return (
    <Screen scroll title="Exercises" style={styles.content}>
      {exercises.length === 0 ? (
        <Card>
          <EmptyState illustration="hold" title="Nothing logged yet" text="Your exercises appear here once logged." />
        </Card>
      ) : (
        exercises.map((item, index) => {
          const tone = categories[item.category];
          return (
            <Enter key={item.id} index={Math.min(index, MAX_STAGGER)}>
              <ListItem
                title={item.name}
                subtitle={[
                  item.gripLabel,
                  item.grips > 1 ? `+${item.grips - 1} ${item.grips === 2 ? 'grip' : 'grips'}` : null,
                  `${item.logs} ${item.logs === 1 ? 'log' : 'logs'}`,
                  `last ${formatShortDate(item.lastDate)}`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                icon={categoryIcons[item.category]}
                tone={tone}
                right={
                  item.bestKg != null ? (
                    <View style={styles.right}>
                      {item.trend.filter((kg) => kg != null).length > 1 ? (
                        <Sparkline values={item.trend} color={tone.main} />
                      ) : null}
                      <AppText variant="bodyStrong">{formatLoad(item.bestKg, item.loadOnBodyweight)}</AppText>
                    </View>
                  ) : null
                }
                onPress={() =>
                  router.push({ pathname: '/progress/exercises/[exerciseId]', params: { exerciseId: item.id } })
                }
              />
            </Enter>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space[3], paddingTop: space[2] },
  right: { alignItems: 'flex-end', gap: space[1] },
});
