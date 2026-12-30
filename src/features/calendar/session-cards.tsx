import { ChevronRight } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { PressableScale } from '@/components/pressable-scale';
import type { Category } from '@/db/enums';
import type { SessionSummary } from '@/db/queries/schedule';
import { CutBar, CutChip } from '@/features/film/cut-bar';
import { volumeLabel } from '@/features/film/figures';
import { CARD_RADIUS, DoneTag, SessionTitle } from '@/features/film/parts';
import { openSession } from '@/features/session/session-action';
import { formatDate } from '@/lib/format';
import { categoryLabels } from '@/lib/labels';
import { size, space, useTheme } from '@/theme';

import { categoryNames, categoryVolumes, sessionPieces } from './strips';

const BORDER = 2;
/** Room of the sets and the `Done` tag, beside the title of the large card. */
const SIDE = 96;
/** Rough widths on the first line of a card: a letter of the title, one of the note, the tag and the chevron. */
const LINE = { title: 10.5, note: 8, tag: 73, chevron: 36 };

export const sessionKey = (session: SessionSummary) => session.scheduledSessionId ?? session.workoutId ?? session.title;

/** Colour of a category, the same in light and dark. */
export function usePrint(): (category: Category) => string {
  const { categories } = useTheme();
  return (category) => categories[category].fill[1];
}

function describe(session: SessionSummary): string {
  const state = { done: 'done', missed: 'missed', in_progress: 'in progress', planned: 'planned' }[session.status];
  return [session.title, formatDate(session.scheduledDate), categoryNames(session.items), volumeLabel(session.items), state]
    .filter(Boolean)
    .join(', ');
}

/** What is said of a session at the end of a line. */
function noteOf({ status, items }: SessionSummary): string {
  if (status === 'missed') return 'Missed';
  if (status === 'in_progress') return `${items.filter((item) => item.state !== 'todo').length}/${items.length} done`;
  return volumeLabel(items);
}

function SessionBar({ session, width, height }: { session: SessionSummary; width: number; height: number }) {
  const { colors } = useTheme();
  const print = usePrint();
  return (
    <CutBar
      pieces={sessionPieces(session).map(({ category, ...piece }) => ({
        ...piece,
        color: piece.look === 'missed' ? colors.missed : print(category),
      }))}
      width={width}
      height={height}
      seed={sessionKey(session)}
    />
  );
}

function Note({ children }: { children: string }) {
  return (
    <AppText variant="label" color="textSecondary" numberOfLines={1} style={styles.note}>
      {children}
    </AppText>
  );
}

type SessionCardProps = {
  session: SessionSummary;
  /** Outer width: the bar is drawn to fit. */
  width: number;
};

/** A session of the week: title, bar of its categories, their names. */
export function SessionCard({ session, width }: SessionCardProps) {
  const { colors } = useTheme();
  const missed = session.status === 'missed';
  const note = noteOf(session);
  const inner = width - 2 * (space[4] + BORDER);
  const line = session.title.length * LINE.title + note.length * LINE.note + LINE.chevron;
  // The title comes first: without room for both, the note goes down a line.
  const noteBeside = missed || line + (session.status === 'done' ? LINE.tag : 0) <= inner;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={describe(session)}
      onPress={() => openSession(session)}
      style={[
        styles.card,
        styles.small,
        missed ? { borderColor: colors.track } : { borderColor: colors.card, backgroundColor: colors.card },
        missed && styles.missed,
      ]}>
      <View style={styles.line}>
        <AppText variant="title3" numberOfLines={1} style={styles.title}>
          {session.title}
        </AppText>
        {session.status === 'done' ? <DoneTag /> : null}
        <View style={styles.end}>
          {noteBeside ? <Note>{note}</Note> : null}
          <ChevronRight size={size.icon.sm} strokeWidth={2} color={colors.textSecondary} />
        </View>
      </View>
      {session.items.length > 0 ? <SessionBar session={session} width={inner} height={17} /> : null}
      <View style={styles.line}>
        <AppText variant="bodySm" color="textSecondary" numberOfLines={1} style={styles.names}>
          {categoryNames(session.items) || 'No exercises'}
        </AppText>
        {noteBeside ? null : <Note>{note}</Note>}
      </View>
    </PressableScale>
  );
}

/** The session of today, or one to pick: its title cut out, and the sets of each category. */
export function LargeSessionCard({ session, width }: SessionCardProps) {
  const { colors } = useTheme();
  const print = usePrint();
  const inner = width - 2 * space[4];
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={describe(session)}
      onPress={() => openSession(session)}
      style={[styles.card, styles.large, { backgroundColor: colors.card }]}>
      <View style={styles.head}>
        <SessionTitle title={session.title} height={54} maxWidth={inner - SIDE} />
        <View style={styles.side}>
          {session.status === 'done' ? <DoneTag /> : null}
          <View style={styles.sideNote}>
            <Note>{noteOf(session)}</Note>
            <ChevronRight size={size.icon.sm} strokeWidth={2} color={colors.textSecondary} />
          </View>
        </View>
      </View>
      {session.items.length > 0 ? <SessionBar session={session} width={inner} height={24} /> : null}
      <View style={styles.legend}>
        {categoryVolumes(session.items).map(({ category, volume }) => (
          <View key={category}>
            <View style={styles.key}>
              <CutChip color={print(category)} seed={category} />
              <AppText variant="caption" color="textSecondary">
                {categoryLabels[category]}
              </AppText>
            </View>
            <AppText variant="bodyStrong" style={styles.volume}>
              {volume}
            </AppText>
          </View>
        ))}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: CARD_RADIUS, borderCurve: 'continuous', paddingHorizontal: space[4] },
  small: { minHeight: 84, justifyContent: 'center', gap: 5, paddingVertical: space[1], borderWidth: BORDER },
  missed: { borderStyle: 'dashed' },
  line: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  title: { flexShrink: 1 },
  names: { flex: 1 },
  end: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: space[1] },
  note: { flexShrink: 0 },
  large: { gap: space[2], paddingTop: 14, paddingBottom: space[3] },
  head: { minHeight: 54, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: space[2] },
  side: { alignItems: 'flex-end', gap: 6 },
  sideNote: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: space[3], rowGap: space[1] },
  key: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  volume: { marginLeft: 16 },
});
