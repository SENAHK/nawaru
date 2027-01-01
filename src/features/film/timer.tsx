import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { Check, ChevronDown, Pause, Play, SkipBack, SkipForward, Volume2, VolumeX, type LucideIcon } from 'lucide-react-native';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { PressableScale } from '@/components/pressable-scale';
import type { Category } from '@/db/enums';
import { LogParams } from '@/features/log/log-params';
import { climbRestS } from '@/features/timer/build-steps';
import { manualTarget, phaseLabel, sideName, timerContext, upNext } from '@/features/timer/labels';
import { currentStep, progress, remainingMs } from '@/features/timer/machine';
import { dispatch, toggleSounds, type Session } from '@/features/timer/store';
import { useNow } from '@/features/timer/timer-panel';
import type { TimerState } from '@/features/timer/types';
import { useStepSlide } from '@/features/timer/use-step-slide';
import { formatCountdown, formatLoad } from '@/lib/format';
import { linearGradient, motion, space, touch, useTheme } from '@/theme';

import { CutText } from './cut-text';
import { CONTROL_RADIUS, FilmButton, RoundButton, useFilm } from './parts';
import { SetsCard } from './set-list';

/** Heights inside the photo, under the status bar. */
const COUNTDOWN = 156;
const WORD = 52;
const PHOTO = touch.min + COUNTDOWN + 78;
const CONTROLS = 60;
/** The light leak where the photo burns away. */
const LEAK = 130;
const WORDS_SHARE = 0.36;
/** Fade of the sets above the controls. */
const FADE = 56;
/** Opacity of the photo outside an effort. */
const DIMMED = 0.42;
const PLATE = '#0B0A09';
/** The rock in the colour of each category photo. */
const rocks: Record<Category, number> = {
  fingers: require('@/assets/images/film/timer.webp'),
  climbing: require('@/assets/images/film/timer-climbing.webp'),
  strength: require('@/assets/images/film/timer-conditioning.webp'),
  conditioning: require('@/assets/images/film/timer-conditioning.webp'),
  mobility: require('@/assets/images/film/timer-mobility.webp'),
  warmup: require('@/assets/images/film/timer-warmup.webp'),
};

type FilmTimerProps = {
  session: Session;
  timer: TimerState;
  category: Category;
  onPickGrade: (key: string) => void;
  onClose: () => void;
  onStop: () => void;
};

/**
 * The timer of the Film theme: a photo of rock, in the colour of the category, that burns away from the top as
 * the step goes by, the countdown cut out over it. Below, the same grip, edge,
 * load and sets as in the log, to change on the way.
 */
export function FilmTimer({ session, timer, category, onPickGrade, onClose, onStop }: FilmTimerProps) {
  const { colors } = useTheme();
  const film = useFilm();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const paused = timer.status === 'paused';
  // The refresh clock can lag one frame behind a transition.
  const now = Math.max(useNow(timer.status === 'running'), timer.stepStartedAt);

  const step = currentStep(timer);
  const phase = step?.phase ?? 'done';
  const effort = phase === 'on';
  const remaining = remainingMs(timer, now);
  const { dosage, settings, details } = session;
  const target = manualTarget(step, dosage);
  const manual = target != null;
  // A boulder climbed several times is checked climb by climb.
  const byClimb = climbRestS(dosage) != null && step?.repIndex != null;

  // The phase, countdown and plates slide in the direction the timer moves.
  const slide = useStepSlide(timer);
  // Dimmed between efforts: a glance from the wall tells work from rest.
  const light = effort && !paused ? 1 : DIMMED;
  const lit = useAnimatedStyle(() => ({ opacity: withTiming(light, { duration: motion.slow }) }));

  const photo = insets.top + PHOTO;
  const level = Math.round(photo * Math.min(1, progress(timer, now) ?? 0));
  const side = step?.side != null && phase !== 'switch' ? sideName(step.side) : null;
  const headline = paused ? 'PAUSED' : phaseLabel(step, session.usesHangboard);
  // Stacked beside the countdown: "HANG", "LEFT".
  const words = [...headline.split(' '), ...(side ? [side] : [])];
  const line = width - space[5] * 2;
  const value = target ? String(target.count) : formatCountdown(remaining ?? 0);
  const next = upNext(timer, session.usesHangboard, dosage).replace('Up next: ', 'Next: ').replaceAll(' · ', ', ');
  const context = timerContext({ ...session, targetLoadKg: null }, step).replaceAll(' · ', ', ');
  const setup = [
    session.targetLoadKg != null ? formatLoad(session.targetLoadKg, session.loadOnBodyweight) : null,
    details.edgeMm != null ? `${details.edgeMm} mm edge` : null,
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <StatusBar style="light" />
      <View style={[styles.photo, { height: photo }]}>
        <Animated.View pointerEvents="none" style={[styles.burn, { height: photo - level }, lit]}>
          <Image
            source={rocks[category]}
            contentFit="cover"
            contentPosition="bottom"
            style={[styles.rock, { height: photo }]}
          />
        </Animated.View>
        {level > 0 && !paused ? (
          <View
            pointerEvents="none"
            style={[styles.leak, { top: level - 46, opacity: effort ? 1 : 0.5, backgroundImage: linearGradient(LEAK_STOPS, 180) }]}
          />
        ) : null}

        <View style={[styles.header, { paddingTop: insets.top + space[1] }]}>
          <RoundButton dark icon={ChevronDown} label="Minimise timer" onPress={onClose} />
          <View style={styles.title}>
            <AppText variant="bodyStrong" accessibilityRole="header" numberOfLines={1} style={styles.name}>
              {session.exerciseName}
            </AppText>
            {setup ? (
              <AppText variant="label" numberOfLines={1} style={{ color: film.lemon }}>
                {setup}
              </AppText>
            ) : null}
          </View>
          <RoundButton
            dark
            icon={settings.soundsEnabled ? Volume2 : VolumeX}
            label={settings.soundsEnabled ? 'Mute sounds' : 'Unmute sounds'}
            onPress={toggleSounds}
          />
        </View>

        <Animated.View style={[styles.now, slide]}>
          <View accessible accessibilityLabel={words.join(' ')} style={styles.words}>
            {words.map((word) => (
              <CutText key={word} height={WORD} maxWidth={line * WORDS_SHARE} color={film.lemon} label="">
                {word}
              </CutText>
            ))}
          </View>
          <View accessible accessibilityLabel={target ? `${value} ${target.unit}` : `${value} left`} style={styles.figure}>
            <CutText height={COUNTDOWN} maxWidth={line * (1 - WORDS_SHARE) - space[3]} color={film.lemon} label="">
              {value}
            </CutText>
            {target ? (
              <AppText variant="title3" style={{ color: film.lemon }}>
                {target.unit}
              </AppText>
            ) : null}
          </View>
        </Animated.View>

        <Animated.View style={[styles.plates, slide]}>
          {context ? <Plate whole>{context}</Plate> : <View />}
          {phase === 'rest' ? (
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Add 30 seconds of rest"
              hitSlop={8}
              onPress={() => dispatch('addRest')}
              style={[styles.more, { backgroundColor: film.lemon }]}>
              <AppText variant="bodyStrong" style={{ color: film.ink }}>
                +30 s
              </AppText>
            </PressableScale>
          ) : null}
          <Plate>{next}</Plate>
        </Animated.View>
      </View>

      <ScrollView
        style={styles.flex}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.sets, { paddingBottom: CONTROLS * (paused ? 2 : 1) + insets.bottom + FADE + space[4] }]}>
        <LogParams session={session} />
        <SetsCard session={session} category={category} timerActive onPickGrade={onPickGrade} />
        {/* A step without a clock has no pause, so stopping is offered under the sets. */}
        {manual && !paused ? <FilmButton look="card" title="Stop and save" onPress={onStop} /> : null}
      </ScrollView>

      <View
        pointerEvents="box-none"
        style={[
          styles.footer,
          { paddingBottom: insets.bottom + space[3], backgroundImage: linearGradient([`${colors.bg}00`, `${colors.bg}F2 40%`, colors.bg], 180) },
        ]}>
        {paused ? <FilmButton look="card" title="Stop and save" onPress={onStop} /> : null}
        <View style={styles.controls}>
          <SideControl icon={SkipBack} title="Back" label="Previous step" onPress={() => dispatch('back')} />
          {manual && !paused ? (
            <FilmButton
              icon={Check}
              title={byClimb ? 'Climb done' : dosage.scheme === 'circuit' ? 'Round done' : 'Set done'}
              onPress={() => dispatch('completeManual')}
              style={styles.flex}
            />
          ) : (
            <FilmButton
              icon={paused ? Play : Pause}
              title={paused ? 'Resume' : 'Pause'}
              onPress={() => dispatch(paused ? 'resume' : 'pause')}
              style={styles.flex}
            />
          )}
          <SideControl icon={SkipForward} title="Skip" label="Next step" onPress={() => dispatch('skip')} />
        </View>
      </View>
    </View>
  );
}

const LEAK_STOPS = [
  'rgba(120, 20, 5, 0) 0%',
  'rgba(150, 30, 8, 0.55) 28%',
  'rgba(255, 120, 30, 0.95) 35.4%',
  'rgba(255, 90, 20, 0.55) 45%',
  'rgba(200, 50, 20, 0.22) 68%',
  'rgba(180, 40, 20, 0) 100%',
];

/** A label punched on a black plate, readable over the photo. */
function Plate({ children, whole }: { children: string; whole?: boolean }) {
  const film = useFilm();
  return (
    <View style={[styles.plate, whole && styles.whole]}>
      <AppText variant="label" numberOfLines={1} style={{ color: film.lemon }}>
        {children}
      </AppText>
    </View>
  );
}

function SideControl({ icon: Icon, title, label, onPress }: { icon: LucideIcon; title: string; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.side, { backgroundColor: colors.card }]}>
      <Icon size={22} strokeWidth={2} color={colors.textPrimary} />
      <AppText variant="caption" maxFontSizeMultiplier={1}>
        {title}
      </AppText>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  photo: { backgroundColor: '#000000', overflow: 'hidden', borderBottomLeftRadius: 26, borderBottomRightRadius: 26, borderCurve: 'continuous' },
  burn: { position: 'absolute', left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  rock: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  leak: { position: 'absolute', left: 0, right: 0, height: LEAK },
  header: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[4] },
  title: { flex: 1, alignItems: 'center' },
  name: { color: '#F5F2E8' },
  now: { flex: 1, paddingHorizontal: space[5], flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  words: { gap: space[2] },
  figure: { flexDirection: 'row', alignItems: 'flex-end', gap: space[1] },
  plates: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, paddingHorizontal: space[4], paddingBottom: space[3] },
  whole: { flexShrink: 0 },
  plate: { flexShrink: 1, paddingHorizontal: space[2], paddingVertical: 6, borderRadius: 7, backgroundColor: PLATE },
  more: { minHeight: 40, paddingHorizontal: space[3], borderRadius: 12, justifyContent: 'center' },
  sets: { paddingHorizontal: space[4], paddingTop: space[2], gap: space[2] },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: FADE, paddingHorizontal: space[4], gap: space[2] },
  controls: { flexDirection: 'row', gap: space[2] },
  side: { width: 62, minHeight: CONTROLS, borderRadius: CONTROL_RADIUS, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', gap: 3 },
});
