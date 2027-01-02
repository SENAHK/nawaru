import { Check, Minus, Plus, X, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { PressableScale } from '@/components/pressable-scale';
import { Stepper } from '@/components/stepper';
import type { Category } from '@/db/enums';
import { setCount } from '@/features/timer/build-steps';
import { setUnit } from '@/features/timer/labels';
import { currentRowKey, repeatsBoulders, type LogRow } from '@/features/timer/rows';
import { addClimb, addSet, cycleRow, editRow, setClimbGrade, skipLastSet, type Session } from '@/features/timer/store';
import { canFail } from '@/lib/can-fail';
import { formatAddedLoad, formatDuration, loadStepper } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { size, space, useTheme } from '@/theme';

import { gradeBeside, gradeHold } from './grade-route';
import { HoldPhoto } from './holds';
import { CardHead, FilmButton, FilmCard, printInk, useFilm } from './parts';

const LOAD_SCHEMES = new Set(['reps', 'isometric', 'intervals']);

type SetsCardProps = {
  session: Session;
  category: Category;
  timerActive: boolean;
  onPickGrade: (key: string) => void;
};

/** Sets of an exercise as a table: one column per value, always editable. The log and the timer share it. */
export function SetsCard({ session, category, timerActive, onPickGrade }: SetsCardProps) {
  const { colors } = useTheme();
  const { rows, dosage, measures } = session;
  const { scheme } = dosage;
  const freeDuration = scheme === 'free_duration';
  const inReps = scheme === 'reps' || scheme === 'intervals';
  const showLoad = measures.includes('load') && LOAD_SCHEMES.has(scheme);
  const table = inReps || scheme === 'isometric';
  const currentKey = currentRowKey(rows);
  const doneCount = rows.filter((row) => row.done).length;
  const twoSided = rows.some((row) => row.side === 'left') && rows.some((row) => row.side === 'right');
  const unit = scheme === 'slots' ? 'slot' : setUnit(dosage).toLowerCase();

  return (
    <FilmCard style={styles.card}>
      <CardHead
        title={freeDuration ? 'Time and climbs' : scheme === 'slots' ? 'Slots' : scheme === 'circuit' ? 'Climbs' : 'Sets'}
        note={freeDuration ? undefined : doneCount > 0 || timerActive ? `${doneCount} of ${rows.length} done` : 'Tick when done'}
      />
      {table ? (
        <View style={styles.columns} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={styles.number} />
          <AppText variant="label" color="textSecondary" style={styles.column}>
            {inReps ? 'Reps' : 'Time'}
          </AppText>
          {showLoad ? (
            <AppText variant="label" color="textSecondary" style={[styles.column, styles.loadColumn]}>
              Load, kg
            </AppText>
          ) : null}
          <View style={styles.tickColumn} />
        </View>
      ) : null}
      <View style={styles.rows}>
        {rows.map((row, index) => {
          const firstOfSet = row.setIndex !== rows[index - 1]?.setIndex;
          const firstOfRound = scheme === 'circuit' && firstOfSet;
          // Left and right of a set read as a pair. Rounds already have their own title and space.
          const nextPair = twoSided && firstOfSet && !firstOfRound && index > 0;
          return (
            <View key={row.key} style={nextPair && styles.nextPair}>
              {firstOfRound ? (
                <View style={[styles.round, index > 0 && styles.nextRound]}>
                  <AppText variant="label" color="textSecondary">
                    {setUnit(dosage)} {row.setIndex}
                  </AppText>
                  <AppText variant="label" color="textSecondary">
                    {gradesFrom(session, row.setIndex)}
                  </AppText>
                </View>
              ) : null}
              <SetLine
                row={row}
                session={session}
                category={category}
                timerActive={timerActive}
                current={row.key === currentKey}
                showLoad={showLoad}
                onPickGrade={() => onPickGrade(row.key)}
              />
            </View>
          );
        })}
      </View>
      {doneCount > 0 && (!freeDuration || rows.length > 1) ? (
        <AppText variant="caption" color="textSecondary" style={styles.hint}>
          {freeDuration
            ? 'Not sent? Tap its tick again.'
            : !canFail(scheme, category)
              ? 'Not done? Tap its tick to clear it.'
              : table
                ? 'Failed or not done? Tap its tick again.'
                : 'Not sent or not done? Tap its tick again.'}
        </AppText>
      ) : null}
      <View style={[styles.actions, { borderTopColor: colors.border }]}>
        {freeDuration ? (
          <FilmButton
            look="quiet"
            icon={Plus}
            title="Add climb"
            onPress={() => {
              const key = addClimb();
              if (key) onPickGrade(key);
            }}
            style={styles.flex}
          />
        ) : (
          <>
            <FilmButton
              look="quiet"
              icon={Minus}
              title={`Remove ${unit}`}
              disabled={setCount(dosage) <= 1}
              onPress={() => skipLastSet()}
              style={styles.flex}
            />
            <FilmButton look="quiet" icon={Plus} title={`Add ${unit}`} onPress={addSet} style={styles.flex} />
          </>
        )}
      </View>
    </FilmCard>
  );
}

type SetLineProps = {
  row: LogRow;
  session: Session;
  category: Category;
  timerActive: boolean;
  current: boolean;
  showLoad: boolean;
  onPickGrade: () => void;
};

function SetLine({ row, session, category, timerActive, current, showLoad, onPickGrade }: SetLineProps) {
  const { colors } = useTheme();
  const film = useFilm();
  const { dosage, loadOnBodyweight } = session;
  const { scheme } = dosage;
  const failed = row.result === 'fail' && canFail(scheme, category);
  const freeDuration = scheme === 'free_duration';
  const climb = scheme === 'circuit' || scheme === 'slots' || (freeDuration && row.setIndex > 1);
  const inReps = scheme === 'reps' || scheme === 'intervals';
  const number = row.itemIndex ?? (freeDuration && row.setIndex > 1 ? row.setIndex - 1 : row.setIndex);
  const side = row.side === 'left' ? 'L' : row.side === 'right' ? 'R' : '';
  const name = climb ? `Climb ${number}` : `Set ${number}${side ? ` ${side === 'L' ? 'left' : 'right'}` : ''}`;
  const untouched = !row.done && !row.edited;
  const muted = untouched && !current;
  const state = row.done ? (failed ? 'failed' : 'done') : row.skipped ? 'not done' : 'to do';
  // The time of a free session has nothing to tick.
  const hasTick = climb || !freeDuration;

  return (
    <View style={styles.line}>
      <View style={[styles.number, row.skipped && styles.skipped, current && hasTick && { backgroundColor: film.lemon }]}>
        <AppText
          variant="bodyStrong"
          color="textSecondary"
          maxFontSizeMultiplier={1.2}
          style={current && hasTick ? { color: film.ink } : undefined}>
          {freeDuration && !climb ? '' : `${number}${side}`}
        </AppText>
      </View>

      <View style={[styles.values, row.skipped && styles.skipped]}>
        {climb && row.grade ? (
          <GradeStepper row={row} grade={row.grade} name={name} system={session.gradeSystem} muted={untouched} onPickGrade={onPickGrade} />
        ) : climb ? (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={`${name}, no grade`}
            accessibilityHint="Picks a grade"
            onPress={onPickGrade}
            style={[styles.grade, { backgroundColor: film.step }]}>
            <AppText variant="bodyStrong" color="textSecondary">
              Add grade
            </AppText>
          </PressableScale>
        ) : (
          <Stepper
            label={inReps ? 'reps' : 'duration'}
            value={inReps ? row.reps : row.durationS}
            muted={muted}
            compact
            step={freeDuration ? 60 : 1}
            max={inReps ? 100 : freeDuration ? 6 * 3600 : 3600}
            format={
              inReps
                ? (reps) => (scheme === 'intervals' && dosage.reps ? `${reps}/${dosage.reps}` : String(reps))
                : formatDuration
            }
            inputHint={inReps ? undefined : 'Seconds, or m:ss'}
            onChange={(next) => editRow(row.key, inReps ? { reps: next } : { durationS: next })}
          />
        )}
        {showLoad ? (
          <View style={styles.load}>
            <Stepper
              label="load"
              value={row.loadKg}
              muted={muted}
              compact
              {...loadStepper(loadOnBodyweight)}
              // The unit is in the column head: room for "+12.5".
              format={(kg) => (loadOnBodyweight ? formatAddedLoad(kg).replace(' kg', '') : String(kg))}
              onChange={(loadKg) => editRow(row.key, { loadKg })}
            />
          </View>
        ) : null}
      </View>

      {hasTick ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={`${name}, ${state}`}
          accessibilityHint={
            !row.done ? 'Marks it done' : failed ? (freeDuration ? 'Marks it sent' : 'Clears it') : canFail(scheme, category) ? 'Marks it failed' : 'Clears it'
          }
          onPress={() => {
            haptic.selection();
            // A climb of a free session is there because it was tried.
            if (freeDuration) editRow(row.key, { result: failed ? 'success' : 'fail' });
            else cycleRow(row.key);
          }}
          style={[
            styles.tick,
            row.done
              ? { backgroundColor: failed ? colors.dangerSubtle : film.prints[category] }
              : row.skipped
                ? { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.textTertiary }
                : current && { borderWidth: 2, borderColor: colors.textPrimary },
          ]}>
          {row.done && failed ? (
            <X size={size.icon.md} strokeWidth={2.8} color={colors.danger} />
          ) : row.done ? (
            <Check size={size.icon.md} strokeWidth={2.8} color={printInk(category)} />
          ) : row.skipped || (current && timerActive) ? null : (
            // Quiet until its turn: only the current set has a ring.
            <Check size={size.icon.md} strokeWidth={2} color={current ? colors.textPrimary : colors.textTertiary} />
          )}
        </PressableScale>
      ) : null}
    </View>
  );
}

/** Where the grades of a round come from, while they are the same. */
function gradesFrom({ rows, dosage, lastGrades }: Session, round: number): string {
  const climbs = rows.filter((row) => row.setIndex === round);
  if (!repeatsBoulders(dosage) || climbs.every((row) => row.grade == null)) return '';
  if (round === 1) {
    // Absent from a timer saved by an older version of the app.
    return climbs.every((row) => row.grade === (lastGrades?.[(row.itemIndex ?? 0) - 1] ?? null)) ? 'As last time' : '';
  }
  const before = rows.filter((row) => row.setIndex === round - 1);
  const same = climbs.every((row) =>
    before.some((other) => other.itemIndex === row.itemIndex && other.side === row.side && other.grade === row.grade),
  );
  return same ? `As round ${round - 1}` : '';
}

type GradeStepperProps = {
  row: LogRow;
  grade: string;
  name: string;
  system: Session['gradeSystem'];
  /** Suggested, not confirmed yet. */
  muted: boolean;
  onPickGrade: () => void;
};

/** Grade of a climb: − and + for a small change, a tap on the hold for the whole scale. */
function GradeStepper({ row, grade, name, system, muted, onPickGrade }: GradeStepperProps) {
  const film = useFilm();
  const hold = gradeHold(system, grade);
  return (
    <View style={[styles.grade, styles.gradeStepper, { backgroundColor: film.step }]}>
      <GradeStep icon={Minus} label={`${name}, easier`} rowKey={row.key} next={gradeBeside(system, grade, -1)} />
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${grade}`}
        accessibilityHint="Picks a grade"
        onPress={onPickGrade}
        style={styles.gradeValue}>
        {hold ? <HoldPhoto name={hold} style={[styles.hold, muted && styles.suggested]} /> : null}
        <AppText variant="title3" maxFontSizeMultiplier={1.2} color={muted ? 'textSecondary' : 'textPrimary'} style={styles.gradeText}>
          {grade}
        </AppText>
      </PressableScale>
      <GradeStep icon={Plus} label={`${name}, harder`} rowKey={row.key} next={gradeBeside(system, grade, 1)} />
    </View>
  );
}

function GradeStep({ icon: Icon, label, rowKey, next }: { icon: LucideIcon; label: string; rowKey: string; next: string | null }) {
  const { colors } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: next == null }}
      disabled={next == null}
      onPress={() => {
        haptic.light();
        setClimbGrade(rowKey, next);
      }}
      style={[styles.gradeStep, next == null && styles.end]}>
      <Icon size={size.icon.sm} strokeWidth={size.iconStroke} color={colors.textSecondary} />
    </PressableScale>
  );
}

const TICK = 44;
const LOAD_FLEX = 1.23;

const styles = StyleSheet.create({
  values: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[2] },
  // Not done: the values are only what was planned.
  skipped: { opacity: 0.45 },
  flex: { flex: 1 },
  card: { paddingBottom: space[1], paddingHorizontal: space[4] },
  columns: { flexDirection: 'row', gap: space[2] },
  column: { flex: 1, textAlign: 'center' },
  // Wider than the reps: "+36.25" must fit.
  loadColumn: { flex: LOAD_FLEX },
  load: { flex: LOAD_FLEX, flexDirection: 'row' },
  tickColumn: { width: TICK },
  round: { flexDirection: 'row', justifyContent: 'space-between', gap: space[2], paddingTop: space[3], paddingBottom: space[3] },
  nextRound: { paddingTop: space[6] },
  nextPair: { marginTop: space[2] },
  rows: { gap: 6, paddingTop: space[1] },
  line: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  number: { width: 30, height: 30, borderRadius: 9, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  grade: { flex: 1, minHeight: 48, borderRadius: 14, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  gradeStepper: { flexDirection: 'row', justifyContent: 'space-between' },
  gradeStep: { width: 44, height: 48, alignItems: 'center', justifyContent: 'center' },
  end: { opacity: 0.35 },
  gradeValue: { flex: 1, height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[2] },
  hold: { width: 40, height: 34 },
  suggested: { opacity: 0.6 },
  // The holds line up from one row to the next.
  gradeText: { minWidth: 40 },
  tick: { width: TICK, height: TICK, borderRadius: TICK / 2, alignItems: 'center', justifyContent: 'center' },
  hint: { paddingTop: space[2] },
  actions: { flexDirection: 'row', borderTopWidth: 1, marginTop: space[3] },
});
