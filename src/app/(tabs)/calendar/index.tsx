import { useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Button } from '@/components/button';
import { ChoiceChip } from '@/components/choice-chip';
import { Screen, useTopScrollOffset } from '@/components/screen';
import { SegmentedControl } from '@/components/segmented-control';
import { Sheet } from '@/components/sheet';
import { getCalendarPrograms } from '@/db/queries/enrollment';
import { getCalendarSessions, type SessionSummary } from '@/db/queries/schedule';
import { useDbQuery } from '@/db/use-db-version';
import { MonthView } from '@/features/calendar/month-view';
import { periodAt, periodIndex, type CalendarMode } from '@/features/calendar/period';
import { SwipePager } from '@/features/calendar/swipe-pager';
import { SessionLine, WeekView } from '@/features/calendar/week-view';
import { openSession } from '@/features/session/session-action';
import { today } from '@/lib/dates';
import { formatDate, formatMonth, formatWeekRange } from '@/lib/format';
import { space, useTheme } from '@/theme';

const FREE = 'free';
// Share of the screen height where a day opened from Today lands, at the lowest.
const FOCUS_LINE = 0.4;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const isShown = (session: SessionSummary, hidden: ReadonlySet<string>) => !hidden.has(session.program?.id ?? FREE);

type CalendarPageProps = {
  mode: CalendarMode;
  index: number;
  hidden: ReadonlySet<string>;
  focus: string | null;
  onFocusLayout: (y: number) => void;
  onPressDay: (date: string) => void;
};

/** One week or month. It reads its own sessions, so turning a page only loads the new neighbour. */
function CalendarPage({ mode, index, hidden, focus, onFocusLayout, onPressDay }: CalendarPageProps) {
  const { start, from, to } = periodAt(mode, index);
  const sessions = useDbQuery(() => getCalendarSessions(from, to), `${from}:${to}`).filter((session) =>
    isShown(session, hidden),
  );
  return mode === 'week' ? (
    <WeekView monday={from} sessions={sessions} focus={focus} onFocusLayout={onFocusLayout} />
  ) : (
    <MonthView from={from} to={to} month={start} sessions={sessions} onPressDay={onPressDay} />
  );
}

// S2 Calendar (docs/screens.md).
export default function CalendarScreen() {
  const { colors, programTone } = useTheme();
  const [mode, setMode] = useState<CalendarMode>('week');
  const [anchor, setAnchor] = useState(today);
  // Filters are kept as what is hidden, so new programs show up by default.
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [day, setDay] = useState<string | null>(null);
  const [pending, setPending] = useState<SessionSummary | null>(null);
  // Opened from Today's week strip: `date` is the tapped day, `at` makes each tap a new request.
  const params = useLocalSearchParams<{ date?: string; at?: string }>();
  const [focus, setFocus] = useState<string | null>(null);

  const index = periodIndex(mode, anchor);
  const period = periodAt(mode, index);
  // Jumping to a date (not a swipe) starts the pager again there.
  const [jumps, setJumps] = useState(0);
  const jumpTo = (date: string, focused: string | null) => {
    setAnchor(date);
    setFocus(focused);
    setJumps((count) => count + 1);
  };
  const move = (step: 1 | -1) => jumpTo(periodAt(mode, index + step).start, null);

  const programs = useDbQuery(getCalendarPrograms, 'calendar-programs');
  // Adjusted during render (not in an effect) when a new tap arrives.
  const [seenAt, setSeenAt] = useState<string | undefined>(undefined);
  if (params.at !== seenAt) {
    setSeenAt(params.at);
    if (params.date && DATE.test(params.date)) {
      setMode('week');
      jumpTo(params.date, params.date);
    }
  }

  // The tapped day may sit below the fold: scroll to it, once per tap.
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const pagerTop = useRef(0);
  const scrolledFor = useRef<string | undefined>(undefined);
  const top = useTopScrollOffset();
  const { height } = useWindowDimensions();
  const showFocus = (y: number) => {
    if (scrolledFor.current === seenAt) return;
    scrolledFor.current = seenAt;
    scroll.current?.scrollTo({ y: Math.max(top, pagerTop.current + y - height * FOCUS_LINE), animated: false });
  };

  const toggle = (id: string) =>
    setHidden((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const daySessions = useDbQuery(() => (day ? getCalendarSessions(day, day) : []), `calendar-day-${day}`).filter((session) =>
    isShown(session, hidden),
  );

  return (
    <Screen
      scroll
      scrollRef={scroll}
      title={mode === 'week' ? formatWeekRange(period.from, period.to) : formatMonth(period.start)}
      style={styles.content}>
        <View style={styles.modeRow}>
          <View style={styles.mode}>
            <SegmentedControl
              options={[
                { value: 'week', label: 'Week' },
                { value: 'month', label: 'Month' },
              ]}
              value={mode}
              onChange={setMode}
            />
          </View>
          <Button
            title="Today"
            variant="secondary"
            onPress={() => jumpTo(today(), null)}
            // Screen readers cannot drag the pages.
            accessibilityActions={[
              { name: 'previous', label: `Previous ${mode}` },
              { name: 'next', label: `Next ${mode}` },
            ]}
            onAccessibilityAction={({ nativeEvent }) => move(nativeEvent.actionName === 'next' ? 1 : -1)}
          />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          {programs.map((program) => (
            <ChoiceChip
              key={program.programId}
              label={program.name}
              dotColor={programTone(program.color).main}
              selected={!hidden.has(program.programId)}
              onPress={() => toggle(program.programId)}
            />
          ))}
          <ChoiceChip
            label="Free sessions"
            dotColor={colors.textSecondary}
            selected={!hidden.has(FREE)}
            onPress={() => toggle(FREE)}
          />
        </ScrollView>

        <View onLayout={(event) => (pagerTop.current = event.nativeEvent.layout.y)}>
          <SwipePager
            key={`${mode}:${jumps}`}
            index={index}
            onChange={(next) => setAnchor(periodAt(mode, next).start)}
            renderPage={(page) => (
              <CalendarPage
                mode={mode}
                index={page}
                hidden={hidden}
                focus={focus}
                onFocusLayout={showFocus}
                onPressDay={setDay}
              />
            )}
          />
        </View>

      <Sheet
        visible={day != null}
        title={day ? formatDate(day) : ''}
        onClose={() => setDay(null)}
        onDismiss={() => {
          // Navigate once the sheet is gone, or the push is lost under it.
          if (pending) openSession(pending);
          setPending(null);
        }}>
        {daySessions.map((session) => (
          <SessionLine
            key={session.scheduledSessionId ?? session.workoutId}
            session={session}
            onPress={() => {
              setPending(session);
              setDay(null);
            }}
          />
        ))}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space[4], paddingTop: space[3] },
  filters: { gap: space[2] },
  modeRow: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  mode: { flex: 1 },
});
