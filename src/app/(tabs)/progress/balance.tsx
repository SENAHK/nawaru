import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { Screen } from '@/components/screen';
import { getGlobalStats, GLOBAL_WEEKS } from '@/db/queries/stats';
import { useDbQuery } from '@/db/use-db-version';
import { WeekPicker } from '@/features/progress/week-picker';
import { DistributionSections } from '@/features/stats/stat-blocks';
import { formatShortDate } from '@/lib/format';
import { useToday } from '@/lib/use-today';
import { space } from '@/theme';

// S12 Progress, "Balance": muscles, grips and failed sets over the last 8 weeks.
export default function BalanceScreen() {
  const date = useToday();
  const stats = useDbQuery(() => getGlobalStats(date), `global-stats:${date}`);
  const [selectedWeek, setSelectedWeek] = useState(GLOBAL_WEEKS - 1);
  const week = stats.weeks[selectedWeek];
  const weekLabel =
    selectedWeek === stats.weeks.length - 1 || !week ? 'This week' : `Week of ${formatShortDate(week.key)}`;

  return (
    <Screen scroll title="Balance" style={styles.content}>
      {stats.hasData ? (
        <DistributionSections
          data={stats}
          planned={false}
          weeks={stats.weeks}
          selectedWeek={selectedWeek}
          weekLabel={weekLabel}
          elapsedWeeks={stats.elapsedWeeks}
          weekPicker={
            <WeekPicker
              label={weekLabel}
              index={selectedWeek}
              count={stats.weeks.length}
              onChange={setSelectedWeek}
            />
          }
        />
      ) : (
        <Card>
          <EmptyState
            illustration="hold"
            title="No sets yet"
            text="Log sets to see which muscles and grips you train."
          />
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space[3] },
});
