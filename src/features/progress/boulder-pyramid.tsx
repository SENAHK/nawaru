import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { SegmentedControl } from '@/components/segmented-control';
import { getPyramid, type PyramidPeriod } from '@/db/queries/stats';
import { useDbQuery } from '@/db/use-db-version';
import { PyramidCard } from '@/features/stats/pyramid-view';
import { space } from '@/theme';

/** Boulders sent per grade under the max (docs/screens.md S12, "Pyramid"). */
export function BoulderPyramid({ date }: { date: string }) {
  const [period, setPeriod] = useState<PyramidPeriod>('12m');
  const { pyramid } = useDbQuery(() => getPyramid(date, period), `pyramid:${date}:${period}`);
  return (
    <View style={styles.root}>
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
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space[3] },
  centered: { textAlign: 'center' },
});
