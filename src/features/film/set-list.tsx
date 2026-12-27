import { Check, X } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { PressableScale } from '@/components/pressable-scale';
import { Stepper } from '@/components/stepper';
import type { Category } from '@/db/enums';
import { setUnit } from '@/features/timer/labels';
import type { LogRow } from '@/features/timer/rows';
import { editRow, toggleRowDone, type Session } from '@/features/timer/store';
import { formatDuration, formatLoad, loadStepper } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { size, space, touch, useTheme } from '@/theme';

import { Mono, printInk, useFilm } from './parts';

const LOAD_SCHEMES = new Set(['reps', 'isometric', 'intervals']);

type SetListProps = {
  session: Session;
  category: Category;
  /** The timer fills the sets: no tick by hand. */
  timerActive: boolean;
  onPickGrade: (key: string) => void;
};

/**
 * Sets of an exercise. The set to do has a stepper; tapping another one opens
 * it, with its load and whether it was missed.
 */
export function SetList({ session, category, timerActive, onPickGrade }: SetListProps) {
  const { colors } = useTheme();
  const [openKey, setOpenKey] = useState<string | null>(null);
  const { rows, dosage } = session;
  const currentKey = rows.find((row) => !row.done)?.key ?? null;
  return (
    <View>
      {rows.map((row, index) => {
        const firstOfRound = dosage.scheme === 'circuit' && row.setIndex !== rows[index - 1]?.setIndex;
        return (
          <View key={row.key}>
            {firstOfRound ? (
              <AppText variant="label" color="textSecondary" style={styles.round}>
                {setUnit(dosage)} {row.setIndex}
              </AppText>
            ) : null}
            <SetLine
              row={row}
              session={session}
              category={category}
              timerActive={timerActive}
              current={row.key === currentKey}
              open={row.key === openKey}
              onOpen={() => setOpenKey(row.key === openKey ? null : row.key)}
              onPickGrade={() => onPickGrade(row.key)}
              line={index > 0 && !firstOfRound ? colors.border : null}
            />
          </View>
        );
      })}
    </View>
  );
}

type SetLineProps = {
  row: LogRow;
  session: Session;
  category: Category;
  timerActive: boolean;
  current: boolean;
  open: boolean;
  line: string | null;
  onOpen: () => void;
  onPickGrade: () => void;
};

function SetLine({ row, session, category, timerActive, current, open, line, onOpen, onPickGrade }: SetLineProps) {
  const { colors } = useTheme();
  const film = useFilm();
  const { dosage, measures, loadOnBodyweight } = session;
  const { scheme } = dosage;
  const failed = row.result === 'fail';
  const climb = scheme === 'circuit' || scheme === 'slots' || (scheme === 'free_duration' && row.setIndex > 1);
  const showLoad = measures.includes('load') && LOAD_SCHEMES.has(scheme);
  const inReps = scheme === 'reps' || scheme === 'intervals';
  const number =
    row.itemIndex ?? (scheme === 'free_duration' && row.setIndex > 1 ? row.setIndex - 1 : row.setIndex);
  const side = row.side === 'left' ? 'L' : row.side === 'right' ? 'R' : '';
  // In the timer, the steppers only open on a tap: the sets are read from afar.
  const editing = !climb && (open || (current && !timerActive));

  const formatReps = (reps: number) =>
    scheme === 'intervals' && dosage.reps ? `${reps}/${dosage.reps}` : `${reps} ${reps === 1 ? 'rep' : 'reps'}`;
  const value = climb
    ? (row.grade ?? 'Add grade')
    : inReps
      ? row.reps == null
        ? '–'
        : formatReps(row.reps)
      : row.durationS == null
        ? '–'
        : formatDuration(row.durationS);
  const name = climb ? `Climb ${number}` : `Set ${number}${side ? ` ${side === 'L' ? 'left' : 'right'}` : ''}`;
  const load = showLoad && row.loadKg != null ? formatLoad(row.loadKg, loadOnBodyweight) : null;

  return (
    <View style={line ? { borderTopWidth: 1, borderTopColor: line } : undefined}>
      <View style={styles.line}>
        <Mono strong color="textSecondary" style={styles.number}>
          {number}
          {side}
        </Mono>
        {editing ? (
          <View style={styles.flex}>
            <Stepper
              label={inReps ? 'reps' : 'duration'}
              value={inReps ? row.reps : row.durationS}
              step={scheme === 'free_duration' ? 60 : 1}
              max={inReps ? 100 : scheme === 'free_duration' ? 6 * 3600 : 3600}
              format={inReps ? formatReps : formatDuration}
              inputHint={inReps ? undefined : 'Seconds, or m:ss'}
              onChange={(next) => editRow(row.key, inReps ? { reps: next } : { durationS: next })}
            />
          </View>
        ) : (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={`${name}, ${value}${load ? `, ${load}` : ''}`}
            accessibilityHint={climb ? 'Picks a grade' : 'Edits this set'}
            onPress={climb ? onPickGrade : onOpen}
            style={styles.value}>
            <View style={current && timerActive ? [styles.now, { backgroundColor: film.lemon }] : undefined}>
              <AppText
                variant="bodyStrong"
                color={climb && !row.grade ? 'textSecondary' : row.done || current ? 'textPrimary' : 'textSecondary'}
                style={current && timerActive ? { color: film.ink } : undefined}>
                {value}
              </AppText>
            </View>
          </PressableScale>
        )}
        {load && !open ? (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={`Load of ${name}, ${load}`}
            onPress={onOpen}
            style={styles.load}>
            <Mono strong size={14} color={row.done ? 'textPrimary' : 'textSecondary'}>
              {load}
            </Mono>
          </PressableScale>
        ) : null}
        <PressableScale
          accessibilityRole="checkbox"
          accessibilityState={{ checked: row.done, disabled: timerActive }}
          accessibilityLabel={`${name}${failed ? ', missed' : ''}`}
          disabled={timerActive}
          onPress={() => {
            haptic.selection();
            toggleRowDone(row.key);
          }}
          style={[
            styles.tick,
            row.done
              ? { backgroundColor: failed ? colors.dangerSubtle : film.prints[category] }
              : { borderWidth: current ? 2.5 : 2, borderColor: current ? colors.textPrimary : film.off },
          ]}>
          {row.done && failed ? (
            <X size={size.icon.md} strokeWidth={2.8} color={colors.danger} />
          ) : row.done || (current && !timerActive) ? (
            <Check size={size.icon.md} strokeWidth={2.8} color={row.done ? printInk(category) : colors.textPrimary} />
          ) : null}
        </PressableScale>
      </View>
      {open || (climb && row.done && !timerActive) ? (
        <View style={styles.details}>
          {showLoad ? (
            <View style={styles.flex}>
              <Stepper
                label="load"
                value={row.loadKg}
                {...loadStepper(loadOnBodyweight)}
                onChange={(loadKg) => editRow(row.key, { loadKg })}
              />
            </View>
          ) : (
            <View style={styles.flex} />
          )}
          <PressableScale
            accessibilityRole="switch"
            accessibilityState={{ checked: failed }}
            accessibilityLabel={`${name} missed`}
            onPress={() => {
              haptic.selection();
              editRow(row.key, { result: failed ? 'success' : 'fail' });
            }}
            style={[styles.missed, { backgroundColor: failed ? colors.dangerSubtle : colors.track }]}>
            <AppText variant="bodyStrong" color={failed ? 'danger' : 'textPrimary'}>
              {climb ? 'Not sent' : 'Missed'}
            </AppText>
          </PressableScale>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  round: { paddingTop: space[4] },
  line: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: space[2] },
  number: { width: 28 },
  value: { flex: 1, minHeight: 44, justifyContent: 'center', alignItems: 'flex-start' },
  now: { marginLeft: -10, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 9 },
  load: { minHeight: 44, justifyContent: 'center' },
  tick: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  details: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingLeft: 36, paddingBottom: space[2] },
  missed: { minHeight: touch.min - 4, paddingHorizontal: space[4], borderRadius: 14, justifyContent: 'center' },
});
