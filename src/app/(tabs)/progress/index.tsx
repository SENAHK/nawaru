import { router, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Enter } from '@/components/enter';
import { KeyFigure } from '@/components/key-figure';
import { Screen } from '@/components/screen';
import { Sparkline } from '@/components/sparkline';
import type { GripType } from '@/db/enums';
import { getConsistencySessions, getHangOverview, getHangSeries, getLoggedExercises } from '@/db/queries/progress';
import { getGlobalStats, getPyramid } from '@/db/queries/stats';
import { useDbQuery } from '@/db/use-db-version';
import { formatCombo, summarize, weeklyConsistency } from '@/features/progress/stats';
import { SummaryCard } from '@/features/progress/summary-card';
import { formatPercent } from '@/features/stats/format';
import { pyramidProfiles } from '@/features/stats/pyramid-view';
import { useZoneColors, zoneInfo } from '@/features/stats/stat-blocks';
import { formatAddedLoad } from '@/lib/format';
import { gripTypeLabels } from '@/lib/labels';
import { useToday } from '@/lib/use-today';
import { size, space, useTheme } from '@/theme';

const SPARK_WIDTH = 120;
const SPARK_HEIGHT = 28;
// Points of the max hang trend on its card.
const HANG_POINTS = 12;

// S12 Progress (docs/screens.md): one card per topic, each opening its detail.
export default function ProgressScreen() {
  const date = useToday();
  return (
    <Screen scroll title="Progress" style={styles.content}>
      <Enter index={0}>
        <LoadSummary date={date} />
      </Enter>
      <View style={styles.grid}>
        <Enter index={1} style={styles.cell}>
          <HangsSummary date={date} />
        </Enter>
        <Enter index={2} style={styles.cell}>
          <PyramidSummary date={date} />
        </Enter>
        <Enter index={3} style={styles.cell}>
          <BalanceSummary date={date} />
        </Enter>
        <Enter index={4} style={styles.cell}>
          <ExercisesSummary />
        </Enter>
      </View>
    </Screen>
  );
}

const open = (href: Href) => () => router.push(href);

/** Load ratio and the sessions of this week. */
function LoadSummary({ date }: { date: string }) {
  const { colors } = useTheme();
  const zoneColor = useZoneColors();
  const stats = useDbQuery(() => getGlobalStats(date), `global-stats:${date}`);
  const sessions = useDbQuery(() => getConsistencySessions(date), `consistency:${date}`);
  const thisWeek = weeklyConsistency(sessions, date).at(-1);
  const { ratio, zone } = stats.ratio;
  const Icon = zone ? zoneInfo[zone].icon : null;

  const week =
    thisWeek && thisWeek.planned > 0
      ? `This week ${thisWeek.done} / ${thisWeek.planned} sessions`
      : `This week ${stats.weeks.at(-1)?.sessions ?? 0} sessions`;

  return (
    <SummaryCard
      title="Training load"
      glow
      empty="No sets logged in the last 8 weeks."
      value={
        !stats.hasData ? null : ratio == null || zone == null || !Icon ? (
          'Not enough history'
        ) : (
          <View
            accessible
            accessibilityLabel={`${ratio.toFixed(2)}, ${zoneInfo[zone].label}`}
            style={styles.ratioLine}>
            <KeyFigure>{ratio.toFixed(2)}</KeyFigure>
            <View style={styles.zone}>
              <Icon size={size.icon.md} strokeWidth={size.iconStroke} color={zoneColor[zone]} />
              <AppText variant="bodyStrong">{zoneInfo[zone].label}</AppText>
            </View>
          </View>
        )
      }
      textValue
      detail={week}
      visual={
        stats.hasData ? (
          <Sparkline
            values={stats.weeks.map((item) => item.load)}
            color={colors.accent}
            width={SPARK_WIDTH}
            height={SPARK_HEIGHT}
          />
        ) : null
      }
      onPress={open('/progress/load')}
    />
  );
}

/** Best hang of the most used combination, and its trend. */
function HangsSummary({ date }: { date: string }) {
  const { categories } = useTheme();
  const overview = useDbQuery(getHangOverview, 'hang-overview');
  const combo = overview.combos[0] ?? null;
  const series = useDbQuery(
    () => (combo ? getHangSeries(combo) : { points: [], references: [] }),
    `hang-series:${combo?.key ?? ''}`,
  );
  const { best } = summarize(series.points, date);
  const trend = series.points.slice(-HANG_POINTS).map((point) => point.kg);

  return (
    <SummaryCard
      title="Max hangs"
      style={styles.fill}
      empty="No hangs yet"
      value={combo && best ? formatAddedLoad(Math.round(best.kg * 10) / 10) : null}
      detail={combo ? formatCombo(combo) : null}
      visual={
        trend.length > 1 ? (
          <Sparkline values={trend} color={categories.fingers.main} width={SPARK_WIDTH} height={SPARK_HEIGHT} />
        ) : null
      }
      onPress={open('/progress/hangs')}
    />
  );
}

/** Max grade sent over 12 months and the profile of the pyramid. */
function PyramidSummary({ date }: { date: string }) {
  const { pyramid } = useDbQuery(() => getPyramid(date, '12m'), `pyramid:${date}:12m`);
  const top = pyramid?.tiers[0];
  return (
    <SummaryCard
      title="Pyramid"
      style={styles.fill}
      empty="No graded boulders yet"
      value={top ? top.label : null}
      detail={pyramid ? `${pyramidProfiles[pyramid.profile].label} · ${pyramid.sends} sent in 12 months` : null}
      onPress={open('/progress/pyramid')}
    />
  );
}

/** Muscle and grip trained the most, and the failure rate, over 8 weeks. */
function BalanceSummary({ date }: { date: string }) {
  const stats = useDbQuery(() => getGlobalStats(date), `global-stats:${date}`);
  const muscle = stats.muscles[0];
  const grip = stats.grips.grips[0];
  const hasAny = stats.hasData && (muscle || grip || stats.failures.total > 0);
  return (
    <SummaryCard
      title="Balance"
      style={styles.fill}
      empty="No sets yet"
      textValue
      value={hasAny ? (muscle?.label ?? (grip ? (gripTypeLabels[grip.key as GripType] ?? grip.key) : 'Muscles, grips')) : null}
      detail={[
        muscle && grip ? gripTypeLabels[grip.key as GripType] ?? grip.key : null,
        stats.failures.rate != null ? `${formatPercent(stats.failures.rate)} failed` : null,
      ]
        .filter(Boolean)
        .join(' · ')}
      onPress={open('/progress/balance')}
    />
  );
}

/** Exercises with a history, and the last one logged. */
function ExercisesSummary() {
  const exercises = useDbQuery(getLoggedExercises, 'logged-exercises');
  const last = exercises[0];
  return (
    <SummaryCard
      title="Exercises"
      style={styles.fill}
      empty="None logged yet"
      value={last ? String(exercises.length) : null}
      detail={last ? `Last: ${last.name}` : null}
      onPress={open('/progress/exercises')}
    />
  );
}

const styles = StyleSheet.create({
  content: { gap: space[3], paddingTop: space[2] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3] },
  cell: { flexGrow: 1, flexBasis: '45%' },
  fill: { flex: 1 },
  ratioLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  zone: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
});
