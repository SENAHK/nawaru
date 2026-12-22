import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ListItem } from '@/components/list-item';
import { Screen } from '@/components/screen';
import { SectionTitle } from '@/components/section-title';
import { TextField } from '@/components/text-field';
import { showToast } from '@/components/toast';
import { getMyCoaches, type MyCoach } from '@/db/queries/coaching';
import { useDbQuery } from '@/db/use-db-version';
import {
  acceptCoachInvite,
  endCoachLink,
  findAthleteLink,
  formatInviteCode,
  normalizeInviteCode,
} from '@/features/coaching/api';
import { requestSync } from '@/sync/controller';
import { space } from '@/theme';

const CODE_LENGTH = 8;

// S14 My coach (docs/screens.md): join a coach with their code, or leave one.
export default function JoinCoachScreen() {
  const coaches = useDbQuery(getMyCoaches, 'my-coaches');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const join = async () => {
    setBusy(true);
    setError(null);
    try {
      const { coach_name: coachName } = await acceptCoachInvite(code);
      // Brings the coach profile, then their programs as they write them.
      await requestSync();
      showToast(`${coachName} is now your coach`);
      router.back();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  };

  const leave = (coach: MyCoach) =>
    Alert.alert(
      `Stop working with ${coach.name}?`,
      'Their programs stay in your app, but they can no longer change them, add new ones or see your training.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Stop',
          style: 'destructive',
          onPress: async () => {
            try {
              const linkId = await findAthleteLink(coach.coachProfileId);
              if (!linkId) throw new Error('This coach was not added from the app.');
              await endCoachLink(linkId);
              await requestSync();
              showToast(`You left ${coach.name}`);
            } catch (failure) {
              Alert.alert('Could not stop', failure instanceof Error ? failure.message : String(failure));
            }
          },
        },
      ],
    );

  return (
    <Screen scroll title="My coach" style={styles.content}>
      {coaches.length > 0 ? (
        <View style={styles.section}>
          <SectionTitle>Your coaches</SectionTitle>
          {coaches.map((coach) => (
            <ListItem
              key={coach.coachProfileId}
              title={coach.name}
              right={<Button title="Leave" variant="ghost" onPress={() => leave(coach)} />}
            />
          ))}
        </View>
      ) : null}

      <View style={styles.section}>
        <SectionTitle>Join a coach</SectionTitle>
        <Card style={styles.card}>
          <AppText variant="bodySm" color="textSecondary">
            Enter the code your coach gave you. Their programs then show up in your app, and they can see all your
            training: sessions, loads and notes, past ones and free sessions included.
          </AppText>
          <TextField
            value={code.length > 4 ? formatInviteCode(code) : code}
            onChangeText={(text) => setCode(normalizeInviteCode(text))}
            placeholder="XXXX-XXXX"
            autoCapitalize="characters"
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={join}
          />
          <Button
            title={busy ? 'Joining…' : 'Join'}
            disabled={busy || code.length < CODE_LENGTH}
            onPress={join}
          />
          {error ? <AppText color="danger">{error}</AppText> : null}
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space[6], paddingTop: space[2] },
  section: { gap: space[2] },
  card: { gap: space[4] },
});
