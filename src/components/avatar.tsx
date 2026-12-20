import { router } from 'expo-router';
import { Users } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { PressableScale } from '@/components/pressable-scale';
import { getAthlete } from '@/db/queries/profile';
import { useDbQuery } from '@/db/use-db-version';
import { useSpace } from '@/features/coaching/space';
import { radius, size, useTheme } from '@/theme';

const BADGE = 16;

/** The athlete's initial in a circle. */
export function Avatar({ name, large }: { name: string | null | undefined; large?: boolean }) {
  const { colors } = useTheme();
  const initial = name?.trim().charAt(0).toUpperCase() || '·';
  const dimension = large ? size.avatar * 1.5 : size.avatar;
  return (
    <View
      accessible
      accessibilityLabel={name ? `Profile of ${name}` : 'Profile'}
      style={[
        styles.root,
        { width: dimension, height: dimension, backgroundColor: colors.accentSubtle },
      ]}>
      <AppText variant={large ? 'title2' : 'bodyStrong'} color="accentText" maxFontSizeMultiplier={1}>
        {initial}
      </AppText>
    </View>
  );
}

/**
 * Avatar at the left of a tab header: opens the profile (docs/screens.md
 * S13a). A badge marks an account that also has the coach space.
 */
export function ProfileButton() {
  const { colors } = useTheme();
  const name = useDbQuery(() => getAthlete()?.displayName ?? null, 'athlete-name');
  const { coachEnabled } = useSpace();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel="Profile"
      accessibilityHint={coachEnabled ? 'Switch between athlete and coach' : undefined}
      hitSlop={4}
      onPress={() => router.push('/profile')}>
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Avatar name={name} />
      </View>
      {coachEnabled ? (
        <View style={[styles.badge, { backgroundColor: colors.success, borderColor: colors.bg }]}>
          <Users size={9} strokeWidth={3} color={colors.bg} />
        </View>
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  root: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
  },
  badge: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: BADGE,
    height: BADGE,
    borderRadius: radius.full,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
