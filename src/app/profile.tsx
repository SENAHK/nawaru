import { router, type Href } from 'expo-router';
import { Settings, UserRound, X, type LucideIcon } from 'lucide-react-native';
import { Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { IconButton } from '@/components/icon-button';
import { PressableScale } from '@/components/pressable-scale';
import { getMyCoaches } from '@/db/queries/coaching';
import { getAthlete } from '@/db/queries/profile';
import { useDbQuery } from '@/db/use-db-version';
import { setSpace, useSpace, type AppSpace } from '@/features/coaching/space';
import { Chevron, FilmCard } from '@/features/film/parts';
import { CoachInvite, SpaceCards } from '@/features/profile/space-cards';
import { useSyncStatus } from '@/sync/controller';
import { radius, size, space, touch, useTheme } from '@/theme';

/** Share of the window the sheet can take before it scrolls (large text). */
const MAX_HEIGHT = 0.88;

// S13a Profile (docs/screens.md): a sheet as tall as its content, opened from
// the avatar of a tab header. Switches space, and leads to the coach link and
// the settings.
export default function ProfileScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  // iOS adds the bottom inset to the height of the sheet by itself.
  const paddingBottom = Platform.OS === 'ios' ? space[2] : Math.max(insets.bottom, space[4]);
  const name = useDbQuery(() => getAthlete()?.displayName ?? null, 'athlete-name');
  const coaches = useDbQuery(getMyCoaches, 'my-coaches');
  const { space: current, coachEnabled } = useSpace();
  const online = useSyncStatus().auth !== 'local-only';

  // The sheet closes first: the screens it leads to sit in the root stack.
  const open = (href: Href) => {
    router.back();
    router.push(href);
  };
  const switchTo = (next: AppSpace) => {
    router.back();
    if (next !== current) setSpace(next);
  };

  return (
    <ScrollView
      style={{ maxHeight: height * MAX_HEIGHT, flexGrow: 0, backgroundColor: colors.surface }}
      contentContainerStyle={[styles.content, { paddingBottom }]}
      bounces={false}>
      <View style={[styles.handle, { backgroundColor: colors.track }]} />
      <View style={styles.identity}>
        <Avatar name={name} large />
        <AppText variant="title2" accessibilityRole="header" numberOfLines={1} style={styles.flex}>
          {name ?? 'Athlete'}
        </AppText>
        <IconButton icon={X} label="Close" onPress={() => router.back()} />
      </View>

      {coachEnabled ? (
        <SpaceCards current={current} onChoose={switchTo} />
      ) : online ? (
        <CoachInvite onPress={() => switchTo('coach')} />
      ) : null}

      <FilmCard style={styles.rows}>
        {online ? (
          <>
            <Row
              icon={UserRound}
              title="My coach"
              value={coaches.length > 0 ? coaches.map((coach) => coach.name).join(', ') : 'Join with a code'}
              onPress={() => open('/coaching/join')}
            />
            <View style={[styles.rule, { backgroundColor: colors.track }]} />
          </>
        ) : null}
        <Row icon={Settings} title="Settings" onPress={() => open('/settings')} />
      </FilmCard>
    </ScrollView>
  );
}

function Row({ icon: Icon, title, value, onPress }: { icon: LucideIcon; title: string; value?: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={value ? `${title}, ${value}` : title} onPress={onPress} style={styles.row}>
      <Icon size={size.icon.md} strokeWidth={size.iconStroke} color={colors.textPrimary} />
      <AppText variant="bodyStrong">{title}</AppText>
      <AppText variant="bodySm" color="textSecondary" numberOfLines={1} style={styles.value}>
        {value}
      </AppText>
      <Chevron />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingTop: space[5], paddingHorizontal: space[4], gap: space[4] },
  handle: {
    position: 'absolute',
    top: space[2],
    alignSelf: 'center',
    width: size.handle.width,
    height: size.handle.height,
    borderRadius: radius.full,
  },
  identity: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  rows: { paddingVertical: space[1] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: touch.workout },
  value: { flex: 1, textAlign: 'right' },
  rule: { height: StyleSheet.hairlineWidth * 2 },
});
