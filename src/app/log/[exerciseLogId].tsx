import { useKeepAwake } from 'expo-keep-awake';
import { router, useLocalSearchParams } from 'expo-router';
import { Trash2, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { celebrate } from '@/components/celebration';
import { EmptyState } from '@/components/empty-state';
import { IconButton } from '@/components/icon-button';
import { ScreenFooter, useFooterSpace } from '@/components/screen-footer';
import { TextField } from '@/components/text-field';
import { showToast } from '@/components/toast';
import { clearLog, hasLoggedSets, type SavedReference } from '@/db/queries/log';
import { isSessionComplete } from '@/db/queries/schedule';
import { useDbQuery } from '@/db/use-db-version';
import { getExerciseHistory } from '@/db/queries/progress';
import { EffortPicker } from '@/features/log/effort-picker';
import { GradeSheet } from '@/features/log/grade-sheet';
import { LogParams } from '@/features/log/log-params';
import { setCount } from '@/features/timer/build-steps';
import { setUnit } from '@/features/timer/labels';
import { currentRowKey, type LogRow } from '@/features/timer/rows';
import { SetRow } from '@/features/timer/set-row';
import {
  addClimb,
  addSet,
  closeSession,
  editDetails,
  editRow,
  openSession,
  removeClimb,
  saveSession,
  setClimbGrade,
  skipLastSet,
  startTimer,
  useSession,
} from '@/features/timer/store';
import { TimerPanel } from '@/features/timer/timer-panel';
import { dosageSummary } from '@/lib/dosage-summary';
import { formatAddedLoad, formatGrip } from '@/lib/format';
import { space, useTheme } from '@/theme';

function referenceToast(reference: SavedReference): string {
  return [
    `New reference: ${formatAddedLoad(reference.valueKg)}`,
    reference.edgeMm != null ? `${reference.edgeMm} mm` : null,
    formatGrip(reference) || null,
  ]
    .filter(Boolean)
    .join(' · ');
}

// S4 Exercise (timer + log) and S5 Log: same screen, with or without a timer
// (docs/screens.md).
export default function ExerciseLogScreen() {
  useKeepAwake();
  const { exerciseLogId, autostart } = useLocalSearchParams<{
    exerciseLogId: string;
    autostart?: string;
  }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const footerSpace = useFooterSpace(true);
  const logged = useDbQuery(() => hasLoggedSets(exerciseLogId), `logged:${exerciseLogId}`);
  const [focus, setFocus] = useState(false);
  const [panelHeight, setPanelHeight] = useState(0);
  const [gradeKey, setGradeKey] = useState<string | null>(null);
  const stored = useSession();
  const session = stored?.exerciseLogId === exerciseLogId ? stored : null;

  useEffect(() => {
    const opened = openSession(exerciseLogId);
    if (opened && autostart === '1' && !opened.timer) startTimer();
  }, [exerciseLogId, autostart]);

  if (!session) {
    return (
      <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
        <EmptyState title="Loading…" />
      </View>
    );
  }

  const { timer, rows, dosage, details, measures } = session;
  const timerActive = timer?.status === 'running' || timer?.status === 'paused';
  const currentKey = timerActive ? currentRowKey(rows) : null;
  const freeDuration = dosage.scheme === 'free_duration';
  const recordsGrade = measures.includes('grade');
  const gradeRow = rows.find((row) => row.key === gradeKey) ?? null;

  const save = () => {
    const reference = saveSession();
    // A new reference or a record gets a small celebration.
    const record = session.dirty && getExerciseHistory(session.exerciseId).some((entry) => entry.id === exerciseLogId && entry.pr);
    // Editing a finished session later does not finish it again.
    const finished = !logged && isSessionComplete(exerciseLogId);
    if (reference || record || finished) celebrate();
    router.back();
    showToast(reference ? referenceToast(reference) : finished ? 'Session done' : 'Exercise logged');
  };

  const confirmStop = () =>
    Alert.alert('Stop timer?', undefined, [
      { text: 'Keep going', style: 'cancel' },
      { text: 'Stop and save', style: 'destructive', onPress: save },
    ]);

  const close = () => {
    const leave = () => {
      closeSession();
      router.back();
    };
    if (!session.dirty) return leave();
    Alert.alert('Discard changes?', undefined, [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: leave },
    ]);
  };

  // Removes what was logged for this exercise only; the session keeps the rest.
  const confirmClear = () =>
    Alert.alert('Clear this log?', 'The sets, effort and notes of this exercise are removed.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear',
        style: 'destructive',
        onPress: () => {
          closeSession();
          clearLog(exerciseLogId);
          router.back();
          showToast('Log cleared');
        },
      },
    ]);

  const pickGrade = (key: string) => setGradeKey(key);

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      {timer ? null : (
        <View style={[styles.plainHeader, { paddingTop: insets.top }]}>
          <IconButton icon={X} label="Close" onPress={close} />
          {logged ? <IconButton icon={Trash2} label="Clear log" onPress={confirmClear} /> : null}
        </View>
      )}

      {focus && timer ? null : (
        <>
          <ScrollView
            contentContainerStyle={[
              styles.content,
              { paddingTop: timer ? panelHeight + space[4] : space[4], paddingBottom: footerSpace },
            ]}
            scrollIndicatorInsets={{ top: timer ? panelHeight : 0 }}
            automaticallyAdjustKeyboardInsets
            keyboardShouldPersistTaps="handled">
            <View style={styles.heading}>
              <AppText variant="title1" accessibilityRole="header">
                {session.exerciseName}
              </AppText>
              <AppText variant="bodySm" color="textSecondary">
                {session.prescribed ?? `Free exercise · ${dosageSummary(dosage)}`}
              </AppText>
            </View>

            <LogParams session={session} />

            {groupBySet(rows).map(([setIndex, setRows]) => (
              <View key={setIndex} style={styles.set}>
                {dosage.scheme === 'circuit' ? (
                  <AppText variant="bodyStrong" color="textSecondary">
                    {setUnit(dosage)} {setIndex}
                  </AppText>
                ) : null}
                {setRows.map((row) => (
                  <SetRow
                    key={row.key}
                    row={row}
                    scheme={dosage.scheme}
                    targetReps={dosage.reps ?? null}
                    current={row.key === currentKey}
                    showLoad={measures.includes('load')}
                    loadOnBodyweight={session.loadOnBodyweight}
                    onPickGrade={recordsGrade || freeDuration ? () => pickGrade(row.key) : undefined}
                    onChange={(values) => editRow(row.key, values)}
                  />
                ))}
              </View>
            ))}

            {freeDuration ? (
              <Button
                title="Add climb"
                variant="ghost"
                onPress={() => {
                  const key = addClimb();
                  if (key) pickGrade(key);
                }}
              />
            ) : (
              <View style={styles.setActions}>
                <Button
                  title={dosage.scheme === 'slots' ? 'Skip slot' : `Skip ${setUnit(dosage).toLowerCase()}`}
                  variant="ghost"
                  disabled={setCount(dosage) <= 1}
                  onPress={() => skipLastSet()}
                  style={styles.setAction}
                />
                <Button
                  title={dosage.scheme === 'slots' ? 'Add slot' : dosage.scheme === 'circuit' ? `Add ${setUnit(dosage).toLowerCase()}` : 'Add set'}
                  variant="ghost"
                  onPress={addSet}
                  style={styles.setAction}
                />
              </View>
            )}

            <EffortPicker
              scale={details.effortScale}
              value={details.effortValue}
              onChange={(effortValue) => editDetails({ effortValue })}
            />

            <View style={styles.notes}>
              <AppText variant="label" color="textSecondary">
                Notes
              </AppText>
              <TextField
                value={details.notes}
                onChangeText={(notes) => editDetails({ notes })}
                placeholder="How did it go?"
                multiline
                style={styles.notesField}
              />
            </View>
          </ScrollView>

          <ScreenFooter
            floating
            actions={[
              ...(timer ? [] : [{ title: 'Start timer', onPress: startTimer }]),
              { title: timerActive ? 'Stop and save' : 'Save', onPress: timerActive ? confirmStop : save, primary: true },
            ]}
          />
        </>
      )}

      {/* The timer floats over the log, which scrolls under it; in focus it fills the screen. */}
      {timer ? (
        <View
          style={focus ? styles.focusPanel : styles.floatingPanel}
          onLayout={(event) => setPanelHeight(event.nativeEvent.layout.height)}>
          <TimerPanel
            session={session}
            timer={timer}
            focus={focus}
            onToggleFocus={() => setFocus((value) => !value)}
            // Closing leaves the timer running; the session bar brings it back.
            onClose={() => router.back()}
          />
        </View>
      ) : null}

      <GradeSheet
        visible={gradeRow != null}
        system={session.gradeSystem}
        value={gradeRow?.grade ?? null}
        onChange={(grade) => gradeRow && setClimbGrade(gradeRow.key, grade)}
        onRemove={
          freeDuration && gradeRow && gradeRow.setIndex > 1 ? () => removeClimb(gradeRow.key) : undefined
        }
        onClose={() => setGradeKey(null)}
      />
    </View>
  );
}

function groupBySet(rows: LogRow[]): [number, LogRow[]][] {
  const groups = new Map<number, LogRow[]>();
  for (const row of rows) {
    groups.set(row.setIndex, [...(groups.get(row.setIndex) ?? []), row]);
  }
  return [...groups.entries()];
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  floatingPanel: { position: 'absolute', top: 0, left: 0, right: 0 },
  focusPanel: { flex: 1 },
  plainHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: space[4],
    paddingTop: space[1],
  },
  content: { padding: space[4], gap: space[3] },
  heading: { gap: space[1], paddingBottom: space[2] },
  set: { gap: space[2] },
  setActions: { flexDirection: 'row', gap: space[3] },
  setAction: { flex: 1 },
  notes: { gap: space[2], paddingTop: space[2] },
  notesField: { minHeight: space[16] + space[8], paddingTop: space[3], textAlignVertical: 'top' },
});
