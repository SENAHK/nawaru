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
import { plural } from '@/features/coaching/client-parts';
import { draftBox, useDraftEdits } from '@/features/coaching/drafts';
import { useRemote } from '@/features/coaching/use-remote';
import { toCalendarDate } from '@/lib/dates';
import { formatShortDate } from '@/lib/format';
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

/** Programs not sent yet; without a client, or for one of them. */
function Drafts({ clients }: { clients: ClientPrograms[] | null }) {
  const { colors } = useTheme();
  // The editor saves its last change as it closes, maybe after this list loaded.
  const edits = useDraftEdits();
  const drafts = useRemote(draftBox.list, { key: String(edits) });
  const clientName = (athleteId: string | null) =>
    clients?.find((client) => client.athleteId === athleteId)?.name ?? (athleteId && !clients ? 'Client' : 'No client yet');

  return (
    <View style={styles.section}>
      <SectionTitle>Drafts</SectionTitle>
      {drafts.error ? (
        <Card style={styles.card}>
          <AppText color="danger">{drafts.error}</AppText>
          <Button title="Try again" variant="secondary" onPress={drafts.reload} />
        </Card>
      ) : !drafts.data ? (
        <ActivityIndicator color={colors.accent} />
      ) : drafts.data.length === 0 ? (
        <AppText color="textSecondary">
          Work on several ideas at once. Clients see a program only once you send it.
        </AppText>
      ) : (
        drafts.data.map(({ id, content, athlete_account_id: athleteId, updated_at: updatedAt }) => (
          <ListItem
            key={id}
            title={content.name.trim() || 'Untitled draft'}
            subtitle={[
              clientName(athleteId),
              plural(content.weeks, 'week'),
              plural(content.sessions.length, 'session'),
            ].join(' · ')}
            meta={formatShortDate(toCalendarDate(new Date(updatedAt)))}
            onPress={() => router.push({ pathname: '/coaching/draft', params: { draftId: id } })}
          />
        ))
      )}
      <Button title="New draft" variant="secondary" onPress={() => router.push('/coaching/draft')} />
    </View>
  );
}

// C2 Programs of the coach space (docs/screens.md): the coach's drafts, then
// the programs sent to clients, grouped by client. Online only.
export default function CoachProgramsScreen() {
  const { colors } = useTheme();
  const remote = useRemote(loadPrograms);

  return (
    <Screen scroll title="Programs" headerLeft={<ProfileButton />} style={styles.content}>
      <Drafts clients={remote.data} />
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
          text="Invite a client from the Clients tab, then send them a program from here."
        />
      ) : (
        remote.data.map((client) => (
          <View key={client.athleteId} style={styles.section}>
            <SectionTitle>{client.name}</SectionTitle>
            {client.programs.map((program) => (
              <ListItem
                key={program.id}
                title={program.name}
                subtitle={plural(program.weeks, 'week')}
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
                router.push({ pathname: '/coaching/draft', params: { athleteId: client.athleteId } })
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
