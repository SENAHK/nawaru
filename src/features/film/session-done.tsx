import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { EmptyState } from '@/components/empty-state';
import { Enter } from '@/components/enter';
import { reopenWorkout } from '@/db/queries/schedule';
import { useDbQuery } from '@/db/use-db-version';
import { isLogged } from '@/features/schedule/schedule';
import { formatDate } from '@/lib/format';
import { useToday } from '@/lib/use-today';
import { space, useTheme } from '@/theme';

import { CutText } from './cut-text';
import type { Figure } from './figures';
import { Chevron, Figures, FilmButton, FilmCard, Mono, SessionRing, useFilm, WeekBar } from './parts';
import { getSessionRecap } from './recap';

const RING = 236;

export function SessionDone({ workoutId }: { workoutId: string }) {
  const { colors, film } = useTheme();
  const insets = useSafeAreaInsets();
  const date = useToday();
  const recap = useDbQuery(() => getSessionRecap(workoutId, date), `recap:${workoutId}:${date}`);
  // The theme can change under an open screen.
  if (!recap || !film) {
    return (
      <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
        <EmptyState title="Session done" />
        <View style={[styles.footer, { paddingBottom: insets.bottom + space[4] }]}>
          <FilmButton title="Done" onPress={() => router.dismissAll()} style={styles.flex} />
        </View>
      </View>
    );
  }

  const { session, sets, climbingMinutes, rpe, records, program } = recap;
  const { items } = session;
  const left = items.filter((item) => item.state === 'todo');
  const notDone = items.filter((item) => !isLogged(item));
  const doneCount = items.length - notDone.length;
  const full = notDone.length === 0;
  const figures: Figure[] = [
    { label: 'Sets', value: String(sets) },
    ...(climbingMinutes > 0 ? [{ label: 'Climbing', value: String(climbingMinutes), unit: 'min' }] : []),
    ...(!full || climbingMinutes === 0 ? [{ label: 'Exercises', value: String(doneCount) }] : []),
    ...(rpe != null ? [{ label: 'Effort', value: String(Math.round(rpe * 2) / 2), unit: 'RPE' }] : []),
  ].slice(0, 4);

  const toSession = () =>
    session.scheduledSessionId
      ? router.dismissTo({
          pathname: '/session/[scheduledSessionId]',
          params: { scheduledSessionId: session.scheduledSessionId },
        })
      : router.dismissTo({ pathname: '/workout/[workoutId]', params: { workoutId } });
  const resume = () => {
    reopenWorkout(workoutId);
    toSession();
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space[6] }]}>
        <Enter style={styles.ring}>
          <SessionRing items={items} diameter={RING} glow={full} accessibilityLabel={`${doneCount} of ${items.length} exercises done`}>
            <CutText height={76} maxWidth={RING - 76} label="">
              {`${doneCount}/${items.length}`}
            </CutText>
          </SessionRing>
        </Enter>
        <View style={styles.heading}>
          <AppText variant="title1" accessibilityRole="header">
            {left.length === 0 ? 'Session done' : 'Session finished'}
          </AppText>
          <AppText variant="label" color="textSecondary">
            {session.title}, {formatDate(session.performedOn ?? session.scheduledDate)}
          </AppText>
        </View>

        <Enter index={1} style={styles.cards}>
          <FilmCard>
            <Figures figures={figures} height={36} />
          </FilmCard>

          {records.length > 0 ? (
            <FilmCard>
              <NewBest />
              {records.map((record) => (
                <View key={record.exerciseId} style={styles.record}>
                  <AppText variant="bodyStrong" style={styles.flex}>
                    {record.name}
                  </AppText>
                  <Mono strong size={17}>
                    {record.load}
                  </Mono>
                </View>
              ))}
            </FilmCard>
          ) : null}

          {notDone.length > 0 ? (
            <FilmCard
              accessibilityLabel={`Not done: ${notDone.map((item) => item.name).join(', ')}. Opens the session`}
              onPress={toSession}
              style={styles.row}>
              <View style={styles.flex}>
                <AppText variant="label" color="textSecondary">
                  Not done
                </AppText>
                <AppText variant="bodyStrong" numberOfLines={2}>
                  {notDone.map((item) => item.name).join(', ')}
                </AppText>
              </View>
              <Chevron />
            </FilmCard>
          ) : null}

          {program ? (
            <FilmCard style={styles.program}>
              <View style={styles.line}>
                <AppText variant="title3">Program, {program.percent}%</AppText>
                <AppText variant="label" color="textSecondary">
                  {program.nextDate ? `Next ${formatDate(program.nextDate)}` : program.upcoming}
                </AppText>
              </View>
              <WeekBar weeks={program.weeks} />
            </FilmCard>
          ) : null}
        </Enter>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + space[3] }]}>
        {left.length === 0 ? (
          <FilmButton look="card" title="Review" onPress={toSession} style={styles.flex} />
        ) : (
          <FilmButton look="card" title="Resume" onPress={resume} style={styles.flex} />
        )}
        <FilmButton title="Done" onPress={() => router.dismissAll()} style={styles.flex} />
      </View>
    </View>
  );
}

function NewBest() {
  const film = useFilm();
  return (
    <View style={[styles.best, { backgroundColor: film.lemon }]}>
      <AppText variant="label" style={{ color: film.ink }}>
        New best
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  content: { paddingHorizontal: space[4], paddingBottom: space[4] },
  ring: { alignItems: 'center' },
  heading: { alignItems: 'center', gap: space[1], marginTop: space[3], marginBottom: space[5] },
  cards: { gap: space[2] },
  row: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: space[3] },
  record: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: space[3] },
  best: { alignSelf: 'flex-start', paddingHorizontal: 7, borderRadius: 6, marginBottom: 3 },
  program: { gap: space[3] },
  line: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  footer: { flexDirection: 'row', gap: space[2], paddingHorizontal: space[4], paddingTop: space[2] },
});
