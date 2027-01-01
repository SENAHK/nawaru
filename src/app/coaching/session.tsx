import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { ChoiceChip } from '@/components/choice-chip';
import { Screen } from '@/components/screen';
import { Sheet } from '@/components/sheet';
import { TextField } from '@/components/text-field';
import { uuidv7 } from '@/db/ids';
import { getCatalogExercises } from '@/db/queries/coaching';
import { defaultDosage } from '@/db/queries/log';
import { useComparison } from '@/features/coaching/comparison';
import { isOwnEditing, updateDraft, useEditing } from '@/features/coaching/draft-store';
import { EditorScreen } from '@/features/coaching/editor-screen';
import { ItemCard, LiveChange } from '@/features/coaching/item-card';
import {
  DAY_LABELS,
  moveItem,
  removeSession,
  updateSession,
  type PrescriptionDraft,
  type SessionDraft,
} from '@/features/coaching/program-draft';
import { AddRow, EditCard } from '@/features/coaching/program-form';
import { FilmLibraryPicker } from '@/features/film/library';
import { LibraryList } from '@/features/library/library-list';
import { space, useTheme } from '@/theme';

// S17b Session of a client's program, or of the athlete's own (docs/screens.md): day, name, exercises.
export default function CoachSessionScreen() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const editing = useEditing();
  const catalog = useMemo(() => getCatalogExercises(), []);
  const [picking, setPicking] = useState(false);
  const [settings, setSettings] = useState(false);
  const { comparison } = useComparison();
  const session = editing?.draft.sessions.find((entry) => entry.id === sessionId);
  const [open, setOpen] = useState(session?.items[0]?.id ?? null);

  if (!session) {
    return (
      <Screen scroll title="Session" style={styles.content}>
        <AppText color="textSecondary">This session is no longer in the program.</AppText>
        <Button title="Back" variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  const change = (update: (current: SessionDraft) => SessionDraft) =>
    updateDraft((draft) => updateSession(draft, session.id, update));
  const changeItem = (itemId: string, update: (item: PrescriptionDraft) => PrescriptionDraft) =>
    change((current) => ({
      ...current,
      items: current.items.map((item) => (item.id === itemId ? update(item) : item)),
    }));

  const addExercise = (exerciseId: string) => {
    const info = catalog.get(exerciseId);
    if (!info) return;
    setPicking(false);
    const id = uuidv7();
    setOpen(id);
    change((current) => ({
      ...current,
      items: [
        ...current.items,
        {
          id,
          exerciseId,
          dosage: { ...defaultDosage[info.scheme] },
          loadKg: null,
          effortScale: info.effortScale,
          targetEffort: null,
          gripType: null,
          notes: '',
        },
      ],
    }));
  };

  const deleteSession = () =>
    Alert.alert('Delete this session?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          router.back();
          updateDraft((draft) => removeSession(draft, session.id));
        },
      },
    ]);

  const title = session.name.trim() || 'Session';
  const day = `${DAY_LABELS[session.day - 1]}, week ${session.week}`;
  const shown = session.items.find((item) => item.id === open);

  return (
    <EditorScreen title={title} footer={comparison && shown ? <LiveChange item={shown} catalog={catalog} comparison={comparison} /> : undefined}>
      <EditCard title={title} info={session.notes.trim() ? `${day}, with a note` : day} onPress={() => setSettings(true)} />
      <Sheet visible={settings} title="Session" onClose={() => setSettings(false)}>
        <TextField
          value={session.name}
          onChangeText={(name) => change((current) => ({ ...current, name }))}
          placeholder="Name (optional)"
          autoCapitalize="sentences"
        />
        <View style={styles.chips}>
          {DAY_LABELS.map((label, index) => (
            <ChoiceChip
              key={label}
              label={label}
              selected={session.day === index + 1}
              onPress={() => change((current) => ({ ...current, day: index + 1 }))}
            />
          ))}
        </View>
        <TextField
          value={session.notes}
          onChangeText={(notes) => change((current) => ({ ...current, notes }))}
          placeholder={isOwnEditing(editing) ? 'Notes (optional)' : 'Notes for the client (optional)'}
          multiline
        />
      </Sheet>

      <View style={styles.section}>
        {session.items.map((item, index) => (
          <ItemCard
            key={item.id}
            item={item}
            exercise={catalog.get(item.exerciseId)}
            open={item.id === open}
            onToggle={() => setOpen(item.id === open ? null : item.id)}
            onChange={(update) => changeItem(item.id, update)}
            onMove={{
              up: index > 0 ? () => change((current) => moveItem(current, item.id, -1)) : null,
              down: index < session.items.length - 1 ? () => change((current) => moveItem(current, item.id, 1)) : null,
            }}
            onRemove={() => change((current) => ({ ...current, items: current.items.filter((entry) => entry.id !== item.id) }))}
          />
        ))}
        <AddRow title="Add an exercise" onPress={() => setPicking(true)} />
      </View>

      <Button title="Delete session" variant="destructive" onPress={deleteSession} />

      <ExercisePicker visible={picking} onClose={() => setPicking(false)} onPick={addExercise} />
    </EditorScreen>
  );
}

function ExercisePicker({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (exerciseId: string) => void }) {
  const { colors, film } = useTheme();
  const insets = useSafeAreaInsets();
  if (film) {
    return (
      <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
        <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
          <FilmLibraryPicker onCancel={onClose} onPick={(exercise) => onPick(exercise.id)} />
        </View>
      </Modal>
    );
  }
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.picker, { backgroundColor: colors.surface }]}>
        <View style={styles.pickerHeader}>
          <Button title="Cancel" variant="ghost" onPress={onClose} />
          <AppText variant="title3" accessibilityRole="header" style={styles.pickerTitle}>
            Add exercise
          </AppText>
        </View>
        <LibraryList bottomInset={insets.bottom} onPress={(exercise) => onPick(exercise.id)} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  content: { gap: space[6], paddingTop: space[2] },
  section: { gap: space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  sheet: { flex: 1 },
  picker: { flex: 1, paddingHorizontal: space[4], paddingTop: space[3], gap: space[2] },
  pickerHeader: { flexDirection: 'row', alignItems: 'center' },
  pickerTitle: { flex: 1 },
});
