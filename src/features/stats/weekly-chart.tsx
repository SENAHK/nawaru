import { useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { AppText } from '@/components/app-text';
import { SegmentedControl } from '@/components/segmented-control';
import type { ProgramPhase } from '@/db/queries/stats';
import { formatShortDate } from '@/lib/format';
import { border, linearGradient, radius, space, useTheme } from '@/theme';

import { formatNumber, formatPercent, groupValue, volumeGroups } from './format';
import { totalSets, type WeekStats } from './metrics';

export type WeeklyMetric = 'sets' | 'load' | 'effort' | 'fails';

const metricLabels: Record<WeeklyMetric, string> = {
  sets: 'Sets',
  load: 'Load',
  effort: 'Effort',
  fails: 'Fails',
};

const HEIGHT = 140;
const HEADROOM = space[5];
// Gap between stacked segments (dataviz: a surface gap between fills).
const SEGMENT_GAP = 2;
const MIN_BAR = 3;

type WeeklyChartProps = {
  weeks: WeekStats[];
  metrics: WeeklyMetric[];
  /** Program phases, drawn as a band under the bars (program weeks only). */
  phases?: ProgramPhase[];
  /** Calendar weeks: the label is a Monday. */
  calendar?: boolean;
  /** Index of the week selected (the tapped one); the screen keeps it to share it. */
  selected: number;
  onSelect: (index: number) => void;
};

const valueOf = (week: WeekStats, metric: WeeklyMetric): number | null => {
  switch (metric) {
    case 'sets':
      return Math.max(totalSets(week), week.plannedSets ?? 0);
    case 'load':
      return week.load;
    case 'effort':
      return week.rpe;
    case 'fails':
      return week.failRate;
  }
};

/**
 * Bars per week: effective sets stacked by category with the planned sets as
 * an outline, or session load, mean effort or failure rate. Tap a week to read
 * it (docs/screens.md S8b, S12).
 */
export function WeeklyChart({ weeks, metrics, phases, calendar, selected: requested, onSelect }: WeeklyChartProps) {
  const { colors, categories, gradients } = useTheme();
  const [metric, setMetric] = useState<WeeklyMetric>(metrics[0]);
  const selected = Math.max(0, Math.min(requested, weeks.length - 1));
  const [width, setWidth] = useState(0);
  const gap = weeks.length > 12 ? 2 : space[2];
  const top =
    metric === 'effort' ? 10 : metric === 'fails' ? Math.max(0.2, ...weeks.map((week) => week.failRate ?? 0)) : Math.max(1, ...weeks.map((week) => valueOf(week, metric) ?? 0));
  const scale = (HEIGHT - HEADROOM) / top;
  const active = weeks[selected];
  const isDeload = (index: number) =>
    phases?.some((phase) => phase.isDeload && phase.startWeek <= index + 1 && index + 1 <= phase.endWeek) ?? false;
  const weekName = (index: number) => `Week ${index + 1}${isDeload(index) ? ', deload' : ''}`;
  const title = calendar ? `Week of ${formatShortDate(active.key)}` : weekName(selected);
  const columnWidth = width > 0 ? (width - gap * (weeks.length - 1)) / weeks.length : 0;
  const presentGroups = volumeGroups.filter((group) => weeks.some((week) => groupValue(week.sets, group) > 0));

  return (
    <View style={styles.root}>
      {metrics.length > 1 ? (
        <SegmentedControl
          options={metrics.map((value) => ({ value, label: metricLabels[value] }))}
          value={metric}
          onChange={setMetric}
        />
      ) : null}

      <View style={styles.reading}>
        <AppText variant="bodySm" color="textSecondary" style={styles.centered}>
          {title}: <AppText variant="bodyStrong">{describe(active, metric)}</AppText>
        </AppText>
        {metric === 'sets' && totalSets(active) > 0 ? (
          <AppText variant="caption" color="textSecondary" style={styles.centered}>
            {presentGroups
              .map((group) => [group.label, groupValue(active.sets, group)] as const)
              .filter(([, value]) => value > 0)
              .map(([label, value]) => `${label} ${formatNumber(value)}`)
              .join(' · ')}
          </AppText>
        ) : null}
      </View>

      <View style={[styles.bars, { gap }]} onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}>
        {weeks.map((week, index) => {
          const isSelected = index === selected;
          return (
            <Pressable
              key={week.key}
              accessibilityRole="button"
              accessibilityLabel={`${calendar ? `Week of ${formatShortDate(week.key)}` : weekName(index)}: ${describe(week, metric)}`}
              accessibilityState={{ selected: isSelected }}
              onPress={() => onSelect(index)}
              style={styles.column}>
              {metric === 'sets' ? (
                <View
                  style={[
                    styles.planned,
                    {
                      height: Math.max(MIN_BAR, (week.plannedSets ?? totalSets(week)) * scale),
                      minHeight: totalSets(week) * scale,
                      borderColor: isSelected ? colors.accent : week.plannedSets != null ? colors.trackStrong : 'transparent',
                      backgroundColor: week.plannedSets != null ? colors.track : 'transparent',
                    },
                  ]}>
                  {/* Stacked bottom to top, a surface gap between segments. */}
                  {presentGroups.map((group) => {
                    const value = groupValue(week.sets, group);
                    if (value <= 0) return null;
                    return (
                      <View
                        key={group.key}
                        style={[
                          styles.segment,
                          { height: Math.max(1, value * scale - SEGMENT_GAP), backgroundColor: categories[group.tone].main },
                        ]}
                      />
                    );
                  })}
                </View>
              ) : (
                <View
                  style={[
                    styles.bar,
                    {
                      height: Math.max(MIN_BAR, (valueOf(week, metric) ?? 0) * scale),
                      backgroundColor: valueOf(week, metric) == null ? colors.track : undefined,
                      backgroundImage:
                        valueOf(week, metric) != null && isSelected ? linearGradient(gradients.accent, 180) : undefined,
                    },
                    valueOf(week, metric) != null && !isSelected ? { backgroundColor: colors.trackStrong } : null,
                  ]}
                />
              )}
            </Pressable>
          );
        })}
      </View>

      {phases && phases.length > 0 && columnWidth > 0 ? (
        <View style={styles.phases}>
          {phases.map((phase) => {
            const start = Math.max(1, phase.startWeek);
            const end = Math.min(weeks.length, phase.endWeek);
            if (end < start) return null;
            const span = end - start + 1;
            return (
              <View
                key={`${phase.name}-${phase.startWeek}`}
                accessibilityLabel={`${phase.name}: weeks ${start} to ${end}`}
                style={[
                  styles.phase,
                  {
                    left: (start - 1) * (columnWidth + gap),
                    width: span * columnWidth + (span - 1) * gap,
                    backgroundColor: phase.isTest ? colors.accentSubtle : colors.track,
                  },
                ]}>
                <AppText variant="caption" color={phase.isTest ? 'accentText' : 'textSecondary'} numberOfLines={1}>
                  {phase.name}
                </AppText>
              </View>
            );
          })}
        </View>
      ) : null}

      <View style={styles.axis}>
        <AppText variant="caption" color="textSecondary">
          {calendar ? formatShortDate(weeks[0].key) : 'W1'}
        </AppText>
        <AppText variant="caption" color="textSecondary">
          {calendar ? 'This week' : `W${weeks.length}`}
        </AppText>
      </View>

      {metric === 'sets' && presentGroups.length > 0 ? (
        <View style={styles.legend}>
          {presentGroups.map((group) => (
            <View key={group.key} style={styles.legendItem}>
              <View style={[styles.swatch, { backgroundColor: categories[group.tone].main }]} />
              <AppText variant="caption" color="textSecondary">
                {group.label}
              </AppText>
            </View>
          ))}
          {weeks.some((week) => week.plannedSets != null) ? (
            <View style={styles.legendItem}>
              <View style={[styles.swatch, styles.swatchOutline, { borderColor: colors.trackStrong, backgroundColor: colors.track }]} />
              <AppText variant="caption" color="textSecondary">
                Planned
              </AppText>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function describe(week: WeekStats, metric: WeeklyMetric): string {
  switch (metric) {
    case 'sets': {
      const done = formatNumber(totalSets(week));
      return week.plannedSets != null ? `${done} / ${formatNumber(week.plannedSets)} sets` : `${done} sets`;
    }
    case 'load':
      return `${formatNumber(week.load)} load · ${week.sessions} ${week.sessions === 1 ? 'session' : 'sessions'}`;
    case 'effort':
      return week.rpe == null ? 'No effort logged' : `RPE ${formatNumber(Math.round(week.rpe * 10) / 10)}`;
    case 'fails':
      return week.failRate == null ? 'No hangs or climbs' : `${formatPercent(week.failRate)} of hangs and climbs failed`;
  }
}

const styles = StyleSheet.create({
  root: { gap: space[3] },
  reading: { gap: space[1] },
  centered: { textAlign: 'center' },
  bars: { height: HEIGHT, flexDirection: 'row', alignItems: 'flex-end' },
  column: { flex: 1, height: HEIGHT, justifyContent: 'flex-end' },
  planned: {
    alignSelf: 'stretch',
    flexDirection: 'column-reverse',
    gap: SEGMENT_GAP,
    borderWidth: border.hairline,
    borderRadius: radius.sm,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  segment: { alignSelf: 'stretch' },
  bar: { alignSelf: 'stretch', borderRadius: radius.sm, borderCurve: 'continuous' },
  phases: { height: space[6] },
  phase: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    justifyContent: 'center',
    paddingHorizontal: space[1],
    borderRadius: radius.sm,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space[3] },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  swatch: { width: space[3], height: space[3], borderRadius: radius.sm / 2 },
  swatchOutline: { borderWidth: border.hairline },
});
