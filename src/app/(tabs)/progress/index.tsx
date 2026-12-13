import { router, useLocalSearchParams } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Badge } from '@/components/badge';
import { Card } from '@/components/card';
import { ChoiceChip } from '@/components/choice-chip';
import { EmptyState } from '@/components/empty-state';
import { Enter } from '@/components/enter';
import { ListItem } from '@/components/list-item';
import { Screen } from '@/components/screen';
import { SectionTitle } from '@/components/section-title';
import { SegmentedControl } from '@/components/segmented-control';
import { Sheet } from '@/components/sheet';
import { Sparkline } from '@/components/sparkline';
import {
  getConsistencySessions,
  getExerciseHistory,
  getExerciseName,
  getHangOverview,
  getHangSeries,
  getLastLoggedExercise,
} from '@/db/queries/progress';
import { getGlobalStats, getPyramid, GLOBAL_WEEKS, type GlobalStats, type PyramidPeriod } from '@/db/queries/stats';
import { useDbQuery } from '@/db/use-db-version';
import { LibraryList } from '@/features/library/library-list';
import { ConsistencyChart } from '@/features/progress/consistency-chart';
import { LineChart } from '@/features/progress/line-chart';
import {
  DistributionSections,
  FamilyTiles,
  LoadRatioCard,
} from '@/features/stats/stat-blocks';
import { PyramidCard } from '@/features/stats/pyramid-view';
import { WeeklyChart } from '@/features/stats/weekly-chart';
import {
  formatCombo,
  percentOfBodyweight,
  summarize,
  weeklyConsistency,
} from '@/features/progress/stats';
import { useToday } from '@/lib/use-today';
import { formatAddedLoad, formatLoad, formatShortDate } from '@/lib/format';
import { opacity, radius, size, space, touch, useTheme } from '@/theme';

type Unit = 'kg' | 'bw';
const TREND_WIDTH = 240;
const TREND_HEIGHT = 44;
// Entries beyond this one appear together.
const MAX_STAGGER = 6;

// S12 Progress (docs/screens.md): training load, weeks, max hangs, boulder
// pyramid, exercise history, muscles, grips, failures, consistency.
export default function ProgressScreen() {
  const params = useLocalSearchParams<{ exerciseId?: string }>();
  const date = useToday();
  const stats = useDbQuery(() => getGlobalStats(date), `global-stats:${date}`);
  // Week tapped in the weekly chart, shared with muscles and grips; this week by default.
  const [selectedWeek, setSelectedWeek] = useState(GLOBAL_WEEKS - 1);
  const week = stats.weeks[selectedWeek];
  const weekLabel = selectedWeek === stats.weeks.length - 1 || !week ? 'This week' : formatShortDate(week.key);

  return (
    <Screen scroll title="Progress" style={styles.content}>
      <Training stats={stats} selectedWeek={selectedWeek} onSelectWeek={setSelectedWeek} />
      <MaxHangs date={date} />
      <BoulderPyramid date={date} />
      <ExerciseHistory requestedId={params.exerciseId ?? null} />
      {stats.hasData ? (
        <DistributionSections
          data={stats}
          planned={false}
          weeks={stats.weeks}
          selectedWeek={selectedWeek}
          weekLabel={weekLabel}
          elapsedWeeks={stats.elapsedWeeks}
        />
      ) : null}
      <Consistency date={date} />
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <SectionTitle>{title}</SectionTitle>
      {children}
    </View>
  );
}

/** Load ratio, the last 8 weeks and volume per family (docs/screens.md S12, "Training"). */
function Training({
  stats,
  selectedWeek,
  onSelectWeek,
}: {
  stats: GlobalStats;
  selectedWeek: number;
  onSelectWeek: (index: number) => void;
}) {
  if (!stats.hasData) return null;
  return (
    <>
      <Section title="Training load">
        <LoadRatioCard ratio={stats.ratio} assumedSessions={stats.totals.sessions.assumedRpe} />
      </Section>
      <Section title="Last 8 weeks">
        <Card>
          <WeeklyChart
            weeks={stats.weeks}
            metrics={['sets', 'load', 'effort', 'fails']}
            calendar
            selected={selectedWeek}
            onSelect={onSelectWeek}
          />
        </Card>
        <FamilyTiles data={stats} bodyweightKg={stats.bodyweightKg} gradeSystem={stats.gradeSystem} showSessions />
      </Section>
    </>
  );
}

/** Boulders sent per grade under the max (docs/screens.md S12, "Pyramid"). */
function BoulderPyramid({ date }: { date: string }) {
  const [period, setPeriod] = useState<PyramidPeriod>('12m');
  const { pyramid } = useDbQuery(() => getPyramid(date, period), `pyramid:${date}:${period}`);
  return (
    <Section title="Pyramid">
      <SegmentedControl
        options={[
          { value: '3m', label: '3 months' },
          { value: '12m', label: '12 months' },
        ]}
        value={period}
        onChange={setPeriod}
      />
      {pyramid ? (
        <>
          <PyramidCard pyramid={pyramid} />
          <AppText variant="caption" color="textSecondary" style={styles.centered}>
            Boulders sent, each level twice the one above. A boulder repeated in a circuit counts once.
          </AppText>
        </>
      ) : (
        <Card>
          <EmptyState
            illustration="mountain"
            title="No graded boulders yet"
            text="Log grades in your climbing sessions to build your pyramid."
          />
        </Card>
      )}
    </Section>
  );
}

function MaxHangs({ date }: { date: string }) {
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
      <Section title="Max hangs">
        <Card>
          <EmptyState
            illustration="spark"
            title="No hangs logged yet"
            text="Log a max hang test to start tracking."
          />
        </Card>
      </Section>
    );
  }

  const bodyweight = overview.bodyweightKg;
  const asBodyweight = unit === 'bw' && bodyweight != null;
  const format = (kg: number) =>
    asBodyweight ? `${percentOfBodyweight(kg, bodyweight)}%` : formatAddedLoad(Math.round(kg * 10) / 10);
  const axisFormat = (kg: number) =>
    asBodyweight ? `${percentOfBodyweight(kg, bodyweight)}%` : `${kg > 0 ? '+' : kg < 0 ? '−' : ''}${Math.abs(Math.round(kg * 10) / 10)}`;
  const { best, change } = summarize(series.points, date);

  return (
    <Section title="Max hangs">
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
        <LineChart
          points={series.points}
          references={series.references}
          format={format}
          axisFormat={axisFormat}
        />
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
    </Section>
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

function ExerciseHistory({ requestedId }: { requestedId: string | null }) {
  const { colors, categories } = useTheme();
  const insets = useSafeAreaInsets();
  const [picked, setPicked] = useState<{ id: string; requestedId: string | null } | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const last = useDbQuery(getLastLoggedExercise, 'last-logged');
  // An exercise opened from its detail screen wins over an earlier pick.
  const exerciseId =
    picked && picked.requestedId === requestedId ? picked.id : (requestedId ?? picked?.id ?? last?.id ?? null);
  const name = useDbQuery(() => (exerciseId ? getExerciseName(exerciseId) : null), `name:${exerciseId}`);
  const entries = useDbQuery(() => (exerciseId ? getExerciseHistory(exerciseId) : []), `history:${exerciseId}`);
  // Oldest first, for the trend line.
  const trend = [...entries].reverse().map((entry) => entry.bestKg);

  return (
    <Section title="Exercise history">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={name ? `Exercise: ${name}. Change` : 'Choose an exercise'}
        onPress={() => setPickerOpen(true)}
        style={({ pressed }) => [
          styles.picker,
          { backgroundColor: colors.card },
          pressed && styles.pressed,
        ]}>
        <AppText variant="bodyStrong" color={name ? 'textPrimary' : 'textTertiary'} style={styles.pickerText}>
          {name ?? 'Choose an exercise'}
        </AppText>
        <ChevronRight size={size.icon.md} strokeWidth={size.iconStroke} color={colors.textTertiary} />
      </Pressable>

      {exerciseId && entries.length === 0 ? (
        <AppText color="textSecondary" style={styles.centered}>
          Not logged yet.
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

      <Sheet visible={pickerOpen} title="Choose an exercise" onClose={() => setPickerOpen(false)} scroll={false}>
        <LibraryList
          bottomInset={insets.bottom}
          onPress={(exercise) => {
            setPicked({ id: exercise.id, requestedId });
            setPickerOpen(false);
          }}
        />
      </Sheet>
    </Section>
  );
}

function Consistency({ date }: { date: string }) {
  const sessions = useDbQuery(() => getConsistencySessions(date), `consistency:${date}`);
  if (sessions.length === 0) return null;
  return (
    <Section title="Consistency">
      <Card>
        <ConsistencyChart weeks={weeklyConsistency(sessions, date)} />
      </Card>
    </Section>
  );
}

const styles = StyleSheet.create({
  content: { gap: space[6], paddingTop: space[2] },
  centered: { textAlign: 'center' },
  figure: { flexDirection: 'row', alignItems: 'baseline', gap: space[1] },
  trend: { alignItems: 'center' },
  section: { gap: space[3] },
  chips: { gap: space[2] },
  stats: { flexDirection: 'row', gap: space[3] },
  stat: { flex: 1, gap: space[1] },
  picker: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    minHeight: touch.min,
    paddingHorizontal: space[4],
    borderRadius: radius.full,
  },
  pickerText: { flex: 1 },
  pressed: { opacity: opacity.pressed },
  entryRight: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
});
