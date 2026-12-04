import { NativeTabs } from 'expo-router/native-tabs';
import { router } from 'expo-router';
import { StyleSheet, View, Pressable } from 'react-native';

import { AppText } from '@/components/app-text';
import { GlassFill, useGlass } from '@/components/glass-fill';
import type { ActiveWorkout } from '@/db/queries/schedule';
import { currentStep, remainingMs } from '@/features/timer/machine';
import type { Session } from '@/features/timer/store';
import { phaseLabel } from '@/features/timer/labels';
import { useNow } from '@/features/timer/timer-panel';
import { formatCountdown } from '@/lib/format';
import { border, radius, space, touch, useTheme } from '@/theme';

type SessionBarProps = {
  session: Session | null;
  workout: ActiveWorkout | null;
  /** `inline` when iOS shrinks the bar beside the tab bar. */
  placement?: 'regular' | 'inline';
};

/** The bar above the tab bar: reads its placement from the accessory. */
export function SessionBarAccessory(props: Omit<SessionBarProps, 'placement'>) {
  const placement = NativeTabs.BottomAccessory.usePlacement();
  return <SessionBarContent {...props} placement={placement} />;
}

/**
 * The same bar on screens pushed over the tabs (a session, a free workout),
 * where the tab bar and its accessory are hidden.
 */
export function FloatingSessionBar(props: Omit<SessionBarProps, 'placement'>) {
  const { colors } = useTheme();
  const glass = useGlass();
  return (
    <View
      style={[
        styles.floating,
        !glass && { backgroundColor: colors.card, borderColor: colors.border, borderWidth: border.hairline },
      ]}>
      {glass ? <GlassFill /> : null}
      <SessionBarContent {...props} placement="regular" />
    </View>
  );
}

/**
 * Content of the bar above the tab bar (docs/screens.md §1.3): the running
 * timer, or the workout in progress. Rendered twice by iOS (regular and
 * inline placements), so it keeps no state of its own.
 */
export function SessionBarContent({ session, workout, placement = 'regular' }: SessionBarProps) {
  const { colors, timer: timerColors } = useTheme();
  const timer = session?.timer ?? null;
  const running = timer?.status === 'running';
  const now = useNow(running || (!timer && workout != null));

  if (session && timer) {
    const step = currentStep(timer);
    const finished = timer.status === 'done' || timer.status === 'stopped';
    const phase = finished ? 'done' : (step?.phase ?? 'done');
    const remaining = remainingMs(timer, now);
    const status = finished
      ? 'Tap to save'
      : timer.status === 'paused'
        ? 'PAUSED'
        : remaining == null
          ? phaseLabel(step, session.usesHangboard)
          : `${phaseLabel(step, session.usesHangboard)} ${formatCountdown(remaining)}`;

    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${session.exerciseName}, ${status}. Open timer`}
        onPress={() =>
          router.push({ pathname: '/log/[exerciseLogId]', params: { exerciseLogId: session.exerciseLogId } })
        }
        style={styles.root}>
        <View style={[styles.dot, { backgroundColor: timerColors[phase].bg }]} />
        {placement === 'inline' ? null : (
          <AppText variant="bodyStrong" numberOfLines={1} style={styles.title}>
            {session.exerciseName}
          </AppText>
        )}
        <AppText
          variant="bodyStrong"
          color={finished ? 'accentText' : 'textPrimary'}
          numberOfLines={1}
          style={[styles.status, placement === 'inline' && styles.title]}>
          {status}
        </AppText>
      </Pressable>
    );
  }

  if (!workout) return null;
  const open = () =>
    workout.scheduledSessionId
      ? router.push({
          pathname: '/session/[scheduledSessionId]',
          params: { scheduledSessionId: workout.scheduledSessionId },
        })
      : router.push({ pathname: '/workout/[workoutId]', params: { workoutId: workout.workoutId } });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${workout.title} in progress. Resume`}
      onPress={open}
      style={styles.root}>
      <View style={[styles.dot, { backgroundColor: colors.accent }]} />
      <AppText variant="bodyStrong" numberOfLines={1} style={styles.title}>
        {workout.title}
      </AppText>
      <AppText variant="bodyStrong" color="textSecondary" style={styles.status}>
        {formatCountdown(now - workout.startedAt)}
      </AppText>
      {placement === 'inline' ? null : (
        <AppText variant="bodyStrong" color="accentText">
          Resume
        </AppText>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    paddingHorizontal: space[4],
  },
  floating: {
    height: touch.workout,
    borderRadius: radius.full,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  dot: { width: space[3], height: space[3], borderRadius: space[2] },
  title: { flex: 1 },
  status: { fontVariant: ['tabular-nums'] },
});
