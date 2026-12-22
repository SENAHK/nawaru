import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ProfileButton } from '@/components/avatar';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { Screen } from '@/components/screen';
import { periodAt, periodIndex } from '@/features/calendar/period';
import { SwipePager } from '@/features/calendar/swipe-pager';
import { ActivityWeek } from '@/features/coaching/activity-week';
import { cachedClients, listSince, loadClients } from '@/features/coaching/client-data';
import { RemoteState } from '@/features/coaching/client-parts';
import { useRemote } from '@/features/coaching/use-remote';
import { today } from '@/lib/dates';
import { formatWeekRange } from '@/lib/format';
import { space } from '@/theme';

// C0 Activity, home of the coach space (docs/screens.md): the week of every
// client. Swiped week by week like the athlete's calendar.
export default function ActivityScreen() {
  const [index, setIndex] = useState(() => periodIndex('week', today()));
  // Jumping (not a swipe) starts the pager again there.
  const [jumps, setJumps] = useState(0);
  const jumpTo = (next: number) => {
    setIndex(next);
    setJumps((count) => count + 1);
  };
  const { from, to } = periodAt('week', index);
  // Grows when going further back, and stays: coming forward again loads nothing.
  const [since, setSince] = useState(() => listSince(from));
  if (listSince(from) < since) setSince(listSince(from));
  const clients = useRemote(() => loadClients(since), { key: since, initial: cachedClients });

  return (
    <Screen scroll title={formatWeekRange(from, to)} headerLeft={<ProfileButton />} style={styles.content}>
      <RemoteState remote={clients} />
      {clients.data?.length === 0 ? (
        <Card>
          <EmptyState illustration="chalk" title="No clients yet" text="Their training shows up here once they join you." />
          <Button title="Invite a client" onPress={() => router.navigate('/coach/clients')} />
        </Card>
      ) : clients.data ? (
        <>
          <View style={styles.today}>
            <Button
              title="Today"
              variant="secondary"
              onPress={() => jumpTo(periodIndex('week', today()))}
              // Screen readers cannot drag the pages.
              accessibilityActions={[
                { name: 'previous', label: 'Previous week' },
                { name: 'next', label: 'Next week' },
              ]}
              onAccessibilityAction={({ nativeEvent }) => jumpTo(index + (nativeEvent.actionName === 'next' ? 1 : -1))}
            />
          </View>
          <SwipePager
            key={jumps}
            index={index}
            onChange={setIndex}
            renderPage={(page) => <ActivityWeek monday={periodAt('week', page).from} clients={clients.data ?? []} />}
          />
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space[4], paddingTop: space[2] },
  today: { alignItems: 'center' },
});
