import { router } from 'expo-router';
import {
  ChevronDown,
  ChevronRight,
  Plus,
  Settings,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { ProfileButton } from '@/components/avatar';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Enter } from '@/components/enter';
import { IconButton } from '@/components/icon-button';
import { Illustration } from '@/components/illustrations';
import { ListItem } from '@/components/list-item';
import { Metric } from '@/components/metric';
import { Screen } from '@/components/screen';
import { SectionTitle } from '@/components/section-title';
import { WeekRings } from '@/components/week-rings';
import { getCalendarSessions, getTodayData } from '@/db/queries/schedule';
import { getProgramsProgress } from '@/db/queries/enrollment';
import { useDbQuery } from '@/db/use-db-version';
import { FilmHome } from '@/features/film/home';
import { openSession } from '@/features/session/session-action';
import { SessionCard } from '@/features/session/session-card';
import { useSession } from '@/features/timer/store';
import { ProgramsCard } from '@/features/today/programs-card';
import { emptyDay, weekPages } from '@/features/today/summary';
import { addDays, mondayOf } from '@/lib/dates';
import { HAS_FLOATING_BARS } from '@/lib/platform';
import { useToday } from '@/lib/use-today';
import { formatDate, formatGrip } from '@/lib/format';
import { size, space, touch, useTheme } from '@/theme';

const ILLUSTRATION_SIZE = 140;
// Weeks reachable by swiping the day strip.
const WEEKS_PAST = 3;
const WEEKS_AHEAD = 1;

// S1 Home (docs/screens.md).
export default function TodayScreen() {
  const { film } = useTheme();
  return film ? <FilmHome /> : <ClassicHome />;
}

function ClassicHome() {
  const { colors, programTone } = useTheme();
  const date = useToday();
  const monday = mondayOf(date);
  const data = useDbQuery(() => getTodayData(date), date);
  const stripFrom = addDays(monday, -WEEKS_PAST * 7);
  const stripTo = addDays(monday, WEEKS_AHEAD * 7 + 6);
  const stripSessions = useDbQuery(
    () => getCalendarSessions(stripFrom, stripTo),
    `week-strip-${stripFrom}:${stripTo}`,
  );
  const programs = useDbQuery(() => getProgramsProgress(date), `programs-progress-${date}`);
  const activeSession = useSession();
  const [missedOpen, setMissedOpen] = useState(false);

  const sessionsToday = [...data.sessions, ...data.freeSessions];
  const nothingToday = sessionsToday.length === 0;
  const empty = emptyDay(data.next, data.hasActiveProgram);
  const reference = data.lastReference;

  return (
    <Screen
      title={formatDate(date)}
      scroll
      headerLeft={<ProfileButton />}
      headerRight={
        <IconButton icon={Settings} label="Settings" variant="plain" onPress={() => router.push('/settings')} />
      }
      style={styles.screen}
    >
      <Enter style={styles.padded}>
        <WeekRings
          weeks={weekPages(date, stripSessions, WEEKS_PAST, WEEKS_AHEAD)}
          onPressDay={(day) => router.navigate({ pathname: '/calendar', params: { date: day, at: String(Date.now()) } })}
        />
      </Enter>

      {programs.length > 0 ? (
        <Enter index={1} style={styles.padded}>
          <ProgramsCard programs={programs} />
        </Enter>
      ) : null}

      {nothingToday ? (
        <Enter index={2} style={[styles.padded, styles.empty]}>
          <View style={styles.heading}>
            <AppText variant="hero" accessibilityRole="header" style={styles.centered}>
              {empty.title}
            </AppText>
            <AppText color="textSecondary" style={styles.centered}>
              {empty.subtitle}
            </AppText>
          </View>
          <Illustration
            name={data.hasActiveProgram ? 'mountain' : 'hold'}
            size={ILLUSTRATION_SIZE}
          />
          {data.hasActiveProgram ? null : (
            <Button title="Go to programs" onPress={() => router.navigate('/programs')} />
          )}
        </Enter>
      ) : null}

      <View style={[styles.padded, styles.sections]}>
        {/* The session bar sits above the tab bar from iOS 26; earlier versions resume from here. */}
        {!HAS_FLOATING_BARS && activeSession?.timer ? (
          <Button
            title={`Resume ${activeSession.exerciseName}`}
            size="lg"
            onPress={() =>
              router.push({
                pathname: '/log/[exerciseLogId]',
                params: { exerciseLogId: activeSession.exerciseLogId },
              })
            }
          />
        ) : null}

        {sessionsToday.length > 0 ? <SectionTitle>Today</SectionTitle> : null}
        {sessionsToday.map((session, index) => (
          <Enter key={session.scheduledSessionId ?? session.workoutId} index={2 + index}>
            <SessionCard session={session} />
          </Enter>
        ))}

        <Button
          title="Add exercise"
          variant="secondary"
          icon={Plus}
          onPress={() => router.push('/add-exercise')}
        />

        {data.hasActiveProgram ? (
          <Enter index={5} style={styles.section}>
            <SectionTitle>This week</SectionTitle>
            <View style={styles.stats}>
              <Card style={styles.stat}>
                <AppText variant="label" color="textSecondary">
                  Sessions
                </AppText>
                <Metric
                  value={data.week.done}
                  unit={`/ ${data.week.planned}`}
                  accessibilityLabel={`${data.week.done} of ${data.week.planned} sessions`}
                />
              </Card>
              <Card style={styles.stat}>
                <AppText variant="label" color="textSecondary">
                  Last max hang
                </AppText>
                {reference == null ? (
                  <AppText variant="title2">No test yet</AppText>
                ) : reference.valueKg === 0 ? (
                  <AppText variant="metric">BW</AppText>
                ) : (
                  <Metric
                    prefix={reference.valueKg > 0 ? '+' : '−'}
                    value={Math.abs(reference.valueKg)}
                    decimals={Number.isInteger(reference.valueKg) ? 0 : 1}
                    unit="kg"
                  />
                )}
                {reference ? (
                  <AppText variant="bodySm" color="textSecondary">
                    {[
                      reference.edgeMm != null ? `${reference.edgeMm} mm` : null,
                      formatGrip(reference),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </AppText>
                ) : null}
              </Card>
            </View>
          </Enter>
        ) : null}

        {data.missed.length > 0 ? (
          <View style={styles.section}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: missedOpen }}
              onPress={() => setMissedOpen((open) => !open)}
              style={styles.sectionHeader}
            >
              <AppText variant="bodyStrong" color="textSecondary">
                Missed · {data.missed.length}
              </AppText>
              {missedOpen ? (
                <ChevronDown
                  size={size.icon.md}
                  strokeWidth={size.iconStroke}
                  color={colors.textSecondary}
                />
              ) : (
                <ChevronRight
                  size={size.icon.md}
                  strokeWidth={size.iconStroke}
                  color={colors.textSecondary}
                />
              )}
            </Pressable>
            {missedOpen
              ? data.missed.map((session, index) => (
                  <Enter key={session.scheduledSessionId} index={index}>
                    <ListItem
                      title={session.title}
                      subtitle={session.program?.name ?? undefined}
                      meta={formatDate(session.scheduledDate)}
                      tone={session.program ? programTone(session.program.color) : undefined}
                      onPress={() => openSession(session)}
                    />
                  </Enter>
                ))
              : null}
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { paddingHorizontal: 0, gap: space[6], paddingTop: space[3] },
  padded: { paddingHorizontal: space[4] },
  centered: { textAlign: 'center' },
  heading: { gap: space[2] },
  empty: { alignItems: 'center', gap: space[4] },
  sections: { gap: space[3] },
  section: { gap: space[3] },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[1],
    minHeight: touch.min,
  },
  stats: { flexDirection: 'row', gap: space[3] },
  stat: { flex: 1, gap: space[1] },
});
