import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Enter } from '@/components/enter';
import type { SessionSummary } from '@/db/queries/schedule';
import { CutText } from '@/features/film/cut-text';
import { addDays } from '@/lib/dates';
import { formatDate, formatWeekday } from '@/lib/format';
import { useToday } from '@/lib/use-today';
import { space, useTheme } from '@/theme';

import { LargeSessionCard, SessionCard, sessionKey } from './session-cards';
import { useTodayTile } from './today-tile';

const DATE_WIDTH = 56;

type WeekViewProps = {
  monday: string;
  sessions: SessionSummary[];
  /** Day opened from Home's week strip: its date is ringed. */
  focus?: string | null;
  /** Position of that day in the list, once laid out. */
  onFocusLayout?: (y: number) => void;
};

/** The week as a diary: dates in the margin, one card per session (docs/screens.md S2). */
export function WeekView({ monday, sessions, focus, onFocusLayout }: WeekViewProps) {
  const now = useToday();
  return (
    <View style={styles.root}>
      {Array.from({ length: 7 }, (_, index) => {
        const date = addDays(monday, index);
        return (
          <Enter
            key={date}
            index={index}
            onLayout={date === focus ? (event) => onFocusLayout?.(event.nativeEvent.layout.y) : undefined}
            style={styles.day}>
            <Day
              date={date}
              sessions={sessions.filter((session) => session.scheduledDate === date)}
              isToday={date === now}
              ringed={date === focus && date !== now}
            />
          </Enter>
        );
      })}
    </View>
  );
}

type DayProps = { date: string; sessions: SessionSummary[]; isToday: boolean; ringed: boolean };

function Day({ date, sessions, isToday, ringed }: DayProps) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const tile = useTodayTile();
  const rest = sessions.length === 0;
  const quiet = rest && !isToday;
  const cardWidth = width - 2 * space[4] - DATE_WIDTH - space[2];
  const Card = isToday ? LargeSessionCard : SessionCard;
  return (
    <>
      <View
        accessible
        accessibilityRole="header"
        accessibilityLabel={`${formatDate(date)}${isToday ? ', today' : ''}${rest ? ', rest' : ''}`}
        style={[
          styles.date,
          quiet ? styles.quietDate : styles.fullDate,
          { borderColor: ringed ? colors.textPrimary : 'transparent' },
          isToday && { backgroundColor: tile.background, borderColor: tile.background },
        ]}>
        <CutText
          height={quiet ? 24 : 38}
          maxWidth={DATE_WIDTH - space[2]}
          color={isToday ? tile.ink : quiet ? colors.textTertiary : colors.textPrimary}
          label="">
          {String(Number(date.slice(8)))}
        </CutText>
        {quiet ? null : (
          <AppText
            variant="label"
            color="textSecondary"
            maxFontSizeMultiplier={1.2}
            style={isToday && { color: tile.ink }}>
            {formatWeekday(date)}
          </AppText>
        )}
      </View>
      {rest ? (
        <View style={styles.rest} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <AppText variant="label" color="textSecondary">
            {isToday ? 'Rest' : `${formatWeekday(date)}, rest`}
          </AppText>
        </View>
      ) : (
        <View style={styles.sessions}>
          {sessions.map((session) => (
            <Card key={sessionKey(session)} session={session} width={cardWidth} />
          ))}
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  root: { gap: space[2] },
  day: { flexDirection: 'row', gap: space[2] },
  date: { width: DATE_WIDTH, alignItems: 'center', borderWidth: 2, borderRadius: 18, borderCurve: 'continuous', alignSelf: 'flex-start' },
  quietDate: { height: 40, justifyContent: 'center' },
  fullDate: { minHeight: 84, paddingTop: 9, gap: 2 },
  rest: { justifyContent: 'center', paddingLeft: space[4] },
  sessions: { flex: 1, gap: space[2] },
});
