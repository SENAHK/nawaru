import { router, useLocalSearchParams } from 'expo-router';
import { Ellipsis } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, StyleSheet } from 'react-native';

import { IconButton } from '@/components/icon-button';
import { Screen } from '@/components/screen';
import { SegmentedControl } from '@/components/segmented-control';
import { showToast } from '@/components/toast';
import { endCoachLink } from '@/features/coaching/api';
import { cachedClient, loadClient } from '@/features/coaching/client-data';
import { ClientOverview } from '@/features/coaching/client-overview';
import { RemoteState } from '@/features/coaching/client-parts';
import { ClientProgress } from '@/features/coaching/client-progress';
import { ClientSessions } from '@/features/coaching/client-sessions';
import { useRemote } from '@/features/coaching/use-remote';
import { space } from '@/theme';

type Section = 'overview' | 'sessions' | 'progress';

// S16 Client (docs/screens.md): a client's week, load, sessions, progress and
// programs, online only.
export default function ClientScreen() {
  const { athleteId, section: opened } = useLocalSearchParams<{ athleteId: string; section?: string }>();
  const remote = useRemote(() => loadClient(athleteId), { initial: () => cachedClient(athleteId) });
  const [section, setSection] = useState<Section>(opened === 'sessions' ? 'sessions' : 'overview');
  const client = remote.data;
  const name = client?.name ?? 'Client';

  const end = async () => {
    if (!client) return;
    try {
      await endCoachLink(client.link.link_id);
      showToast(`You no longer coach ${name}`);
      router.back();
    } catch (failure) {
      Alert.alert('Could not stop', failure instanceof Error ? failure.message : String(failure));
    }
  };

  const confirmEnd = () =>
    Alert.alert(
      `Stop coaching ${name}?`,
      'Your programs stay in their app, but you can no longer see or change them, nor see their training.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Stop', style: 'destructive', onPress: end },
      ],
    );

  const options = () =>
    Alert.alert(name, undefined, [
      { text: 'Stop coaching', style: 'destructive', onPress: confirmEnd },
      { text: 'Cancel', style: 'cancel' },
    ]);

  return (
    <Screen
      scroll
      title={name}
      headerRight={
        client ? <IconButton icon={Ellipsis} label="Client options" variant="plain" onPress={options} /> : undefined
      }
      style={styles.content}>
      <RemoteState remote={remote} />
      {client ? (
        <>
          <SegmentedControl
            options={[
              { value: 'overview', label: 'Overview' },
              { value: 'sessions', label: 'Sessions' },
              { value: 'progress', label: 'Progress' },
            ]}
            value={section}
            onChange={setSection}
          />
          {section === 'overview' ? (
            <ClientOverview client={client} onOpenSessions={() => setSection('sessions')} />
          ) : section === 'sessions' ? (
            <ClientSessions client={client} />
          ) : (
            <ClientProgress client={client} />
          )}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space[4], paddingTop: space[2] },
});
