import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Badge } from '@/components/badge';
import { ChoiceChip } from '@/components/choice-chip';
import { Enter } from '@/components/enter';
import { ListItem } from '@/components/list-item';
import { Sparkline } from '@/components/sparkline';
import { getExerciseHistory } from '@/db/queries/progress';
import { useDbQuery } from '@/db/use-db-version';
import { formatLoad, formatShortDate } from '@/lib/format';
import { space, useTheme } from '@/theme';

const TREND_WIDTH = 240;
const TREND_HEIGHT = 44;
// Entries beyond this one appear together.
const MAX_STAGGER = 6;

/**
 * Every log of one exercise on one grip, newest first, with its trend and its
 * record (docs/screens.md S12). Loads on different grips or edges are never mixed.
 */
export function ExerciseHistory({ exerciseId }: { exerciseId: string }) {
  const { colors, categories } = useTheme();
  const all = useDbQuery(() => getExerciseHistory(exerciseId), `history:${exerciseId}`);
  // Grips by last use, newest first.
  const grips = [...new Map(all.map((entry) => [entry.gripKey, entry.gripLabel ?? 'No grip'])).entries()];
  const [pickedGrip, setPickedGrip] = useState<string | null>(null);
  // Default: the grip of the last log.
  const grip = grips.find(([key]) => key === pickedGrip)?.[0] ?? grips[0]?.[0];
  const entries = all.filter((entry) => entry.gripKey === grip);
  // Oldest first, for the trend line.
  const trend = [...entries].reverse().map((entry) => entry.bestKg);

  if (entries.length === 0) {
    return (
      <AppText color="textSecondary" style={styles.centered}>
        Not logged yet.
      </AppText>
    );
  }

  return (
    <View style={styles.root}>
      {grips.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {grips.map(([key, label]) => (
            <ChoiceChip key={key} label={label} selected={key === grip} onPress={() => setPickedGrip(key)} />
          ))}
        </ScrollView>
      ) : entries[0].gripLabel ? (
        <AppText color="textSecondary" style={styles.centered}>
          {entries[0].gripLabel}
        </AppText>
      ) : null}
      {trend.filter((kg) => kg != null).length > 1 ? (
        <View style={styles.trend}>
          <Sparkline values={trend} color={colors.accent} width={TREND_WIDTH} height={TREND_HEIGHT} />
        </View>
      ) : null}
      {entries.map((entry, index) => (
        <Enter key={entry.id} index={Math.min(index, MAX_STAGGER)}>
          <ListItem
            title={formatShortDate(entry.date)}
            subtitle={[
              entry.summary,
              `${entry.sets} ${entry.sets === 1 ? 'set' : 'sets'}${entry.fails > 0 ? ` · ${entry.fails} failed` : ''}`,
            ].join(' · ')}
            right={
              <View style={styles.entryRight}>
                {entry.pr ? <Badge variant="pr" label="PR" /> : null}
                {entry.bestKg != null ? (
                  <AppText variant="bodyStrong">{formatLoad(entry.bestKg, entry.loadOnBodyweight)}</AppText>
                ) : null}
              </View>
            }
            highlighted={entry.pr}
            tone={entry.pr ? categories.fingers : undefined}
            onPress={() => router.push({ pathname: '/log/[exerciseLogId]', params: { exerciseLogId: entry.id } })}
          />
        </Enter>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space[3] },
  centered: { textAlign: 'center' },
  chips: { gap: space[2] },
  trend: { alignItems: 'center' },
  entryRight: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
});
