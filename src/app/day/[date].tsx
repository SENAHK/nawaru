import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { EmptyState } from '@/components/empty-state';
import { Screen } from '@/components/screen';
import { getCalendarSessions } from '@/db/queries/schedule';
import { useDbQuery } from '@/db/use-db-version';
import { hiddenFromParam, isShown } from '@/features/calendar/filter';
import { LargeSessionCard, sessionKey } from '@/features/calendar/session-cards';
import { CutText } from '@/features/film/cut-text';
import { formatDate } from '@/lib/format';
import { space } from '@/theme';

/** The sessions of a day that has several, opened from the month (docs/screens.md S2). */
export default function CalendarDayScreen() {
  const { width } = useWindowDimensions();
  const { date, hidden } = useLocalSearchParams<{ date: string; hidden?: string }>();
  const filter = hiddenFromParam(hidden);
  const sessions = useDbQuery(() => getCalendarSessions(date, date), `calendar-day-${date}`).filter((session) =>
    isShown(session, filter),
  );
  const title = formatDate(date);
  const inner = width - 2 * space[4];
  return (
    <Screen scroll style={styles.content}>
      <View style={styles.head}>
        <View accessible accessibilityRole="header" accessibilityLabel={title}>
          <CutText height={46} maxWidth={inner - 120} label="">
            {title}
          </CutText>
        </View>
        <AppText variant="label" color="textSecondary">
          {sessions.length} {sessions.length === 1 ? 'session' : 'sessions'}
        </AppText>
      </View>
      {sessions.map((session) => (
        <LargeSessionCard key={sessionKey(session)} session={session} width={inner} />
      ))}
      {sessions.length === 0 ? <EmptyState title="Rest day" /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space[2], paddingTop: space[3] },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginHorizontal: space[1],
    marginBottom: space[2],
  },
});
