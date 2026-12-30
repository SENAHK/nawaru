import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { PressableScale } from '@/components/pressable-scale';
import type { SessionSummary } from '@/db/queries/schedule';
import { CutBar } from '@/features/film/cut-bar';
import { CutText } from '@/features/film/cut-text';
import { addDays, diffDays } from '@/lib/dates';
import { formatDate } from '@/lib/format';
import { useToday } from '@/lib/use-today';
import { space, useTheme } from '@/theme';

import { sessionKey, usePrint } from './session-cards';
import { sessionPieces } from './strips';
import { useTodayTile } from './today-tile';

const weekdays = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const MAX_BARS = 3;
const BAR_WIDTH = 42;

type MonthViewProps = {
  /** Monday of the first row and Sunday of the last. */
  from: string;
  to: string;
  month: string;
  sessions: SessionSummary[];
  onPressDay: (date: string, sessions: SessionSummary[]) => void;
};

/** Seven-column grid: under each date, one bar per session (docs/screens.md S2). */
export function MonthView({ from, to, month, sessions, onPressDay }: MonthViewProps) {
  const now = useToday();
  const weeks = Math.round((diffDays(from, to) + 1) / 7);
  return (
    <View>
      <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {weekdays.map((day, index) => (
          <AppText key={index} variant="label" color="textSecondary" style={styles.weekday}>
            {day}
          </AppText>
        ))}
      </View>
      <View style={styles.weeks}>
        {Array.from({ length: weeks }, (_, week) => (
          <View key={week} style={styles.row}>
            {Array.from({ length: 7 }, (_, index) => {
              const date = addDays(from, week * 7 + index);
              const day = sessions.filter((session) => session.scheduledDate === date);
              return (
                <Day
                  key={date}
                  date={date}
                  sessions={day}
                  isToday={date === now}
                  inMonth={date.slice(0, 7) === month.slice(0, 7)}
                  // Six weeks have to fit too.
                  height={weeks > 5 ? 80 : 90}
                  onPress={() => onPressDay(date, day)}
                />
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

type DayProps = {
  date: string;
  sessions: SessionSummary[];
  isToday: boolean;
  inMonth: boolean;
  height: number;
  onPress: () => void;
};

function Day({ date, sessions, isToday, inMonth, height, onPress }: DayProps) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const print = usePrint();
  const tile = useTodayTile();
  const cell = (width - 2 * space[4]) / 7;
  const rest = sessions.length === 0;
  const label = [
    formatDate(date),
    isToday ? 'today' : null,
    ...(rest ? ['rest'] : sessions.map(({ title, status }) => `${title} ${status.replace('_', ' ')}`)),
  ];
  return (
    <PressableScale
      accessibilityRole={rest ? undefined : 'button'}
      accessibilityLabel={label.filter(Boolean).join(', ')}
      disabled={rest}
      onPress={onPress}
      style={[styles.cell, { height }, isToday && { backgroundColor: tile.background }, !inMonth && styles.outside]}>
      <CutText
        height={32}
        maxWidth={cell - space[1]}
        color={isToday ? tile.ink : rest ? colors.textTertiary : colors.textPrimary}
        label="">
        {String(Number(date.slice(8)))}
      </CutText>
      <View style={styles.bars}>
        {sessions.slice(0, MAX_BARS).map((session) => (
          <CutBar
            key={sessionKey(session)}
            pieces={sessionPieces(session).map(({ category, ...piece }) => ({
              ...piece,
              // The tints are lost on lemon.
              color: isToday ? tile.ink : piece.look === 'missed' ? colors.missed : print(category),
            }))}
            width={Math.min(BAR_WIDTH, cell - space[2])}
            height={sessions.length >= MAX_BARS ? 9 : 13}
            seed={sessionKey(session)}
          />
        ))}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  weeks: { gap: space[2], marginTop: space[2] },
  row: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center' },
  cell: { flex: 1, alignItems: 'center', paddingTop: 10, gap: 6, borderRadius: 18, borderCurve: 'continuous' },
  outside: { opacity: 0.38 },
  bars: { gap: 3 },
});
