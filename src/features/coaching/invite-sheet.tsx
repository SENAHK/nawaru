import { useState } from 'react';
import { Alert, Share, StyleSheet } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Sheet } from '@/components/sheet';
import { space } from '@/theme';

import { createCoachInvite, formatInviteCode } from './api';

const share = (value: string) =>
  Share.share({
    message: `Join me as your coach in Nawaru: tap your profile picture, then My coach, and enter ${formatInviteCode(value)}`,
  });

/** Creates and shares the code a client enters to join. */
export function InviteSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const invite = async () => {
    setBusy(true);
    try {
      setCode(await createCoachInvite());
    } catch (failure) {
      Alert.alert('Could not create a code', failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} title="Invite a client" onClose={onClose}>
      <Card style={styles.card}>
        {code ? (
          <>
            <AppText variant="title1" accessibilityLabel={code.split('').join(' ')} style={styles.code}>
              {formatInviteCode(code)}
            </AppText>
            <AppText variant="bodySm" color="textSecondary" style={styles.centered}>
              Valid 7 days, for one client. They enter it in their profile, My coach.
            </AppText>
            <Button title="Share code" onPress={() => share(code)} />
            <Button title="New code" variant="ghost" disabled={busy} onPress={invite} />
          </>
        ) : (
          <>
            <AppText variant="bodySm" color="textSecondary">
              Create a code and send it to your client. Once they enter it, you can write programs for them and follow
              their training.
            </AppText>
            <Button title={busy ? 'Creating…' : 'Create a code'} disabled={busy} onPress={invite} />
          </>
        )}
      </Card>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  card: { gap: space[4] },
  code: { textAlign: 'center', letterSpacing: 2 },
  centered: { textAlign: 'center' },
});
