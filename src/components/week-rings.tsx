import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { Check } from 'lucide-react-native';

import { AppText } from '@/components/app-text';
import { PressableScale } from '@/components/pressable-scale';
import type { DayRing, WeekPage } from '@/features/today/summary';
import { motion, radius, size, space, touch, useTheme } from '@/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

type RingLook = 'today' | 'todayDone' | 'done' | 'partial' | 'planned' | 'missed' | 'rest';

/** Visual rank, strongest first: today, done, partly done, planned, missed, rest. */
export function ringLook(day: Pick<DayRing, 'done' | 'planned' | 'missed' | 'isToday'>): RingLook {
  const complete = day.done > 0 && day.done >= day.planned;
  if (day.isToday) return complete ? 'todayDone' : 'today';
  if (complete) return 'done';
  if (day.done > 0) return 'partial';
  if (day.missed) return 'missed';
  return day.planned > 0 ? 'planned' : 'rest';
}

type RingProps = { day: DayRing; index: number; diameter: number };

/** Film theme: done is a disc of ink, today a lemon tile, planned a ring. */
function FilmDay({ day, diameter }: { day: DayRing; diameter: number }) {
  const { colors, film } = useTheme();
  const look = ringLook(day);
  const today = look === 'today' || look === 'todayDone';
  const full = look === 'done';
  const outline = look === 'planned' || look === 'partial' || look === 'missed';
  return (
    <View
      style={[
        styles.filmDay,
        { width: diameter + 2, height: diameter + 2, borderRadius: today ? 13 : (diameter + 2) / 2 },
        today && { backgroundColor: film?.lemon },
        full && { backgroundColor: colors.textPrimary },
        outline && { borderWidth: 2, borderColor: look === 'missed' ? colors.missed : colors.textSecondary },
        look === 'missed' && styles.filmMissed,
      ]}>
      <AppText
        variant="title3"
        color={full ? 'textInverse' : look === 'rest' || look === 'missed' ? 'textSecondary' : 'textPrimary'}
        style={today ? { color: film?.ink } : undefined}
        maxFontSizeMultiplier={1}>
        {day.dayOfMonth}
      </AppText>
      {look === 'todayDone' ? (
        <View style={[styles.filmCheck, { backgroundColor: colors.textPrimary, borderColor: colors.bg }]}>
          <Check size={9} strokeWidth={4} color={colors.textInverse} />
        </View>
      ) : null}
    </View>
  );
}

function Ring({ day, index, diameter }: RingProps) {
  const { colors } = useTheme();
  const look = ringLook(day);
  const thick = look === 'done' || look === 'partial';
  const stroke = thick ? size.ringStroke : size.ringStrokeThin;
  const r = (diameter - size.ringStroke) / 2;
  const circumference = 2 * Math.PI * r;
  const fraction = day.planned > 0 ? Math.min(1, day.done / day.planned) : day.done > 0 ? 1 : 0;
  const progress = useSharedValue(0);

  // Arcs fill one after the other.
  useEffect(() => {
    progress.value = withDelay(
      index * motion.stagger,
      withTiming(fraction, { duration: motion.slow, easing: Easing.out(Easing.cubic) }),
    );
  }, [fraction, index, progress]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - progress.value),
  }));

  const disc =
    look === 'today' ? colors.textPrimary : look === 'todayDone' ? colors.success : look === 'done' ? colors.successSubtle : 'none';
  const track =
    look === 'planned' ? colors.textTertiary : look === 'partial' ? colors.trackStrong : look === 'missed' ? colors.missed : 'none';
  const numberColor =
    look === 'today' || look === 'todayDone' ? 'textInverse' : look === 'missed' || look === 'rest' ? 'textSecondary' : 'textPrimary';
  const c = diameter / 2;

  return (
    <View style={{ width: diameter, height: diameter }}>
      <Svg width={diameter} height={diameter}>
        <Circle
          cx={c}
          cy={c}
          r={look === 'today' || look === 'todayDone' ? c : r}
          fill={disc}
          stroke={track}
          strokeWidth={stroke}
          strokeDasharray={look === 'missed' ? [3, 3] : undefined}
        />
        {thick ? (
          <AnimatedCircle
            cx={c}
            cy={c}
            r={r}
            stroke={colors.success}
            strokeWidth={stroke}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={circumference}
            animatedProps={animatedProps}
            transform={`rotate(-90 ${c} ${c})`}
          />
        ) : null}
      </Svg>
      <View style={styles.number}>
        <AppText
          variant={look === 'rest' || look === 'missed' ? 'bodySm' : 'bodyStrong'}
          color={numberColor}
          maxFontSizeMultiplier={1}>
          {day.dayOfMonth}
        </AppText>
      </View>
    </View>
  );
}

type DayProps = { day: DayRing; index: number; onPress: (date: string) => void; canOpen?: (date: string) => boolean };

function Day({ day, index, onPress, canOpen }: DayProps) {
  const { film } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={day.accessibilityLabel}
      accessibilityHint={canOpen ? 'Opens the session of this day' : 'Opens the calendar on this day'}
      disabled={canOpen ? !canOpen(day.date) : false}
      onPress={() => onPress(day.date)}
      style={styles.day}>
      <AppText
        variant="caption"
        color={day.isToday ? 'textPrimary' : 'textSecondary'}
        style={day.isToday ? styles.todayLabel : undefined}
        maxFontSizeMultiplier={1}>
        {day.isToday ? 'Today' : day.label}
      </AppText>
      {film ? <FilmDay day={day} diameter={size.ring} /> : <Ring day={day} index={index} diameter={size.ring} />}
    </PressableScale>
  );
}

type WeekRingsProps = {
  weeks: WeekPage[];
  /** Called with the tapped day (YYYY-MM-DD). */
  onPressDay: (date: string) => void;
  /** Whether a day leads somewhere: a rest day may not. */
  canOpen?: (date: string) => boolean;
};

/**
 * One row of rings per week, swiped horizontally. Today is a solid disc, a done
 * day a green ring, a planned day a thin ring, a missed day a dashed ring and a
 * rest day its date alone.
 */
export function WeekRings({ weeks, onPressDay, canOpen }: WeekRingsProps) {
  const { colors, film } = useTheme();
  const reduced = useReducedMotion();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const currentIndex = Math.max(0, weeks.findIndex((week) => week.isCurrent));
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(currentIndex);
  const week = weeks[index] ?? weeks[currentIndex];

  const onLayout = (event: LayoutChangeEvent) => setWidth(Math.round(event.nativeEvent.layout.width));
  const goToday = () => {
    scroll.current?.scrollTo({ x: currentIndex * width, animated: !reduced });
    setIndex(currentIndex);
  };

  const header = (
    <View style={styles.header}>
      <View style={styles.title} accessible accessibilityRole="header">
        <AppText variant="bodyStrong">{week?.title}</AppText>
        <AppText variant="bodySm" color="textSecondary">
          {week?.count}
        </AppText>
      </View>
      {index !== currentIndex ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to this week"
          hitSlop={(touch.min - size.pill) / 2}
          onPress={goToday}
          style={({ pressed }) => [styles.todayButton, { borderColor: colors.trackStrong, opacity: pressed ? 0.7 : 1 }]}>
          <AppText variant="caption">Today</AppText>
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <View style={styles.root}>
      {film ? null : header}

      <View onLayout={onLayout}>
        {width > 0 ? (
          <ScrollView
            ref={scroll}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            contentOffset={{ x: currentIndex * width, y: 0 }}
            onMomentumScrollEnd={(event) => setIndex(Math.round(event.nativeEvent.contentOffset.x / width))}>
            {weeks.map((page) => (
              <View key={page.monday} style={[styles.page, { width }]}>
                {page.days.map((day, dayIndex) => (
                  <Day key={day.date} day={day} index={dayIndex} onPress={onPressDay} canOpen={canOpen} />
                ))}
              </View>
            ))}
          </ScrollView>
        ) : (
          <View style={{ height: size.ring + DAY_EXTRA }} />
        )}
      </View>

      {/* Film: the week is named only when it is not this one. */}
      {film ? (index === currentIndex ? null : header) : (
        <View style={styles.pager} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {weeks.map((page, pageIndex) => (
            <View
              key={page.monday}
              style={[
                styles.pagerDot,
                pageIndex === index
                  ? { width: PAGER_ACTIVE, backgroundColor: colors.textPrimary }
                  : { backgroundColor: colors.trackStrong },
              ]}
            />
          ))}
        </View>
      )}
    </View>
  );
}

// Weekday label and gaps around a ring.
const DAY_EXTRA = 32;
const PAGER_ACTIVE = 16;

const styles = StyleSheet.create({
  root: { gap: space[3] },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: size.pill },
  title: { flexDirection: 'row', alignItems: 'baseline', gap: space[2] },
  todayButton: {
    height: size.pill,
    paddingHorizontal: space[3],
    borderRadius: radius.full,
    borderWidth: 1,
    justifyContent: 'center',
  },
  page: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { flex: 1, alignItems: 'center', gap: space[1], paddingVertical: space[1] },
  todayLabel: { fontWeight: '700' },
  filmDay: { alignItems: 'center', justifyContent: 'center' },
  filmMissed: { borderStyle: 'dashed' },
  filmCheck: {
    position: 'absolute',
    right: -5,
    bottom: -5,
    width: 19,
    height: 19,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  number: { position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' },
  pager: { flexDirection: 'row', justifyContent: 'center', gap: space[1] + 2 },
  pagerDot: { width: 6, height: 6, borderRadius: 3 },
});
