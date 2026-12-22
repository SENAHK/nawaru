import { router } from 'expo-router';
import { MessageSquareText } from 'lucide-react-native';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { categoryIcons } from '@/components/category-icon';
import { ListItem } from '@/components/list-item';
import { formatNumber } from '@/features/stats/format';
import type { LoadRatio } from '@/features/stats/metrics';
import { useZoneColors, zoneInfo } from '@/features/stats/stat-blocks';
import { formatDate } from '@/lib/format';
import { size, space, useTheme } from '@/theme';

import type { ClientSession } from './history';
import type { Remote } from './use-remote';

export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

export const openClient = (athleteId: string, section?: 'sessions') =>
  router.push({ pathname: '/coaching/client/[athleteId]', params: { athleteId, ...(section ? { section } : null) } });

export const openLog = (athleteId: string, workoutId: string) =>
  router.push({ pathname: '/coaching/log', params: { athleteId, workoutId } });

/** "3 of 5 exercises". */
export const exercisesLogged = (session: ClientSession) =>
  `${session.logs.filter((log) => log.sets.length > 0).length} of ${session.logs.length} exercises`;

/** "RPE 8 · load 480", and how far a session left incomplete went. */
export function sessionFigures(session: ClientSession): string {
  if (!session.result) return 'Nothing logged yet';
  const { rpe, load } = session.result;
  return [
    rpe != null ? `RPE ${formatNumber(Math.round(rpe * 10) / 10)}` : null,
    `load ${formatNumber(load)}`,
    session.status === 'in_progress' ? exercisesLogged(session) : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** The load ratio with its zone, given by an icon and a word. */
export function RatioLabel({ ratio }: { ratio: LoadRatio | null }) {
  const zoneColor = useZoneColors();
  if (!ratio) return null;
  if (ratio.ratio == null || ratio.zone == null) {
    return (
      <AppText variant="bodySm" color="textSecondary">
        Not enough history
      </AppText>
    );
  }
  const { icon: Icon, label } = zoneInfo[ratio.zone];
  return (
    <View accessible accessibilityLabel={`Load ratio ${ratio.ratio.toFixed(2)}, ${label}`} style={styles.ratio}>
      <Icon size={size.icon.sm} strokeWidth={size.iconStroke} color={zoneColor[ratio.zone]} />
      <AppText variant="bodySm">
        {ratio.ratio.toFixed(2)} {label}
      </AppText>
    </View>
  );
}

/** A session done: opens its log. `client` names who did it, in the lists of several clients. */
export function DoneSessionRow({ athleteId, session, client }: { athleteId: string; session: ClientSession; client?: string }) {
  const { colors, categories } = useTheme();
  const category = session.result?.category ?? 'climbing';
  const figures = sessionFigures(session);
  const { workoutId } = session;
  return (
    <ListItem
      title={client ? `${client} · ${session.title}` : session.title}
      subtitle={figures}
      icon={categoryIcons[category]}
      tone={categories[category]}
      meta={formatDate(session.date)}
      accessibilityLabel={`${client ? `${client}, ` : ''}${session.title}, ${formatDate(session.date)}, ${figures}${session.note ? ', with a note' : ''}`}
      right={
        session.note ? (
          <MessageSquareText size={size.icon.sm} strokeWidth={size.iconStroke} color={colors.textSecondary} />
        ) : undefined
      }
      onPress={workoutId ? () => openLog(athleteId, workoutId) : undefined}
    />
  );
}

/** Loading, or what went wrong with a way to try again. Null once there is data to show. */
export function RemoteState({ remote }: { remote: Remote<unknown> }) {
  const { colors } = useTheme();
  if (remote.error) {
    return (
      <Card style={styles.error}>
        <AppText color="danger">{remote.error}</AppText>
        <Button title="Try again" variant="secondary" onPress={remote.reload} />
      </Card>
    );
  }
  return remote.data == null ? <ActivityIndicator color={colors.accent} /> : null;
}

const styles = StyleSheet.create({
  ratio: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  error: { gap: space[4] },
});
