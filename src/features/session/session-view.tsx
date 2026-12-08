import { DatePicker, Host } from '@expo/ui/swift-ui';
import { router } from 'expo-router';
import { Check, CircleDashed, Plus, Trash2 } from 'lucide-react-native';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { celebrate } from '@/components/celebration';
import { EmptyState } from '@/components/empty-state';
import { Enter } from '@/components/enter';
import { IconButton } from '@/components/icon-button';
import { Screen, ScreenHalo, useManualHeaderPadding } from '@/components/screen';
import { ScreenFooter, useFooterSpace } from '@/components/screen-footer';
import { showToast } from '@/components/toast';
import {
  deleteWorkout,
  ensureWorkout,
  findExerciseLog,
  finishWorkout,
  getActiveWorkout,
  setPerformedOn,
  startWorkout,
  type SessionItem,
  type SessionSummary,
} from '@/db/queries/schedule';
import { useDbQuery } from '@/db/use-db-version';
import { FloatingSessionBar } from '@/features/session/session-bar';
import { closeSession, getSession, useSession } from '@/features/timer/store';
import { parseCalendarDate, toCalendarDate, today } from '@/lib/dates';
import { formatDate } from '@/lib/format';
import { border, opacity, radius, size, space, useTheme } from '@/theme';

import { ExerciseLine, SessionOrigin, StatusBadge } from './session-parts';

const confirm = (title: string, action: string, onConfirm: () => void) =>
  Alert.alert(title, undefined, [
    { text: 'Cancel', style: 'cancel' },
    { text: action, onPress: onConfirm },
  ]);

// S3 Session: same screen for a planned session and a free workout
// (docs/screens.md).
export function SessionView({ session }: { session: SessionSummary | null }) {
  const { colors, scheme } = useTheme();
  // The tab bar's session bar is hidden here: show the running timer, or
  // another workout in progress, above the footer.
  const timerSession = useSession();
  const activeWorkout = useDbQuery(getActiveWorkout, 'active-workout');
  const barWorkout = activeWorkout?.workoutId !== session?.workoutId ? activeWorkout : null;
  const hasBar = timerSession?.timer != null || barWorkout != null;
  const hasActions = session?.status !== 'done';
  // Always floating: switching from the native toolbar to the floating
  // footer when the bar appears left the button stuck at the top on iOS.
  const footerSpace = useFooterSpace(true, (hasBar ? 1 : 0) + (hasActions ? 1 : 0));
  const headerPadding = useManualHeaderPadding();

  if (!session) {
    return (
      <Screen>
        <EmptyState illustration="hold" title="Session not found" />
      </Screen>
    );
  }

  const { status } = session;
  const future = session.scheduledDate > today();
  const notLogged = session.items.filter((item) => item.state === 'todo').length;

  /** The workout is created on first use, with one log per prescription. */
  const workoutId = (start: boolean): string | null =>
    session.scheduledSessionId ? ensureWorkout(session.scheduledSessionId, start) : session.workoutId;

  const openExercise = (item: SessionItem, withTimer: boolean) => {
    const run = () => {
      const id = workoutId(false);
      if (!id) return;
      // Before the workout exists, items are prescriptions: find the log just created for this one.
      const exerciseLogId = item.exerciseLogId ?? findExerciseLog(id, item.key);
      if (!exerciseLogId) return;
      router.push({
        pathname: '/log/[exerciseLogId]',
        params: { exerciseLogId, ...(withTimer ? { autostart: '1' } : {}) },
      });
    };
    if (future && !session.workoutId) confirm('Log this session early?', 'Log', run);
    else run();
  };

  const start = () => {
    const begin = () => {
      const id = workoutId(true);
      if (id) startWorkout(id);
    };
    if (future) confirm('Log this session early?', 'Start', begin);
    else begin();
  };

  const finish = () => {
    const end = () => {
      const id = workoutId(false);
      if (id) finishWorkout(id);
      router.back();
      showToast('Session saved');
      celebrate();
    };
    if (notLogged > 0) {
      confirm(
        `${notLogged} ${notLogged === 1 ? 'exercise' : 'exercises'} not logged. Finish anyway?`,
        'Finish',
        end,
      );
    } else end();
  };

  const addExercise = () => {
    const open = () =>
      router.push({
        pathname: '/add-exercise',
        params: session.workoutId
          ? { workoutId: session.workoutId }
          : { scheduledSessionId: session.scheduledSessionId ?? undefined },
      });
    if (future && !session.workoutId) confirm('Log this session early?', 'Log', open);
    else open();
  };

  const remove = () => {
    const { workoutId: id } = session;
    if (!id) return;
    Alert.alert(
      'Delete log?',
      'The exercises and sets logged in this session will be deleted. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete log',
          style: 'destructive',
          onPress: () => {
            // A timer left running on one of these exercises goes too.
            const running = getSession();
            if (running && session.items.some((item) => item.exerciseLogId === running.exerciseLogId)) {
              closeSession();
            }
            deleteWorkout(id);
            // A free session no longer exists; a planned one goes back to planned or missed.
            if (!session.scheduledSessionId) router.back();
          },
        },
      ],
    );
  };

  return (
    <Screen
      headerRight={
        session.workoutId ? (
          <IconButton icon={Trash2} label="Delete log" variant="plain" onPress={remove} />
        ) : undefined
      }
      ownScroll>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: headerPadding, paddingBottom: footerSpace }}>
        <ScreenHalo />
        <View style={styles.content}>
        <View style={styles.heading}>
          <View style={styles.row}>
            <SessionOrigin session={session} />
            <StatusBadge status={status} date={session.scheduledDate} />
          </View>
          <View style={[styles.row, styles.centeredRow]}>
            <AppText variant="title1" accessibilityRole="header" style={styles.centered}>
              {session.title}
            </AppText>
            {session.isTest ? <Badge variant="test" label="Test" /> : null}
          </View>
          <AppText variant="bodySm" color="textSecondary" style={styles.centered}>
            {session.program
              ? `Planned ${formatDate(session.scheduledDate)} · by ${session.program.author}`
              : formatDate(session.scheduledDate)}
          </AppText>
        </View>

        {session.workoutId && session.performedOn ? (
          <View style={[styles.performed, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <AppText color="textSecondary" style={styles.performedLabel}>
              Performed on
            </AppText>
            <Host matchContents colorScheme={scheme}>
              <DatePicker
                selection={parseCalendarDate(session.performedOn)}
                range={{ end: new Date() }}
                displayedComponents={['date']}
                onDateChange={(date) => {
                  if (session.workoutId) setPerformedOn(session.workoutId, toCalendarDate(date));
                }}
              />
            </Host>
          </View>
        ) : null}

        {session.items.map((item, index) => (
          <Enter key={item.key} index={index}>
          {/* A finished exercise steps back, the ones left to do stand out. */}
          <Card style={item.state === 'done' ? styles.done : undefined}>
            <ExerciseLine item={item} linked />
            {item.isTest ? <Badge variant="test" label="Test" /> : null}
            {item.note ? (
              <AppText variant="bodySm" color="textSecondary" style={styles.note}>
                {item.note}
              </AppText>
            ) : null}
            <View style={styles.row}>
              <View style={styles.state}>
                {item.state === 'done' ? (
                  <>
                    <Check size={size.icon.md} strokeWidth={size.iconStroke} color={colors.success} />
                    <AppText variant="bodyStrong" color="success">
                      Done
                    </AppText>
                  </>
                ) : item.state === 'partial' ? (
                  <>
                    <CircleDashed size={size.icon.md} strokeWidth={size.iconStroke} color={colors.info} />
                    <AppText variant="bodyStrong" color="info">
                      Partial
                    </AppText>
                  </>
                ) : null}
              </View>
              {item.state === 'todo' ? (
                <>
                  <Button title="Log" variant="ghost" onPress={() => openExercise(item, false)} />
                  <Button title="Start" variant="secondary" onPress={() => openExercise(item, true)} />
                </>
              ) : (
                <Button title="Edit" variant="ghost" onPress={() => openExercise(item, false)} />
              )}
            </View>
          </Card>
          </Enter>
        ))}

        {session.items.length === 0 ? (
          <AppText color="textSecondary" style={styles.centered}>
            No exercises in this session.
          </AppText>
        ) : null}

        <Button title="Add exercise" variant="secondary" icon={Plus} onPress={addExercise} />
        </View>
      </ScrollView>

      {hasActions || hasBar ? (
        <ScreenFooter
          floating
          accessory={
            hasBar ? <FloatingSessionBar session={timerSession} workout={barWorkout} /> : undefined
          }
          actions={
            !hasActions
              ? []
              : [
                  status === 'in_progress'
                    ? { title: 'Finish session', onPress: finish, primary: true }
                    : { title: 'Start session', onPress: start, primary: true },
                ]
          }
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: space[4], gap: space[3] },
  heading: { gap: space[2], paddingBottom: space[3] },
  centered: { textAlign: 'center' },
  centeredRow: { justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  state: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[1] },
  note: { fontStyle: 'italic' },
  done: { opacity: opacity.muted },
  performed: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    paddingVertical: space[2],
    paddingHorizontal: space[3],
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    borderWidth: border.hairline,
  },
  performedLabel: { flex: 1 },
});
