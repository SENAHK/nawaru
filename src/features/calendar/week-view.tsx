import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Enter } from '@/components/enter';
import { PressableScale } from '@/components/pressable-scale';
import type { SessionSummary } from '@/db/queries/schedule';
import { openSession } from '@/features/session/session-action';
import { SessionProgress } from '@/features/session/session-parts';
import { addDays } from '@/lib/dates';
import { useToday } from '@/lib/use-today';
import { border, linearGradient, radius, size, space, touch, useTheme } from '@/theme';

const dayFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'short' });

/** Seven cards, Monday first; each lists that day's sessions (docs/screens.md S2). */
export function WeekView({
  monday,
  sessions,
  focus,
  onFocusLayout,
}: {
  monday: string;
  sessions: SessionSummary[];
  /** Day opened from Today's week strip: it takes the highlight from today in its week. */
  focus?: string | null;
  /** Position of that day in the list, once laid out. */
  onFocusLayout?: (y: number) => void;
}) {
  const { colors, gradients } = useTheme();
  const now = useToday();
  const hasFocus = focus != null && focus >= monday && focus <= addDays(monday, 6);
  const selected = hasFocus ? focus : now;

  return (
    <View style={styles.root}>
      {Array.from({ length: 7 }, (_, index) => {
        const date = addDays(monday, index);
        const day = sessions.filter((session) => session.scheduledDate === date);
        const isToday = date === now;
        const isSelected = date === selected;
        return (
          <Enter
            key={date}
            index={index}
            onLayout={date === focus ? (event) => onFocusLayout?.(event.nativeEvent.layout.y) : undefined}
            style={[
              styles.day,
              {
                backgroundColor: colors.card,
                borderColor: isSelected ? colors.accent : colors.border,
              },
            ]}>
            {/* The selected day, today by default: the date sits in an accent pill. */}
            <View
              style={[styles.dayLabel, isSelected && { backgroundImage: linearGradient(gradients.accentFill) }]}>
              <AppText variant="label" color={isSelected ? 'onAccent' : isToday ? 'accent' : 'textSecondary'}>
                {dayFormat.format(new Date(`${date}T00:00:00`))}
              </AppText>
              <AppText variant="title2" color={isSelected ? 'onAccent' : isToday ? 'accent' : 'textPrimary'}>
                {Number(date.slice(8))}
              </AppText>
            </View>
            <View style={styles.sessions}>
              {day.length === 0 ? (
                <AppText color="textTertiary" style={styles.empty}>
                  –
                </AppText>
              ) : (
                day.map((session) => <SessionLine key={session.scheduledSessionId ?? session.workoutId} session={session} />)
              )}
            </View>
          </Enter>
        );
      })}
    </View>
  );
}

export function SessionLine({ session, onPress }: { session: SessionSummary; onPress?: () => void }) {
  const { colors, programTone } = useTheme();
  // Free sessions get a neutral dot, as in the month view, so every title starts at the same place.
  const dotColor = session.program ? programTone(session.program.color).main : colors.textSecondary;
  return (
    <PressableScale
      accessibilityRole="button"
      onPress={onPress ?? (() => openSession(session))}
      style={styles.line}>
      <View style={[styles.dot, { backgroundColor: dotColor }]} />
      <AppText variant="bodyStrong" numberOfLines={1} style={styles.title}>
        {session.title}
      </AppText>
      <View>
        <SessionProgress session={session} />
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  root: { gap: space[2] },
  day: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    padding: space[2],
    paddingRight: space[4],
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    borderWidth: border.hairline,
  },
  dayLabel: {
    width: touch.workout,
    minHeight: touch.workout,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderCurve: 'continuous',
  },
  sessions: { flex: 1, justifyContent: 'center' },
  empty: { paddingVertical: space[2] },
  line: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: touch.min },
  dot: { width: size.dot, height: size.dot, borderRadius: radius.full },
  title: { flex: 1 },
});
