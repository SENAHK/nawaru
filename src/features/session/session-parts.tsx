import { router } from 'expo-router';
import { Info } from 'lucide-react-native';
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

export function StatusBadge({ status, date }: { status: SessionStatus; date: string }) {
  const now = useToday();
  if (status === 'in_progress') return <Badge variant="in_progress" label="In progress" />;
  if (status === 'done') return <Badge variant="done" label="Done" />;
  if (status === 'missed') return <Badge variant="missed" label="Missed" />;
  return date === now ? <Badge variant="today" label="Today" /> : null;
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
  line: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  lineText: { flex: 1 },
});
