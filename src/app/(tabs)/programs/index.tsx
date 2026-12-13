import { router } from 'expo-router';
import { Archive, ChartColumn, ChevronDown, ChevronRight, Ellipsis, Layers } from 'lucide-react-native';
import { useState } from 'react';
import { ActionSheetIOS, Alert, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Badge } from '@/components/badge';
import { Banner } from '@/components/banner';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { Enter } from '@/components/enter';
import { IconCircle } from '@/components/icon-circle';
import { IconButton } from '@/components/icon-button';
import { Screen } from '@/components/screen';
import { SectionTitle } from '@/components/section-title';
import { showToast } from '@/components/toast';
import {
  getProgramsOverview,
  pauseEnrollment,
  stopEnrollment,
  type EnrollmentRow,
} from '@/db/queries/enrollment';
import { useDbQuery } from '@/db/use-db-version';
import { EnrollSheet } from '@/features/programs/enroll-sheet';
import { ShiftSheet } from '@/features/programs/shift-sheet';
import { today } from '@/lib/dates';
import { formatDate } from '@/lib/format';
import { radius, size, space, touch, useTheme } from '@/theme';

type EnrollTarget = { programId: string; name: string };
type ShiftTarget = { enrollmentId: string; resume: boolean };

// S7 Programs (docs/screens.md). Creating and editing programs come with the
// program editor.

const openStats = (programId: string, enrollmentId?: string) =>
  router.push({
    pathname: '/program/[programId]/stats',
    params: enrollmentId ? { programId, enrollmentId } : { programId },
  });
export default function ProgramsScreen() {
  const { colors, categories } = useTheme();
  const data = useDbQuery(getProgramsOverview, 'programs');
  const [archivedOpen, setArchivedOpen] = useState(false);
  const [enrollTarget, setEnrollTarget] = useState<EnrollTarget | null>(null);
  const [shiftTarget, setShiftTarget] = useState<ShiftTarget | null>(null);

  const stop = (row: EnrollmentRow) =>
    Alert.alert(
      `Stop ${row.name}?`,
      'Upcoming sessions are removed from your calendar. Sessions already logged are kept.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Stop',
          style: 'destructive',
          onPress: () => {
            stopEnrollment(row.enrollmentId);
            showToast('Program stopped');
          },
        },
      ],
    );

  const openMenu = (row: EnrollmentRow) => {
    const paused = row.status === 'paused';
    const actions = ['Shift weeks', paused ? 'Resume' : 'Pause', 'Stop', 'Cancel'];
    ActionSheetIOS.showActionSheetWithOptions(
      { title: row.name, options: actions, destructiveButtonIndex: 2, cancelButtonIndex: 3 },
      (index) => {
        if (index === 0) setShiftTarget({ enrollmentId: row.enrollmentId, resume: false });
        if (index === 1 && paused) setShiftTarget({ enrollmentId: row.enrollmentId, resume: true });
        if (index === 1 && !paused) {
          pauseEnrollment(row.enrollmentId);
          showToast('Program paused');
        }
        if (index === 2) stop(row);
      },
    );
  };

  const nothing = data.active.length === 0 && data.mine.length === 0 && data.archived.length === 0;

  return (
    <Screen scroll title="Programs" style={styles.content}>
        {nothing ? (
          <EmptyState illustration="chalk" title="No programs yet" text="Programs from your coach show up here." />
        ) : null}

        {data.active.length > 0 ? (
          <Section title="Active">
            {data.active.map((row, index) => (
              <Enter key={row.enrollmentId} index={index}>
                <ActiveCard
                  row={row}
                  onMenu={() => openMenu(row)}
                  onStats={() => openStats(row.programId, row.enrollmentId)}
                />
              </Enter>
            ))}
          </Section>
        ) : null}

        {data.mine.length > 0 ? (
          <Section title="My programs">
            {data.mine.map((row) => (
              <Card key={row.programId} style={styles.line}>
                <IconCircle icon={Layers} />
                <View style={styles.lineText}>
                  <AppText variant="title3">{row.name}</AppText>
                  <AppText variant="bodySm" color="textSecondary">
                    {row.totalWeeks} weeks · by you
                  </AppText>
                </View>
                <StatsButton name={row.name} onPress={() => openStats(row.programId)} />
                <Button title="Enroll" variant="secondary" onPress={() => setEnrollTarget(row)} />
              </Card>
            ))}
          </Section>
        ) : null}

        {data.archived.length > 0 ? (
          <View>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: archivedOpen }}
              onPress={() => setArchivedOpen((open) => !open)}
              style={styles.sectionHeader}>
              <AppText variant="bodyStrong" color="textSecondary">
                Archived · {data.archived.length}
              </AppText>
              {archivedOpen ? (
                <ChevronDown size={size.icon.md} strokeWidth={size.iconStroke} color={colors.textSecondary} />
              ) : (
                <ChevronRight size={size.icon.md} strokeWidth={size.iconStroke} color={colors.textSecondary} />
              )}
            </Pressable>
            {archivedOpen ? (
              <View style={styles.section}>
                {data.archived.map((row) => (
                  <Card key={row.enrollmentId} style={styles.line}>
                    <IconCircle icon={Archive} tone={categories.warmup} />
                    <View style={styles.lineText}>
                      <AppText variant="title3">{row.name}</AppText>
                      <AppText variant="bodySm" color="textSecondary">
                        {row.totalWeeks} weeks · by {row.author}
                      </AppText>
                    </View>
                    <StatsButton name={row.name} onPress={() => openStats(row.programId, row.enrollmentId)} />
                    <Button title="Enroll again" variant="secondary" onPress={() => setEnrollTarget(row)} />
                  </Card>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

      <EnrollSheet program={enrollTarget} onClose={() => setEnrollTarget(null)} />
      <ShiftSheet target={shiftTarget} onClose={() => setShiftTarget(null)} />
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <SectionTitle>{title}</SectionTitle>
      {children}
    </View>
  );
}

function StatsButton({ name, onPress }: { name: string; onPress: () => void }) {
  return <IconButton icon={ChartColumn} label={`${name} stats`} variant="plain" onPress={onPress} />;
}

function ActiveCard({ row, onMenu, onStats }: { row: EnrollmentRow; onMenu: () => void; onStats: () => void }) {
  const { colors, gradients, programTone } = useTheme();
  const notStarted = row.currentWeek <= 1 && row.startDate > today();
  const week = Math.min(row.currentWeek, row.totalWeeks);
  const progress = row.finished ? 1 : notStarted ? 0 : week / row.totalWeeks;
  const status = row.finished
    ? 'All sessions done or past'
    : notStarted
      ? `Starts ${formatDate(row.startDate)}`
      : `Week ${week} of ${row.totalWeeks}`;

  const tone = programTone(row.color);
  const detail =
    row.status === 'paused' && row.pausedAt ? `Paused since ${formatDate(row.pausedAt)} · ${status}` : status;

  // The active program is the glowing banner of the screen.
  return (
    <Banner title={row.name} subtitle={`by ${row.author}`} illustration="mountain">
      <View style={styles.progress}>
        <View style={styles.lineText}>
          <View style={styles.status}>
            <AppText variant="bodyStrong" style={{ color: gradients.glowText }}>
              {detail}
            </AppText>
            {row.status === 'paused' ? <Badge variant="paused" label="Paused" /> : null}
          </View>
          <View
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
            style={[styles.track, { backgroundColor: colors.cardTranslucent }]}>
            <View style={[styles.fill, { width: `${Math.round(progress * 100)}%`, backgroundColor: tone.main }]} />
          </View>
        </View>
        <IconButton icon={ChartColumn} label={`${row.name} stats`} glass={false} onPress={onStats} />
        <IconButton icon={Ellipsis} label={`${row.name} actions`} glass={false} onPress={onMenu} />
      </View>
    </Banner>
  );
}

const styles = StyleSheet.create({
  content: { gap: space[4], paddingTop: space[3] },
  section: { gap: space[3] },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[1],
    minHeight: touch.min,
  },
  line: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  lineText: { flex: 1, gap: space[1] },
  progress: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  status: { flexDirection: 'row', alignItems: 'center', gap: space[2], flexWrap: 'wrap' },
  track: { height: space[2], borderRadius: radius.full, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.full },
});
