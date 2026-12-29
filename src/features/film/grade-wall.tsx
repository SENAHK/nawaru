import 'expo-sqlite/localStorage/install';

import { Image } from 'expo-image';
import { ChevronDown, ChevronUp, MoveVertical, Trash2, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Animated as NativeAnimated, Easing, Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, useExclusiveGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, { interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { AppText } from '@/components/app-text';
import { PressableScale } from '@/components/pressable-scale';
import { boulderGrades, type BoulderGradeSystem } from '@/lib/grades';
import { haptic } from '@/lib/haptics';
import { motion, space, useTheme } from '@/theme';

import { CutText } from './cut-text';
import { HOLD_RATIO, routeHolds, routeX, shapeOf } from './grade-route';
import { HoldPhoto } from './holds';
import { CONTROL_RADIUS, RoundButton, useFilm } from './parts';

/** Finger travel for one grade: about what the marker moves, so the whole scale fits in one slide. */
const TRAVEL = 20;
/** The route is drawn on a wall of this size, and follows the screen. */
const WALL_WIDTH = 390;
const WALL_HEIGHT = 572;
/** Room above the hardest hold and below the easiest. */
const ROUTE_TOP = 40;
const ROUTE_BOTTOM = 66;
const FIGURE = 88;
const MARKER = 40;
/** How far from a hold a tap still reaches it. */
const REACH = 44;
/** The photo stays dark in both modes. */
const WALL_INK = '#FAFAF7';

const HINT_KEY = 'nawaru.gradeHint';
const HINT_USES = 3;
// Absent when Expo evaluates the routes in Node at build time.
const storage = (globalThis as { localStorage?: Storage }).localStorage;
const hintUses = () => Number(storage?.getItem(HINT_KEY)) || 0;

type GradeWallProps = {
  visible: boolean;
  /** "Round 1, climb 3". */
  climb: string;
  system: BoulderGradeSystem;
  value: string | null;
  /** Where the marker starts when the climb has no grade. */
  near: string | null;
  onChange: (grade: string | null) => void;
  onClose: () => void;
  /** Free duration climbs can be removed from here. */
  onRemove?: () => void;
};

/**
 * The grade picker of the Film theme: the scale is a route on a rock, from the
 * easiest hold to the hardest. Slide anywhere to climb it, or tap a hold.
 *
 * Not a native page sheet: sliding down would drag the sheet instead.
 */
export function GradeWall({ visible, onClose, ...rest }: GradeWallProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      {/* A modal is outside the root view of the app: gestures need their own on Android. */}
      <GestureHandlerRootView style={styles.root}>
        <Wall onClose={onClose} {...rest} />
      </GestureHandlerRootView>
    </Modal>
  );
}

function Wall({ onChange, onClose, onRemove, ...props }: Omit<GradeWallProps, 'visible'>) {
  // Kept as opened: the climb is already unset while the modal fades out.
  const [{ climb, system, value, near, removable }] = useState({ ...props, removable: onRemove != null });
  const { colors } = useTheme();
  const film = useFilm();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const [entrance] = useState(() => new NativeAnimated.Value(0));
  const grades = boulderGrades(system);
  const [index, setIndex] = useState(() => {
    const start = [value, near].map((grade) => (grade ? grades.indexOf(grade) : -1)).find((found) => found >= 0);
    return start ?? grades.indexOf(system === 'font' ? '6A' : 'V3');
  });
  const [moved, setMoved] = useState(false);
  const [hintNeeded] = useState(() => hintUses() < HINT_USES);
  const grade = grades[index];

  useEffect(() => {
    NativeAnimated.timing(entrance, {
      toValue: 1,
      duration: reducedMotion ? 0 : motion.slow,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [entrance, reducedMotion]);

  const change = (next: number) => {
    setIndex(next);
    setMoved(true);
  };

  const save = () => {
    if (hintNeeded && moved) storage?.setItem(HINT_KEY, String(hintUses() + 1));
    onChange(grade);
    onClose();
  };

  return (
    <View style={styles.root}>
      <Pressable accessible={false} onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]} />
      <NativeAnimated.View
        accessibilityViewIsModal
        style={[
          styles.sheet,
          { marginTop: insets.top + space[4], paddingBottom: Math.max(insets.bottom, space[4]) },
          { transform: [{ translateY: entrance.interpolate({ inputRange: [0, 1], outputRange: [120, 0] }) }] },
        ]}>
        <Image source={require('@/assets/images/film/timer-climbing.webp')} contentFit="cover" style={[StyleSheet.absoluteFill, styles.rock]} />
        <View style={styles.header}>
          <View style={styles.title}>
            <CutText height={28} color={WALL_INK}>
              Grade
            </CutText>
            <AppText variant="label" style={styles.climb}>
              {climb}
            </AppText>
          </View>
          {removable || value != null ? (
            <RoundButton
              dark
              icon={Trash2}
              label={removable ? 'Remove climb' : 'Clear grade'}
              onPress={() => {
                if (onRemove) onRemove();
                else onChange(null);
                onClose();
              }}
            />
          ) : null}
          <RoundButton dark icon={X} label="Close" onPress={onClose} />
        </View>

        <Route system={system} index={index} onChange={change} hint={hintNeeded && !moved} />

        <PressableScale accessibilityRole="button" onPress={save} style={[styles.use, { backgroundColor: film.lemon }]}>
          <AppText variant="title3" style={{ color: film.ink }}>
            Use {grade}
          </AppText>
        </PressableScale>
      </NativeAnimated.View>
    </View>
  );
}

type RouteProps = {
  system: BoulderGradeSystem;
  index: number;
  onChange: (index: number) => void;
  /** Says how to pick, until the first move. */
  hint: boolean;
};

function Route({ system, index, onChange, hint }: RouteProps) {
  const film = useFilm();
  const { width } = useWindowDimensions();
  const [height, setHeight] = useState(0);
  const grades = boulderGrades(system);
  const last = grades.length - 1;

  // The route keeps to the right, where the figure leaves room.
  const shift = Math.min(width - WALL_WIDTH, 60);
  const scale = Math.min(1, height / WALL_HEIGHT);
  const holds = routeHolds(system).map((hold) => ({ ...hold, x: hold.x + shift, width: hold.width * scale }));
  const step = Math.max(0, height - ROUTE_TOP - ROUTE_BOTTOM) / last;
  const bottom = height - ROUTE_BOTTOM;
  const spot = (at: number) => ({ x: routeX(holds, at), y: bottom - at * step });
  const line = (to: number) =>
    grades
      .slice(0, to + 1)
      .map((_, at) => `${at === 0 ? 'M' : 'L'}${spot(at).x.toFixed(1)} ${spot(at).y.toFixed(1)}`)
      .join('');

  /** Place of the marker, in grades. Between two of them while the finger moves. */
  const position = useSharedValue(index);
  const start = useSharedValue(index);
  const current = useSharedValue(index);

  const levels = holds.map((hold) => hold.index);
  const levelOf = (at: number) => levels.findLastIndex((from) => from <= at);
  const report = (next: number, from: number) => {
    // A stronger tick when the level changes.
    if (levelOf(next) !== levelOf(from)) haptic.light();
    else haptic.selection();
    onChange(next);
  };

  const moveTo = (next: number) => {
    if (next === index || next < 0 || next > last) return;
    current.set(next);
    position.set(withTiming(next, { duration: motion.base }));
    report(next, index);
  };

  const tapAt = (x: number, y: number) => {
    const [nearest] = holds
      .map((hold) => ({ at: hold.index, away: Math.hypot((x - hold.x) / 1.4, y - spot(hold.index).y) }))
      .sort((a, b) => a.away - b.away);
    if (nearest.away <= REACH) moveTo(nearest.at);
  };

  const pan = usePanGesture({
    activeOffsetY: [-8, 8],
    maxPointers: 1,
    onActivate: () => {
      'worklet';
      start.set(current.get());
    },
    onUpdate: (event) => {
      'worklet';
      const raw = Math.min(last, Math.max(0, start.get() - event.translationY / TRAVEL));
      const nearest = Math.round(raw);
      const off = raw - nearest;
      // Held back near a grade, so it settles on it.
      position.set(nearest + off * Math.abs(off) * 2);
      const from = current.get();
      if (nearest !== from) {
        current.set(nearest);
        scheduleOnRN(report, nearest, from);
      }
    },
    onDeactivate: () => {
      'worklet';
      position.set(withTiming(current.get(), { duration: motion.fast }));
    },
  });
  const tap = useTapGesture({
    onActivate: (event) => {
      'worklet';
      scheduleOnRN(tapAt, event.x, event.y);
    },
  });
  const gesture = useExclusiveGestures(pan, tap);

  const xs = holds.map((hold) => hold.x);
  const marker = useAnimatedStyle(() => ({
    transform: [
      { translateX: interpolate(position.get(), levels, xs) - MARKER / 2 },
      { translateY: bottom - position.get() * step - MARKER / 2 },
    ],
  }));
  const half = FIGURE / 2;
  const figure = useAnimatedStyle(() => ({
    transform: [{ translateY: Math.max(half, Math.min(height - half, bottom - position.get() * step)) - half }],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <View
        collapsable={false}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Grade"
        accessibilityHint="Slide, or tap a hold"
        accessibilityValue={{ text: grades[index] }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(event) => moveTo(index + (event.nativeEvent.actionName === 'increment' ? 1 : -1))}
        onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
        style={styles.wall}>
        {height > 0 ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
              <Path d={line(last)} stroke={WALL_INK} strokeOpacity={0.45} strokeWidth={3} strokeDasharray="1 9" strokeLinecap="round" fill="none" />
              <Path d={line(index)} stroke={film.lemon} strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" fill="none" />
            </Svg>
            {holds.map((hold) => {
              const { x, y } = spot(hold.index);
              const tall = hold.width * HOLD_RATIO[shapeOf(hold.hold)];
              return (
                <View key={hold.index} style={StyleSheet.absoluteFill}>
                  <AppText variant="bodyStrong" maxFontSizeMultiplier={1} style={[styles.level, { right: width - x + hold.width / 2 + 9, top: y - 11 }]}>
                    {hold.label}
                  </AppText>
                  <HoldPhoto
                    name={hold.hold}
                    style={{
                      position: 'absolute',
                      left: x - hold.width / 2,
                      top: y - tall / 2,
                      width: hold.width,
                      height: tall,
                      transform: [{ rotate: `${hold.rotation}deg` }],
                    }}
                  />
                </View>
              );
            })}
            <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
              {grades.map((name, at) =>
                levels.includes(at) ? null : (
                  <Circle
                    key={name}
                    cx={spot(at).x}
                    cy={spot(at).y}
                    r={(name.endsWith('+') ? 3.5 : 6.5) * Math.max(0.7, scale)}
                    fill={at <= index ? film.lemon : WALL_INK}
                  />
                ),
              )}
            </Svg>
            <Animated.View style={[styles.figure, figure]}>
              <CutText height={FIGURE} maxWidth={160 + shift} color={film.lemon} label="">
                {grades[index]}
              </CutText>
            </Animated.View>
            <Animated.View style={[styles.marker, { borderColor: film.lemon }, marker]}>
              <View style={[styles.core, { backgroundColor: film.lemon }]} />
              {hint ? (
                <>
                  <ChevronUp size={22} strokeWidth={3.4} color={film.lemon} style={styles.up} />
                  <ChevronDown size={22} strokeWidth={3.4} color={film.lemon} style={styles.down} />
                </>
              ) : null}
            </Animated.View>
            {hint ? (
              <View style={styles.hint}>
                <MoveVertical size={16} strokeWidth={2.4} color={WALL_INK} />
                <AppText variant="bodySm" maxFontSizeMultiplier={1.3} style={styles.hintText}>
                  Slide, or tap a hold
                </AppText>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  sheet: {
    flex: 1,
    overflow: 'hidden',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    borderCurve: 'continuous',
    backgroundColor: '#14110D',
  },
  rock: { opacity: 0.38 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingTop: space[5], paddingLeft: space[5], paddingRight: space[4] },
  title: { flex: 1, gap: space[2] },
  climb: { color: '#D0CFC8' },
  wall: { flex: 1 },
  level: { position: 'absolute', color: WALL_INK, lineHeight: 22 },
  figure: { position: 'absolute', left: space[4], top: 0 },
  marker: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: MARKER,
    height: MARKER,
    borderRadius: MARKER / 2,
    borderWidth: 3,
    backgroundColor: '#161616',
    alignItems: 'center',
    justifyContent: 'center',
  },
  core: { width: 22, height: 22, borderRadius: 11 },
  up: { position: 'absolute', top: -26 },
  down: { position: 'absolute', bottom: -26 },
  hint: {
    position: 'absolute',
    bottom: 0,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 6,
    paddingHorizontal: space[3],
    borderRadius: 9,
    backgroundColor: '#0B0A09',
  },
  hintText: { color: WALL_INK },
  use: {
    minHeight: 58,
    marginTop: space[3],
    marginHorizontal: space[4],
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: CONTROL_RADIUS,
    borderCurve: 'continuous',
  },
});
