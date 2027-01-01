import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { ProfileButton } from '@/components/avatar';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { IconButton } from '@/components/icon-button';
import { Screen } from '@/components/screen';
import { listCoachClients, pullClient } from '@/features/coaching/api';
import { sentPrograms, type SentProgram } from '@/features/coaching/compare';
import { ProgramRow, Rows } from '@/features/coaching/compare-parts';
import type { DraftRecord } from '@/features/coaching/draft-box';
import { draftBox, isOwnDraft, useDraftEdits } from '@/features/coaching/drafts';
import { NewDraftSheet, programFacts } from '@/features/coaching/new-draft-sheet';
import { ProgramTimeline } from '@/features/coaching/program-timeline';
import { useRemote } from '@/features/coaching/use-remote';
import { FilmButton, FilmCard, SectionHead } from '@/features/film/parts';
import { today } from '@/lib/dates';
import { formatShortDate } from '@/lib/format';
import { space, useTheme } from '@/theme';

type ClientPrograms = { athleteId: string; name: string; programs: SentProgram[] };

/** Every active client with the programs this coach wrote for them. */
async function loadPrograms(): Promise<ClientPrograms[]> {
  const clients = (await listCoachClients()).filter((client) => client.status === 'active');
  return Promise.all(
    clients.map(async (client) => {
      const { rows } = await pullClient(client.athlete_account_id);
      return {
        athleteId: client.athlete_account_id,
        name: client.athlete_name ?? 'Client',
        programs: sentPrograms(rows, today()),
      };
    }),
  );
}

const openDraft = (draftId: string) => router.push({ pathname: '/coaching/draft', params: { draftId } });

const draftRow = ({ id, content }: DraftRecord) => (
  <ProgramRow
    key={id}
    name={content.name.trim() || 'Untitled draft'}
    phase="draft"
    info={content.sessions.length > 0 ? programFacts(content) : 'No session yet'}
    onPress={() => openDraft(id)}
  />
);

/** "until 10 Jan", "from 11 Jan", "19 Oct to 29 Nov". */
function period({ phase, start, end }: SentProgram): string {
  if (phase === 'now') return `until ${formatShortDate(end)}`;
  if (phase === 'next') return `from ${formatShortDate(start)}`;
  return `${formatShortDate(start)} to ${formatShortDate(end)}`;
}

function ClientSection({ client, drafts }: { client: ClientPrograms; drafts: DraftRecord[] }) {
  const [adding, setAdding] = useState(false);
  const { athleteId, name, programs } = client;
  const now = programs.find(({ phase }) => phase === 'now');
  const count = programs.length + drafts.length;
  return (
    <View>
      <SectionHead title={name} note={now ? `Week ${now.week} of ${now.weeks}` : undefined} />
      {count > 0 ? (
        <FilmCard style={styles.programs}>
          <ProgramTimeline programs={programs} drafts={drafts.map(({ content }) => content)} />
          <Rows>
            {[
              ...drafts.map(draftRow),
              ...programs.map((program) => (
                <ProgramRow
                  key={program.id}
                  name={program.name}
                  phase={program.phase}
                  info={`${programFacts(program.content)}, ${period(program)}`}
                  onPress={() => router.push({ pathname: '/coaching/program', params: { athleteId, programId: program.id } })}
                />
              )),
            ]}
          </Rows>
        </FilmCard>
      ) : null}
      <FilmButton
        look="quiet"
        icon={Plus}
        title={`New draft for ${name}`}
        onPress={() => (count > 0 ? setAdding(true) : router.push({ pathname: '/coaching/draft', params: { athleteId } }))}
      />
      <NewDraftSheet
        visible={adding}
        onClose={() => setAdding(false)}
        athleteId={athleteId}
        title={`New draft for ${name}`}
        editor={(draftId) => ({ pathname: '/coaching/draft', params: draftId ? { draftId } : { athleteId } })}
        programs={programs}
        drafts={drafts}
      />
    </View>
  );
}

// C2 Programs of the coach space (docs/screens.md): one section per client
// with their drafts and programs, then the drafts without a client. Online only.
export default function CoachProgramsScreen() {
  const { colors } = useTheme();
  const remote = useRemote(loadPrograms);
  // The editor saves its last change as it closes, maybe after this list loaded.
  const edits = useDraftEdits();
  const stored = useRemote(draftBox.list, { key: String(edits) });
  const clients = remote.data;
  // The coach's own training is written in the athlete space.
  const drafts = (stored.data ?? []).filter((record) => !isOwnDraft(record));
  // Until the clients are known, and for a client no longer coached, drafts show on their own.
  const loose = drafts.filter((record) => !clients?.some(({ athleteId }) => athleteId === record.athlete_account_id));
  const waiting = (remote.loading && !clients) || (stored.loading && !stored.data);

  return (
    <Screen
      scroll
      title="Programs"
      headerLeft={<ProfileButton />}
      headerRight={<IconButton icon={Plus} label="New draft without a client" variant="plain" onPress={() => router.push('/coaching/draft')} />}
      style={styles.content}>
      {[remote, stored].map(({ error, reload }, index) =>
        error ? (
          <Card key={index} style={styles.card}>
            <AppText color="danger">{error}</AppText>
            <Button title="Try again" variant="secondary" onPress={reload} />
          </Card>
        ) : null,
      )}
      {clients?.map((client) => (
        <ClientSection
          key={client.athleteId}
          client={client}
          drafts={drafts.filter((record) => record.athlete_account_id === client.athleteId)}
        />
      ))}
      {waiting ? <ActivityIndicator color={colors.accent} /> : null}
      {loose.length > 0 && !(remote.loading && !clients) ? (
        <View>
          <SectionHead title="Ideas" note="No client yet" />
          <FilmCard style={styles.programs}>
            <Rows>{loose.map(draftRow)}</Rows>
          </FilmCard>
        </View>
      ) : null}
      {clients?.length === 0 ? (
        <EmptyState
          illustration="chalk"
          title="No clients yet"
          text="Invite a client from the Clients tab, then send them a program from here. Until then, keep your ideas as drafts."
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space[5], paddingTop: space[2] },
  card: { gap: space[4] },
  programs: { paddingVertical: space[1] },
});
