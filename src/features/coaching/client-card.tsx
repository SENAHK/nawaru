import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { Card } from '@/components/card';
import { mondayOf } from '@/lib/dates';
import { formatDate } from '@/lib/format';
import { useToday } from '@/lib/use-today';
import { radius, space, useTheme } from '@/theme';

import type { ClientSummary } from './client-data';
import { openClient, RatioLabel } from './client-parts';
import { clientWeek, currentProgram, doneSessions, weeklyLoads, type DayState } from './history';

const BARS_HEIGHT = 36;
const MIN_BAR = 2;
const DOT = 10;

/** A client in the list: their program, this week, and the load of the last 8 weeks. */
export function ClientCard({ client }: { client: ClientSummary }) {
  const { colors } = useTheme();
  const now = useToday();
  const { history, name } = client;
  const open = () => openClient(client.link.athlete_account_id);

  if (!history) {
    return (
      <Card onPress={open} accessibilityLabel={`Open ${name}`}>
        <View style={styles.header}>
          <Avatar name={name} />
          <View style={styles.flex}>
            <AppText variant="bodyStrong">{name}</AppText>
            <AppText variant="bodySm" color="textSecondary">
              {client.error}
            </AppText>
          </View>
        </View>
      </Card>
    );
  }

  const week = clientWeek(history, mondayOf(now), now);
  const program = currentProgram(history, now);
  const [last] = doneSessions(history);
  const loads = weeklyLoads(history, now);
  const top = Math.max(1, ...loads);
  const dot: Record<DayState, object> = {
    done: { backgroundColor: colors.success, borderColor: colors.success },
    free: { backgroundColor: colors.successSubtle, borderColor: 'transparent' },
    planned: { borderColor: colors.trackStrong },
    missed: { borderColor: colors.missed, borderStyle: 'dashed' },
    rest: { backgroundColor: colors.track, borderColor: 'transparent', transform: [{ scale: 0.5 }] },
  };
  const lastText = last ? `Last log ${formatDate(last.date)}` : 'Nothing logged yet';
  const programText = program ? `Week ${program.week} of ${program.totalWeeks} · ${program.name}` : 'No program under way';
  const count = week.planned > 0 ? `${week.done} / ${week.planned} sessions` : 'Nothing planned';

  return (
    <Card onPress={open} accessibilityLabel={`${name}. ${programText}. This week: ${count}. ${lastText}`}>
      <View style={styles.header}>
        <Avatar name={name} />
        <View style={styles.flex}>
          <AppText variant="bodyStrong" numberOfLines={1}>
            {name}
          </AppText>
          <AppText variant="bodySm" color="textSecondary" numberOfLines={1}>
            {programText}
          </AppText>
        </View>
      </View>
      <View style={styles.body}>
        <View style={styles.week}>
          <View style={styles.dots}>
            {week.days.map((day) => (
              <View key={day.date} style={[styles.dot, dot[day.state]]} />
            ))}
          </View>
          <AppText variant="bodySm">{count}</AppText>
          <RatioLabel ratio={week.ratio} />
        </View>
        <View style={styles.trend}>
          <View style={styles.bars}>
            {loads.map((load, index) => (
              <View
                key={index}
                style={[
                  styles.bar,
                  {
                    height: Math.max(MIN_BAR, (load / top) * BARS_HEIGHT),
                    backgroundColor: index === loads.length - 1 ? colors.success : colors.trackStrong,
                  },
                ]}
              />
            ))}
          </View>
          <AppText variant="caption" color="textSecondary">
            Load, 8 weeks
          </AppText>
        </View>
      </View>
      <AppText variant="caption" color="textSecondary">
        {lastText}
      </AppText>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  body: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: space[4] },
  week: { flex: 1, gap: space[1] },
  dots: { flexDirection: 'row', gap: space[1], marginBottom: space[1] },
  dot: { width: DOT, height: DOT, borderRadius: radius.full, borderWidth: 1.5 },
  trend: { alignItems: 'flex-end', gap: space[1] },
  bars: { height: BARS_HEIGHT, flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  bar: { width: DOT, borderTopLeftRadius: 3, borderTopRightRadius: 3 },
});
