import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { ChoiceChip } from '@/components/choice-chip';
import { showToast } from '@/components/toast';
import { uuidv7 } from '@/db/ids';
import { getExerciseInfo } from '@/db/queries/coaching';
import { listCoachClients, pullClient, pushToClient, type CoachClient } from '@/features/coaching/api';
import { discardDraft, DraftEditor, DraftWaiting, findDraft, openedContent, useOpenDraft } from '@/features/coaching/draft-editor';
import { getEditing, setDraftClient, useEditing } from '@/features/coaching/draft-store';
import { draftBox } from '@/features/coaching/drafts';
import { freeColor, programRows } from '@/features/coaching/program-draft';
import { today } from '@/lib/dates';
import { programColors, space } from '@/theme';

// S17c Draft of a program (docs/screens.md): saved as the coach edits it, sent
// to a client when ready.
export default function CoachDraftScreen() {
  const { draftId, athleteId: openedFor } = useLocalSearchParams<{ draftId?: string; athleteId?: string }>();
  const editing = useEditing();
  const [clients, setClients] = useState<CoachClient[]>([]);
  const [sending, setSending] = useState(false);

  const error = useOpenDraft(async () => {
    const [allClients, stored] = await Promise.all([listCoachClients(), findDraft(draftId)]);
    const active = allClients.filter((client) => client.status === 'active');
    setClients(active);
    const chosen = stored ? stored.athlete_account_id : openedFor;
    return {
      athleteId: active.find((client) => client.athlete_account_id === chosen)?.athlete_account_id ?? null,
      draft: openedContent(stored),
    };
  }, `${draftId} ${openedFor}`);

  if (error || editing?.kind !== 'draft') return <DraftWaiting error={error} />;

  const { draft, athleteId } = editing;
  const client = clients.find((entry) => entry.athlete_account_id === athleteId);

  const send = async () => {
    if (!client) return;
    setSending(true);
    try {
      // Read again: if an earlier try did reach the server, its rows are updated, not doubled.
      const { rows: existing } = await pullClient(client.athlete_account_id);
      const rows = programRows(
        { ...draft, color: freeColor(existing, programColors) },
        {
          link: { coachProfileId: client.coach_profile_id, athleteProfileId: client.athlete_profile_id },
          exercises: getExerciseInfo(),
          existing,
          now: Date.now(),
          today: today(),
          newId: uuidv7,
        },
      );
      if (rows.length > 0) await pushToClient(client.athlete_account_id, rows);
      showToast('Program sent');
      // Left the screen meanwhile: only the draft goes.
      if (getEditing()?.draft.id === draft.id) discardDraft(editing);
      else draftBox.remove(draft, athleteId);
    } catch (failure) {
      Alert.alert('Could not send', failure instanceof Error ? failure.message : String(failure));
    } finally {
      setSending(false);
    }
  };

  return (
    <DraftEditor
      editing={editing}
      editor={(id) => ({ pathname: '/coaching/draft', params: { draftId: id } })}
      clientName={client ? (client.athlete_name ?? 'Client') : null}
      savedText="Saved as you go, in the Programs tab. Clients see a program only once you send it."
      problems={client ? [] : ['Choose a client to send it to.']}
      action={{
        title: sending ? 'Sending…' : client ? `Send to ${client.athlete_name ?? 'client'}` : 'Send to client',
        busy: sending,
        onPress: send,
      }}>
      <View style={styles.gap}>
        <AppText variant="bodyStrong">Client</AppText>
        <View style={styles.chips}>
          <ChoiceChip label="No client yet" selected={!client} onPress={() => setDraftClient(null)} />
          {clients.map((entry) => (
            <ChoiceChip
              key={entry.link_id}
              label={entry.athlete_name ?? 'Client'}
              selected={entry === client}
              onPress={() => setDraftClient(entry.athlete_account_id)}
            />
          ))}
        </View>
      </View>
    </DraftEditor>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
});
