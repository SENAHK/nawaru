import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { formatShortDate } from '@/lib/format';
import { border, linearGradient, radius, space, useTheme } from '@/theme';

import type { WeekConsistency } from './stats';

const HEIGHT = 140;
// Room above the tallest bar for the value of the current week.
const HEADROOM = space[6];

/**
 * Weekly bars of sessions done, in the track colour; the current week alone
 * is highlighted in violet with its value on top. A dashed line marks the
 * average. Tap a week to read it.
 */
export function ConsistencyChart({ weeks }: { weeks: WeekConsistency[] }) {
  const { colors, gradients } = useTheme();
  const last = weeks.length - 1;
  const [selected, setSelected] = useState(last);
  const top = Math.max(1, ...weeks.map((week) => week.planned), ...weeks.map((week) => week.done));
  const active = weeks[selected];
  const average = weeks.reduce((sum, week) => sum + week.done, 0) / weeks.length;
  const scale = (HEIGHT - HEADROOM) / top;

  return (
    <View style={styles.root}>
      <AppText variant="bodySm" color="textSecondary" style={styles.reading}>
        Week of {formatShortDate(active.monday)}:{' '}
        <AppText variant="bodyStrong">
          {active.done} / {active.planned}
        </AppText>{' '}
        sessions
      </AppText>

      <View style={styles.bars}>
        {weeks.map((week, index) => {
          const current = index === last;
          return (
            <Pressable
              key={week.monday}
              accessibilityRole="button"
              accessibilityLabel={`Week of ${formatShortDate(week.monday)}: ${week.done} of ${week.planned} sessions`}
              accessibilityState={{ selected: index === selected }}
              onPress={() => setSelected(index)}
              style={styles.column}>
              {current ? (
                <AppText variant="bodyStrong" color="accentText">
                  {week.done}
                </AppText>
              ) : null}
              {/* Planned sessions as a pale outline, sessions done as the bar. */}
              <View
                style={[
                  styles.planned,
                  {
                    height: Math.max(space[2], week.planned * scale),
                    backgroundColor: colors.track,
                    borderColor: index === selected ? colors.accent : colors.track,
                  },
                ]}>
                <View
                  style={[
                    styles.done,
                    { height: week.done * scale },
                    current
                      ? { backgroundImage: linearGradient(gradients.accent, 180) }
                      : { backgroundColor: colors.trackStrong },
                  ]}
                />
              </View>
            </Pressable>
          );
        })}

        {/* Average of sessions done per week. */}
        <View pointerEvents="none" style={[styles.average, { bottom: average * scale }]}>
          <View style={[styles.averageBadge, { backgroundColor: colors.textPrimary }]}>
            <AppText variant="caption" color="textInverse">
              Avg {Math.round(average * 10) / 10}
            </AppText>
          </View>
          <View style={[styles.averageLine, { borderColor: colors.textSecondary }]} />
        </View>
      </View>

      <View style={styles.axis}>
        <AppText variant="caption" color="textSecondary">
          {formatShortDate(weeks[0].monday)}
        </AppText>
        <View style={[styles.currentLabel, { backgroundColor: colors.accentSubtle }]}>
          <AppText variant="caption" color="accentText">
            This week
          </AppText>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space[3] },
  reading: { textAlign: 'center' },
  bars: { height: HEIGHT, flexDirection: 'row', alignItems: 'flex-end', gap: space[2] },
  column: { flex: 1, height: HEIGHT, alignItems: 'center', justifyContent: 'flex-end', gap: space[1] },
  planned: {
    alignSelf: 'stretch',
    justifyContent: 'flex-end',
    borderWidth: border.hairline,
    borderRadius: radius.sm,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  done: { borderRadius: radius.sm, borderCurve: 'continuous' },
  average: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', alignItems: 'center' },
  averageBadge: { paddingVertical: space[1] / 2, paddingHorizontal: space[2], borderRadius: radius.full },
  averageLine: { flex: 1, borderTopWidth: border.hairline, borderStyle: 'dashed' },
  axis: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  currentLabel: { paddingVertical: space[1] / 2, paddingHorizontal: space[2], borderRadius: radius.full },
});
