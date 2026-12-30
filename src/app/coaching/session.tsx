import { router, useLocalSearchParams } from 'expo-router';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Alert, Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ChoiceChip } from '@/components/choice-chip';
import { IconButton } from '@/components/icon-button';
import { Screen } from '@/components/screen';
import { SectionTitle } from '@/components/section-title';
import { Stepper } from '@/components/stepper';
import { TextField } from '@/components/text-field';
import { uuidv7 } from '@/db/ids';
import { getCatalogExercises } from '@/db/queries/coaching';
import { defaultDosage } from '@/db/queries/log';
import { updateDraft, useEditing } from '@/features/coaching/draft-store';
import {
  DAY_LABELS,
  moveItem,
  removeSession,
  updateSession,
  type PrescriptionDraft,
  type SessionDraft,
} from '@/features/coaching/program-draft';
import { dosageFields, LOAD_SCHEMES } from '@/features/library/dosage-fields';
import { FilmLibraryPicker } from '@/features/film/library';
import { LibraryList } from '@/features/library/library-list';
import { effortStepper, snapEffort } from '@/lib/effort';
import { formatDuration, loadStepper } from '@/lib/format';
import { schemeLabels } from '@/lib/labels';
import { space, useTheme } from '@/theme';

// S17b Session of a client's program (docs/screens.md): day, name, exercises.
export default function CoachSessionScreen() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const editing = useEditing();
  const catalog = useMemo(() => getCatalogExercises(), []);
  const [picking, setPicking] = useState(false);
  const session = editing?.draft.sessions.find((entry) => entry.id === sessionId);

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
    change((current) => ({
      ...current,
      items: [
        ...current.items,
        {
          id: uuidv7(),
          exerciseId,
          dosage: { ...defaultDosage[info.scheme] },
          loadKg: null,
          effortScale: info.effortScale,
          targetEffort: null,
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

  return (
    <Screen scroll title={session.name.trim() || `Week ${session.week} · ${DAY_LABELS[session.day - 1]}`} style={styles.content}>
      <View style={styles.section}>
        <SectionTitle>Session</SectionTitle>
        <Card style={styles.card}>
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
            placeholder="Notes for the client (optional)"
            multiline
          />
        </Card>
      </View>

      <View style={styles.section}>
        <SectionTitle>Exercises</SectionTitle>
        {session.items.map((item, index) => {
          const info = catalog.get(item.exerciseId);
          const effort = effortStepper(item.effortScale);
          const showLoad = info != null && info.hasLoad && LOAD_SCHEMES.has(info.scheme);
          return (
            <Card key={item.id} style={styles.card}>
              <View style={styles.itemHeader}>
                <View style={styles.itemTitle}>
                  <AppText variant="bodyStrong">{info?.name ?? item.exerciseId}</AppText>
                  {info ? (
                    <AppText variant="caption" color="textSecondary">
                      {schemeLabels[info.scheme]}
                    </AppText>
                  ) : null}
                </View>
                {index > 0 ? (
                  <IconButton icon={ArrowUp} label="Move up" variant="plain" glass={false} onPress={() => change((current) => moveItem(current, item.id, -1))} />
                ) : null}
                {index < session.items.length - 1 ? (
                  <IconButton icon={ArrowDown} label="Move down" variant="plain" glass={false} onPress={() => change((current) => moveItem(current, item.id, 1))} />
                ) : null}
                <IconButton
                  icon={Trash2}
                  label="Remove"
                  variant="plain"
                  glass={false}
                  onPress={() => change((current) => ({ ...current, items: current.items.filter((entry) => entry.id !== item.id) }))}
                />
              </View>
              {info
                ? dosageFields[info.scheme].map((field) => (
                    <View key={field.key} style={styles.line}>
                      <AppText color="textSecondary" style={styles.label}>
                        {field.label}
                      </AppText>
                      <View style={styles.stepper}>
                        <Stepper
                          label={field.label.toLowerCase()}
                          value={item.dosage[field.key] ?? null}
                          min={field.min}
                          max={field.max}
                          step={field.step}
                          initial={field.min}
                          format={field.duration ? formatDuration : String}
                          inputHint={field.duration ? 'Seconds, or m:ss' : undefined}
                          onChange={(value) =>
                            changeItem(item.id, (current) => ({ ...current, dosage: { ...current.dosage, [field.key]: value } }))
                          }
                        />
                      </View>
                    </View>
                  ))
                : null}
              {showLoad ? (
                <View style={styles.line}>
                  <AppText color="textSecondary" style={styles.label}>
                    Load
                  </AppText>
                  <View style={styles.stepper}>
                    <Stepper
                      label="load"
                      value={item.loadKg}
                      {...loadStepper(info.loadOnBodyweight)}
                      onChange={(loadKg) => changeItem(item.id, (current) => ({ ...current, loadKg }))}
                    />
                  </View>
                </View>
              ) : null}
              {showLoad && item.loadKg != null ? (
                <Button title="No target load" variant="ghost" onPress={() => changeItem(item.id, (current) => ({ ...current, loadKg: null }))} />
              ) : null}
              <View style={styles.line}>
                <AppText color="textSecondary" style={styles.label}>
                  {effort.label.charAt(0).toUpperCase() + effort.label.slice(1)}
                </AppText>
                <View style={styles.stepper}>
                  <Stepper
                    {...effort}
                    value={item.targetEffort}
                    onChange={(value) =>
                      changeItem(item.id, (current) => ({ ...current, targetEffort: snapEffort(current.effortScale, value) }))
                    }
                  />
                </View>
              </View>
              {item.targetEffort != null ? (
                <Button
                  title={`No ${effort.label}`}
                  variant="ghost"
                  onPress={() => changeItem(item.id, (current) => ({ ...current, targetEffort: null }))}
                />
              ) : null}
              <TextField
                value={item.notes}
                onChangeText={(notes) => changeItem(item.id, (current) => ({ ...current, notes }))}
                placeholder="Notes (optional)"
                multiline
              />
            </Card>
          );
        })}
        <Button title="Add exercise" variant="secondary" onPress={() => setPicking(true)} />
      </View>

      <Button title="Delete session" variant="destructive" onPress={deleteSession} />

      <ExercisePicker visible={picking} onClose={() => setPicking(false)} onPick={addExercise} />
    </Screen>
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
  card: { gap: space[3] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  itemHeader: { flexDirection: 'row', alignItems: 'center' },
  itemTitle: { flex: 1, gap: space[1] },
  line: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  label: { width: space[16] + space[4] },
  stepper: { flex: 1, flexDirection: 'row' },
  sheet: { flex: 1 },
  picker: { flex: 1, paddingHorizontal: space[4], paddingTop: space[3], gap: space[2] },
  pickerHeader: { flexDirection: 'row', alignItems: 'center' },
  pickerTitle: { flex: 1 },
});
