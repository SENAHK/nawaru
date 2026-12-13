import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { AppText } from '@/components/app-text';
import { ChoiceChip } from '@/components/choice-chip';
import { EmptyState } from '@/components/empty-state';
import { Screen } from '@/components/screen';
import { getProgramStats, getProgramStatsHeader, type ProgramStats, type ProgramStatsHeader } from '@/db/queries/stats';
import { useDbQuery } from '@/db/use-db-version';
import { programWeekOf } from '@/features/schedule/schedule';
import { formatNumber, formatPercent } from '@/features/stats/format';
import {
  DistributionSections,
  FamilyTiles,
  ReferenceChanges,
  StatSection,
  StatTile,
  TileGrid,
} from '@/features/stats/stat-blocks';
import { WeeklyChart } from '@/features/stats/weekly-chart';
import { formatDate } from '@/lib/format';
import { useToday } from '@/lib/use-today';
import { space, useTheme } from '@/theme';

const PLAN = 'plan';

// S8b Program stats (docs/screens.md): one following of a program against its
// plan, or the plan alone for a program never followed.
export default function ProgramStatsScreen() {
  const params = useLocalSearchParams<{ programId: string; enrollmentId?: string }>();
  const date = useToday();
  const { programTone } = useTheme();
  const header = useDbQuery(() => getProgramStatsHeader(params.programId), `program-stats-header:${params.programId}`);
  const [picked, setPicked] = useState<string | null>(null);
  // The requested following, else the latest one, else the plan.
  const selection = picked ?? params.enrollmentId ?? header?.enrollments[0]?.id ?? PLAN;
  const enrollmentId = selection === PLAN ? null : selection;
  const stats = useDbQuery(
    () => getProgramStats(params.programId, enrollmentId, date),
    `program-stats:${params.programId}:${enrollmentId}:${date}`,
  );

  if (!header || !stats) {
    return (
      <Screen title="Stats">
        <EmptyState illustration="hold" title="Program not found" />
      </Screen>
    );
  }

  return (
    <Screen scroll title={header.name} style={styles.content}>
      {header.enrollments.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {header.enrollments.map((item) => (
            <ChoiceChip
              key={item.id}
              label={`From ${formatDate(item.startDate)}`}
              dotColor={programTone(item.color).main}
              selected={item.id === enrollmentId}
              onPress={() => setPicked(item.id)}
            />
          ))}
          <ChoiceChip label="Plan" selected={enrollmentId == null} onPress={() => setPicked(PLAN)} />
        </ScrollView>
      ) : null}

      <AppText color="textSecondary" style={styles.centered}>
        {stats.enrollment
          ? `${formatDate(stats.enrollment.startDate)} to ${formatDate(stats.enrollment.endDate)}`
          : 'What the program plans, week by week.'}
      </AppText>

      {/* A new following starts on its own current week. */}
      <Body key={stats.enrollment?.id ?? PLAN} header={header} stats={stats} date={date} />
    </Screen>
  );
}

function Body({ header, stats, date }: { header: ProgramStatsHeader; stats: ProgramStats; date: string }) {
  const followed = stats.enrollment != null;
  const plan = stats.planVsDone;
  const currentWeek = stats.enrollment
    ? Math.min(header.totalWeeks, Math.max(1, programWeekOf(stats.enrollment.startDate, date)))
    : header.totalWeeks;
  // Week tapped in the chart, shared with muscles and grips.
  const [selectedWeek, setSelectedWeek] = useState(currentWeek - 1);

  return (
    <>
      {plan ? (
        <StatSection title="Planned vs done">
          <TileGrid>
            <StatTile
              label="Sessions"
              value={`${plan.sessions.done} / ${plan.sessions.total}`}
              detail={[
                plan.sessions.missed > 0 ? `${plan.sessions.missed} missed` : null,
                plan.sessions.upcoming > 0 ? `${plan.sessions.upcoming} to come` : null,
              ]
                .filter(Boolean)
                .join(' · ') || 'All done'}
            />
            <StatTile
              label="Volume"
              value={plan.volume.planned > 0 ? formatPercent(plan.volume.done / plan.volume.planned) : '–'}
              detail={`${formatNumber(plan.volume.done)} of ${formatNumber(plan.volume.planned)} planned sets so far`}
            />
            {plan.targets.total > 0 ? (
              <StatTile
                label="Target loads"
                value={formatPercent(plan.targets.hit / plan.targets.total)}
                detail={[
                  `${plan.targets.hit} of ${plan.targets.total} reached`,
                  plan.targets.avgGapKg != null
                    ? `avg ${plan.targets.avgGapKg >= 0 ? '+' : '−'}${formatNumber(Math.abs(plan.targets.avgGapKg))} kg`
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              />
            ) : null}
          </TileGrid>
        </StatSection>
      ) : null}

      <StatSection title="Week by week">
        <WeeklyChart
          weeks={stats.weeks}
          metrics={followed ? ['sets', 'load', 'effort', 'fails'] : ['sets']}
          phases={header.phases}
          selected={selectedWeek}
          onSelect={setSelectedWeek}
        />
      </StatSection>

      <StatSection title={followed ? 'Volume and intensity' : 'Planned volume'}>
        <FamilyTiles
          data={stats}
          bodyweightKg={stats.bodyweightKg}
          gradeSystem={stats.gradeSystem}
          showSessions={followed}
        />
        {followed && stats.totals.sessions.count === 0 ? (
          <AppText color="textSecondary" style={styles.centered}>
            Nothing logged yet in this program.
          </AppText>
        ) : null}
      </StatSection>

      {followed ? (
        <StatSection title="Before and after">
          {stats.references.length > 0 ? (
            <ReferenceChanges changes={stats.references} bodyweightKg={stats.bodyweightKg} />
          ) : (
            <AppText color="textSecondary" style={styles.centered}>
              Log a test at the start and at the end of the program to compare.
            </AppText>
          )}
        </StatSection>
      ) : null}

      <DistributionSections
        data={stats}
        planned={!followed}
        weeks={stats.weeks}
        selectedWeek={selectedWeek}
        weekLabel={`Week ${selectedWeek + 1}`}
        elapsedWeeks={stats.elapsedWeeks}
      />
    </>
  );
}

const styles = StyleSheet.create({
  content: { gap: space[4], paddingTop: space[2] },
  centered: { textAlign: 'center' },
  chips: { gap: space[2] },
});
