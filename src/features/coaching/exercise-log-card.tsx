import { Check, X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Card } from '@/components/card';
import { categoryIcons } from '@/components/category-icon';
import { IconCircle } from '@/components/icon-circle';
import type { EffortScale } from '@/db/enums';
import { effectiveSets } from '@/features/stats/metrics';
import { setsDoneLabel } from '@/features/timer/labels';
import { canFail } from '@/lib/can-fail';
import { fullDosageSummary } from '@/lib/dosage-summary';
import { formatEffort } from '@/lib/effort';
import { formatDuration, formatLoad } from '@/lib/format';
import { border, radius, size, space, useTheme } from '@/theme';

import type { ClientLog, ClientSet } from './history';

const ICON = 36;

/** "RPE 8", "2 RIR", "Hard". */
function effortText(scale: EffortScale, value: number): string {
  const text = formatEffort(scale, value);
  return scale === 'rpe' ? `RPE ${text}` : scale === 'rir' ? `${text} RIR` : text;
}

/** What was done in a set: "+20 kg · 10s", "8 reps". */
function setText(log: ClientLog, set: ClientSet): string {
  return [
    set.loadKg != null ? formatLoad(set.loadKg, log.loadOnBodyweight) : null,
    set.repsDone != null ? `${set.repsDone} ${set.repsDone === 1 ? 'rep' : 'reps'}` : null,
    set.durationS != null ? formatDuration(set.durationS) : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

function setName(set: ClientSet): string {
  const side = set.side === 'left' ? ' L' : set.side === 'right' ? ' R' : '';
  if (set.roundIndex != null) return `${set.roundIndex}${set.itemIndex != null ? `.${set.itemIndex}` : ''}${side}`;
  return `${set.setIndex}${side}`;
}

/** One exercise of a client's session: its target, its effort and what was done in each set. */
export function ExerciseLogCard({ log }: { log: ClientLog }) {
  const { categories } = useTheme();
  const target = [
    fullDosageSummary({ scheme: log.scheme, side: log.side, ...log.dosage }, log),
    log.targetLoadKg != null ? formatLoad(log.targetLoadKg, log.loadOnBodyweight) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const logged = log.sets.length > 0;
  // A free duration logs the session in its first row, then one row per climb.
  const [session, ...rest] = log.sets;
  const free = log.scheme === 'free_duration';
  const climbs = free ? rest : log.sets.some((set) => set.grade != null) ? log.sets : [];
  return (
    <Card>
      <View style={styles.header}>
        <IconCircle icon={categoryIcons[log.category]} tone={categories[log.category]} size={ICON} />
        <View style={styles.flex}>
          <AppText variant="bodyStrong">{log.exerciseName}</AppText>
          <AppText variant="bodySm" color="textSecondary">
            {target}
          </AppText>
        </View>
        {logged && log.effortScale && log.effortValue != null ? (
          <AppText variant="bodyStrong">{effortText(log.effortScale, log.effortValue)}</AppText>
        ) : null}
      </View>
      {!logged ? (
        <AppText color="textSecondary">Not logged</AppText>
      ) : (
        <>
          {free && session.durationS != null ? <AppText>{formatDuration(session.durationS)} done</AppText> : null}
          {climbs.length > 0 ? <Climbs sets={climbs} done={free ? null : setsDone(log)} /> : free ? null : <Sets log={log} />}
        </>
      )}
      {log.notes.trim() ? <AppText variant="bodySm">“{log.notes.trim()}”</AppText> : null}
    </Card>
  );
}

function Result({ success }: { success: boolean }) {
  const { colors } = useTheme();
  const Icon = success ? Check : X;
  return (
    <View style={styles.result}>
      <Icon size={size.icon.sm} strokeWidth={size.iconStroke} color={success ? colors.success : colors.textSecondary} />
      <AppText variant="bodySm" color={success ? 'success' : 'textSecondary'}>
        {success ? 'Done' : 'Failed'}
      </AppText>
    </View>
  );
}

const setsDone = (log: ClientLog) =>
  setsDoneLabel(effectiveSets(log), { scheme: log.scheme, side: log.side, ...log.dosage });

function Sets({ log }: { log: ClientLog }) {
  const { colors } = useTheme();
  const [first] = log.sets;
  const failable = canFail(log.scheme, log.category);
  const counted = setsDone(log);
  const text = setText(log, first);
  const same = log.sets.every(
    (set) => (set.result === 'success' || !failable) && set.effortValue == null && setText(log, set) === text,
  );
  // Nothing to compare between the sets: one line says it all.
  if (same) {
    return (
      <View style={styles.setRow}>
        <AppText style={styles.flex}>
          {[counted, text].filter(Boolean).join(' × ')}
        </AppText>
        <Result success />
      </View>
    );
  }
  return (
    <View>
      {log.sets.map((set, index) => (
        <View
          key={index}
          accessible
          style={[styles.setRow, index > 0 && { borderTopWidth: border.hairline, borderTopColor: colors.border }]}>
          <AppText variant="bodySm" color="textSecondary" style={styles.setName}>
            {setName(set)}
          </AppText>
          <AppText style={styles.flex}>{setText(log, set) || '–'}</AppText>
          {log.effortScale && set.effortValue != null ? (
            <AppText variant="bodySm" color="textSecondary">
              {effortText(log.effortScale, set.effortValue)}
            </AppText>
          ) : null}
          <Result success={set.result === 'success' || !failable} />
        </View>
      ))}
      <AppText variant="bodySm" color="textSecondary">
        {counted}
      </AppText>
    </View>
  );
}

/** Climbs as chips: filled with a tick when sent, outlined when not. */
function Climbs({ sets, done }: { sets: ClientSet[]; done: string | null }) {
  const { colors } = useTheme();
  const sent = sets.filter((set) => set.result === 'success').length;
  return (
    <>
      <View style={styles.climbs}>
        {sets.map((set, index) => {
          const success = set.result === 'success';
          return (
            <View
              key={index}
              accessible
              accessibilityLabel={`${set.grade ?? 'No grade'}, ${success ? 'sent' : 'not sent'}`}
              style={[
                styles.climb,
                success
                  ? { backgroundColor: colors.successSubtle, borderColor: colors.successSubtle }
                  : { borderColor: colors.trackStrong },
              ]}>
              {success ? <Check size={size.icon.sm} strokeWidth={size.iconStroke} color={colors.success} /> : null}
              <AppText variant="bodyStrong" color={success ? 'textPrimary' : 'textSecondary'}>
                {set.grade ?? '–'}
              </AppText>
            </View>
          );
        })}
      </View>
      <AppText variant="bodySm" color="textSecondary">
        {[`${sent} of ${sets.length} sent`, done].filter(Boolean).join(' · ')}
      </AppText>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[2] },
  setName: { minWidth: space[6] },
  result: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  climbs: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  climb: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    paddingVertical: space[1],
    paddingHorizontal: space[3],
    borderRadius: radius.full,
    borderWidth: border.hairline,
  },
});
