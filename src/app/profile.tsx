import { router, type Href } from 'expo-router';
import { Check, Dumbbell, Settings, UserPlus, Users } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { ListItem } from '@/components/list-item';
import { SectionTitle } from '@/components/section-title';
import { getMyCoaches } from '@/db/queries/coaching';
import { getAthlete } from '@/db/queries/profile';
import { useDbQuery } from '@/db/use-db-version';
import { setSpace, useSpace, type AppSpace } from '@/features/coaching/space';
import { useSyncStatus } from '@/sync/controller';
import { radius, size, space, useTheme } from '@/theme';

// S13a Profile (docs/screens.md): opened from the avatar of a tab header.
// Switches space, and leads to the coach link and the settings.
export default function ProfileScreen() {
  const { colors, categories } = useTheme();
  const insets = useSafeAreaInsets();
  const name = useDbQuery(() => getAthlete()?.displayName ?? null, 'athlete-name');
  const coaches = useDbQuery(getMyCoaches, 'my-coaches');
  const { space: current, coachEnabled } = useSpace();
  const online = useSyncStatus().auth !== 'local-only';

  // The modal closes first: the screens it leads to sit in the root stack.
  const open = (href: Href) => {
    router.back();
    router.push(href);
  };
  const switchTo = (next: AppSpace) => {
    router.back();
    setSpace(next);
  };
  const currentMark = (value: AppSpace) =>
    current === value ? <Check size={size.icon.md} strokeWidth={size.iconStroke} color={colors.accent} /> : undefined;

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]}>
      <View style={styles.header}>
        <View style={[styles.handle, { backgroundColor: colors.track }]} />
        <View style={styles.headerSide} />
        <AppText variant="title3" accessibilityRole="header" style={styles.headerTitle}>
          Profile
        </AppText>
        <Button title="Done" variant="ghost" onPress={() => router.back()} style={styles.headerSide} />
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space[6] }]}>
        <View style={styles.identity}>
          <Avatar name={name} large />
          <View style={styles.identityText}>
            <AppText variant="title2">{name ?? 'Athlete'}</AppText>
            <AppText variant="bodySm" color="textSecondary">
              {coachEnabled ? 'Athlete and coach' : 'Athlete'}
            </AppText>
          </View>
        </View>

        {coachEnabled ? (
          <View style={styles.section}>
            <SectionTitle>Space</SectionTitle>
            <ListItem
              title="Athlete"
              subtitle="My training"
              icon={Dumbbell}
              right={currentMark('athlete')}
              accessibilityLabel={current === 'athlete' ? 'Athlete, current space' : 'Switch to athlete'}
              onPress={current === 'athlete' ? () => router.back() : () => switchTo('athlete')}
            />
            <ListItem
              title="Coach"
              subtitle="My clients and their programs"
              icon={Users}
              tone={categories.climbing}
              right={currentMark('coach')}
              accessibilityLabel={current === 'coach' ? 'Coach, current space' : 'Switch to coach'}
              onPress={current === 'coach' ? () => router.back() : () => switchTo('coach')}
            />
          </View>
        ) : null}

        {online ? (
          <View style={styles.section}>
            <SectionTitle>Coaching</SectionTitle>
            <ListItem
              title="My coach"
              subtitle={
                coaches.length > 0 ? coaches.map((coach) => coach.name).join(', ') : 'Join a coach with their code'
              }
              icon={UserPlus}
              onPress={() => open('/coaching/join')}
            />
            {coachEnabled ? null : (
              <ListItem
                title="Coach athletes"
                subtitle="Invite clients and write their programs"
                icon={Users}
                tone={categories.climbing}
                onPress={() => switchTo('coach')}
              />
            )}
          </View>
        ) : null}

        <View style={styles.section}>
          <SectionTitle>Account</SectionTitle>
          <ListItem
            title="Settings"
            subtitle="Units, theme, timer, sync"
            icon={Settings}
            onPress={() => open('/settings')}
          />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: space[5],
    paddingBottom: space[1],
    paddingHorizontal: space[2],
  },
  handle: {
    position: 'absolute',
    top: space[2],
    left: '50%',
    marginLeft: -size.handle.width / 2,
    width: size.handle.width,
    height: size.handle.height,
    borderRadius: radius.full,
  },
  headerSide: { minWidth: 72 },
  headerTitle: { flex: 1, textAlign: 'center' },
  content: { padding: space[4], gap: space[6] },
  identity: { flexDirection: 'row', alignItems: 'center', gap: space[4] },
  identityText: { flex: 1, gap: space[1] / 2 },
  section: { gap: space[2] },
});
