import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Button } from '@/components/button';
import { ChoiceChip } from '@/components/choice-chip';
import { IconButton } from '@/components/icon-button';
import { Screen, useTopScrollOffset } from '@/components/screen';
import { SegmentedControl } from '@/components/segmented-control';
import { Sheet } from '@/components/sheet';
import { getCalendarPrograms } from '@/db/queries/enrollment';
import { getCalendarSessions, type SessionSummary } from '@/db/queries/schedule';
import { useDbQuery } from '@/db/use-db-version';
import { MonthView } from '@/features/calendar/month-view';
import { SwipePager } from '@/features/calendar/swipe-pager';
import { SessionLine, WeekView } from '@/features/calendar/week-view';
import { openSession } from '@/features/session/session-card';
import { addDays, endOfMonth, mondayOf, startOfMonth, today } from '@/lib/dates';
import { formatDate, formatMonth, formatWeekRange } from '@/lib/format';
import { space, useTheme } from '@/theme';

type Mode = 'week' | 'month';
const FREE = 'free';
// Share of the screen height where a day opened from Today lands, at the lowest.
const FOCUS_LINE = 0.4;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// S2 Calendar (docs/screens.md).
export default function CalendarScreen() {
  const { programTone } = useTheme();
  const [mode, setMode] = useState<Mode>('week');
  const [anchor, setAnchor] = useState(today);
  // Filters are kept as what is hidden, so new programs show up by default.
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [day, setDay] = useState<string | null>(null);
  const [pending, setPending] = useState<SessionSummary | null>(null);
  // Opened from Today's week strip: `date` is the tapped day, `at` makes each tap a new request.
  const params = useLocalSearchParams<{ date?: string; at?: string }>();
  const [focus, setFocus] = useState<string | null>(null);

  const monday = mondayOf(anchor);
  const month = startOfMonth(anchor);
  const from = mode === 'week' ? monday : mondayOf(month);
  const to = mode === 'week' ? addDays(monday, 6) : addDays(mondayOf(endOfMonth(month)), 6);

  const programs = useDbQuery(getCalendarPrograms, 'calendar-programs');
  const all = useDbQuery(() => getCalendarSessions(from, to), `${from}:${to}`);
  const sessions = all.filter((session) => !hidden.has(session.program?.id ?? FREE));

  const [lastMove, setLastMove] = useState<1 | -1>(1);
  const move = (direction: 1 | -1) => {
    setLastMove(direction);
    setFocus(null);
    setAnchor(mode === 'week' ? addDays(monday, direction * 7) : startOfMonth(anchor, direction));
  };
  // Adjusted during render (not in an effect) when a new tap arrives.
  const [seenAt, setSeenAt] = useState<string | undefined>(undefined);
  if (params.at !== seenAt) {
    setSeenAt(params.at);
    if (params.date && DATE.test(params.date)) {
      setMode('week');
      setAnchor(params.date);
      setFocus(params.date);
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

  const daySessions = day ? sessions.filter((session) => session.scheduledDate === day) : [];

  return (
    <Screen
      scroll
      scrollRef={scroll}
      title={mode === 'week' ? formatWeekRange(from, to) : formatMonth(month)}
      headerLeft={<IconButton icon={ChevronLeft} label={`Previous ${mode}`} variant="plain" onPress={() => move(-1)} />}
      headerRight={<IconButton icon={ChevronRight} label={`Next ${mode}`} variant="plain" onPress={() => move(1)} />}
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
            onPress={() => {
              setAnchor(today());
              setFocus(null);
            }}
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
          <ChoiceChip label="Free sessions" selected={!hidden.has(FREE)} onPress={() => toggle(FREE)} />
        </ScrollView>

        <View onLayout={(event) => (pagerTop.current = event.nativeEvent.layout.y)}>
          <SwipePager pageKey={`${mode}:${from}`} direction={lastMove} onPrevious={() => move(-1)} onNext={() => move(1)}>
            {mode === 'week' ? (
              // A new tap mounts the week again, which lays the day out and scrolls to it.
              <WeekView key={seenAt} monday={monday} sessions={sessions} focus={focus} onFocusLayout={showFocus} />
            ) : (
              <MonthView from={from} to={to} month={month} sessions={sessions} onPressDay={setDay} />
            )}
          </SwipePager>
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
