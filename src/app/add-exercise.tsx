import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { ScreenFooter, useFooterSpace } from '@/components/screen-footer';
import { Stepper } from '@/components/stepper';
import { showToast } from '@/components/toast';
import {
  addFreeExercise,
  getAddExerciseDraft,
  type AddExerciseDraft,
  type AddTarget,
  type DosageValues,
} from '@/db/queries/log';
import { dosageFields as fields, LOAD_SCHEMES } from '@/features/library/dosage-fields';
import { LibraryList } from '@/features/library/library-list';
import { formatDuration, loadStepper } from '@/lib/format';
import { schemeLabels } from '@/lib/labels';
import { radius, size, space, useTheme } from '@/theme';

// S6 Add exercise: pick from the library, set a quick dosage, then start the
// timer. Adds to the given workout or session, else to today's free session.
export default function AddExerciseScreen() {
  const params = useLocalSearchParams<{
    exerciseId?: string;
    workoutId?: string;
    scheduledSessionId?: string;
  }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const footerSpace = useFooterSpace(true);
  const [draft, setDraft] = useState<AddExerciseDraft | null>(() =>
    params.exerciseId ? getAddExerciseDraft(params.exerciseId) : null,
  );

  const target: AddTarget = params.workoutId
    ? { workoutId: params.workoutId }
    : params.scheduledSessionId
      ? { scheduledSessionId: params.scheduledSessionId }
      : null;

  if (!draft) {
    return (
      <View style={[styles.root, { backgroundColor: colors.surface }]}>
        <SheetHeader title="Add exercise" action="Cancel" onAction={() => router.back()} />
        <View style={styles.picker}>
          <LibraryList
            bottomInset={insets.bottom}
            onPress={(exercise) => setDraft(getAddExerciseDraft(exercise.id))}
          />
        </View>
      </View>
    );
  }

  const setValue = (key: keyof DosageValues, value: number) =>
    setDraft({ ...draft, dosage: { ...draft.dosage, [key]: value } });
  const showLoad = draft.measures.includes('load') && LOAD_SCHEMES.has(draft.scheme);

  /** Adds the exercise; with `start`, opens it and starts the timer. */
  const add = (start: boolean) => {
    const exerciseLogId = addFreeExercise(target, {
      exerciseId: draft.exerciseId,
      dosage: draft.dosage,
      targetLoadKg: showLoad ? draft.targetLoadKg : null,
    });
    if (start) {
      router.replace({ pathname: '/log/[exerciseLogId]', params: { exerciseLogId, autostart: '1' } });
    } else {
      router.back();
      showToast(`${draft.name} added`);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]}>
      <SheetHeader
        title={draft.name}
        // Opened from an exercise detail, there is no list to go back to.
        action={params.exerciseId ? 'Cancel' : 'Back'}
        onAction={() => (params.exerciseId ? router.back() : setDraft(null))}
      />
      <ScrollView contentContainerStyle={[styles.form, { paddingBottom: footerSpace }]}>
        <AppText variant="bodySm" color="textSecondary">
          {schemeLabels[draft.scheme]} ·{' '}
          {draft.source === 'last' ? 'Pre-filled from your last time' : 'Default values'}
        </AppText>

        {fields[draft.scheme].map((field) => (
          <View key={field.key} style={styles.line}>
            <AppText color="textSecondary" style={styles.name}>
              {field.label}
            </AppText>
            <View style={styles.stepper}>
              <Stepper
                label={field.label.toLowerCase()}
                value={draft.dosage[field.key] ?? null}
                min={field.min}
                max={field.max}
                step={field.step}
                initial={field.min}
                format={field.duration ? formatDuration : String}
                inputHint={field.duration ? 'Seconds, or m:ss' : undefined}
                onChange={(value) => setValue(field.key, value)}
              />
            </View>
          </View>
        ))}

        {showLoad ? (
          <View style={styles.line}>
            <AppText color="textSecondary" style={styles.name}>
              Load
            </AppText>
            <View style={styles.stepper}>
              <Stepper
                label="load"
                value={draft.targetLoadKg}
                {...loadStepper(draft.loadOnBodyweight)}
                onChange={(targetLoadKg) => setDraft({ ...draft, targetLoadKg })}
              />
            </View>
          </View>
        ) : null}

      </ScrollView>

      <ScreenFooter
        floating
        background={colors.surface}
        actions={[
          { title: 'Add', onPress: () => add(false) },
          { title: 'Add and start', onPress: () => add(true), primary: true },
        ]}
      />
    </View>
  );
}

function SheetHeader({ title, action, onAction }: { title: string; action: string; onAction: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.header}>
      <View style={[styles.handle, { backgroundColor: colors.track }]} />
      <Button title={action} variant="ghost" onPress={onAction} style={styles.headerSide} />
      <AppText variant="title3" accessibilityRole="header" numberOfLines={1} style={styles.headerTitle}>
        {title}
      </AppText>
      <View style={styles.headerSide} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: space[5],
    paddingBottom: space[1],
    paddingHorizontal: space[2],
  },
  handle: {
    position: 'absolute',
    top: space[2],
    alignSelf: 'center',
    left: '50%',
    marginLeft: -size.handle.width / 2,
    width: size.handle.width,
    height: size.handle.height,
    borderRadius: radius.full,
  },
  headerSide: { width: space[16] + space[8], alignItems: 'flex-start' },
  headerTitle: { flex: 1, textAlign: 'center' },
  picker: { flex: 1, paddingHorizontal: space[4], paddingTop: space[3] },
  form: { padding: space[4], gap: space[3] },
  line: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  name: { width: space[16] + space[4] },
  stepper: { flex: 1, flexDirection: 'row' },
});
