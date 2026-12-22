import { ChevronRight } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { Card } from '@/components/card';
import { PressableScale } from '@/components/pressable-scale';
import { SectionTitle } from '@/components/section-title';
import { formatNumber } from '@/features/stats/format';
import { addDays } from '@/lib/dates';
import { formatDate } from '@/lib/format';
import { useToday } from '@/lib/use-today';
import { border, radius, size, space, touch, useTheme } from '@/theme';

import { coversWeek, type ClientSummary } from './client-data';
import { DoneSessionRow, openClient, openLog, plural, RatioLabel } from './client-parts';
import { clientWeek, happened, type ClientDay, type DayState } from './history';

const letters = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

const stateLabels: Record<DayState, string> = {
  done: 'done',
  free: 'free session done',
  planned: 'planned',
  missed: 'missed',
  rest: 'nothing planned',
};

/** One week of every client: a row of seven days each, then what was logged (docs/screens.md C0). */
export function ActivityWeek({ monday, clients }: { monday: string; clients: ClientSummary[] }) {
  const { colors } = useTheme();
  const now = useToday();
  const weeks = clients.map((client) => ({
    client,
    week: client.history && coversWeek(client.history, monday) ? clientWeek(client.history, monday, now) : null,
  }));
  const planned = weeks.reduce((sum, { week }) => sum + (week?.planned ?? 0), 0);
  const done = weeks.reduce((sum, { week }) => sum + (week?.done ?? 0), 0);
  const free = weeks.reduce((sum, { week }) => sum + (week?.free ?? 0), 0);
  const logs = weeks
    .flatMap(({ client, week }) =>
      (week?.days ?? []).flatMap((day) =>
        day.sessions.filter(happened).map((session) => ({ client, session })),
      ),
    )
    .sort((a, b) => b.session.date.localeCompare(a.session.date));

  // A week further back than what is loaded: it comes with the next answer.
  if (weeks.some(({ client, week }) => client.history && !week)) {
    return <ActivityIndicator color={colors.accent} style={styles.loading} />;
  }

  return (
    <View style={styles.root}>
      <View accessible style={styles.summary}>
        <AppText variant="title3">
          {planned > 0 ? `${done} / ${planned} planned sessions done` : 'No planned sessions'}
        </AppText>
        {free > 0 ? (
          <AppText variant="bodySm" color="textSecondary">
            Plus {plural(free, 'free session')}
          </AppText>
        ) : null}
      </View>

      <View style={styles.header} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {letters.map((letter, index) => {
          const date = addDays(monday, index);
          const isToday = date === now;
          return (
            <View key={date} style={styles.column}>
              <AppText variant="caption" color={isToday ? 'success' : 'textSecondary'}>
                {letter}
              </AppText>
              <AppText variant="bodyStrong" color={isToday ? 'success' : 'textPrimary'}>
                {Number(date.slice(8))}
              </AppText>
            </View>
          );
        })}
      </View>

      {weeks.map(({ client, week }) => {
        const athleteId = client.link.athlete_account_id;
        return (
          <Card key={client.link.link_id} style={styles.client}>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={`Open ${client.name}`}
              onPress={() => openClient(athleteId)}
              style={styles.clientHeader}>
              <Avatar name={client.name} />
              <View style={styles.flex}>
                <AppText variant="bodyStrong" numberOfLines={1}>
                  {client.name}
                </AppText>
                {week ? (
                  <View style={styles.figures}>
                    <AppText variant="bodySm" color="textSecondary">
                      Load {formatNumber(week.load)}
                    </AppText>
                    <RatioLabel ratio={week.ratio} />
                  </View>
                ) : (
                  <AppText variant="bodySm" color="textSecondary">
                    {client.error}
                  </AppText>
                )}
              </View>
              <ChevronRight size={size.icon.sm} strokeWidth={size.iconStroke} color={colors.textTertiary} />
            </PressableScale>
            {week ? (
              <View style={styles.days}>
                {week.days.map((day) => (
                  <DayCell key={day.date} day={day} athleteId={athleteId} name={client.name} />
                ))}
              </View>
            ) : null}
          </Card>
        );
      })}

      <Legend />

      {logs.length > 0 ? (
        <View style={styles.logs}>
          <SectionTitle>{now >= monday && now <= addDays(monday, 6) ? 'Latest logs' : 'Logs'}</SectionTitle>
          {logs.map(({ client, session }) => (
            <DoneSessionRow
              key={session.key}
              athleteId={client.link.athlete_account_id}
              client={client.name}
              session={session}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Look of a day, never told by colour alone: filled and outlined, filled, outlined, dashed, or a dot. */
function useCellLook() {
  const { colors } = useTheme();
  return (state: DayState) => {
    switch (state) {
      case 'done':
        return { backgroundColor: colors.successSubtle, borderColor: colors.success };
      case 'free':
        return { backgroundColor: colors.successSubtle, borderColor: 'transparent' };
      case 'planned':
        return { borderColor: colors.trackStrong };
      case 'missed':
        return { borderColor: colors.missed, borderStyle: 'dashed' as const };
      case 'rest':
        return { borderColor: 'transparent' };
    }
  };
}

function DayCell({ day, athleteId, name }: { day: ClientDay; athleteId: string; name: string }) {
  const { colors } = useTheme();
  const look = useCellLook();
  const done = day.sessions.filter(happened);
  const open = () => {
    const only = done.length === 1 ? done[0].workoutId : null;
    // Several sessions that day: the list tells them apart.
    if (only) openLog(athleteId, only);
    else openClient(athleteId, 'sessions');
  };
  const label = `${name}, ${formatDate(day.date)}, ${stateLabels[day.state]}${day.load != null ? `, load ${day.load}` : ''}`;
  const content =
    day.state === 'rest' ? (
      <View style={[styles.dot, { backgroundColor: colors.trackStrong }]} />
    ) : day.load != null ? (
      <AppText variant="caption" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>
        {day.load}
      </AppText>
    ) : null;
  if (done.length === 0) {
    return (
      <View accessible accessibilityLabel={label} style={[styles.cell, look(day.state)]}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={open}
      style={({ pressed }) => [styles.cell, look(day.state), pressed && styles.pressed]}>
      {content}
    </Pressable>
  );
}

function Legend() {
  const look = useCellLook();
  const items: { state: DayState; label: string }[] = [
    { state: 'done', label: 'Done' },
    { state: 'free', label: 'Free session' },
    { state: 'planned', label: 'Planned' },
    { state: 'missed', label: 'Missed' },
  ];
  return (
    <View style={styles.legend}>
      <View style={styles.legendItems}>
        {items.map(({ state, label }) => (
          <View key={state} style={styles.legendItem}>
            <View style={[styles.swatch, look(state)]} />
            <AppText variant="caption" color="textSecondary">
              {label}
            </AppText>
          </View>
        ))}
      </View>
      <AppText variant="caption" color="textSecondary">
        The number is the load of the day: work and rest × RPE.
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space[3] },
  flex: { flex: 1 },
  loading: { paddingVertical: space[16] },
  summary: { alignItems: 'center', gap: space[1] },
  // Lines the days up with the cells inside the cards.
  header: { flexDirection: 'row', gap: space[1], paddingHorizontal: space[3] + border.hairline },
  column: { flex: 1, alignItems: 'center' },
  client: { padding: space[3] },
  clientHeader: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: touch.min },
  figures: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space[3] },
  days: { flexDirection: 'row', gap: space[1] },
  cell: {
    flex: 1,
    height: touch.min,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
    borderWidth: 1.5,
  },
  pressed: { opacity: 0.7 },
  dot: { width: space[1], height: space[1], borderRadius: radius.full },
  legend: { alignItems: 'center', gap: space[1] },
  legendItems: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: space[3], rowGap: space[1] },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  swatch: { width: space[4], height: space[4], borderRadius: space[1], borderWidth: 1.5 },
  logs: { gap: space[2] },
});
