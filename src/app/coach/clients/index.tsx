import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { ProfileButton } from '@/components/avatar';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { IconButton } from '@/components/icon-button';
import { Screen } from '@/components/screen';
import { ClientCard } from '@/features/coaching/client-card';
import { cachedClients, listSince, loadClients } from '@/features/coaching/client-data';
import { RemoteState } from '@/features/coaching/client-parts';
import { InviteSheet } from '@/features/coaching/invite-sheet';
import { useRemote } from '@/features/coaching/use-remote';
import { mondayOf } from '@/lib/dates';
import { useToday } from '@/lib/use-today';
import { space } from '@/theme';

// C1 Clients (docs/screens.md): invite a client, see how each one is doing, open one.
export default function ClientsScreen() {
  const since = listSince(mondayOf(useToday()));
  const clients = useRemote(() => loadClients(since), { key: since, initial: cachedClients });
  const [inviting, setInviting] = useState(false);

  return (
    <Screen
      scroll
      title="Clients"
      headerLeft={<ProfileButton />}
      headerRight={<IconButton icon={Plus} label="Invite a client" variant="plain" onPress={() => setInviting(true)} />}
      style={styles.content}>
      <RemoteState remote={clients} />
      {clients.data?.length === 0 ? (
        <Card>
          <EmptyState illustration="chalk" title="No clients yet" text="Clients show up here once they enter your code." />
          <Button title="Invite a client" onPress={() => setInviting(true)} />
        </Card>
      ) : (
        clients.data?.map((client) => <ClientCard key={client.link.link_id} client={client} />)
      )}
      <InviteSheet
        visible={inviting}
        onClose={() => {
          setInviting(false);
          // The client may have entered the code meanwhile.
          clients.reload();
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space[3], paddingTop: space[2] },
});
