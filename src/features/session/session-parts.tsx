import { router } from 'expo-router';
import { Check, Info } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Badge } from '@/components/badge';
import { categoryIcons } from '@/components/category-icon';
import { IconCircle } from '@/components/icon-circle';
import { IconButton } from '@/components/icon-button';
import type { SessionItem, SessionSummary } from '@/db/queries/schedule';
import type { SessionStatus } from '@/features/schedule/schedule';
import { useToday } from '@/lib/use-today';
import { radius, size, space, useTheme } from '@/theme';

/** Dot in the colour of a program (value stored in `enrollment.color`). */
export function ProgramDot({ color }: { color: string | null }) {
  const { programTone } = useTheme();
  return color ? <View style={[styles.dot, { backgroundColor: programTone(color).main }]} /> : null;
}

/**
 * How far a session went: "2 / 3" exercises, a check once all are logged.
 * `status` overrides the one of the session (an exercise being timed).
 */
export function SessionProgress({ session, status = session.status }: { session: SessionSummary; status?: SessionStatus }) {
  const now = useToday();
  const { colors } = useTheme();
  if (status === 'in_progress') {
    const logged = session.items.filter((item) => item.state !== 'todo').length;
    return (
      <View accessible accessibilityLabel={`${logged} of ${session.items.length} exercises done`}>
        <Badge variant="progress" label={`${logged} / ${session.items.length}`} />
      </View>
    );
  }
  if (status === 'done') {
    return (
      <View accessible accessibilityLabel="All exercises done">
        <Check size={size.icon.md} strokeWidth={size.iconStroke} color={colors.success} />
      </View>
    );
  }
  if (status === 'missed') return <Badge variant="missed" label="Missed" />;
  return session.scheduledDate === now ? <Badge variant="today" label="Today" /> : null;
}

/** "Week 3 · Day 2 · Finger strength block", or "Free session". */
export function SessionOrigin({ session }: { session: SessionSummary }) {
  const { program } = session;
  return (
    <View style={styles.origin}>
      <ProgramDot color={program?.color ?? null} />
      <AppText variant="label" color="textSecondary" style={styles.originText} numberOfLines={1}>
        {program ? `Week ${program.week} · Day ${program.day} · ${program.name}` : 'Free session'}
      </AppText>
    </View>
  );
}

const LINE_ICON = 36;

/**
 * One exercise line: category icon, name, dosage, load on the right. With
 * `linked`, an info button opens the exercise detail (how to do it, history).
 * With `checked`, a check replaces the icon of a logged exercise.
 */
export function ExerciseLine({ item, linked, checked }: { item: SessionItem; linked?: boolean; checked?: boolean }) {
  const { categories, colors } = useTheme();
  const body = (
    <>
      {checked && item.state !== 'todo' ? (
        <View accessible accessibilityLabel="Done" style={[styles.check, { backgroundColor: colors.successSubtle }]}>
          <Check size={size.icon.sm} strokeWidth={size.iconStroke} color={colors.success} />
        </View>
      ) : (
        <IconCircle icon={categoryIcons[item.category]} tone={categories[item.category]} size={LINE_ICON} />
      )}
      <View style={styles.lineText}>
        <AppText variant="bodyStrong" numberOfLines={1}>
          {item.name}
        </AppText>
        <AppText variant="bodySm" color="textSecondary" numberOfLines={1}>
          {item.summary}
        </AppText>
      </View>
      {item.loadLabel ? (
        <AppText variant="bodySm" color="accentText">
          {item.loadLabel}
        </AppText>
      ) : null}
    </>
  );
  return (
    <View style={styles.line}>
      {body}
      {linked ? (
        <IconButton
          icon={Info}
          label={`About ${item.name}`}
          variant="plain"
          color={colors.textSecondary}
          onPress={() =>
            router.push({ pathname: '/exercise/[exerciseId]', params: { exerciseId: item.exerciseId } })
          }
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  dot: { width: size.dot, height: size.dot, borderRadius: radius.full },
  origin: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[2] },
  originText: { flex: 1 },
  check: {
    width: LINE_ICON,
    height: LINE_ICON,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  line: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  lineText: { flex: 1 },
});
