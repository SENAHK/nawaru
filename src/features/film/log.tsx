import { router, useLocalSearchParams } from 'expo-router';
import { Info, Play, Trash2, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { celebrate } from '@/components/celebration';
import { EmptyState } from '@/components/empty-state';
import { PressableScale } from '@/components/pressable-scale';
import { Sheet } from '@/components/sheet';
import { TextField } from '@/components/text-field';
import { showToast } from '@/components/toast';
import { clearLog, getLogContext, hasLoggedSets, removeExercise } from '@/db/queries/log';
import { getExerciseHistory } from '@/db/queries/progress';
import { isSessionComplete } from '@/db/queries/schedule';
import { useDbQuery } from '@/db/use-db-version';
import { LogParams } from '@/features/log/log-params';
import { referenceToast } from '@/features/log/reference-toast';
import { setCount } from '@/features/timer/build-steps';
import { setUnit } from '@/features/timer/labels';
import type { LogRow } from '@/features/timer/rows';
import { finishIfOnlySkipped } from '@/features/session/skips';
import {
  closeSession,
  editDetails,
  openSession,
  removeClimb,
  saveSession,
  setClimbGrade,
  startTimer,
  useSession,
  type Session,
} from '@/features/timer/store';
import { dosageSummary } from '@/lib/dosage-summary';
import { effortTitles, effortValues, formatEffort } from '@/lib/effort';
import { formatDuration, formatLoad } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { linearGradient, space, touch, useTheme } from '@/theme';

import { GradeWall } from './grade-wall';
import { CardHead, CategoryPhoto, FilmButton, FilmCard, RoundButton, useFilm } from './parts';
import { SetsCard } from './set-list';
import { FilmTimer } from './timer';

const FOOTER = 60;

/** An exercise in the Film theme: its log, or its timer while it runs (S4 and S5). */
export function FilmLog() {
  const { exerciseLogId, autostart } = useLocalSearchParams<{ exerciseLogId: string; autostart?: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const logged = useDbQuery(() => hasLoggedSets(exerciseLogId), `logged:${exerciseLogId}`);
  const context = useDbQuery(() => getLogContext(exerciseLogId), `log-context:${exerciseLogId}`);
  const [gradeKey, setGradeKey] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const stored = useSession();
  const session = stored?.exerciseLogId === exerciseLogId ? stored : null;

  useEffect(() => {
    const opened = openSession(exerciseLogId);
    if (opened && autostart === '1' && !opened.timer) startTimer();
  }, [exerciseLogId, autostart]);

  if (!session || !context) {
    return (
      <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
        <EmptyState title="Loading…" />
      </View>
    );
  }

  const { timer, rows, dosage, details } = session;
  const timerActive = timer?.status === 'running' || timer?.status === 'paused';
  const freeDuration = dosage.scheme === 'free_duration';
  const doneCount = rows.filter((row) => row.done).length;
  const gradeRow = rows.find((row) => row.key === gradeKey) ?? null;

  const save = (onlyDone: boolean) => {
    const reference = saveSession({ onlyDone });
    const record =
      session.dirty && getExerciseHistory(session.exerciseId).some((entry) => entry.id === exerciseLogId && entry.pr);
    // Editing a finished session later does not finish it again.
    if (!logged && (isSessionComplete(exerciseLogId) || finishIfOnlySkipped(context.workoutId))) {
      haptic.success();
      router.replace({ pathname: '/session-done/[workoutId]', params: { workoutId: context.workoutId } });
      return;
    }
    if (reference || record) celebrate();
    router.back();
    showToast(reference ? referenceToast(reference) : 'Exercise logged');
  };

  const close = () => {
    // A finished timer waits in the session bar until it is saved.
    if (timer) return router.back();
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

  const clear = () => {
    closeSession();
    clearLog(exerciseLogId);
    router.back();
    showToast('Log cleared');
  };
  const remove = () => {
    closeSession();
    // Without exercises left, the free session is gone: its screen, under this one, closes too.
    if (removeExercise(exerciseLogId)) router.dismissAll();
    else router.back();
    showToast('Exercise removed');
  };
  // Prescribed exercises belong to the program: only their log can go.
  const added = session.prescribed == null;
  const confirmDelete = () =>
    added
      ? Alert.alert(
          'Remove this exercise?',
          logged ? 'Its sets, effort and notes are deleted too.' : 'It leaves the session.',
          [
            { text: 'Remove exercise', style: 'destructive', onPress: remove },
            ...(logged ? [{ text: 'Clear log only', onPress: clear }] : []),
            { text: 'Cancel', style: 'cancel' as const },
          ],
        )
      : Alert.alert('Clear this log?', 'The sets, effort and notes of this exercise are removed.', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Clear', style: 'destructive', onPress: clear },
        ]);

  const grades = (
    <GradeWall
      visible={gradeRow != null}
      climb={gradeRow ? climbName(gradeRow, dosage) : ''}
      system={session.gradeSystem}
      value={gradeRow?.grade ?? null}
      near={nearGrade(rows, gradeRow)}
      onChange={(grade) => gradeRow && setClimbGrade(gradeRow.key, grade)}
      onRemove={freeDuration && gradeRow && gradeRow.setIndex > 1 ? () => removeClimb(gradeRow.key) : undefined}
      onClose={() => setGradeKey(null)}
    />
  );

  if (timer && timerActive) {
    return (
      <>
        <FilmTimer
          session={session}
          timer={timer}
          category={context.category}
          onPickGrade={setGradeKey}
          onClose={() => router.back()}
          onStop={() =>
            Alert.alert('Stop timer?', undefined, [
              { text: 'Keep going', style: 'cancel' },
              { text: 'Stop and save', style: 'destructive', onPress: () => save(false) },
            ])
          }
        />
        {grades}
      </>
    );
  }

  const unit = dosage.scheme === 'slots' ? 'slot' : setUnit(dosage).toLowerCase();
  const total = setCount(dosage);
  const logAll = freeDuration
    ? `Log ${formatDuration(rows[0]?.durationS ?? 0)}`
    : total === 1
      ? `Log the ${unit}`
      : `Log all ${total} ${unit}s`;
  // A few sets ticked: they are what gets saved. A duration has nothing to tick.
  const ticked = doneCount > 0 && !freeDuration;

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + space[2], paddingBottom: FOOTER + insets.bottom + space[10] },
        ]}
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <RoundButton icon={X} label="Close" onPress={close} />
          <AppText variant="label" color="textSecondary" style={styles.position}>
            Exercise {context.position} of {context.total}
          </AppText>
          {added || logged ? (
            <RoundButton icon={Trash2} label={added ? 'Remove exercise' : 'Clear log'} onPress={confirmDelete} />
          ) : null}
          <RoundButton icon={Info} label="How to do it" onPress={() => setHelpOpen(true)} />
        </View>

        <View style={styles.heading}>
          <View style={styles.titleRow}>
            <View style={styles.titleText}>
              <AppText variant="title1" accessibilityRole="header">
                {session.exerciseName}
              </AppText>
              <AppText variant="label">
                {session.prescribed?.replace('Prescribed: ', '').replaceAll(' · ', ', ') ?? dosageSummary(dosage)}
              </AppText>
            </View>
            <CategoryPhoto category={context.category} width={116} height={84} />
          </View>
          {context.note ? <AppText color="textSecondary">{context.note}</AppText> : null}
        </View>

        <LogParams
          session={session}
          loadNote={context.lastKg == null ? undefined : `Last ${formatLoad(context.lastKg, session.loadOnBodyweight)}`}
        />
        <SetsCard session={session} category={context.category} timerActive={false} onPickGrade={setGradeKey} />

        <FilmCard>
          <CardHead
            title={effortTitles[details.effortScale]}
            note={context.targetEffort != null ? `Target ${formatEffort(details.effortScale, context.targetEffort)}` : undefined}
          />
          <EffortChips
            values={effortValues(details.effortScale).map((value) => ({ value, label: formatEffort(details.effortScale, value) }))}
            value={details.effortValue}
            onChange={(effortValue) => editDetails({ effortValue })}
          />
        </FilmCard>

        <FilmCard>
          <CardHead title="Notes" />
          <TextField
            value={details.notes}
            onChangeText={(notes) => editDetails({ notes })}
            placeholder="How did it go?"
            accessibilityLabel="Notes"
            multiline
            style={styles.notes}
          />
        </FilmCard>
      </ScrollView>

      <View
        pointerEvents="box-none"
        style={[
          styles.footer,
          { paddingBottom: insets.bottom + space[3], backgroundImage: linearGradient([`${colors.bg}00`, `${colors.bg}F2 40%`, colors.bg], 180) },
        ]}>
        {ticked || timer ? (
          <FilmButton title="Save exercise" onPress={() => save(ticked)} style={styles.flex} />
        ) : (
          <>
            <FilmButton look="card" title={logAll} onPress={() => save(false)} style={styles.flex} />
            <FilmButton icon={Play} title="Start timer" onPress={startTimer} style={styles.flex} />
          </>
        )}
      </View>

      {grades}
      <Sheet visible={helpOpen} title={session.exerciseName} onClose={() => setHelpOpen(false)}>
        {/* One paragraph per sentence of the instructions. */}
        {context.instructions
          .split(/(?<=\.)\s+/)
          .filter(Boolean)
          .map((step) => (
            <AppText key={step}>{step}</AppText>
          ))}
      </Sheet>
    </View>
  );
}

/** "Round 1, climb 3", "Slot 2", "Climb 4". */
function climbName(row: LogRow, dosage: Session['dosage']): string {
  if (row.itemIndex != null) return `${setUnit(dosage)} ${row.setIndex}, climb ${row.itemIndex}`;
  // Row 1 of a free duration is its time.
  return dosage.scheme === 'free_duration' ? `Climb ${row.setIndex - 1}` : `Slot ${row.setIndex}`;
}

/** Grade of the closest climb before this one: where to start from when it has none. */
function nearGrade(rows: LogRow[], target: LogRow | null): string | null {
  const before = target ? rows.slice(0, rows.indexOf(target)) : [];
  return before.findLast((row) => row.grade != null)?.grade ?? null;
}

type EffortChipsProps = {
  values: { value: number; label: string }[];
  value: number | null;
  onChange: (value: number | null) => void;
};

/** Six values share the width; a longer scale scrolls. Tapping the selected one clears it. */
function EffortChips({ values, value, onChange }: EffortChipsProps) {
  const film = useFilm();
  const fits = values.every((option) => option.label.length === 1);
  const chips = values.map((option) => {
    const selected = option.value === value;
    return (
      <PressableScale
        key={option.value}
        accessibilityRole="radio"
        accessibilityState={{ selected }}
        onPress={() => {
          haptic.selection();
          onChange(selected ? null : option.value);
        }}
        style={[styles.chip, fits ? styles.flex : styles.wideChip, { backgroundColor: selected ? film.lemon : film.step }]}>
        <AppText variant="bodyStrong" style={selected ? { color: film.ink } : undefined}>
          {option.label}
        </AppText>
      </PressableScale>
    );
  });
  if (fits) return <View style={styles.chips}>{chips}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
      {chips}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  content: { paddingHorizontal: space[4], gap: space[2] },
  header: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  position: { flex: 1, textAlign: 'center' },
  heading: { minHeight: 84, marginTop: space[3], marginBottom: space[2], paddingHorizontal: space[1], gap: space[2] },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space[2] },
  titleText: { flex: 1, gap: space[2] },
  chips: { flexDirection: 'row', gap: 6 },
  chip: { minHeight: touch.min, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  wideChip: { minWidth: touch.min, paddingHorizontal: space[3] },
  notes: { minHeight: 88, textAlignVertical: 'top' },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: space[8],
    paddingHorizontal: space[4],
    flexDirection: 'row',
    gap: space[2],
  },
});
