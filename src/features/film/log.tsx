import { router, useLocalSearchParams } from 'expo-router';
import { Info, Minus, Play, Plus, Trash2, X } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { celebrate } from '@/components/celebration';
import { EmptyState } from '@/components/empty-state';
import { PressableScale } from '@/components/pressable-scale';
import { Sheet } from '@/components/sheet';
import { Stepper } from '@/components/stepper';
import { TextField } from '@/components/text-field';
import { showToast } from '@/components/toast';
import { clearLog, getLogContext, hasLoggedSets } from '@/db/queries/log';
import { getExerciseHistory } from '@/db/queries/progress';
import { isSessionComplete } from '@/db/queries/schedule';
import { useDbQuery } from '@/db/use-db-version';
import { GradeSheet } from '@/features/log/grade-sheet';
import { LogParams } from '@/features/log/log-params';
import { referenceToast } from '@/features/log/reference-toast';
import { setCount } from '@/features/timer/build-steps';
import { setUnit } from '@/features/timer/labels';
import {
  addClimb,
  addSet,
  closeSession,
  editDetails,
  openSession,
  removeClimb,
  saveSession,
  setClimbGrade,
  setLoadForSets,
  skipLastSet,
  startTimer,
  useSession,
} from '@/features/timer/store';
import { dosageSummary } from '@/lib/dosage-summary';
import { effortTitles, effortValues, formatEffort } from '@/lib/effort';
import { formatDuration, formatLoad, loadStepper } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { linearGradient, space, touch, useTheme } from '@/theme';

import { CategoryPhoto, FilmButton, FilmCard, RoundButton, useFilm } from './parts';
import { SetList } from './set-list';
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

  const { timer, rows, dosage, details, measures } = session;
  const timerActive = timer?.status === 'running' || timer?.status === 'paused';
  const freeDuration = dosage.scheme === 'free_duration';
  const doneCount = rows.filter((row) => row.done).length;
  const showLoad = measures.includes('load') && ['reps', 'isometric', 'intervals'].includes(dosage.scheme);
  const gradeRow = rows.find((row) => row.key === gradeKey) ?? null;

  const save = (onlyDone: boolean) => {
    const reference = saveSession({ onlyDone });
    const record =
      session.dirty && getExerciseHistory(session.exerciseId).some((entry) => entry.id === exerciseLogId && entry.pr);
    // Editing a finished session later does not finish it again.
    if (!logged && isSessionComplete(exerciseLogId)) {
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

  const grades = (
    <GradeSheet
      visible={gradeRow != null}
      system={session.gradeSystem}
      value={gradeRow?.grade ?? null}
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
          {logged ? <RoundButton icon={Trash2} label="Clear log" onPress={confirmClear} /> : null}
          <RoundButton icon={Info} label="How to do it" onPress={() => setHelpOpen(true)} />
        </View>

        <View style={styles.heading}>
          <CategoryPhoto category={context.category} width={124} height={84} style={styles.photo} />
          <AppText variant="title1" accessibilityRole="header" style={styles.name}>
            {session.exerciseName}
          </AppText>
          <AppText variant="label">
            {session.prescribed?.replace('Prescribed: ', '').replaceAll(' · ', ', ') ?? dosageSummary(dosage)}
          </AppText>
          {context.note ? <AppText color="textSecondary">{context.note}</AppText> : null}
        </View>

        <LogParams session={session} hideLoad />

        {showLoad ? (
          <FilmCard style={styles.load}>
            <View>
              <AppText variant="title3" style={styles.cardTitle}>
                Load
              </AppText>
              <AppText variant="label" color="textSecondary">
                {context.lastKg == null ? 'All sets' : `Last ${formatLoad(context.lastKg, session.loadOnBodyweight)}`}
              </AppText>
            </View>
            <View style={styles.loadStepper}>
              <Stepper
                label="load"
                value={session.targetLoadKg}
                {...loadStepper(session.loadOnBodyweight)}
                // Sets still to do follow; once all are done, the load corrects them all.
                onChange={(kg) => setLoadForSets(kg, doneCount === rows.length)}
              />
            </View>
          </FilmCard>
        ) : null}

        <FilmCard style={styles.sets}>
          <CardHead
            title={freeDuration ? 'Time and climbs' : dosage.scheme === 'slots' ? 'Slots' : dosage.scheme === 'circuit' ? 'Climbs' : 'Sets'}
            note={freeDuration ? undefined : doneCount > 0 ? `${doneCount} of ${rows.length} done` : 'Tick when done'}
          />
          <SetList session={session} category={context.category} timerActive={false} onPickGrade={setGradeKey} />
          <View style={[styles.setActions, { borderTopColor: colors.border }]}>
            {freeDuration ? (
              <FilmButton
                look="quiet"
                icon={Plus}
                title="Add climb"
                onPress={() => {
                  const key = addClimb();
                  if (key) setGradeKey(key);
                }}
                style={styles.flex}
              />
            ) : (
              <>
                <FilmButton look="quiet" icon={Minus} title={`Remove ${unit}`} disabled={total <= 1} onPress={() => skipLastSet()} style={styles.flex} />
                <FilmButton look="quiet" icon={Plus} title={`Add ${unit}`} onPress={addSet} style={styles.flex} />
              </>
            )}
          </View>
        </FilmCard>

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

function CardHead({ title, note }: { title: string; note?: string }): ReactNode {
  return (
    <View style={styles.cardHead}>
      <AppText variant="title3" accessibilityRole="header" style={styles.cardTitle}>
        {title}
      </AppText>
      {note ? (
        <AppText variant="label" color="textSecondary">
          {note}
        </AppText>
      ) : null}
    </View>
  );
}

type EffortChipsProps = {
  values: { value: number; label: string }[];
  value: number | null;
  onChange: (value: number | null) => void;
};

/** Six values share the width; a longer scale scrolls. Tapping the selected one clears it. */
function EffortChips({ values, value, onChange }: EffortChipsProps) {
  const { colors } = useTheme();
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
        style={[styles.chip, fits ? styles.flex : styles.wideChip, { backgroundColor: selected ? film.lemon : colors.track }]}>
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
  photo: { position: 'absolute', right: 0, top: 0 },
  name: { paddingRight: 128 },
  load: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingRight: space[3] },
  loadStepper: { flex: 1, maxWidth: 210, marginLeft: 'auto' },
  sets: { paddingBottom: space[1], paddingRight: space[3] },
  setActions: { flexDirection: 'row', borderTopWidth: 1, marginTop: space[1] },
  cardHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space[2], marginBottom: space[2] },
  cardTitle: { fontSize: 19 },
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
