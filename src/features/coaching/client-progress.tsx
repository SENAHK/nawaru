import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Card } from '@/components/card';
import { categoryIcons } from '@/components/category-icon';
import { EmptyState } from '@/components/empty-state';
import { ListItem } from '@/components/list-item';
import { Sparkline } from '@/components/sparkline';
import { HangChart } from '@/features/progress/max-hangs';
import type { LoggedExercise } from '@/features/progress/stats';
import { PyramidBars, pyramidProfiles } from '@/features/stats/pyramid-view';
import { StatSection } from '@/features/stats/stat-blocks';
import { formatLoad, formatShortDate } from '@/lib/format';
import { useToday } from '@/lib/use-today';
import { size, space, useTheme } from '@/theme';

import type { ClientDetail } from './client-data';
import { plural } from './client-parts';
import { clientExercises, clientHangs, clientHangSeries, clientPyramid } from './history';

/** Max hangs, boulders sent and exercises over the last 12 months. */
export function ClientProgress({ client }: { client: ClientDetail }) {
  const { colors } = useTheme();
  const now = useToday();
  const [comboKey, setComboKey] = useState<string | null>(null);
  const { history } = client;
  if (!history) {
    return (
      <Card>
        <AppText color="textSecondary">{client.error}</AppText>
      </Card>
    );
  }

  const exercises = clientExercises(history);
  if (exercises.length === 0) {
    return (
      <Card>
        <EmptyState illustration="spark" title="Nothing to compare yet" text="Progress shows up after the first logged sessions." />
      </Card>
    );
  }
  const hangs = clientHangs(history);
  const combo = hangs.combos.find((item) => item.key === comboKey) ?? hangs.combos[0] ?? null;
  const pyramid = clientPyramid(history);
  const profile = pyramid ? pyramidProfiles[pyramid.profile] : null;

  return (
    <View style={styles.root}>
      {combo ? (
        <StatSection title="Max hangs">
          <HangChart
            date={now}
            overview={hangs}
            combo={combo}
            series={clientHangSeries(history, combo)}
            onSelect={setComboKey}
          />
        </StatSection>
      ) : null}

      {pyramid && profile ? (
        <StatSection title="Boulders sent">
          <Card style={styles.card}>
            <PyramidBars tiers={pyramid.tiers} />
            <View style={styles.profile}>
              <profile.icon size={size.icon.md} strokeWidth={size.iconStroke} color={colors.textSecondary} />
              <AppText variant="bodyStrong">{profile.label}</AppText>
              <AppText color="textSecondary">· {plural(pyramid.sends, 'boulder')}, 12 months</AppText>
            </View>
          </Card>
        </StatSection>
      ) : null}

      <StatSection title="Exercises">
        {exercises.map((item) => (
          <ExerciseRow key={item.id} item={item} />
        ))}
      </StatSection>
    </View>
  );
}

function ExerciseRow({ item }: { item: LoggedExercise }) {
  const { categories } = useTheme();
  const tone = categories[item.category];
  const loads = item.trend.filter((kg): kg is number => kg != null);
  const change = loads.length > 1 ? Math.round((loads[loads.length - 1] - loads[0]) * 10) / 10 : null;
  return (
    <ListItem
      title={item.name}
      subtitle={[
        item.gripLabel,
        change ? `${change > 0 ? '+' : '−'}${Math.abs(change)} kg over ${loads.length} logs` : plural(item.logs, 'log'),
        `last ${formatShortDate(item.lastDate)}`,
      ]
        .filter(Boolean)
        .join(' · ')}
      icon={categoryIcons[item.category]}
      tone={tone}
      right={
        item.bestKg != null ? (
          <View style={styles.right}>
            {loads.length > 1 ? <Sparkline values={item.trend} color={tone.main} /> : null}
            <AppText variant="bodyStrong">{formatLoad(item.bestKg, item.loadOnBodyweight)}</AppText>
          </View>
        ) : null
      }
    />
  );
}

const styles = StyleSheet.create({
  root: { gap: space[4] },
  card: { gap: space[4] },
  profile: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[1] },
  right: { alignItems: 'flex-end', gap: space[1] },
});
