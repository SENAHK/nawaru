import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Share, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { ProfileButton } from '@/components/avatar';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { ListItem } from '@/components/list-item';
import { Screen } from '@/components/screen';
import { SectionTitle } from '@/components/section-title';
import { createCoachInvite, formatInviteCode, listCoachClients } from '@/features/coaching/api';
import { setHasClients } from '@/features/coaching/space';
import { useRemote } from '@/features/coaching/use-remote';
import { formatDate } from '@/lib/format';
import { space, useTheme } from '@/theme';

// C1 Clients, home of the coach space (docs/screens.md): invite a client, open one.
export default function ClientsScreen() {
  const { colors } = useTheme();
  const clients = useRemote(listCoachClients);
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

  const share = (value: string) =>
    Share.share({
      message: `Join me as your coach in Nawaru: tap your profile picture, then My coach, and enter ${formatInviteCode(value)}`,
    });

  const active = (clients.data ?? []).filter((client) => client.status === 'active');
  useEffect(() => {
    if (clients.data) setHasClients(active.length > 0);
  }, [clients.data, active.length]);

  return (
    <Screen scroll title="Clients" headerLeft={<ProfileButton />} style={styles.content}>
      <View style={styles.section}>
        <SectionTitle>Invite a client</SectionTitle>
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
                Create a code and send it to your client. Once they enter it, you can write programs for them.
              </AppText>
              <Button title={busy ? 'Creating…' : 'Create a code'} disabled={busy} onPress={invite} />
            </>
          )}
        </Card>
      </View>

      <View style={styles.section}>
        <SectionTitle>Clients</SectionTitle>
        {clients.loading && !clients.data ? (
          <ActivityIndicator color={colors.accent} />
        ) : clients.error ? (
          <Card style={styles.card}>
            <AppText color="danger">{clients.error}</AppText>
            <Button title="Try again" variant="secondary" onPress={clients.reload} />
          </Card>
        ) : active.length === 0 ? (
          <EmptyState illustration="chalk" title="No clients yet" text="Clients show up here once they enter your code." />
        ) : (
          active.map((client) => (
            <ListItem
              key={client.link_id}
              title={client.athlete_name ?? 'Client'}
              subtitle={`Since ${formatDate(new Date(client.created_at))}`}
              onPress={() =>
                router.push({
                  pathname: '/coaching/client/[athleteId]',
                  params: { athleteId: client.athlete_account_id },
                })
              }
            />
          ))
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space[6], paddingTop: space[2] },
  section: { gap: space[2] },
  card: { gap: space[4] },
  code: { textAlign: 'center', letterSpacing: 2 },
  centered: { textAlign: 'center' },
});
