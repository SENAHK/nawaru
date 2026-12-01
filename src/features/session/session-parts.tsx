import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Badge } from '@/components/badge';
import { categoryIcons } from '@/components/category-icon';
import { IconCircle } from '@/components/icon-circle';
import { PressableScale } from '@/components/pressable-scale';
import type { SessionItem, SessionSummary } from '@/db/queries/schedule';
import type { SessionStatus } from '@/features/schedule/schedule';
import { today } from '@/lib/dates';
import { radius, size, space, touch, useTheme } from '@/theme';

/** Dot in the colour of a program (value stored in `enrollment.color`). */
export function ProgramDot({ color }: { color: string | null }) {
  const { programTone } = useTheme();
  return color ? <View style={[styles.dot, { backgroundColor: programTone(color).main }]} /> : null;
}

export function StatusBadge({ status, date }: { status: SessionStatus; date: string }) {
  if (status === 'in_progress') return <Badge variant="in_progress" label="In progress" />;
  if (status === 'done') return <Badge variant="done" label="Done" />;
  if (status === 'missed') return <Badge variant="missed" label="Missed" />;
  return date === today() ? <Badge variant="today" label="Today" /> : null;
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
 * `linked`, a tap opens the exercise detail (how to do it, history).
 */
export function ExerciseLine({ item, linked }: { item: SessionItem; linked?: boolean }) {
  const { categories, colors } = useTheme();
  const body = (
    <>
      <IconCircle icon={categoryIcons[item.category]} tone={categories[item.category]} size={LINE_ICON} />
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
      {linked ? <ChevronRight size={size.icon.sm} strokeWidth={size.iconStroke} color={colors.textTertiary} /> : null}
    </>
  );
  if (!linked) return <View style={styles.line}>{body}</View>;
  return (
    <PressableScale
      accessibilityRole="link"
      accessibilityLabel={`${item.name}, ${item.summary}. Show the exercise`}
      onPress={() => router.push({ pathname: '/exercise/[exerciseId]', params: { exerciseId: item.exerciseId } })}
      style={[styles.line, styles.linked]}>
      {body}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  dot: { width: size.dot, height: size.dot, borderRadius: radius.full },
  origin: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[2] },
  originText: { flex: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  linked: { minHeight: touch.min },
  lineText: { flex: 1 },
});
