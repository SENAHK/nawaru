import { Check, Minus, Plus, X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { PressableScale } from '@/components/pressable-scale';
import { Stepper } from '@/components/stepper';
import type { Category } from '@/db/enums';
import { setCount } from '@/features/timer/build-steps';
import { setUnit } from '@/features/timer/labels';
import type { LogRow } from '@/features/timer/rows';
import { addClimb, addSet, cycleRow, editRow, skipLastSet, type Session } from '@/features/timer/store';
import { formatAddedLoad, formatDuration, loadStepper } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { size, space, useTheme } from '@/theme';

import { CardHead, FilmButton, FilmCard, printInk, useFilm } from './parts';

const LOAD_SCHEMES = new Set(['reps', 'isometric', 'intervals']);

type SetsCardProps = {
  session: Session;
  category: Category;
  /** The timer ticks the sets: by hand, a done set can only be marked missed. */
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
  const currentKey = rows.find((row) => !row.done)?.key ?? null;
  const doneCount = rows.filter((row) => row.done).length;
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
            <AppText variant="label" color="textSecondary" style={styles.column}>
              Load, kg
            </AppText>
          ) : null}
          <View style={styles.tickColumn} />
        </View>
      ) : null}
      <View style={styles.rows}>
        {rows.map((row, index) => {
          const firstOfRound = scheme === 'circuit' && row.setIndex !== rows[index - 1]?.setIndex;
          return (
            <View key={row.key}>
              {firstOfRound ? (
                <AppText variant="label" color="textSecondary" style={[styles.round, index > 0 && styles.nextRound]}>
                  {setUnit(dosage)} {row.setIndex}
                </AppText>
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
          {table ? 'Missed one? Tap its tick again.' : 'Not sent? Tap its tick again.'}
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
  const failed = row.result === 'fail';
  const freeDuration = scheme === 'free_duration';
  const climb = scheme === 'circuit' || scheme === 'slots' || (freeDuration && row.setIndex > 1);
  const inReps = scheme === 'reps' || scheme === 'intervals';
  const number = row.itemIndex ?? (freeDuration && row.setIndex > 1 ? row.setIndex - 1 : row.setIndex);
  const side = row.side === 'left' ? 'L' : row.side === 'right' ? 'R' : '';
  const name = climb ? `Climb ${number}` : `Set ${number}${side ? ` ${side === 'L' ? 'left' : 'right'}` : ''}`;
  const muted = !row.done && !row.edited && !current;
  // The timer, or the climb itself, says it is done: a tap only changes the result.
  const resultOnly = timerActive || freeDuration;
  // The time of a free session has nothing to tick.
  const hasTick = climb || !freeDuration;

  return (
    <View style={styles.line}>
      <View style={[styles.number, current && hasTick && { backgroundColor: film.lemon }]}>
        <AppText
          variant="bodyStrong"
          color="textSecondary"
          maxFontSizeMultiplier={1.2}
          style={current && hasTick ? { color: film.ink } : undefined}>
          {freeDuration && !climb ? '' : `${number}${side}`}
        </AppText>
      </View>

      {climb ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={`${name}, ${row.grade ?? 'no grade'}`}
          accessibilityHint="Picks a grade"
          onPress={onPickGrade}
          style={[styles.grade, { backgroundColor: film.step }]}>
          <AppText variant="bodyStrong" color={row.grade ? 'textPrimary' : 'textSecondary'}>
            {row.grade ?? 'Add grade'}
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
      ) : null}

      {hasTick ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityState={{ disabled: resultOnly && !row.done }}
          accessibilityLabel={`${name}, ${row.done ? (failed ? 'missed' : 'done') : 'to do'}`}
          accessibilityHint={row.done ? (failed ? undefined : 'Marks it missed') : 'Marks it done'}
          disabled={resultOnly && !row.done}
          onPress={() => {
            haptic.selection();
            if (resultOnly) editRow(row.key, { result: failed ? 'success' : 'fail' });
            else cycleRow(row.key);
          }}
          style={[
            styles.tick,
            row.done
              ? { backgroundColor: failed ? colors.dangerSubtle : film.prints[category] }
              : current && { borderWidth: 2, borderColor: colors.textPrimary },
          ]}>
          {row.done && failed ? (
            <X size={size.icon.md} strokeWidth={2.8} color={colors.danger} />
          ) : row.done ? (
            <Check size={size.icon.md} strokeWidth={2.8} color={printInk(category)} />
          ) : current && timerActive ? null : (
            // Quiet until its turn: only the current set has a ring.
            <Check size={size.icon.md} strokeWidth={2} color={current ? colors.textPrimary : colors.textTertiary} />
          )}
        </PressableScale>
      ) : null}
    </View>
  );
}

const TICK = 44;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { paddingBottom: space[1], paddingHorizontal: space[4] },
  columns: { flexDirection: 'row', gap: space[2] },
  column: { flex: 1, textAlign: 'center' },
  tickColumn: { width: TICK },
  round: { paddingTop: space[3], paddingBottom: space[3] },
  nextRound: { paddingTop: space[6] },
  rows: { gap: 6, paddingTop: space[1] },
  line: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  number: { width: 30, height: 30, borderRadius: 9, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  grade: { flex: 1, minHeight: 48, borderRadius: 14, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  tick: { width: TICK, height: TICK, borderRadius: TICK / 2, alignItems: 'center', justifyContent: 'center' },
  hint: { paddingTop: space[2] },
  actions: { flexDirection: 'row', borderTopWidth: 1, marginTop: space[3] },
});
