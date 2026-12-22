import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { AppText } from '@/components/app-text';
import { Card } from '@/components/card';
import { Screen } from '@/components/screen';
import { cachedClient, loadClient } from '@/features/coaching/client-data';
import { RemoteState } from '@/features/coaching/client-parts';
import { assumedSessions, ratioOn, weeklyRatios, type ClientHistory } from '@/features/coaching/history';
import { RatioChart } from '@/features/coaching/ratio-chart';
import { useRemote } from '@/features/coaching/use-remote';
import { calendarWeeks, familyTotals } from '@/features/stats/metrics';
import { FamilyTiles, LoadRatioCard, StatSection } from '@/features/stats/stat-blocks';
import { WeeklyChart } from '@/features/stats/weekly-chart';
import { addDays } from '@/lib/dates';
import { formatShortDate } from '@/lib/format';
import { useToday } from '@/lib/use-today';
import { space } from '@/theme';

const WEEKS = 8;

// S18 Training load of a client (docs/screens.md), online only.
export default function ClientLoadScreen() {
  const { athleteId } = useLocalSearchParams<{ athleteId: string }>();
  const remote = useRemote(() => loadClient(athleteId), { initial: () => cachedClient(athleteId) });
  return (
    <Screen scroll title="Training load" style={styles.content}>
      <RemoteState remote={remote} />
      {remote.data?.history ? (
        <Body history={remote.data.history} />
      ) : remote.data ? (
        <Card>
          <AppText color="textSecondary">{remote.data.error}</AppText>
        </Card>
      ) : null}
    </Screen>
  );
}

function Body({ history }: { history: ClientHistory }) {
  const now = useToday();
  const [selected, setSelected] = useState(WEEKS - 1);
  const weeks = calendarWeeks(history.workouts, now, WEEKS);
  const { monday } = weeks[selected];
  const ofWeek = history.workouts.filter((workout) => workout.date >= monday && workout.date <= addDays(monday, 6));
  return (
    <>
      <LoadRatioCard ratio={ratioOn(history, now)} assumedSessions={assumedSessions(history, now)} />

      <StatSection title="Week by week">
        <WeeklyChart
          weeks={weeks}
          metrics={['load', 'sets', 'effort', 'fails']}
          calendar
          selected={selected}
          onSelect={setSelected}
        />
      </StatSection>

      <StatSection title={`Week of ${formatShortDate(monday)}`}>
        {weeks[selected].sessions > 0 ? (
          <FamilyTiles
            data={{ totals: familyTotals(ofWeek, history.bodyweightKg) }}
            bodyweightKg={history.bodyweightKg}
            gradeSystem={history.gradeSystem}
            showSessions
          />
        ) : (
          <AppText color="textSecondary" style={styles.centered}>
            Nothing logged that week.
          </AppText>
        )}
      </StatSection>

      <StatSection title="Load ratio">
        <Card>
          <RatioChart weeks={weeklyRatios(history, now, WEEKS)} />
        </Card>
        <AppText variant="caption" color="textSecondary" style={styles.centered}>
          Last 7 days over the weekly average of 4 weeks, at the end of each week. The band is the optimal zone, 0.8 to
          1.3; above 1.5 the injury risk goes up.
        </AppText>
      </StatSection>
    </>
  );
}

const styles = StyleSheet.create({
  content: { gap: space[4], paddingTop: space[2] },
  centered: { textAlign: 'center' },
});
