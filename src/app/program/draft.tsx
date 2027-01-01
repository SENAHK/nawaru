import { useLocalSearchParams } from 'expo-router';
import { Alert } from 'react-native';

import { showToast } from '@/components/toast';
import { nextProgramColor } from '@/db/queries/enrollment';
import { discardDraft, DraftEditor, DraftWaiting, findDraft, openedContent, useOpenDraft } from '@/features/coaching/draft-editor';
import { useEditing } from '@/features/coaching/draft-store';
import { ownDraftTarget } from '@/features/coaching/drafts';
import { writeOwnProgram } from '@/features/coaching/own-training';
import { formatDate } from '@/lib/format';

// S9 New program (docs/screens.md): the athlete writes their own, with the
// same editor as a coach, and starts it when ready. Works offline.
export default function OwnDraftScreen() {
  const { draftId } = useLocalSearchParams<{ draftId?: string }>();
  const editing = useEditing();
  const error = useOpenDraft(
    async () => ({ athleteId: ownDraftTarget(), own: true, draft: openedContent(await findDraft(draftId)) }),
    String(draftId),
  );

  if (error || editing?.kind !== 'draft') return <DraftWaiting error={error} />;

  const { draft } = editing;
  const start = () => {
    try {
      writeOwnProgram({ ...draft, color: nextProgramColor() });
    } catch (failure) {
      Alert.alert('Could not start', failure instanceof Error ? failure.message : String(failure));
      return;
    }
    showToast(`Program added · starts ${formatDate(draft.startDate)}`);
    discardDraft(editing);
  };

  return (
    <DraftEditor
      editing={editing}
      editor={(id) => ({ pathname: '/program/draft', params: { draftId: id } })}
      savedText="Saved as you go, in the Programs tab. Nothing is on your calendar until you start it."
      action={{ title: 'Start program', onPress: start }}
    />
  );
}
