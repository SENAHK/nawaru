import { router, type Href } from 'expo-router';
import { Archive, ChartColumn, ChevronDown, ChevronRight, Ellipsis, Layers, Plus } from 'lucide-react-native';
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
  type ProgramRow as OwnProgramRow,
} from '@/db/queries/enrollment';
import { deleteOwnProgram, getOwnPrograms } from '@/db/queries/own-programs';
import { useDbQuery } from '@/db/use-db-version';
import { sentPrograms } from '@/features/coaching/compare';
import { ProgramRow, Rows } from '@/features/coaching/compare-parts';
import { draftBox, isOwnDraft, useDraftEdits } from '@/features/coaching/drafts';
import { NewDraftSheet, programFacts } from '@/features/coaching/new-draft-sheet';
import { ProgramTimeline } from '@/features/coaching/program-timeline';
import { useRemote } from '@/features/coaching/use-remote';
import { FilmCard } from '@/features/film/parts';
import { EnrollSheet } from '@/features/programs/enroll-sheet';
import { ShiftSheet } from '@/features/programs/shift-sheet';
import { today } from '@/lib/dates';
import { formatDate } from '@/lib/format';
import { radius, size, space, touch, useTheme } from '@/theme';

type EnrollTarget = { programId: string; name: string };
type ShiftTarget = { enrollmentId: string; resume: boolean };

// S7 Programs (docs/screens.md): what the athlete follows, and the programs
// they write for themselves.

const openStats = (programId: string, enrollmentId?: string) =>
  router.push({
    pathname: '/program/[programId]/stats',
    params: enrollmentId ? { programId, enrollmentId } : { programId },
  });
const openEditor = (programId: string) => router.push({ pathname: '/program/[programId]/edit', params: { programId } });
const draftEditor = (draftId?: string): Href => ({ pathname: '/program/draft', params: draftId ? { draftId } : {} });

export default function ProgramsScreen() {
  const { colors, categories } = useTheme();
  const data = useDbQuery(getProgramsOverview, 'programs');
  const [archivedOpen, setArchivedOpen] = useState(false);
  const [enrollTarget, setEnrollTarget] = useState<EnrollTarget | null>(null);
  const [shiftTarget, setShiftTarget] = useState<ShiftTarget | null>(null);
  const [adding, setAdding] = useState(false);
  const programs = useDbQuery(() => sentPrograms(getOwnPrograms().rows, today()), 'own-programs');
  // The editor saves its last change as it closes, maybe after this list loaded.
  const edits = useDraftEdits();
  const stored = useRemote(draftBox.list, { key: String(edits) });
  const drafts = (stored.data ?? []).filter(isOwnDraft);

  const create = () => (programs.length + drafts.length > 0 ? setAdding(true) : router.push(draftEditor()));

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
    const actions = [
      ...(row.own ? [{ label: 'Edit program', run: () => openEditor(row.programId) }] : []),
      { label: 'Shift weeks', run: () => setShiftTarget({ enrollmentId: row.enrollmentId, resume: false }) },
      paused
        ? { label: 'Resume', run: () => setShiftTarget({ enrollmentId: row.enrollmentId, resume: true }) }
        : {
            label: 'Pause',
            run: () => {
              pauseEnrollment(row.enrollmentId);
              showToast('Program paused');
            },
          },
      { label: 'Stop', run: () => stop(row) },
    ];
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: row.name,
        options: [...actions.map(({ label }) => label), 'Cancel'],
        destructiveButtonIndex: actions.length - 1,
        cancelButtonIndex: actions.length,
      },
      (index) => actions[index]?.run(),
    );
  };

  const openOwnMenu = (row: OwnProgramRow) => {
    const confirmDelete = () =>
      Alert.alert(`Delete ${row.name}?`, 'Sessions already logged are kept.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deleteOwnProgram(row.programId) },
      ]);
    const actions = [
      ...(row.editable ? [{ label: 'Edit program', run: () => openEditor(row.programId) }] : []),
      { label: 'Stats', run: () => openStats(row.programId) },
      { label: 'Delete', run: confirmDelete },
    ];
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: row.name,
        options: [...actions.map(({ label }) => label), 'Cancel'],
        destructiveButtonIndex: actions.length - 1,
        cancelButtonIndex: actions.length,
      },
      (index) => actions[index]?.run(),
    );
  };

  const nothing = drafts.length === 0 && !(stored.loading && !stored.data) && data.active.length === 0 && data.mine.length === 0 && data.archived.length === 0;

  return (
    <Screen
      scroll
      title="Programs"
      headerRight={<IconButton icon={Plus} label="New program" variant="plain" onPress={create} />}
      style={styles.content}>
        {nothing ? (
          <EmptyState
            illustration="chalk"
            title="No programs yet"
            text="Write your own, or follow one from your coach: it shows up here."
            action={<Button title="New program" onPress={create} />}
          />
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

        {drafts.length > 0 ? (
          <Section title="Drafts">
            <FilmCard style={styles.drafts}>
              <ProgramTimeline programs={programs} drafts={drafts.map(({ content }) => content)} />
              <Rows>
                {drafts.map(({ id, content }) => (
                  <ProgramRow
                    key={id}
                    name={content.name.trim() || 'Untitled draft'}
                    phase="draft"
                    info={content.sessions.length > 0 ? programFacts(content) : 'No session yet'}
                    onPress={() => router.push(draftEditor(id))}
                  />
                ))}
              </Rows>
            </FilmCard>
          </Section>
        ) : null}
        {stored.error ? (
          <AppText variant="bodySm" color="textSecondary">
            Your drafts could not be loaded. They come back with the network.
          </AppText>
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
                <IconButton icon={Ellipsis} label={`${row.name} actions`} variant="plain" onPress={() => openOwnMenu(row)} />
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

      <NewDraftSheet
        visible={adding}
        onClose={() => setAdding(false)}
        title="New program"
        editor={draftEditor}
        programs={programs}
        drafts={drafts}
      />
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
  drafts: { paddingVertical: space[1] },
  line: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  lineText: { flex: 1, gap: space[1] },
  progress: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  status: { flexDirection: 'row', alignItems: 'center', gap: space[2], flexWrap: 'wrap' },
  track: { height: space[2], borderRadius: radius.full, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.full },
});
