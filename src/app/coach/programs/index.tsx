import { router } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { ProfileButton } from '@/components/avatar';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { ListItem } from '@/components/list-item';
import { Screen } from '@/components/screen';
import { SectionTitle } from '@/components/section-title';
import { listCoachClients, pullClient } from '@/features/coaching/api';
import { useRemote } from '@/features/coaching/use-remote';
import { space, useTheme } from '@/theme';

type ClientPrograms = {
  athleteId: string;
  name: string;
  programs: { id: string; name: string; weeks: number }[];
};

/** Every active client with the programs this coach wrote for them. */
async function loadPrograms(): Promise<ClientPrograms[]> {
  const clients = (await listCoachClients()).filter((client) => client.status === 'active');
  return Promise.all(
    clients.map(async (client) => {
      const { rows } = await pullClient(client.athlete_account_id);
      const programs = rows
        .filter((row) => row.t === 'program' && row.r.deleted_at == null)
        .map((row) => ({
          id: String(row.r.id),
          name: String(row.r.name),
          weeks: Math.ceil(Number(row.r.duration_days) / 7),
        }));
      return { athleteId: client.athlete_account_id, name: client.athlete_name ?? 'Client', programs };
    }),
  );
}

// C2 Programs of the coach space (docs/screens.md): programs written for
// clients, grouped by client. Online only.
export default function CoachProgramsScreen() {
  const { colors } = useTheme();
  const remote = useRemote(loadPrograms);

  return (
    <Screen scroll title="Programs" headerLeft={<ProfileButton />} style={styles.content}>
      {remote.loading && !remote.data ? (
        <ActivityIndicator color={colors.accent} />
      ) : remote.error ? (
        <Card style={styles.card}>
          <AppText color="danger">{remote.error}</AppText>
          <Button title="Try again" variant="secondary" onPress={remote.reload} />
        </Card>
      ) : !remote.data || remote.data.length === 0 ? (
        <EmptyState
          illustration="chalk"
          title="No clients yet"
          text="Invite a client from the Clients tab, then write their programs here."
        />
      ) : (
        remote.data.map((client) => (
          <View key={client.athleteId} style={styles.section}>
            <SectionTitle>{client.name}</SectionTitle>
            {client.programs.map((program) => (
              <ListItem
                key={program.id}
                title={program.name}
                subtitle={`${program.weeks} week${program.weeks === 1 ? '' : 's'}`}
                onPress={() =>
                  router.push({
                    pathname: '/coaching/program',
                    params: { athleteId: client.athleteId, programId: program.id },
                  })
                }
              />
            ))}
            <Button
              title={`New program for ${client.name}`}
              variant="secondary"
              onPress={() =>
                router.push({ pathname: '/coaching/program', params: { athleteId: client.athleteId } })
              }
            />
          </View>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space[6], paddingTop: space[2] },
  section: { gap: space[2] },
  card: { gap: space[4] },
});
