import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { showToast } from '@/components/toast';
import { startEditing, stopEditing, useEditing } from '@/features/coaching/draft-store';
import { EditorScreen } from '@/features/coaching/editor-screen';
import { readOwnProgram, writeOwnProgram } from '@/features/coaching/own-training';
import { draftProblems } from '@/features/coaching/program-draft';
import { ProgramForm } from '@/features/coaching/program-form';
import { enrollMondays } from '@/features/schedule/schedule';
import { today } from '@/lib/dates';

// S9 Edit program (docs/screens.md): one the athlete wrote, already started.
// One not started yet is a draft (program/draft.tsx).
export default function EditOwnProgramScreen() {
  const { programId } = useLocalSearchParams<{ programId: string }>();
  const editing = useEditing();
  const [error, setError] = useState<string | null>(null);
  const [{ mondays }] = useState(() => enrollMondays(today()));

  useEffect(() => {
    try {
      const { draft, canMoveStart } = readOwnProgram(programId);
      startEditing({ kind: 'own', canMoveStart, savedStart: draft.startDate, draft });
    } catch (failure) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setError(failure instanceof Error ? failure.message : String(failure));
    }
    return stopEditing;
  }, [programId]);

  if (error) {
    return (
      <Screen scroll title="Edit program">
        <AppText color="danger">{error}</AppText>
        <Button title="Back" variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }
  if (editing?.kind !== 'own') return <Screen title="Edit program">{null}</Screen>;

  const { draft, canMoveStart, savedStart } = editing;
  // The saved start may be before this week: keep it among the choices.
  const starts = [...new Set([...mondays, savedStart])].sort();
  const problems = draftProblems(draft);

  const save = () => {
    try {
      writeOwnProgram(draft);
    } catch (failure) {
      Alert.alert('Could not save', failure instanceof Error ? failure.message : String(failure));
      return;
    }
    showToast('Changes apply to upcoming sessions');
    router.back();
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
          <Button title="Save changes" size="lg" disabled={problems.length > 0} onPress={save} />
        </>
      }>
      <ProgramForm
        draft={draft}
        starts={canMoveStart ? starts : null}
        startNote="You can change the start until you log a session. Every session moves with it."
      />
    </EditorScreen>
  );
}
