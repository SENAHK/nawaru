import { router, useLocalSearchParams } from 'expo-router';
import { Ellipsis } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { ChoiceChip } from '@/components/choice-chip';
import { IconButton } from '@/components/icon-button';
import { Screen } from '@/components/screen';
import { SegmentedControl } from '@/components/segmented-control';
import { showToast } from '@/components/toast';
import { uuidv7 } from '@/db/ids';
import { getExerciseInfo } from '@/db/queries/coaching';
import { listCoachClients, pullClient, pushToClient, type CoachClient } from '@/features/coaching/api';
import { Impact } from '@/features/coaching/compare-parts';
import { CompareView } from '@/features/coaching/compare-view';
import { startComparison, stopComparison, useComparison } from '@/features/coaching/comparison';
import type { DraftStatus } from '@/features/coaching/draft-box';
import { getEditing, setDraftClient, startEditing, stopEditing, useEditing } from '@/features/coaching/draft-store';
import { draftBox, startAutosave, useDraftStatus } from '@/features/coaching/drafts';
import { EditorScreen } from '@/features/coaching/editor-screen';
import { draftProblems, duplicateDraft, freeColor, newProgramDraft, programRows } from '@/features/coaching/program-draft';
import { ProgramForm } from '@/features/coaching/program-form';
import { enrollMondays } from '@/features/schedule/schedule';
import { today } from '@/lib/dates';
import { programColors, space, useTheme } from '@/theme';

const statusTexts: Record<DraftStatus, string> = {
  saved: 'Saved as you go, in the Programs tab. Clients see a program only once you send it.',
  saving: 'Saving…',
  local: 'Saved on this phone only. It goes to your account when you are back online.',
};

/** The stored draft, or a new one, and the clients it can be sent to. */
async function load(draftId: string | undefined, athleteId: string | undefined) {
  const [allClients, drafts] = await Promise.all([listCoachClients(), draftId ? draftBox.list() : []]);
  const clients = allClients.filter((client) => client.status === 'active');
  const stored = drafts.find((record) => record.id === draftId);
  if (draftId && !stored) throw new Error('This draft no longer exists.');
  const { mondays, defaultMonday } = enrollMondays(today());
  const draft = stored?.content ?? newProgramDraft({ id: uuidv7(), enrollmentId: uuidv7() }, defaultMonday, programColors[0]);
  const chosen = stored ? stored.athlete_account_id : athleteId;
  return {
    clients,
    athleteId: clients.find((client) => client.athlete_account_id === chosen)?.athlete_account_id ?? null,
    // The planned start may have passed since the last edit.
    draft: draft.startDate < mondays[0] ? { ...draft, startDate: defaultMonday } : draft,
  };
}

// S17c Draft of a program (docs/screens.md): saved as the coach edits it, sent
// to a client when ready.
export default function CoachDraftScreen() {
  const { colors } = useTheme();
  const { draftId, athleteId: openedFor } = useLocalSearchParams<{ draftId?: string; athleteId?: string }>();
  const editing = useEditing();
  const status = useDraftStatus(editing?.draft.id ?? '');
  const [clients, setClients] = useState<CoachClient[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [side, setSide] = useState<'plan' | 'compare'>('plan');
  const [{ mondays }] = useState(() => enrollMondays(today()));
  const { comparison } = useComparison();

  useEffect(() => {
    let closed = false;
    let stopAutosave: (() => void) | null = null;
    load(draftId, openedFor)
      .then(({ clients: active, athleteId, draft }) => {
        if (closed) return;
        setClients(active);
        startEditing({ kind: 'draft', athleteId, draft });
        stopAutosave = startAutosave();
      })
      .catch((failure: unknown) => {
        if (!closed) setError(failure instanceof Error ? failure.message : String(failure));
      });
    return () => {
      closed = true;
      stopAutosave?.();
      stopEditing();
    };
  }, [draftId, openedFor]);

  // The client can change while the draft is open.
  const comparedId = editing?.kind === 'draft' ? editing.athleteId : null;
  const editedId = editing?.draft.id;
  const comparedName = clients.find((entry) => entry.athlete_account_id === comparedId)?.athlete_name ?? 'Client';
  useEffect(() => {
    if (!comparedId || !editedId) return;
    void startComparison(comparedId, comparedName, editedId);
    return stopComparison;
  }, [comparedId, comparedName, editedId]);

  if (error) {
    return (
      <Screen scroll title="Draft" style={styles.content}>
        <AppText color="danger">{error}</AppText>
        <Button title="Back" variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }
  if (editing?.kind !== 'draft') {
    return (
      <Screen title="Draft">
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }

  const { draft, athleteId } = editing;
  const client = clients.find((entry) => entry.athlete_account_id === athleteId);
  const problems = [...draftProblems(draft), ...(client ? [] : ['Choose a client to send it to.'])];

  /** Removes the draft; editing stops first so that autosave does not bring it back. */
  const discard = () => {
    stopEditing();
    draftBox.remove(draft, athleteId);
    router.back();
  };

  const duplicate = () => {
    const copy = duplicateDraft(draft, uuidv7);
    draftBox.save(copy, athleteId);
    showToast('Draft duplicated');
    router.replace({ pathname: '/coaching/draft', params: { draftId: copy.id } });
  };

  const confirmDelete = () =>
    Alert.alert('Delete this draft?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: discard },
    ]);

  const options = () =>
    Alert.alert(draft.name.trim() || 'Untitled draft', undefined, [
      { text: 'Duplicate', onPress: duplicate },
      { text: 'Delete draft', style: 'destructive', onPress: confirmDelete },
      { text: 'Cancel', style: 'cancel' },
    ]);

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
      if (getEditing()?.draft.id === draft.id) discard();
      else draftBox.remove(draft, athleteId);
    } catch (failure) {
      Alert.alert('Could not send', failure instanceof Error ? failure.message : String(failure));
    } finally {
      setSending(false);
    }
  };

  const empty = draft.sessions.every((session) => session.items.length === 0);
  const clientName = client?.athlete_name ?? 'client';
  // First on the screen when it needs attention, last otherwise.
  const saved = (
    <AppText variant="bodySm" color="textSecondary">
      {statusTexts[status]}
    </AppText>
  );
  const sendLabel = sending ? 'Sending…' : client ? `Send to ${clientName}` : 'Send to client';

  return (
    <EditorScreen
      title={draft.name.trim() || 'Draft'}
      headerRight={
        sending ? undefined : <IconButton icon={Ellipsis} label="Draft options" variant="plain" onPress={options} />
      }
      footer={
        side === 'plan' ? (
          <>
            {comparison && !empty ? <Impact comparison={comparison} onPress={() => setSide('compare')} /> : null}
            {problems.length > 0 ? (
              <AppText variant="bodySm" color="textSecondary">
                {problems[0]}
              </AppText>
            ) : null}
            <Button title={sendLabel} size="lg" disabled={sending || problems.length > 0} onPress={send} />
          </>
        ) : undefined
      }>
      <SegmentedControl
        options={[
          { value: 'plan', label: 'Plan' },
          { value: 'compare', label: 'Compare' },
        ]}
        value={side}
        onChange={setSide}
      />
      {side === 'compare' ? (
        <CompareView draft={draft} />
      ) : (
        <>
          {status === 'local' ? saved : null}
          <ProgramForm key={draft.id} draft={draft} clientName={client ? clientName : null} starts={mondays}>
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
          </ProgramForm>
          {status === 'local' ? null : saved}
        </>
      )}
    </EditorScreen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space[6], paddingTop: space[2] },
  gap: { gap: space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
});
