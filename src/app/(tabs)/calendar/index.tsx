import { router, useLocalSearchParams } from 'expo-router';
import { Check, ListFilter } from 'lucide-react-native';
import { useRef, useState, type ComponentRef } from 'react';
import { Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { PressableScale } from '@/components/pressable-scale';
import { SegmentedControl } from '@/components/segmented-control';
import { Sheet } from '@/components/sheet';
import { getCalendarPrograms } from '@/db/queries/enrollment';
import { getCalendarSessions, type SessionSummary } from '@/db/queries/schedule';
import { useDbQuery } from '@/db/use-db-version';
import { FREE, hiddenToParam, isShown, type Hidden } from '@/features/calendar/filter';
import { MonthView } from '@/features/calendar/month-view';
import { periodAt, periodIndex, type CalendarMode } from '@/features/calendar/period';
import { SwipePager } from '@/features/calendar/swipe-pager';
import { useTodayTile } from '@/features/calendar/today-tile';
import { WeekView } from '@/features/calendar/week-view';
import { CutText } from '@/features/film/cut-text';
import { openSession } from '@/features/session/session-action';
import { today } from '@/lib/dates';
import { formatMonthTitle, formatWeekRange } from '@/lib/format';
import { useToday } from '@/lib/use-today';
import { size, space, touch, useTheme } from '@/theme';

// Share of the screen height where a day opened from Home lands, at the lowest.
const FOCUS_LINE = 0.4;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TODAY_WIDTH = 76;

type CalendarPageProps = {
  mode: CalendarMode;
  index: number;
  hidden: Hidden;
  focus: string | null;
  onFocusLayout: (y: number) => void;
  onPressDay: (date: string, sessions: SessionSummary[]) => void;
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
  const { colors } = useTheme();
  const tile = useTodayTile();
  const insets = useSafeAreaInsets();
  const now = useToday();
  const [mode, setMode] = useState<CalendarMode>('week');
  const [anchor, setAnchor] = useState(today);
  const [hidden, setHidden] = useState<Hidden>(new Set());
  const [filtering, setFiltering] = useState(false);
  // Opened from Home's week strip: `date` is the tapped day, `at` makes each tap a new request.
  const params = useLocalSearchParams<{ date?: string; at?: string }>();
  const [focus, setFocus] = useState<string | null>(null);

  const index = periodIndex(mode, anchor);
  const period = periodAt(mode, index);
  const away = index !== periodIndex(mode, now);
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
  const { width, height } = useWindowDimensions();
  // iOS insets the content under the status bar by itself, and rests at minus that inset.
  const autoInset = Platform.OS === 'ios';
  const showFocus = (y: number) => {
    if (scrolledFor.current === seenAt) return;
    scrolledFor.current = seenAt;
    const top = autoInset ? -insets.top : 0;
    scroll.current?.scrollTo({ y: Math.max(top, pagerTop.current + y - height * FOCUS_LINE), animated: false });
  };

  const toggle = (id: string) =>
    setHidden((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const openDay = (date: string, sessions: SessionSummary[]) => {
    if (sessions.length === 1) openSession(sessions[0]);
    else router.push({ pathname: '/day/[date]', params: { date, hidden: hiddenToParam(hidden) } });
  };

  const title = mode === 'week' ? formatWeekRange(period.from, period.to) : formatMonthTitle(period.start, now);
  const filtered = hidden.size > 0;
  const sources = [...programs.map(({ programId, name }) => ({ id: programId, name })), { id: FREE, name: 'Free sessions' }];
  const buttonsWidth = touch.min + space[2] + (away ? TODAY_WIDTH + space[2] : 0);

  return (
    <View collapsable={false} style={[styles.root, { backgroundColor: colors.bg }]}>
      <ScrollView
        ref={scroll}
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingTop: (autoInset ? 0 : insets.top) + space[2] }]}>
        <View style={styles.head}>
          <View
            accessible
            accessibilityRole="header"
            accessibilityLabel={title}
            // Screen readers cannot drag the pages.
            accessibilityActions={[
              { name: 'previous', label: `Previous ${mode}` },
              { name: 'next', label: `Next ${mode}` },
            ]}
            onAccessibilityAction={({ nativeEvent }) => move(nativeEvent.actionName === 'next' ? 1 : -1)}>
            <CutText height={46} maxWidth={width - 2 * space[4] - space[1] - buttonsWidth} label="">
              {title}
            </CutText>
          </View>
          <View style={styles.buttons}>
            {away ? (
              <PressableScale
                accessibilityRole="button"
                onPress={() => jumpTo(today(), null)}
                style={[styles.button, styles.today, { backgroundColor: colors.card }]}>
                <AppText variant="bodyStrong" maxFontSizeMultiplier={1.2}>
                  Today
                </AppText>
              </PressableScale>
            ) : null}
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={filtered ? 'Filter, on' : 'Filter'}
              onPress={() => setFiltering(true)}
              style={[styles.button, { backgroundColor: filtered ? tile.background : colors.card }]}>
              <ListFilter size={size.icon.md} strokeWidth={2.2} color={filtered ? tile.ink : colors.textPrimary} />
            </PressableScale>
          </View>
        </View>

        <SegmentedControl
          options={[
            { value: 'week', label: 'Week' },
            { value: 'month', label: 'Month' },
          ]}
          value={mode}
          onChange={setMode}
        />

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
                onPressDay={openDay}
              />
            )}
          />
        </View>
      </ScrollView>
      {/* The content scrolls under the clock, not through it. */}
      <View pointerEvents="none" style={[styles.statusBar, { height: insets.top, backgroundColor: colors.bg }]} />

      <Sheet visible={filtering} title="Show" onClose={() => setFiltering(false)}>
        {sources.map(({ id, name }) => {
          const on = !hidden.has(id);
          return (
            <PressableScale
              key={id}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              onPress={() => toggle(id)}
              style={styles.source}>
              <AppText variant="bodyStrong" style={styles.sourceName}>
                {name}
              </AppText>
              <View
                style={[
                  styles.check,
                  on
                    ? { backgroundColor: tile.background, borderColor: tile.background }
                    : { borderColor: colors.textTertiary },
                ]}>
                {on ? <Check size={size.icon.sm} strokeWidth={3} color={tile.ink} /> : null}
              </View>
            </PressableScale>
          );
        })}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  // Bottom room for the tab bar and the session bar.
  content: { gap: space[4], paddingHorizontal: space[4], paddingBottom: space[16] },
  head: { minHeight: touch.min, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginLeft: space[1] },
  buttons: { flexDirection: 'row', gap: space[2] },
  button: {
    width: touch.min,
    height: touch.min,
    borderRadius: touch.min / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  today: { width: TODAY_WIDTH },
  statusBar: { position: 'absolute', top: 0, left: 0, right: 0 },
  source: { minHeight: touch.workout, flexDirection: 'row', alignItems: 'center', gap: space[3] },
  sourceName: { flex: 1 },
  check: { width: 28, height: 28, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
