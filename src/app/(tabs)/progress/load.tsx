import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { Screen } from '@/components/screen';
import { SectionTitle } from '@/components/section-title';
import { getConsistencySessions } from '@/db/queries/progress';
import { getGlobalStats, GLOBAL_WEEKS } from '@/db/queries/stats';
import { useDbQuery } from '@/db/use-db-version';
import { ConsistencyChart } from '@/features/progress/consistency-chart';
import { weeklyConsistency } from '@/features/progress/stats';
import { FamilyTiles, LoadRatioCard } from '@/features/stats/stat-blocks';
import { WeeklyChart } from '@/features/stats/weekly-chart';
import { useToday } from '@/lib/use-today';
import { space } from '@/theme';

// S12 Progress, "Training load": load ratio, the last 8 weeks and consistency.
export default function LoadScreen() {
  const date = useToday();
  const stats = useDbQuery(() => getGlobalStats(date), `global-stats:${date}`);
  const sessions = useDbQuery(() => getConsistencySessions(date), `consistency:${date}`);
  const [selectedWeek, setSelectedWeek] = useState(GLOBAL_WEEKS - 1);

  return (
    <Screen scroll title="Training load" style={styles.content}>
      {stats.hasData ? (
        <>
          <LoadRatioCard ratio={stats.ratio} assumedSessions={stats.totals.sessions.assumedRpe} />
          <View style={styles.section}>
            <SectionTitle>Last 8 weeks</SectionTitle>
            <Card>
              <WeeklyChart
                weeks={stats.weeks}
                metrics={['sets', 'load', 'effort', 'fails']}
                calendar
                selected={selectedWeek}
                onSelect={setSelectedWeek}
              />
            </Card>
            <FamilyTiles data={stats} bodyweightKg={stats.bodyweightKg} gradeSystem={stats.gradeSystem} showSessions />
          </View>
        </>
      ) : (
        <Card>
          <EmptyState
            illustration="spark"
            title="No training yet"
            text="Log sets in a session to see your load over the last 8 weeks."
          />
        </Card>
      )}
      {sessions.length > 0 ? (
        <View style={styles.section}>
          <SectionTitle>Consistency</SectionTitle>
          <Card>
            <ConsistencyChart weeks={weeklyConsistency(sessions, date)} />
          </Card>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space[3], paddingTop: space[2] },
  section: { gap: space[3] },
});
