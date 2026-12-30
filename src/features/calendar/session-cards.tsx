import { ChevronRight } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { PressableScale } from '@/components/pressable-scale';
import type { Category } from '@/db/enums';
import type { SessionSummary } from '@/db/queries/schedule';
import { CutBar } from '@/features/film/cut-bar';
import { volumeLabel } from '@/features/film/figures';
import { CARD_RADIUS, DoneTag } from '@/features/film/parts';
import { openSession } from '@/features/session/session-action';
import { isLogged } from '@/features/schedule/schedule';
import { formatDate } from '@/lib/format';
import { size, space, useTheme } from '@/theme';

import { categoryNames, sessionPieces } from './strips';

const BORDER = 2;

const CHEVRON_INSET = 5;
/** Width the chevron takes beside the content. */
const CHEVRON = space[2] + size.icon.sm - CHEVRON_INSET;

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

/** Where a session stands, when it is neither planned nor done. */
function stateOf({ status, items }: SessionSummary): string | null {
  if (status === 'missed') return 'Missed';
  if (status === 'in_progress') return `${items.filter(isLogged).length}/${items.length} done`;
  return null;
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

/** A session: its title and state, a bar of its categories, then their names and the volume. */
export function SessionCard({ session, width }: SessionCardProps) {
  const { colors } = useTheme();
  const missed = session.status === 'missed';
  const state = stateOf(session);
  const volume = volumeLabel(session.items);
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={describe(session)}
      onPress={() => openSession(session)}
      style={[
        styles.card,
        missed ? { borderColor: colors.track } : { borderColor: colors.card, backgroundColor: colors.card },
        missed && styles.missed,
      ]}>
      <View style={styles.content}>
        <View style={styles.line}>
          <AppText variant="title3" numberOfLines={1} style={styles.title}>
            {session.title}
          </AppText>
          {session.status === 'done' ? <DoneTag /> : state ? <Note>{state}</Note> : null}
        </View>
        {session.items.length > 0 ? (
          <SessionBar session={session} width={width - 2 * (space[4] + BORDER) - CHEVRON} height={17} />
        ) : null}
        <View style={[styles.line, styles.foot]}>
          <AppText variant="bodySm" color="textSecondary" numberOfLines={3} style={styles.names}>
            {categoryNames(session.items) || 'No exercises'}
          </AppText>
          {volume ? <Note>{volume}</Note> : null}
        </View>
      </View>
      <ChevronRight size={size.icon.sm} strokeWidth={2} color={colors.textSecondary} style={styles.chevron} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: 84,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    paddingHorizontal: space[4],
    paddingVertical: space[1],
    borderWidth: BORDER,
    borderRadius: CARD_RADIUS,
    borderCurve: 'continuous',
  },
  content: { flex: 1, gap: 5 },
  missed: { borderStyle: 'dashed' },
  line: { minHeight: 20, flexDirection: 'row', alignItems: 'center', gap: space[2] },
  // On a narrow phone a long volume goes under the names.
  foot: { alignItems: 'flex-start', flexWrap: 'wrap', rowGap: 0 },
  title: { flex: 1 },
  names: { flexGrow: 1, flexShrink: 1, flexBasis: 96 },
  // Its drawing ends before its box.
  chevron: { marginRight: -CHEVRON_INSET },
  note: { flexShrink: 0, marginLeft: 'auto' },
});
