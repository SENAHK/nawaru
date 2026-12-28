import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { setSpace } from '@/features/coaching/space';
import { useJoinCoach } from '@/features/coaching/use-join-coach';
import { AccountPage, FilmField } from '@/features/film/account-page';
import type { Hold } from '@/features/film/holds';
import { Chevron, FilmButton, FilmCard } from '@/features/film/parts';
import { closeCoachStep } from '@/features/onboarding/coach-step';
import { space, useTheme } from '@/theme';

const HOLDS: Hold[] = [
  { name: 'pocket-teal', width: 112, rotation: 8, dx: 8 },
  { name: 'edge-pink', width: 124, rotation: -5, dx: 6 },
  { name: 'sloper-orange', width: 94, rotation: 16, dx: 16 },
];

// S0b Coach code (docs/screens.md), right after the setup. Closing the step
// lets the navigator move on to the app.
export default function OnboardingCoachScreen() {
  const { film } = useTheme();
  // A new profile starts with the default theme, Film.
  return film ? <CoachStep /> : null;
}

function CoachStep() {
  const { code, setCode, busy, ready, error, join } = useJoinCoach(closeCoachStep);
  const openCoachSpace = () => {
    setSpace('coach');
    closeCoachStep();
  };
  return (
    <AccountPage
      holds={HOLDS}
      pile={{ top: -30, bottom: 250 }}
      title={['Add your', 'coach']}
      footer={<FilmButton look="quiet" title="Not now, start training" disabled={busy} onPress={closeCoachStep} />}>
      <FilmField
        code
        label="Coach code"
        value={code}
        onChangeText={setCode}
        placeholder="XXXX-XXXX"
        autoCapitalize="characters"
        autoCorrect={false}
        returnKeyType="done"
        onSubmitEditing={join}
      />
      <AppText variant="bodySm" color="textSecondary" style={styles.note}>
        Your coach will see all your training: sessions, loads and notes, past and free ones included.
      </AppText>
      <FilmButton title={busy ? 'Joining…' : 'Join my coach'} disabled={!ready} onPress={join} />
      {error ? <AppText color="danger">{error}</AppText> : null}
      <FilmCard accessibilityLabel="I coach climbers. Open the coach space and invite them" onPress={openCoachSpace} style={styles.coach}>
        <View style={styles.coachWords}>
          <AppText variant="bodyStrong">I coach climbers</AppText>
          <AppText variant="bodySm" color="textSecondary">
            Open the coach space and invite them
          </AppText>
        </View>
        <Chevron />
      </FilmCard>
    </AccountPage>
  );
}

const styles = StyleSheet.create({
  note: { paddingHorizontal: space[1] },
  coach: { marginTop: space[4], flexDirection: 'row', alignItems: 'center', gap: space[3] },
  coachWords: { flex: 1 },
});
