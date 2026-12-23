import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Card } from '@/components/card';
import { PressableScale } from '@/components/pressable-scale';
import type { ProgramProgressRow } from '@/db/queries/enrollment';
import { size, space, touch, useTheme } from '@/theme';

/** The programs being followed, one bar segment per week (docs/screens.md S1). */
export function ProgramsCard({ programs }: { programs: ProgramProgressRow[] }) {
  return (
    <Card style={styles.card}>
      <View style={styles.line}>
        <AppText variant="label" color="textSecondary" accessibilityRole="header" style={styles.title}>
          Programs
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="All programs"
          hitSlop={(touch.min - LINK_HEIGHT) / 2}
          onPress={() => router.navigate('/programs')}
        >
          <AppText variant="bodySm" color="accentText">
            All
          </AppText>
        </Pressable>
      </View>
      {programs.map((program) => (
        <ProgramLine key={program.enrollmentId} program={program} />
      ))}
    </Card>
  );
}

function ProgramLine({ program }: { program: ProgramProgressRow }) {
  const { colors, programTone } = useTheme();
  const tone = programTone(program.color);
  const { enrollmentId, programId, name, done, planned, position, upcoming } = program;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={[name, `${done} of ${planned} sessions done`, position, upcoming].filter(Boolean).join('. ')}
      onPress={() =>
        router.push({ pathname: '/program/[programId]/stats', params: { programId, enrollmentId } })
      }
      style={styles.program}
    >
      <View style={styles.line}>
        <View style={[styles.dot, { backgroundColor: tone.main }]} />
        <AppText variant="title3" numberOfLines={1} style={styles.flex}>
          {name}
        </AppText>
        <AppText variant="bodySm" color="textSecondary">
          {done} / {planned}
        </AppText>
      </View>
      <View style={styles.weeks}>
        {program.weeks.map((week, index) => (
          <View
            key={index}
            style={[styles.week, { backgroundColor: week.isCurrent ? colors.trackStrong : colors.track }]}
          >
            <View style={[styles.fill, { width: `${week.done * 100}%`, backgroundColor: tone.main }]} />
          </View>
        ))}
      </View>
      <View style={styles.line}>
        <AppText variant="bodySm" color="textSecondary" numberOfLines={1} style={styles.flex}>
          {position}
        </AppText>
        <AppText variant="bodySm" color="textSecondary">
          {upcoming}
        </AppText>
      </View>
    </PressableScale>
  );
}

const LINK_HEIGHT = 20;

const styles = StyleSheet.create({
  card: { gap: space[4] },
  line: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  title: { flex: 1, textTransform: 'uppercase' },
  flex: { flex: 1 },
  program: { gap: space[2] },
  dot: { width: size.dot, height: size.dot, borderRadius: size.dot / 2 },
  weeks: { flexDirection: 'row', gap: space[1] / 2 },
  week: { flex: 1, height: size.segment.height, borderRadius: size.segment.radius, overflow: 'hidden' },
  fill: { height: '100%' },
});
