import { useLocalSearchParams } from 'expo-router';
import { StyleSheet } from 'react-native';

import { AppText } from '@/components/app-text';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { Screen } from '@/components/screen';
import { cachedClient, loadClient } from '@/features/coaching/client-data';
import { DoneSessionRow, RemoteState } from '@/features/coaching/client-parts';
import { ExerciseLogCard } from '@/features/coaching/exercise-log-card';
import { plannedSets, previousSession, type ClientHistory, type ClientSession } from '@/features/coaching/history';
import { useRemote } from '@/features/coaching/use-remote';
import { formatMinutes, formatNumber } from '@/features/stats/format';
import { StatSection, StatTile, TileGrid } from '@/features/stats/stat-blocks';
import { formatDate } from '@/lib/format';
import { space } from '@/theme';

// S19 Session log of a client (docs/screens.md): read only, online only.
export default function ClientLogScreen() {
  const { athleteId, workoutId } = useLocalSearchParams<{ athleteId: string; workoutId: string }>();
  const remote = useRemote(() => loadClient(athleteId), { initial: () => cachedClient(athleteId) });
  const history = remote.data?.history;
  const session = history?.sessions.find((item) => item.workoutId === workoutId);
  return (
    <Screen scroll title="Session log" style={styles.content}>
      <RemoteState remote={remote} />
      {remote.data && history && session ? (
        <Body athleteId={athleteId} name={remote.data.name} history={history} session={session} />
      ) : remote.data && !remote.loading ? (
        <Card>
          <EmptyState illustration="hold" title="Session not found" text={remote.data.error ?? 'It may have been removed.'} />
        </Card>
      ) : null}
    </Screen>
  );
}

function Body({
  athleteId,
  name,
  history,
  session,
}: {
  athleteId: string;
  name: string;
  history: ClientHistory;
  session: ClientSession;
}) {
  const { result, program } = session;
  const previous = previousSession(history, session);
  const planned = program ? plannedSets(session) : 0;
  const moved = program && session.scheduledDate !== session.date;
  return (
    <>
      <AppText variant="title1" accessibilityRole="header" style={styles.centered}>
        {session.title}
      </AppText>
      <AppText color="textSecondary" style={styles.centered}>
        {[
          name,
          formatDate(session.date),
          program ? `${program.name}, week ${program.week}` : null,
          moved ? `planned ${formatDate(session.scheduledDate)}` : null,
          session.status === 'in_progress' ? 'in progress' : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </AppText>

      {result ? (
        <TileGrid>
          <StatTile label="Load" value={formatNumber(result.load)} detail={result.rpe == null ? 'No effort logged: RPE 6 assumed' : 'minutes × RPE'} />
          <StatTile label="Duration" value={formatMinutes(result.minutes)} />
          <StatTile label="Effort" value={result.rpe != null ? `RPE ${formatNumber(Math.round(result.rpe * 10) / 10)}` : '–'} />
          <StatTile
            label="Sets"
            value={planned > 0 ? `${formatNumber(result.sets)} / ${formatNumber(planned)}` : formatNumber(result.sets)}
            detail={planned > 0 ? 'done / planned' : null}
          />
        </TileGrid>
      ) : null}

      {session.note ? (
        <Card>
          <AppText variant="label" color="textSecondary">
            Note from {name}
          </AppText>
          <AppText>{session.note}</AppText>
        </Card>
      ) : null}

      <StatSection title="Exercises">
        {session.logs.map((log) => (
          <ExerciseLogCard key={log.id} log={log} />
        ))}
      </StatSection>

      {previous ? (
        <StatSection title="Last time">
          <DoneSessionRow athleteId={athleteId} session={previous} />
        </StatSection>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  content: { gap: space[3], paddingTop: space[2] },
  centered: { textAlign: 'center' },
});
