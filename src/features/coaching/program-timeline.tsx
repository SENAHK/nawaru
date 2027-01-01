import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { addDays } from '@/lib/dates';
import { formatShortDate } from '@/lib/format';
import { space, useTheme } from '@/theme';

import type { SentProgram } from './compare';
import { useCompareColors } from './compare-parts';
import type { ProgramDraft } from './program-draft';

/** Blocks shown before the draft: a glance, not an archive. */
const PAST_BLOCKS = 3;

/**
 * The client's blocks in order: ended in grey, done and to come for the
 * current one, then the draft meant to follow. Decorative: the rows say it all.
 */
export function ProgramTimeline({ programs, drafts }: { programs: SentProgram[]; drafts: ProgramDraft[] }) {
  const { colors } = useTheme();
  const { added, addedEdge, off } = useCompareColors();
  const sent = [...programs].sort((a, b) => a.start.localeCompare(b.start)).slice(-PAST_BLOCKS);
  const lastEnd = sent.at(-1)?.end;
  // Several drafts share the same weeks: the last edited stands for them.
  const draft = drafts.find(({ startDate }) => !lastEnd || startDate > addDays(lastEnd, -7));
  if (sent.length + (draft ? 1 : 0) < 2) return null;

  const todo = { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.textSecondary } as const;
  return (
    <View style={styles.root} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {sent.map(({ id, phase, weeks, week, start }) => (
        <View key={id} style={{ flex: weeks }}>
          <View style={styles.block}>
            {phase === 'now' && week != null ? (
              <>
                <View style={[styles.piece, { flex: week, backgroundColor: colors.textPrimary }]} />
                {week < weeks ? <View style={[styles.piece, todo, { flex: weeks - week }]} /> : null}
              </>
            ) : (
              <View style={[styles.piece, styles.flex, phase === 'next' ? todo : { backgroundColor: off }]} />
            )}
          </View>
          <AppText variant="caption" color="textSecondary" numberOfLines={1}>
            {formatShortDate(start)}
          </AppText>
        </View>
      ))}
      {draft ? (
        <View style={{ flex: draft.weeks }}>
          <View style={[styles.piece, { backgroundColor: added, borderColor: addedEdge, borderWidth: 1 }]} />
          <AppText variant="caption" color="textSecondary" numberOfLines={1}>
            {formatShortDate(draft.startDate)}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: { flexDirection: 'row', gap: space[1], paddingTop: space[3], paddingBottom: space[1] },
  block: { flexDirection: 'row', gap: space[1] },
  piece: {
    height: 16,
    marginBottom: space[1],
    borderTopLeftRadius: 3,
    borderTopRightRadius: 5,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 2,
  },
});
