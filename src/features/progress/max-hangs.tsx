import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Card } from '@/components/card';
import { ChoiceChip } from '@/components/choice-chip';
import { EmptyState } from '@/components/empty-state';
import { SegmentedControl } from '@/components/segmented-control';
import { getHangOverview, getHangSeries } from '@/db/queries/progress';
import { useDbQuery } from '@/db/use-db-version';
import { formatAddedLoad, formatShortDate } from '@/lib/format';
import { space } from '@/theme';

import { LineChart } from './line-chart';
import { formatCombo, percentOfBodyweight, summarize } from './stats';

type Unit = 'kg' | 'bw';

/** Max hang chart of one grip combination, with its record and its 8-week change (docs/screens.md S12). */
export function MaxHangs({ date }: { date: string }) {
  const overview = useDbQuery(getHangOverview, 'hang-overview');
  const [comboKey, setComboKey] = useState<string | null>(null);
  const [unit, setUnit] = useState<Unit>('kg');
  // Default: the combination used the most.
  const combo = overview.combos.find((item) => item.key === comboKey) ?? overview.combos[0] ?? null;
  const series = useDbQuery(
    () => (combo ? getHangSeries(combo) : { points: [], references: [] }),
    `hang-series:${combo?.key ?? ''}`,
  );

  if (!combo || series.points.length === 0) {
    return (
      <Card>
        <EmptyState illustration="spark" title="No hangs logged yet" text="Log a max hang test to start tracking." />
      </Card>
    );
  }

  const bodyweight = overview.bodyweightKg;
  const asBodyweight = unit === 'bw' && bodyweight != null;
  const format = (kg: number) =>
    asBodyweight ? `${percentOfBodyweight(kg, bodyweight)}%` : formatAddedLoad(Math.round(kg * 10) / 10);
  const axisFormat = (kg: number) =>
    asBodyweight
      ? `${percentOfBodyweight(kg, bodyweight)}%`
      : `${kg > 0 ? '+' : kg < 0 ? '−' : ''}${Math.abs(Math.round(kg * 10) / 10)}`;
  const { best, change } = summarize(series.points, date);

  return (
    <View style={styles.root}>
      {overview.combos.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {overview.combos.map((item) => (
            <ChoiceChip
              key={item.key}
              label={formatCombo(item)}
              selected={item.key === combo.key}
              onPress={() => setComboKey(item.key)}
            />
          ))}
        </ScrollView>
      ) : (
        <AppText color="textSecondary" style={styles.centered}>
          {formatCombo(combo)}
        </AppText>
      )}

      {bodyweight != null ? (
        <SegmentedControl
          options={[
            { value: 'kg', label: 'kg' },
            { value: 'bw', label: '% BW' },
          ]}
          value={unit}
          onChange={setUnit}
        />
      ) : null}

      <Card>
        <LineChart points={series.points} references={series.references} format={format} axisFormat={axisFormat} />
      </Card>

      <View style={styles.stats}>
        {/* The record is the glowing card of the screen. */}
        <Card glow style={styles.stat}>
          <AppText variant="label" color="textSecondary">
            Best
          </AppText>
          <Figure text={best ? format(best.kg) : '–'} />
          {best ? (
            <AppText variant="bodySm" color="textSecondary">
              {formatShortDate(best.date)}
            </AppText>
          ) : null}
        </Card>
        <Card style={styles.stat}>
          <AppText variant="label" color="textSecondary">
            Last 8 weeks
          </AppText>
          {change == null ? (
            <AppText variant="title3">Not enough data</AppText>
          ) : (
            <Figure
              text={
                asBodyweight
                  ? `${change >= 0 ? '+' : '−'}${Math.abs(Math.round((change / bodyweight) * 100))}%`
                  : `${change >= 0 ? '+' : '−'}${Math.abs(change)} kg`
              }
            />
          )}
        </Card>
      </View>
    </View>
  );
}

/** A key figure given as text: the number large, its unit ("kg", "%") small and grey. */
function Figure({ text }: { text: string }) {
  const [, value, unit] = /^(.*?)\s?(kg|%)?$/.exec(text) ?? [null, text, undefined];
  return (
    <View accessible accessibilityLabel={text} style={styles.figure}>
      <AppText variant="metric">{value}</AppText>
      {unit ? (
        <AppText variant="metricUnit" color="textSecondary">
          {unit}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space[3] },
  centered: { textAlign: 'center' },
  chips: { gap: space[2] },
  figure: { flexDirection: 'row', alignItems: 'baseline', gap: space[1] },
  stats: { flexDirection: 'row', gap: space[3] },
  stat: { flex: 1, gap: space[1] },
});
