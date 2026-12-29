import { Image } from 'expo-image';
import { router, useIsFocused, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { linearGradient, space, useTheme } from '@/theme';

import { CutText } from './cut-text';
import { HoldPile, type Hold } from './holds';
import { FilmButton, Mono, useFilm } from './parts';

// The pages shown before signing in (docs/screens.md, S0c). Each one is a
// scene above a title, a text and its buttons.

/** The scenes are drawn on a screen this wide, then scaled to the real one. */
const DESIGN_WIDTH = 390;
const MAX_SCALE = 1.3;

// ---------------------------------------------------------------------------
// Frame

type Scene = { children: ReactNode; scale: number; top: number; height: number };

/** One side of a scene, scaled from its own edge so both stay on the margins. */
function Layer({ side, scale, top, height, children }: Scene & { side: 'left' | 'right' }) {
  return (
    <View
      pointerEvents="none"
      style={[
        styles.layer,
        side === 'left' ? { left: 0, transformOrigin: 'top left' } : { right: 0, transformOrigin: 'top right' },
        { top, height, transform: [{ scale }] },
      ]}>
      {children}
    </View>
  );
}

type IntroPageProps = {
  /** Height the scene is drawn for, under the status bar. */
  sceneHeight: number;
  left?: ReactNode;
  right?: ReactNode;
  photo?: number;
  /** What a screen reader says of the scene; without it the scene is skipped. */
  sceneLabel?: string;
  title?: string;
  text?: ReactNode;
  next: { title: string; href: Href };
  second?: { title: string; onPress: () => void };
};

function IntroPage({ sceneHeight, left, right, photo, sceneLabel, title, text, next, second }: IntroPageProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const [scene, setScene] = useState<{ width: number; height: number } | null>(null);
  const measure = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    // Zero on web while another page covers this one.
    if (width > 0) setScene({ width, height });
  };
  const available = scene ? scene.height - insets.top : 0;
  const scale = scene ? Math.min(scene.width / DESIGN_WIDTH, available / sceneHeight, MAX_SCALE) : 1;
  const frame = { scale, top: insets.top + Math.max(0, (available - sceneHeight * scale) / 2), height: sceneHeight };
  const back = second ?? { title: 'Back', onPress: () => router.back() };

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      {/* The photos are dark in both modes. */}
      {photo != null && focused ? <StatusBar style="light" /> : null}
      <View
        onLayout={measure}
        accessible={!!sceneLabel}
        accessibilityLabel={sceneLabel}
        style={[styles.scene, photo != null && styles.photo]}>
        {photo != null ? (
          <>
            <Image source={photo} contentFit="cover" style={StyleSheet.absoluteFill} />
            <View style={[StyleSheet.absoluteFill, { backgroundImage: linearGradient(SHADE, 180) }]} />
          </>
        ) : null}
        {scene ? (
          <>
            {right ? (
              <Layer side="right" {...frame}>
                {right}
              </Layer>
            ) : null}
            {left ? (
              <Layer side="left" {...frame}>
                {left}
              </Layer>
            ) : null}
          </>
        ) : null}
      </View>

      {title ? (
        <View style={styles.words}>
          <Title width={scene?.width}>{title}</Title>
          {text}
        </View>
      ) : null}

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, space[3]) }]}>
        <FilmButton title={next.title} onPress={() => router.push(next.href)} />
        <FilmButton look="quiet" title={back.title} onPress={back.onPress} />
      </View>
    </View>
  );
}

function Title({ children, width = DESIGN_WIDTH }: { children: string; width?: number }) {
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={children}>
      <CutText height={48} maxWidth={width - space[5] * 2} label="">
        {children.toUpperCase()}
      </CutText>
    </View>
  );
}

/** Text drawn in a scene: scaled with it, so not by the text size setting. */
function SceneText({ size, children, color, strong }: { size: number; children: ReactNode; color?: string; strong?: boolean }) {
  return (
    <AppText
      variant={strong ? 'title3' : 'body'}
      maxFontSizeMultiplier={1}
      style={[{ fontSize: size, lineHeight: Math.round(size * 1.35) }, color != null && { color }]}>
      {children}
    </AppText>
  );
}

const SHADE = ['rgba(20, 8, 12, 0.38)', 'rgba(20, 8, 12, 0.12)'];

// ---------------------------------------------------------------------------
// 1. Welcome

const ROUTE: Hold[] = [
  { name: 'plank-pink', width: 150, rotation: -6, dx: -6 },
  { name: 'stump-teal', width: 116, rotation: 8, dx: 22 },
  { name: 'crescent-orange', width: 82, rotation: 10, dx: -22 },
  { name: 'ridge-red', width: 138, rotation: -10, dx: 4 },
  { name: 'pinch-purple', width: 48, rotation: 70, dx: 20 },
  { name: 'pyramid-pink', width: 106, rotation: -8, dx: -26 },
  { name: 'pocket-purple', width: 118, rotation: -7, dx: 16 },
  { name: 'edge-teal', width: 150, rotation: -4, dx: -6 },
];

const PROMISES = [
  { word: 'Plan', text: 'Your coach’s program,\nor your own' },
  { word: 'Hang', text: 'A timer that runs\nevery set' },
  { word: 'Send', text: 'See your progress,\nweek after week' },
];

export function WelcomePage() {
  const { colors } = useTheme();
  return (
    <IntroPage
      sceneHeight={634}
      sceneLabel={`Nawaru. ${PROMISES.map(({ word, text }) => `${word}: ${text.replace('\n', ' ')}.`).join(' ')}`}
      right={<HoldPile holds={ROUTE} axis={298} top={-81} bottom={629} />}
      left={
        <>
          <View style={styles.brand}>
            <Image source={require('@/assets/images/logo.png')} contentFit="contain" style={styles.logo} />
            <SceneText strong size={20}>
              Nawaru
            </SceneText>
          </View>
          {PROMISES.map(({ word, text }, index) => (
            <View key={word} style={[styles.promise, { top: 91 + index * 180 }]}>
              <CutText height={92} label="">
                {word.toUpperCase()}
              </CutText>
              <SceneText size={16} color={colors.textSecondary}>
                {text}
              </SceneText>
            </View>
          ))}
        </>
      }
      next={{ title: 'Get started', href: '/intro/week' }}
      second={{ title: 'I already have an account', onPress: () => router.push('/sign-in') }}
    />
  );
}

// ---------------------------------------------------------------------------
// 2. The week

const WEEK = [
  {
    day: 'Mon',
    name: 'Fingers',
    exercises: ['Max hangs, 6 × 10 s', 'Repeaters, 4 × 6'],
    height: 98,
    image: { color: require('@/assets/images/film/fingers.webp'), bw: require('@/assets/images/film/fingers-bw.webp'), width: 146, ratio: 180 / 440, rotation: -4, dx: -4 },
  },
  {
    day: 'Tue',
    name: 'Climbing',
    exercises: ['Boulder volume', '4x4, 4 rounds'],
    height: 114,
    image: { color: require('@/assets/images/film/climbing.webp'), bw: require('@/assets/images/film/climbing-bw.webp'), width: 86, ratio: 440 / 359, rotation: 8, dx: 12 },
  },
  {
    day: 'Thu',
    name: 'Strength',
    exercises: ['Deadlift, 4 × 5', 'Pull-ups, 4 × 5'],
    height: 118,
    image: { color: require('@/assets/images/film/conditioning.webp'), bw: require('@/assets/images/film/conditioning-bw.webp'), width: 164, ratio: 280 / 440, rotation: -4, dx: 0 },
  },
  {
    day: 'Sat',
    name: 'Mobility',
    exercises: ['Frog stretch', 'Deep side lunges'],
    height: 104,
    image: { color: require('@/assets/images/film/mobility.webp'), bw: require('@/assets/images/film/mobility-bw.webp'), width: 138, ratio: 233 / 440, rotation: 3, dx: -4 },
  },
];

const WEEK_AXIS = 98;
const DROP_MS = 260;
const DROP_EVERY_MS = 220;
const DROP_FROM = -90;
const COLOR_MS = 350;
const COLOR_EVERY_MS = 400;

/** Falls into place in black and white, then takes its colour. Once, on opening. */
function FallingPhoto({ image, index }: { image: (typeof WEEK)[number]['image']; index: number }) {
  const reduced = useReducedMotion();
  const landed = useSharedValue(reduced ? 1 : 0);
  const colored = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) return;
    const start = 200;
    landed.value = withDelay(start + index * DROP_EVERY_MS, withTiming(1, { duration: DROP_MS, easing: Easing.out(Easing.back(1.2)) }));
    colored.value = withDelay(start + WEEK.length * DROP_EVERY_MS + 250 + index * COLOR_EVERY_MS, withTiming(1, { duration: COLOR_MS }));
  }, [colored, index, landed, reduced]);
  const fall = useAnimatedStyle(() => ({
    opacity: Math.min(1, landed.value * 3),
    transform: [{ translateY: (1 - landed.value) * DROP_FROM }],
  }));
  const color = useAnimatedStyle(() => ({ opacity: colored.value }));
  const frame = { width: image.width, height: image.width * image.ratio, transform: [{ rotate: `${image.rotation}deg` }] };
  return (
    <Animated.View style={fall}>
      <Image source={image.bw} contentFit="contain" style={frame} />
      <Animated.View style={[StyleSheet.absoluteFill, color]}>
        <Image source={image.color} contentFit="contain" style={frame} />
      </Animated.View>
    </Animated.View>
  );
}

export function WeekPage() {
  const { colors } = useTheme();
  return (
    <IntroPage
      sceneHeight={450}
      left={
        <View style={styles.week}>
          {WEEK.map(({ day, name, exercises, height, image }, index) => (
            <View key={day} style={[styles.day, { height }]}>
              <View style={[styles.dayPhoto, { left: WEEK_AXIS + image.dx - image.width / 2, top: (height - image.width * image.ratio) / 2 }]}>
                <FallingPhoto image={image} index={index} />
              </View>
              <View style={styles.dayName}>
                <AppText variant="label" color="textSecondary" maxFontSizeMultiplier={1} style={styles.dayLabel}>
                  {day}
                </AppText>
              </View>
              <View>
                <SceneText strong size={19}>
                  {name}
                </SceneText>
                {exercises.map((exercise) => (
                  <SceneText key={exercise} size={15} color={colors.textSecondary}>
                    {exercise}
                  </SceneText>
                ))}
              </View>
            </View>
          ))}
        </View>
      }
      sceneLabel="Example of a week: fingers on Monday, climbing on Tuesday, strength on Thursday, mobility on Saturday"
      title="Your week, stacked"
      text={<AppText color="textSecondary">No more guessing what to train today. Open the app, see today’s session, go train.</AppText>}
      next={{ title: 'Continue', href: '/intro/timer' }}
    />
  );
}

// ---------------------------------------------------------------------------
// 3. The timer

const HANG_S = 10;
const REST_S = 5;

const SECONDS: Hold[] = [
  { name: 'edge', width: 92, rotation: -6, dx: -10 },
  { name: 'stump', width: 66, rotation: 8, dx: 14 },
  { name: 'sloper', width: 54, rotation: 20, dx: -14 },
  { name: 'plank', width: 92, rotation: 5, dx: 4 },
  { name: 'pinch', width: 27, rotation: 70, dx: 14 },
  { name: 'pyramid', width: 62, rotation: -8, dx: -12 },
  { name: 'pocket', width: 66, rotation: -8, dx: 12 },
  { name: 'ridge', width: 82, rotation: -10, dx: -8 },
  { name: 'crescent', width: 44, rotation: 12, dx: 16 },
  { name: 'pocket', width: 66, rotation: 6, dx: -6 },
];

/** A hang and its rest, over and over while the page is on screen. */
function useDemoClock() {
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const [clock, setClock] = useState({ hang: true, left: 6 });
  useEffect(() => {
    if (!focused || reduced) return;
    const timer = setInterval(
      () => setClock(({ hang, left }) => (left > 1 ? { hang, left: left - 1 } : { hang: !hang, left: hang ? REST_S : HANG_S })),
      1000,
    );
    return () => clearInterval(timer);
  }, [focused, reduced]);
  return clock;
}

export function TimerPage() {
  const film = useFilm();
  const { hang, left } = useDemoClock();
  // One hold per second left; the rest lights them all again.
  const lit = hang ? left : HANG_S - (left - 1) * (HANG_S / REST_S);
  return (
    <IntroPage
      sceneHeight={452}
      photo={require('@/assets/images/film/timer.webp')}
      sceneLabel="Preview of the timer: 10 seconds of hang, 5 seconds of rest"
      right={<HoldPile holds={SECONDS} axis={312} top={0} bottom={437} dimmed={(index) => index < HANG_S - lit} />}
      left={
        <>
          <View style={styles.phase}>
            <CutText height={48} color={film.lemon} label="">
              {hang ? 'GO' : 'REST'}
            </CutText>
          </View>
          <View style={styles.countdown}>
            <CutText height={250} maxWidth={216} color={film.lemon} label="">
              {String(left)}
            </CutText>
          </View>
          <View style={styles.plate}>
            <AppText variant="label" maxFontSizeMultiplier={1} style={{ color: film.lemon }}>
              {hang ? 'Then rest 0:05' : 'Then hang 0:10'}
            </AppText>
          </View>
        </>
      }
      title="You hang, we count"
      text={
        <AppText color="textSecondary">
          Beeps call every hang and rest, even with the screen locked. Your sets fill in as you go.
        </AppText>
      }
      next={{ title: 'Continue', href: '/intro/coach' }}
    />
  );
}

// ---------------------------------------------------------------------------
// 4. The coach

const ROPE: Hold[] = [
  { name: 'pocket', width: 112, rotation: 8, dx: 8 },
  { name: 'plank', width: 138, rotation: -6, dx: -4 },
  { name: 'crescent', width: 76, rotation: 10, dx: 10 },
  { name: 'pinch', width: 48, rotation: 68, dx: -6 },
  { name: 'stump', width: 108, rotation: -7, dx: 8 },
  { name: 'ridge', width: 126, rotation: -10, dx: -2 },
  { name: 'pyramid', width: 104, rotation: -8, dx: 8 },
];

const PLANNED = [
  ['Max hangs', '6 × 10 s'],
  ['Repeaters', '4 × 6'],
  ['Pull-ups', '4 × 5'],
];

export function CoachPage() {
  const film = useFilm();
  return (
    <IntroPage
      sceneHeight={426}
      photo={require('@/assets/images/film/coach.webp')}
      sceneLabel="Example: your coach plans a finger session, you log it with a note, and they read it"
      right={<HoldPile holds={ROPE} axis={318} top={-77} bottom={453} />}
      left={
        <>
          <View style={[styles.speaker, { top: 9 }]}>
            <CutText height={36} color={film.lemon} label="">
              COACH
            </CutText>
          </View>
          <View style={[styles.note, styles.planned]}>
            <NoteTag>Week 3, Tuesday</NoteTag>
            <SceneText strong size={20} color={film.ink}>
              Finger strength
            </SceneText>
            {PLANNED.map(([name, dose]) => (
              <View key={name} style={styles.plannedLine}>
                <SceneText size={16} color={film.ink}>
                  {name}
                </SceneText>
                <Mono strong maxFontSizeMultiplier={1} style={{ color: film.ink }}>
                  {dose}
                </Mono>
              </View>
            ))}
          </View>
          <View style={[styles.speaker, { top: 239 }]}>
            <CutText height={36} color={film.lemon} label="">
              YOU
            </CutText>
          </View>
          <View style={[styles.note, styles.logged, { backgroundColor: film.lemon }]}>
            <NoteTag>Done, RPE 7</NoteTag>
            <SceneText strong size={20} color={film.ink}>
              3 of 3 exercises
            </SceneText>
            <SceneText size={16} color={film.ink}>
              {'“Last hang felt easy.\nMore weight next week?”'}
            </SceneText>
          </View>
        </>
      }
      title="Coached or solo"
      text={
        <>
          <AppText color="textSecondary">Your coach sends programs to your phone, reads every log and adjusts the plan.</AppText>
          <AppText color="textSecondary">
            <AppText variant="bodyStrong">You are the coach?</AppText> Follow all your climbers from the same app.
          </AppText>
        </>
      }
      next={{ title: 'Continue', href: '/sign-in' }}
    />
  );
}

function NoteTag({ children }: { children: string }) {
  const film = useFilm();
  return (
    <AppText variant="label" maxFontSizeMultiplier={1} style={{ color: film.ink }}>
      {children}
    </AppText>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  layer: { position: 'absolute', width: DESIGN_WIDTH },
  scene: { flex: 1 },
  photo: { overflow: 'hidden', borderBottomLeftRadius: 26, borderBottomRightRadius: 26, borderCurve: 'continuous', backgroundColor: '#24201D' },
  words: { paddingTop: space[5], paddingHorizontal: space[5], gap: space[3] },
  footer: { paddingTop: space[5], paddingHorizontal: space[4], gap: 6 },

  brand: { position: 'absolute', left: 20, top: 14, flexDirection: 'row', alignItems: 'center', gap: space[2] },
  logo: { width: 32, height: 32 },
  promise: { position: 'absolute', left: 20, gap: space[2] },

  week: { position: 'absolute', left: 0, right: 0, top: 10 },
  day: { flexDirection: 'row', alignItems: 'center', paddingLeft: 248 },
  dayPhoto: { position: 'absolute' },
  dayName: { position: 'absolute', left: 200, top: 0, bottom: 0, justifyContent: 'center' },
  // On the line of the name, above the two exercises.
  dayLabel: { marginBottom: 42 },

  phase: { position: 'absolute', left: 20, top: 15 },
  countdown: { position: 'absolute', left: 16, top: 103, width: 216, alignItems: 'center' },
  plate: { position: 'absolute', left: 20, bottom: 12, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 7, backgroundColor: '#0B0A09' },

  speaker: { position: 'absolute', left: 20 },
  note: { position: 'absolute', left: 16, width: 238, paddingHorizontal: space[4], paddingVertical: 14, borderRadius: 20, borderCurve: 'continuous' },
  planned: { top: 51, backgroundColor: '#FFFFFF', transform: [{ rotate: '-1.5deg' }] },
  plannedLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 28 },
  logged: { top: 281, transform: [{ rotate: '1.2deg' }] },
});
