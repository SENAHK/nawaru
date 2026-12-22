import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { ListItem } from '@/components/list-item';
import { formatNumber } from '@/features/stats/format';
import { addDays, mondayOf } from '@/lib/dates';
import { formatDate, formatWeekRange } from '@/lib/format';
import { useToday } from '@/lib/use-today';
import { space } from '@/theme';

import type { ClientDetail } from './client-data';
import { DoneSessionRow } from './client-parts';
import { clientWeek, happened } from './history';

const STEP = 4;
const MAX_WEEKS = 52;

/** What was done and planned, week by week, the current week first. */
export function ClientSessions({ client }: { client: ClientDetail }) {
  const now = useToday();
  const [count, setCount] = useState(STEP);
  const { history } = client;
  if (!history) {
    return (
      <Card>
        <AppText color="textSecondary">{client.error}</AppText>
      </Card>
    );
  }

  const [oldest] = history.sessions;
  const weeks = Array.from({ length: count }, (_, index) => {
    const monday = addDays(mondayOf(now), -index * 7);
    return { monday, week: clientWeek(history, monday, now) };
  }).filter(({ week }) => week.days.some((day) => day.sessions.length > 0));
  const hasMore = oldest != null && oldest.date < addDays(mondayOf(now), -(count - 1) * 7) && count < MAX_WEEKS;

  return (
    <View style={styles.root}>
      {weeks.length === 0 && !hasMore ? (
        <Card>
          <EmptyState illustration="hold" title="No sessions yet" text="Planned and logged sessions show up here." />
        </Card>
      ) : null}
      {weeks.map(({ monday, week }) => (
        <View key={monday} style={styles.week}>
          <View style={styles.header} accessible accessibilityRole="header">
            <AppText variant="title3">{formatWeekRange(monday, addDays(monday, 6))}</AppText>
            <AppText variant="bodySm" color="textSecondary">
              {[
                week.planned > 0 ? `${week.done} / ${week.planned}` : null,
                `load ${formatNumber(week.load)}`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </AppText>
          </View>
          {week.days
            .flatMap((day) => day.sessions)
            .reverse()
            .map((session) =>
              happened(session) ? (
                <DoneSessionRow key={session.key} athleteId={client.link.athlete_account_id} session={session} />
              ) : (
                <ListItem
                  key={session.key}
                  title={session.title}
                  subtitle={formatDate(session.date)}
                  right={
                    <Badge
                      variant={session.status === 'missed' ? 'missed' : 'neutral'}
                      label={session.status === 'missed' ? 'Missed' : 'Planned'}
                    />
                  }
                />
              ),
            )}
        </View>
      ))}
      {hasMore ? <Button title="Show earlier weeks" variant="ghost" onPress={() => setCount((value) => value + STEP)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space[6] },
  week: { gap: space[2] },
  header: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space[2] },
});
