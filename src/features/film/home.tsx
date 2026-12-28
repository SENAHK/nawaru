import { router } from 'expo-router';
import { Check, ChevronDown, Play, Settings } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { ProfileButton } from '@/components/avatar';
import { IconButton } from '@/components/icon-button';
import { PressableScale } from '@/components/pressable-scale';
import { Screen, useManualHeaderPadding } from '@/components/screen';
import { WeekRings } from '@/components/week-rings';
import { getProgramsProgress, type ProgramProgressRow } from '@/db/queries/enrollment';
import { getCalendarSessions, getTodayData, type SessionSummary, type TodayData } from '@/db/queries/schedule';
import { useDbQuery } from '@/db/use-db-version';
import { confirmEarly, openSession, useSessionAction } from '@/features/session/session-action';
import { emptyDay, weekPages } from '@/features/today/summary';
import { addDays, mondayOf } from '@/lib/dates';
import { formatDate, formatGrip } from '@/lib/format';
import { linearGradient, size, space, touch, useTheme } from '@/theme';
import { useToday } from '@/lib/use-today';

import { CutText } from './cut-text';
import { ExerciseGroups } from './exercise-groups';
import { loadFigure, volumeLabel } from './figures';
import { AddExerciseButton, Chevron, FilmButton, FilmCard, printInk, RestPhoto, Rise, SectionHead, useFilm, WeekBar } from './parts';

// Weeks reachable by swiping the day strip.
const WEEKS_PAST = 3;
const WEEKS_AHEAD = 1;
const ACTION_HEIGHT = 60;
/** Least width of the text beside the tent: its button fits on one line. */
const REST_TEXT = 132;

/** Home of the Film theme: the session of the day is one card, its action always in reach. */
export function FilmHome() {
  const date = useToday();
  const monday = mondayOf(date);
  const headerPadding = useManualHeaderPadding();
  const data = useDbQuery(() => getTodayData(date), date);
  const from = addDays(monday, -WEEKS_PAST * 7);
  const to = addDays(monday, WEEKS_AHEAD * 7 + 6);
  const strip = useDbQuery(() => getCalendarSessions(from, to), `week-strip-${from}:${to}`);
  const programs = useDbQuery(() => getProgramsProgress(date), `programs-progress-${date}`);

  const sessions = [...data.sessions, ...data.freeSessions];
  const pending = sessions.find((session) => session.status !== 'done') ?? null;
  const empty = emptyDay(data.next, data.hasActiveProgram);
  const { fontScale } = useWindowDimensions();

  return (
    <Screen
      title={formatDate(date)}
      ownScroll
      headerLeft={<ProfileButton />}
      headerRight={<IconButton icon={Settings} label="Settings" variant="plain" onPress={() => router.push('/settings')} />}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingTop: headerPadding + space[3] }]}>
        <Rise>
          <WeekRings
            weeks={weekPages(date, strip, WEEKS_PAST, WEEKS_AHEAD)}
            onPressDay={(day) => router.navigate({ pathname: '/calendar', params: { date: day, at: String(Date.now()) } })}
          />
        </Rise>

        {sessions.map((session, index) => (
          <Rise key={session.scheduledSessionId ?? session.workoutId} index={1 + index}>
            <SessionOfDay session={session} inlineAction={session !== pending} />
          </Rise>
        ))}

        {sessions.length === 0 ? (
          <Rise index={1}>
            <FilmCard style={styles.rest}>
              <RestTitle title={empty.title} />
              {data.hasActiveProgram ? (
                <View style={styles.restRow}>
                  <View style={[styles.restText, { flexBasis: REST_TEXT * Math.min(fontScale, 1.5) }]}>
                    {/* Beside the tent there is room for the date, then the session. */}
                    <AppText color="textSecondary">{empty.subtitle.replace(' · ', '\n')}</AppText>
                    <AddExerciseButton onPress={() => router.push('/add-exercise')} style={styles.restAdd} />
                  </View>
                  <RestPhoto style={styles.restPhoto} />
                </View>
              ) : (
                <>
                  <AppText color="textSecondary">{empty.subtitle}</AppText>
                  <FilmButton title="Go to programs" onPress={() => router.navigate('/programs')} style={styles.restAction} />
                </>
              )}
            </FilmCard>
          </Rise>
        ) : null}

        {programs.length > 0 ? (
          <Rise index={3} style={styles.section}>
            <SectionHead title={programs.length === 1 ? 'Program' : 'Programs'} />
            <View style={styles.stack}>
              {programs.map((program) => (
                <ProgramCard key={program.enrollmentId} program={program} week={programs.length === 1 ? data.week : null} />
              ))}
              {programs.length > 1 ? <WeekCard week={data.week} /> : null}
              <LastMaxHang reference={data.lastReference} />
            </View>
          </Rise>
        ) : null}

        <Missed sessions={data.missed} />
      </ScrollView>
      {pending ? (
        // A provider of its own reads the screen's insets, which include the tab bar.
        <SafeAreaProvider style={StyleSheet.absoluteFill} pointerEvents="box-none">
          <DayAction session={pending} />
        </SafeAreaProvider>
      ) : null}
    </Screen>
  );
}

function RestTitle({ title }: { title: string }) {
  const { width } = useWindowDimensions();
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={title}>
      <CutText height={52} maxWidth={width - 72} label="">
        {title}
      </CutText>
    </View>
  );
}

/** Above the tab bar: starts or continues the session of the day. */
function DayAction({ session }: { session: SessionSummary }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { next } = useSessionAction(session, { fromHome: true });
  if (!next) return null;
  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.action,
        { paddingBottom: insets.bottom + space[3], backgroundImage: linearGradient([`${colors.bg}00`, `${colors.bg}F2 36%`, colors.bg], 180) },
      ]}>
      <FilmButton title={next.title} icon={Play} onPress={next.run} />
    </View>
  );
}

function SessionOfDay({ session, inlineAction }: { session: SessionSummary; inlineAction: boolean }) {
  const { width } = useWindowDimensions();
  const film = useFilm();
  const { status, next } = useSessionAction(session, { fromHome: true });
  const { program, items } = session;
  const logged = items.filter((item) => item.state !== 'todo').length;
  const add = () =>
    confirmEarly(session, 'Log', () =>
      router.push({
        pathname: '/add-exercise',
        params: session.workoutId
          ? { workoutId: session.workoutId }
          : { scheduledSessionId: session.scheduledSessionId ?? undefined },
      }),
    );
  return (
    <FilmCard style={styles.session}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`${session.title}, ${items.length} exercises${status === 'done' ? ', done' : ''}`}
        accessibilityHint="Opens the session"
        onPress={() => openSession(session)}
        style={styles.sessionHead}>
        <View style={styles.sessionTitle}>
          <SessionTitle title={session.title} maxWidth={width - 200} />
          <View style={styles.sessionCount}>
            <AppText variant="label" numberOfLines={1}>
              {status === 'in_progress' ? `${logged}/${items.length} done` : `${items.length} ${items.length === 1 ? 'exercise' : 'exercises'}`}
            </AppText>
            <AppText variant="label" color="textSecondary" numberOfLines={1}>
              {volumeLabel(items)}
            </AppText>
          </View>
        </View>
        <View style={styles.origin}>
          <AppText variant="bodySm" color="textSecondary" style={styles.flex}>
            {program ? `${program.name}, week ${program.week}` : 'Free session'}
          </AppText>
          {status === 'done' ? (
            <View style={[styles.done, { backgroundColor: film.lemon }]}>
              <Check size={size.icon.sm} strokeWidth={3} color={printInk('strength')} />
              <AppText variant="caption" style={{ color: film.ink }}>
                Done
              </AppText>
            </View>
          ) : null}
        </View>
      </PressableScale>
      <ExerciseGroups items={items} footer={<AddExerciseButton onPress={add} />} />
      {inlineAction && next && status !== 'done' ? (
        <FilmButton title={next.title} icon={Play} onPress={next.run} style={styles.inline} />
      ) : null}
    </FilmCard>
  );
}

/** Hand-cut when the name is short; a long one stays readable in plain type. */
function SessionTitle({ title, maxWidth }: { title: string; maxWidth: number }) {
  if (title.length <= 8) {
    return (
      <CutText height={64} maxWidth={maxWidth} label={title}>
        {title}
      </CutText>
    );
  }
  return (
    <AppText variant="title1" style={styles.flex}>
      {title}
    </AppText>
  );
}

function ProgramCard({ program, week }: { program: ProgramProgressRow; week: TodayData['week'] | null }) {
  const { colors } = useTheme();
  const { name, percent, position, upcoming, weeks } = program;
  return (
    <FilmCard
      accessibilityLabel={[name, `${percent}% done`, position, upcoming].filter(Boolean).join('. ')}
      onPress={() =>
        router.push({
          pathname: '/program/[programId]/stats',
          params: { programId: program.programId, enrollmentId: program.enrollmentId },
        })
      }
      style={styles.program}>
      <View style={styles.programHead}>
        <View style={styles.programName}>
          <AppText variant="title3" numberOfLines={2}>
            {name}
          </AppText>
          <AppText variant="label" color="textSecondary">
            {[position, upcoming].filter(Boolean).join(', ').replaceAll(' · ', ', ')}
          </AppText>
        </View>
        <View style={styles.percent}>
          <CutText height={46} label="">
            {String(percent)}
          </CutText>
          <AppText variant="title2">%</AppText>
        </View>
      </View>
      <WeekBar weeks={weeks} />
      {week ? (
        <View style={[styles.line, styles.weekLine, { borderTopColor: colors.border }]}>
          <WeekCount week={week} />
        </View>
      ) : null}
    </FilmCard>
  );
}

function WeekCount({ week }: { week: TodayData['week'] }) {
  return (
    <>
      <AppText variant="bodyStrong">This week</AppText>
      <AppText variant="label" color="textSecondary">
        {week.planned > 0 ? `${week.done} of ${week.planned} done` : 'Nothing planned'}
      </AppText>
    </>
  );
}

function WeekCard({ week }: { week: TodayData['week'] }) {
  return (
    <FilmCard style={[styles.line, styles.short]}>
      <WeekCount week={week} />
    </FilmCard>
  );
}

function LastMaxHang({ reference }: { reference: TodayData['lastReference'] }) {
  const figure = reference ? loadFigure(reference.valueKg, true) : null;
  const detail = reference
    ? [reference.edgeMm != null ? `${reference.edgeMm} mm` : null, formatGrip(reference)].filter(Boolean).join(', ')
    : 'No test yet';
  return (
    <FilmCard style={[styles.line, styles.short]}>
      <View>
        <AppText variant="bodyStrong">Last max hang</AppText>
        <AppText variant="label" color="textSecondary">
          {detail}
        </AppText>
      </View>
      {figure ? (
        <View style={styles.percent}>
          <CutText height={34} label={figure.value === 'BW' ? 'Body weight' : `${figure.value} kg`}>
            {figure.value}
          </CutText>
          {figure.unit ? <AppText variant="metricUnit">{figure.unit}</AppText> : null}
        </View>
      ) : null}
    </FilmCard>
  );
}

function Missed({ sessions }: { sessions: SessionSummary[] }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  if (sessions.length === 0) return null;
  return (
    <FilmCard style={styles.missed}>
      <PressableScale
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((value) => !value)}
        style={styles.missedRow}>
        <AppText variant="bodyStrong" style={styles.flex}>
          Missed
        </AppText>
        <AppText variant="label" color="textSecondary">
          {sessions.length}
        </AppText>
        {open ? <ChevronDown size={size.icon.md} strokeWidth={2} color={colors.textSecondary} /> : <Chevron />}
      </PressableScale>
      {open
        ? sessions.map((session) => (
            <PressableScale
              key={session.scheduledSessionId}
              accessibilityRole="button"
              onPress={() => openSession(session)}
              style={[styles.missedRow, { borderTopWidth: 1, borderTopColor: colors.border }]}>
              <View style={styles.flex}>
                <AppText variant="bodyStrong">{session.title}</AppText>
                {session.program ? (
                  <AppText variant="bodySm" color="textSecondary" numberOfLines={1}>
                    {session.program.name}
                  </AppText>
                ) : null}
              </View>
              <AppText variant="label" color="textSecondary">
                {formatDate(session.scheduledDate)}
              </AppText>
              <Chevron />
            </PressableScale>
          ))
        : null}
    </FilmCard>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: space[4], gap: space[3], paddingBottom: ACTION_HEIGHT + space[10] },
  flex: { flex: 1 },
  section: { marginTop: space[4] },
  stack: { gap: space[2] },
  session: { paddingBottom: space[1] },
  sessionHead: { paddingTop: space[1], paddingBottom: space[3], gap: space[3] },
  sessionTitle: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: space[3] },
  sessionCount: { alignItems: 'flex-end' },
  origin: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  done: { flexDirection: 'row', alignItems: 'center', gap: space[1], paddingHorizontal: space[2], height: 26, borderRadius: 8 },
  inline: { marginBottom: space[4] },
  rest: { gap: space[3] },
  restRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space[2] },
  restText: { flexGrow: 1, flexShrink: 0, alignSelf: 'stretch', justifyContent: 'space-between', gap: space[3] },
  restAdd: { alignSelf: 'flex-start', paddingHorizontal: 0 },
  // Rises next to the end of the title.
  restPhoto: { flexShrink: 1, marginTop: -space[4], marginRight: -space[1] },
  restAction: { marginTop: space[2] },
  action: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: space[10], paddingHorizontal: space[4] },
  program: { gap: space[4], paddingVertical: space[5] },
  programHead: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  programName: { flex: 1, gap: space[1] },
  percent: { flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] },
  weekLine: { paddingTop: space[3], borderTopWidth: 1 },
  short: { minHeight: 76 },
  missed: { paddingVertical: space[1] },
  missedRow: { minHeight: touch.workout, flexDirection: 'row', alignItems: 'center', gap: space[2] },
});
