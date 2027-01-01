// The editor of a draft, shared by a coach (S17c) and by an athlete who writes
// their own program (S9): plan, comparison, autosave, duplicate and delete.

import { router, type Href } from 'expo-router';
import { Ellipsis } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, StyleSheet } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { IconButton } from '@/components/icon-button';
import { Screen } from '@/components/screen';
import { SegmentedControl } from '@/components/segmented-control';
import { showToast } from '@/components/toast';
import { uuidv7 } from '@/db/ids';
import { enrollMondays } from '@/features/schedule/schedule';
import { today } from '@/lib/dates';
import { programColors, space, useTheme } from '@/theme';

import { Impact } from './compare-parts';
import { CompareView } from './compare-view';
import { startComparison, stopComparison, useComparison } from './comparison';
import type { DraftRecord, DraftStatus } from './draft-box';
import { startEditing, stopEditing, type DraftEditing } from './draft-store';
import { draftBox, startAutosave, useDraftStatus } from './drafts';
import { EditorScreen } from './editor-screen';
import { draftProblems, duplicateDraft, newProgramDraft, type ProgramDraft } from './program-draft';
import { ProgramForm } from './program-form';

/** A stored draft, or null for a new one. */
export async function findDraft(draftId: string | undefined): Promise<DraftRecord | null> {
  if (!draftId) return null;
  const stored = (await draftBox.list()).find((record) => record.id === draftId);
  if (!stored) throw new Error('This draft no longer exists.');
  return stored;
}

/** What to edit: the stored content or an empty program, starting on a Monday still offered. */
export function openedContent(stored: DraftRecord | null): ProgramDraft {
  const { mondays, defaultMonday } = enrollMondays(today());
  const draft = stored?.content ?? newProgramDraft({ id: uuidv7(), enrollmentId: uuidv7() }, defaultMonday, programColors[0]);
  // The planned start may have passed since the last edit.
  return draft.startDate < mondays[0] ? { ...draft, startDate: defaultMonday } : draft;
}

/** Opens a draft while the screen is mounted and saves it as it changes. `key` names what `load` depends on. */
export function useOpenDraft(load: () => Promise<Omit<DraftEditing, 'kind'>>, key: string): string | null {
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let closed = false;
    let stopAutosave: (() => void) | null = null;
    load()
      .then((opened) => {
        if (closed) return;
        startEditing({ kind: 'draft', ...opened });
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
    // `key` stands for `load`, a new function at each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return error;
}

/** Removes the draft being edited; editing stops first so that autosave does not bring it back. */
export function discardDraft({ draft, athleteId }: DraftEditing) {
  stopEditing();
  draftBox.remove(draft, athleteId);
  router.back();
}

/** In place of the editor until the draft is there. */
export function DraftWaiting({ error }: { error: string | null }) {
  const { colors } = useTheme();
  if (!error) {
    return (
      <Screen title="Draft">
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }
  return (
    <Screen scroll title="Draft" style={styles.content}>
      <AppText color="danger">{error}</AppText>
      <Button title="Back" variant="secondary" onPress={() => router.back()} />
    </Screen>
  );
}

type DraftEditorProps = {
  editing: DraftEditing;
  /** Opens another draft in the same editor. */
  editor: (draftId: string) => Href;
  /** Null: no client yet. Undefined: the athlete's own program. */
  clientName?: string | null;
  /** Says where the draft is kept, once the server has it. */
  savedText: string;
  /** What blocks the action, after what the program itself lacks. */
  problems?: string[];
  action: { title: string; busy?: boolean; onPress: () => void };
  /** More settings in the sheet of the program. */
  children?: ReactNode;
};

export function DraftEditor({ editing, editor, clientName, savedText, problems: others = [], action, children }: DraftEditorProps) {
  const { draft, athleteId } = editing;
  const status = useDraftStatus(draft.id);
  const [side, setSide] = useState<'plan' | 'compare'>('plan');
  const [{ mondays }] = useState(() => enrollMondays(today()));
  const { comparison } = useComparison();

  // The client can change while the draft is open.
  useEffect(() => {
    if (!athleteId || clientName === null) return;
    void startComparison(athleteId, clientName ?? null, draft.id);
    return stopComparison;
  }, [athleteId, clientName, draft.id]);

  const problems = [...draftProblems(draft), ...others];
  const statusTexts: Record<DraftStatus, string> = {
    saved: savedText,
    saving: 'Saving…',
    local: 'Saved on this phone only. It goes to your account when you are back online.',
  };

  const duplicate = () => {
    const copy = duplicateDraft(draft, uuidv7);
    draftBox.save(copy, athleteId);
    showToast('Draft duplicated');
    router.replace(editor(copy.id));
  };

  const confirmDelete = () =>
    Alert.alert('Delete this draft?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => discardDraft(editing) },
    ]);

  const options = () =>
    Alert.alert(draft.name.trim() || 'Untitled draft', undefined, [
      { text: 'Duplicate', onPress: duplicate },
      { text: 'Delete draft', style: 'destructive', onPress: confirmDelete },
      { text: 'Cancel', style: 'cancel' },
    ]);

  const empty = draft.sessions.every((session) => session.items.length === 0);
  // First on the screen when it needs attention, last otherwise.
  const saved = (
    <AppText variant="bodySm" color="textSecondary">
      {statusTexts[status]}
    </AppText>
  );

  return (
    <EditorScreen
      title={draft.name.trim() || 'Draft'}
      headerRight={
        action.busy ? undefined : <IconButton icon={Ellipsis} label="Draft options" variant="plain" onPress={options} />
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
            <Button title={action.title} size="lg" disabled={action.busy || problems.length > 0} onPress={action.onPress} />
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
          <ProgramForm key={draft.id} draft={draft} clientName={clientName} starts={mondays}>
            {children}
          </ProgramForm>
          {status === 'local' ? null : saved}
        </>
      )}
    </EditorScreen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space[6], paddingTop: space[2] },
});
