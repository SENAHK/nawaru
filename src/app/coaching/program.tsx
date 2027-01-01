import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { showToast } from '@/components/toast';
import { uuidv7 } from '@/db/ids';
import { getExerciseInfo } from '@/db/queries/coaching';
import { listCoachClients, pullClient, pushToClient } from '@/features/coaching/api';
import { startEditing, stopEditing, useEditing } from '@/features/coaching/draft-store';
import { EditorScreen } from '@/features/coaching/editor-screen';
import { canMoveStartDate, draftFromRows, draftProblems, programRows } from '@/features/coaching/program-draft';
import { ProgramForm } from '@/features/coaching/program-form';
import { enrollMondays } from '@/features/schedule/schedule';
import { today } from '@/lib/dates';
import { space, useTheme } from '@/theme';

/** Loads a client's program into the draft store. */
async function load(athleteId: string, programId: string) {
  const [clients, { rows, logged_enrollments: logged }] = await Promise.all([listCoachClients(), pullClient(athleteId)]);
  const client = clients.find((entry) => entry.athlete_account_id === athleteId && entry.status === 'active');
  if (!client) throw new Error('You no longer coach this client.');
  const link = { coachProfileId: client.coach_profile_id, athleteProfileId: client.athlete_profile_id };
  const draft = draftFromRows(programId, rows);
  const canMoveStart = canMoveStartDate(draft, rows, logged);
  startEditing({ kind: 'program', athleteId, clientName: client.athlete_name ?? 'Client', link, existing: rows, canMoveStart, draft });
}

// S17 Program editor (docs/screens.md): a program already sent to a client.
// One not sent yet is a draft (draft.tsx).
export default function CoachProgramScreen() {
  const { colors } = useTheme();
  const { athleteId, programId } = useLocalSearchParams<{ athleteId: string; programId: string }>();
  const editing = useEditing();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [{ mondays }] = useState(() => enrollMondays(today()));

  useEffect(() => {
    load(athleteId, programId).catch((failure: unknown) =>
      setError(failure instanceof Error ? failure.message : String(failure)),
    );
    return stopEditing;
  }, [athleteId, programId]);

  if (error) {
    return (
      <Screen scroll title="Program" style={styles.content}>
        <AppText color="danger">{error}</AppText>
        <Button title="Back" variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }
  if (editing?.kind !== 'program') {
    return (
      <Screen title="Program">
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }

  const { draft, canMoveStart } = editing;
  // The saved start may be before this week: keep it among the choices.
  const savedStart = editing.existing.find((row) => row.t === 'enrollment' && row.r.id === draft.enrollmentId)?.r.start_date;
  const starts = [...new Set([...mondays, ...(savedStart ? [String(savedStart)] : [])])].sort();
  const problems = draftProblems(draft);

  const save = async () => {
    setSaving(true);
    try {
      const rows = programRows(draft, {
        link: editing.link,
        exercises: getExerciseInfo(),
        existing: editing.existing,
        now: Date.now(),
        today: today(),
        newId: uuidv7,
      });
      if (rows.length > 0) await pushToClient(editing.athleteId, rows);
      showToast('Program saved');
      router.back();
    } catch (failure) {
      Alert.alert('Could not save', failure instanceof Error ? failure.message : String(failure));
    } finally {
      setSaving(false);
    }
  };

  return (
    <EditorScreen
      title="Edit program"
      footer={
        <>
          {problems.length > 0 ? (
            <AppText variant="bodySm" color="textSecondary">
              {problems[0]}
            </AppText>
          ) : null}
          <Button
            title={saving ? 'Saving…' : 'Save changes'}
            size="lg"
            disabled={saving || problems.length > 0}
            onPress={save}
          />
        </>
      }>
      <ProgramForm
        draft={draft}
        clientName={editing.clientName}
        starts={canMoveStart ? starts : null}
        startNote="You can change the start until your client logs a session. Every session moves with it."
      />
    </EditorScreen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space[6], paddingTop: space[2] },
});
