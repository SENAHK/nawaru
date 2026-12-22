import { DatePicker, Host } from '@expo/ui/swift-ui';
import { router } from 'expo-router';
import { Check, CircleDashed, Plus, Trash2 } from 'lucide-react-native';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { Enter } from '@/components/enter';
import { IconButton } from '@/components/icon-button';
import { Screen, ScreenHalo, useManualHeaderPadding } from '@/components/screen';
import { ScreenFooter, useFooterSpace } from '@/components/screen-footer';
import {
  deleteWorkout,
  setPerformedOn,
  type SessionSummary,
} from '@/db/queries/schedule';
import { FloatingSessionBar } from '@/features/session/session-bar';
import { closeSession, getSession, useSession } from '@/features/timer/store';
import { parseCalendarDate, toCalendarDate } from '@/lib/dates';
import { formatDate } from '@/lib/format';
import { border, opacity, radius, size, space, useTheme } from '@/theme';

import { confirmEarly, openExercise, useSessionAction } from './session-action';
import { ExerciseLine, SessionOrigin, StatusBadge } from './session-parts';

// S3 Session: same screen for a planned session and a free workout
// (docs/screens.md).
export function SessionView({ session }: { session: SessionSummary | null }) {
  const { colors, scheme } = useTheme();
  // The tab bar's session bar is hidden here: show the running timer above the footer.
  const timerSession = useSession();
  const hasBar = timerSession?.timer != null;
  const { status, next } = useSessionAction(session);
  const footerSpace = useFooterSpace(false, next ? 1 : 0, hasBar);
  const headerPadding = useManualHeaderPadding();

  if (!session) {
    return (
      <Screen>
        <EmptyState illustration="hold" title="Session not found" />
      </Screen>
    );
  }

  const addExercise = () => {
    const open = () =>
      router.push({
        pathname: '/add-exercise',
        params: session.workoutId
          ? { workoutId: session.workoutId }
          : { scheduledSessionId: session.scheduledSessionId ?? undefined },
      });
    confirmEarly(session, 'Log', open);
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
                  <Button title="Log" variant="ghost" onPress={() => openExercise(session, item, false)} />
                  <Button title="Start" variant="secondary" onPress={() => openExercise(session, item, true)} />
                </>
              ) : (
                <Button title="Edit" variant="ghost" onPress={() => openExercise(session, item, false)} />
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

      {next || hasBar ? (
        <ScreenFooter
          accessory={
            hasBar ? <FloatingSessionBar session={timerSession} /> : undefined
          }
          actions={next ? [{ title: next.title, onPress: next.run, primary: true }] : []}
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
