import { router } from 'expo-router';
import {
  Check,
  ChevronDown,
  ChevronRight,
  FlaskConical,
  Plus,
  Repeat,
  Settings,
  Weight,
} from 'lucide-react-native';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Carousel } from '@/components/carousel';
import { categoryIcons } from '@/components/category-icon';
import { Enter } from '@/components/enter';
import { TintGlow } from '@/components/tint-glow';
import { IconButton } from '@/components/icon-button';
import { Illustration } from '@/components/illustrations';
import { InsightLine } from '@/components/insight-line';
import { ListItem } from '@/components/list-item';
import { Metric } from '@/components/metric';
import { Screen } from '@/components/screen';
import { SectionTitle } from '@/components/section-title';
import { WeekRings } from '@/components/week-rings';
import { getAthlete } from '@/db/queries/profile';
import { getCalendarSessions, getTodayData } from '@/db/queries/schedule';
import { useDbQuery } from '@/db/use-db-version';
import { openSession, SessionCard } from '@/features/session/session-card';
import { useSession } from '@/features/timer/store';
import { featuredSession, todayHero, weekRings } from '@/features/today/summary';
import { addDays, mondayOf, today } from '@/lib/dates';
import { formatDate, formatGrip } from '@/lib/format';
import { size, space, touch, useTheme } from '@/theme';

const HAS_SESSION_BAR = Platform.OS === 'ios' && parseInt(String(Platform.Version), 10) >= 26;
const ILLUSTRATION_SIZE = 140;

// S1 Today (docs/screens.md).
export default function TodayScreen() {
  const { colors, categories, programTone } = useTheme();
  const date = today();
  const monday = mondayOf(date);
  const data = useDbQuery(() => getTodayData(date), date);
  const weekSessions = useDbQuery(
    () => getCalendarSessions(monday, addDays(monday, 6)),
    `week-${monday}`,
  );
  const athleteName = useDbQuery(() => getAthlete()?.displayName ?? null, 'athlete-name');
  const activeSession = useSession();
  const [missedOpen, setMissedOpen] = useState(false);
  const [centred, setCentred] = useState(0);

  const sessionsToday = [...data.sessions, ...data.freeSessions];
  const nothingToday = sessionsToday.length === 0;
  const hero = todayHero({ ...data, sessions: sessionsToday });
  const featured = featuredSession(sessionsToday);
  const item = featured?.items[Math.min(centred, featured.items.length - 1)] ?? null;
  const tone = item ? categories[item.category] : null;
  const reference = data.lastReference;

  return (
    <Screen
      title={formatDate(date)}
      scroll
      headerLeft={<Avatar name={athleteName} />}
      headerRight={
        <IconButton icon={Settings} label="Settings" onPress={() => router.push('/settings')} />
      }
      style={styles.screen}
    >
      <Enter style={styles.padded}>
        <WeekRings days={weekRings(monday, date, weekSessions)} />
      </Enter>

      <Enter index={1} style={[styles.padded, styles.hero]}>
        <AppText variant="hero" accessibilityRole="header" style={styles.centered}>
          {hero.title}
        </AppText>
        {hero.subtitle ? (
          <AppText color="textSecondary" style={styles.centered}>
            {hero.subtitle}
          </AppText>
        ) : null}
      </Enter>

      {featured && item && tone ? (
        <Enter index={2} style={styles.featured}>
          <View>
            <TintGlow color={tone.fill[1]} />
            <Carousel
              key={featured.scheduledSessionId ?? featured.workoutId}
              items={featured.items.map((exercise) => ({
                key: exercise.key,
                icon: categoryIcons[exercise.category],
                tone: categories[exercise.category],
                title: exercise.name,
                value: exercise.loadLabel || undefined,
                accessibilityLabel: [exercise.name, exercise.summary, exercise.loadLabel]
                  .filter(Boolean)
                  .join(', '),
              }))}
              onIndexChange={setCentred}
              onPressItem={() => openSession(featured)}
            />
          </View>
          {/* Insights of the centred exercise fade in when it changes. */}
          <Enter key={item.key} rise={false} style={[styles.padded, styles.insights]}>
            {item.summary ? (
              <InsightLine icon={Repeat} text={item.summary} color={tone.text} />
            ) : null}
            {item.state === 'done' ? (
              <InsightLine icon={Check} text="Done" color={colors.success} />
            ) : item.isTest ? (
              <InsightLine icon={FlaskConical} text="Test" color={colors.info} />
            ) : item.loadLabel ? (
              <InsightLine icon={Weight} text={item.loadLabel} color={colors.accentText} />
            ) : null}
          </Enter>
        </Enter>
      ) : null}

      {nothingToday ? (
        <Enter index={2} style={[styles.padded, styles.empty]}>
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
        {!HAS_SESSION_BAR && activeSession?.timer ? (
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
          <Enter key={session.scheduledSessionId ?? session.workoutId} index={3 + index}>
            <SessionCard session={session} highlighted={session === featured} />
          </Enter>
        ))}

        <Button
          title="Add exercise"
          variant="secondary"
          icon={Plus}
          onPress={() => router.push('/add-exercise')}
        />

        {data.hasActiveProgram ? (
          <Enter index={4} style={styles.section}>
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
  // The carousel runs edge to edge: padding is applied per block.
  screen: { paddingHorizontal: 0, gap: space[6], paddingTop: space[3] },
  padded: { paddingHorizontal: space[4] },
  centered: { textAlign: 'center' },
  hero: { gap: space[2], paddingTop: space[2] },
  featured: { gap: space[4] },
  insights: { gap: space[2] },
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
