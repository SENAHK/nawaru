import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { ListItem } from '@/components/list-item';
import { Screen } from '@/components/screen';
import { SectionTitle } from '@/components/section-title';
import { showToast } from '@/components/toast';
import { endCoachLink, listCoachClients, pullClient } from '@/features/coaching/api';
import { useRemote } from '@/features/coaching/use-remote';
import { space, useTheme } from '@/theme';

type ClientProgram = { id: string; name: string; weeks: number; deleted: boolean };

/** The client and the programs this coach wrote for them. */
async function loadClient(athleteId: string) {
  const [clients, { rows }] = await Promise.all([listCoachClients(), pullClient(athleteId)]);
  const client = clients.find((entry) => entry.athlete_account_id === athleteId && entry.status === 'active');
  const programs: ClientProgram[] = rows
    .filter((row) => row.t === 'program')
    .map((row) => ({
      id: String(row.r.id),
      name: String(row.r.name),
      weeks: Math.ceil(Number(row.r.duration_days) / 7),
      deleted: row.r.deleted_at != null,
    }))
    .filter((program) => !program.deleted);
  return { client, programs };
}

// S16 Client (docs/screens.md): a client's programs, online only.
export default function ClientScreen() {
  const { colors } = useTheme();
  const { athleteId } = useLocalSearchParams<{ athleteId: string }>();
  const remote = useRemote(() => loadClient(athleteId));
  const client = remote.data?.client;
  const name = client?.athlete_name ?? 'Client';

  const end = () => {
    if (!client) return;
    Alert.alert(
      `Stop coaching ${name}?`,
      'Your programs stay in their app, but you can no longer see or change them.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Stop',
          style: 'destructive',
          onPress: async () => {
            try {
              await endCoachLink(client.link_id);
              showToast(`You no longer coach ${name}`);
              router.back();
            } catch (failure) {
              Alert.alert('Could not stop', failure instanceof Error ? failure.message : String(failure));
            }
          },
        },
      ],
    );
  };

  return (
    <Screen scroll title={name} style={styles.content}>
      {remote.loading && !remote.data ? (
        <ActivityIndicator color={colors.accent} />
      ) : remote.error ? (
        <Card style={styles.card}>
          <AppText color="danger">{remote.error}</AppText>
          <Button title="Try again" variant="secondary" onPress={remote.reload} />
        </Card>
      ) : (
        <>
          <View style={styles.section}>
            <SectionTitle>Programs</SectionTitle>
            {remote.data && remote.data.programs.length > 0 ? (
              remote.data.programs.map((program) => (
                <ListItem
                  key={program.id}
                  title={program.name}
                  subtitle={`${program.weeks} week${program.weeks === 1 ? '' : 's'}`}
                  onPress={() =>
                    router.push({ pathname: '/coaching/program', params: { athleteId, programId: program.id } })
                  }
                />
              ))
            ) : (
              <EmptyState illustration="chalk" title="No programs yet" text="Programs you write for this client show up here." />
            )}
            {client ? (
              <Button
                title="New program"
                onPress={() => router.push({ pathname: '/coaching/program', params: { athleteId } })}
              />
            ) : null}
          </View>
          {client ? <Button title="Stop coaching" variant="destructive" onPress={end} /> : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space[6], paddingTop: space[2] },
  section: { gap: space[2] },
  card: { gap: space[4] },
});
