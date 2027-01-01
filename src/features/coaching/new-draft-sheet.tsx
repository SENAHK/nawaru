import { router, type Href } from 'expo-router';
import { useRef } from 'react';
import { Platform, StyleSheet } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Sheet } from '@/components/sheet';
import { uuidv7 } from '@/db/ids';
import { FilmCard } from '@/features/film/parts';
import { enrollMondays } from '@/features/schedule/schedule';
import { today } from '@/lib/dates';
import { space } from '@/theme';

import { plural } from './client-parts';
import { followingMonday, type SentProgram } from './compare';
import { ProgramRow, Rows } from './compare-parts';
import type { DraftRecord } from './draft-box';
import { draftBox, ownDraftTarget } from './drafts';
import { copyProgram, type ProgramDraft } from './program-draft';

/** "6 weeks, 3 sessions a week". */
export const programFacts = (content: ProgramDraft) =>
  `${plural(content.weeks, 'week')}, ${plural(Math.round(content.sessions.length / content.weeks), 'session')} a week`;

type NewDraftSheetProps = {
  visible: boolean;
  onClose: () => void;
  /** Client the copies are for. Undefined: the athlete's own account. */
  athleteId?: string;
  title: string;
  /** Opens a stored draft, or an empty one. */
  editor: (draftId?: string) => Href;
  programs: SentProgram[];
  drafts: DraftRecord[];
};

/** Start a draft, for a client or for yourself: from a copy of what they have, or empty. */
export function NewDraftSheet({ visible, onClose, athleteId, title, editor, programs, drafts }: NewDraftSheetProps) {
  const next = useRef<(() => void) | null>(null);
  // iOS cannot push a screen while the sheet is still closing.
  const leave = (open: () => void) => {
    if (Platform.OS === 'ios') next.current = open;
    onClose();
    if (Platform.OS !== 'ios') open();
  };
  const onDismiss = () => {
    next.current?.();
    next.current = null;
  };

  const copy = (content: ProgramDraft) => {
    const { mondays, defaultMonday } = enrollMondays(today());
    const draft = copyProgram(content, followingMonday(programs, mondays, defaultMonday), uuidv7);
    draftBox.save(draft, athleteId ?? ownDraftTarget());
    leave(() => router.push(editor(draft.id)));
  };

  return (
    <Sheet visible={visible} title={title} onClose={onClose} onDismiss={onDismiss}>
      {programs.length + drafts.length > 0 ? (
        <>
          <AppText color="textSecondary">Copy a program and change what you need, or start empty.</AppText>
          <FilmCard style={styles.card}>
            <Rows>
              {[
                ...programs.map(({ id, name, phase, content }) => (
                  <ProgramRow key={id} name={name} phase={phase} info={programFacts(content)} onPress={() => copy(content)} />
                )),
                ...drafts.map(({ id, content }) => (
                  <ProgramRow
                    key={id}
                    name={content.name.trim() || 'Untitled draft'}
                    phase="draft"
                    info={programFacts(content)}
                    onPress={() => copy(content)}
                  />
                )),
              ]}
            </Rows>
          </FilmCard>
        </>
      ) : null}
      <Button
        title="Start empty"
        size="lg"
        onPress={() => leave(() => router.push(editor()))}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  card: { paddingVertical: space[1] },
});
