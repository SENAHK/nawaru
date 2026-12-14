import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { router, useLocalSearchParams } from 'expo-router';
import { Clapperboard, Plus, Star } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { categoryIcons } from '@/components/category-icon';
import { Chip } from '@/components/chip';
import { EmptyState } from '@/components/empty-state';
import { Enter } from '@/components/enter';
import { IconCircle } from '@/components/icon-circle';
import { ListItem } from '@/components/list-item';
import { Screen } from '@/components/screen';
import { SectionTitle } from '@/components/section-title';
import { Sparkline } from '@/components/sparkline';
import {
  exerciseByIdQuery,
  exerciseEquipmentQuery,
  exerciseHistoryQuery,
  exerciseMeasuresQuery,
  exerciseMusclesQuery,
  exerciseReferencesQuery,
} from '@/db/queries/exercise';
import { isFavorite, toggleFavorite } from '@/db/queries/library';
import { useDbQuery } from '@/db/use-db-version';
import { formatGripSetup, gripSetupKey } from '@/features/progress/stats';
import { formatAddedLoad, formatDate, formatGrip, formatLoad } from '@/lib/format';
import {
  categoryLabels,
  effortScaleLabels,
  measureLabels,
  schemeDescriptions,
  schemeLabels,
} from '@/lib/labels';
import { haptic } from '@/lib/haptics';
import { border, opacity, radius, size, space, touch, useTheme } from '@/theme';

const HISTORY_LIMIT = 5;
const HERO_ICON = 88;
const TREND_WIDTH = 220;
const TREND_HEIGHT = 44;

export default function ExerciseDetailScreen() {
  const { exerciseId } = useLocalSearchParams<{ exerciseId: string }>();
  const { colors, categories } = useTheme();

  const { data: exercises, updatedAt } = useLiveQuery(exerciseByIdQuery(exerciseId), [
    exerciseId,
  ]);
  const { data: muscles } = useLiveQuery(exerciseMusclesQuery(exerciseId), [exerciseId]);
  const { data: equipment } = useLiveQuery(exerciseEquipmentQuery(exerciseId), [exerciseId]);
  const { data: measures } = useLiveQuery(exerciseMeasuresQuery(exerciseId), [exerciseId]);
  const { data: history } = useLiveQuery(exerciseHistoryQuery(exerciseId, HISTORY_LIMIT), [
    exerciseId,
  ]);
  const { data: references } = useLiveQuery(exerciseReferencesQuery(exerciseId), [exerciseId]);

  const favorite = useDbQuery(() => isFavorite(exerciseId), `favorite:${exerciseId}`);

  const exercise = exercises[0];
  // `updatedAt` is unset until the first query result arrives.
  if (!updatedAt) return null;
  if (!exercise) {
    return (
      <Screen>
        <EmptyState illustration="hold" title="Exercise not found" />
      </Screen>
    );
  }

  const primaryMuscles = muscles.filter((muscle) => muscle.role === 'primary');
  const secondaryMuscles = muscles.filter((muscle) => muscle.role === 'secondary');
  // One step per sentence of the instructions.
  const steps = exercise.instructions.split(/(?<=\.)\s+/).filter(Boolean);
  const tone = categories[exercise.category];
  // Oldest first, for the trend line above the history: only the grip of the last log, loads on other grips do not compare.
  const lastGrip = history[0] ? gripSetupKey(history[0]) : null;
  const loads = [...history]
    .reverse()
    .filter((log) => gripSetupKey(log) === lastGrip)
    .map((log) => log.maxLoadKg);

  return (
    <Screen
      scroll
      headerRight={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={favorite ? 'Remove from favorites' : 'Add to favorites'}
          onPress={() => {
            haptic.selection();
            toggleFavorite(exercise.id);
          }}
          style={({ pressed }) => [styles.star, pressed && styles.pressed]}>
          <Star
            size={size.icon.lg}
            strokeWidth={size.iconStroke}
            color={favorite ? colors.accent : colors.textPrimary}
            fill={favorite ? colors.accent : 'none'}
          />
        </Pressable>
      }
      style={styles.content}>
      <Enter style={styles.heading}>
        <IconCircle icon={categoryIcons[exercise.category]} tone={tone} filled size={HERO_ICON} />
        <AppText variant="title1" accessibilityRole="header" style={styles.centered}>
          {exercise.name}
        </AppText>
        <View style={styles.metaRow}>
          <AppText variant="bodySm" style={{ color: tone.text }}>
            {categoryLabels[exercise.category]} · {schemeLabels[exercise.dosageScheme]}
          </AppText>
          {exercise.isTestable ? <Badge variant="test" label="Test" /> : null}
        </View>
        <AppText color="textSecondary" style={styles.centered}>
          {exercise.description}
        </AppText>
      </Enter>

      {/* Media placeholder: videos and diagrams are not defined yet. */}
      <View style={[styles.media, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Clapperboard size={space[8]} strokeWidth={size.iconStroke} color={colors.textTertiary} />
        <AppText variant="caption" color="textSecondary">
          Video coming later
        </AppText>
      </View>

      <Button
        title="Add to today"
        size="lg"
        icon={Plus}
        onPress={() => router.push({ pathname: '/add-exercise', params: { exerciseId: exercise.id } })}
      />

      <Section title="How to do it">
        {steps.map((step, index) => (
          <View key={step} style={styles.step}>
            <AppText variant="bodyStrong" color="accentText" style={styles.stepNumber}>
              {index + 1}
            </AppText>
            <AppText style={styles.stepText}>{step}</AppText>
          </View>
        ))}
      </Section>

      <Section title="Dosage">
        <Fact label="Structure" value={schemeLabels[exercise.dosageScheme]} />
        <AppText variant="bodySm" color="textSecondary">
          {schemeDescriptions[exercise.dosageScheme]}
        </AppText>
        <Fact label="Effort scale" value={effortScaleLabels[exercise.defaultEffortScale]} />
        <Fact label="One side at a time" value={exercise.unilateralAllowed ? 'Possible' : 'No'} />
        {exercise.isTestable ? (
          <AppText variant="bodySm" color="textSecondary">
            Logged as a test, your best successful set becomes a reference for loads given in %.
          </AppText>
        ) : null}
      </Section>

      <Section title="What you log">
        <ChipRow labels={measures.map(({ measure }) => measureLabels[measure])} />
      </Section>

      <Section title="Primary muscles">
        <ChipRow labels={primaryMuscles.map((muscle) => muscle.name)} emphasis />
      </Section>

      {secondaryMuscles.length > 0 ? (
        <Section title="Secondary muscles">
          <ChipRow labels={secondaryMuscles.map((muscle) => muscle.name)} />
        </Section>
      ) : null}

      <Section title="Equipment">
        {equipment.length > 0 ? (
          <ChipRow labels={equipment.map((item) => item.name)} />
        ) : (
          <AppText color="textSecondary" style={styles.centered}>
            No equipment needed
          </AppText>
        )}
      </Section>

      <Section title="History">
        {history.length > 0 ? (
          <Card style={styles.rows}>
            {loads.filter((load) => load != null).length > 1 ? (
              <View style={styles.trend}>
                <Sparkline values={loads} color={tone.main} width={TREND_WIDTH} height={TREND_HEIGHT} />
              </View>
            ) : null}
            {history.map((log) => (
              <ListItem
                key={log.id}
                variant="row"
                title={formatDate(log.performedOn)}
                subtitle={[formatGripSetup(log), `${log.setCount} ${log.setCount === 1 ? 'set' : 'sets'}`]
                  .filter(Boolean)
                  .join(' · ')}
                right={
                  log.maxLoadKg != null ? (
                    <AppText variant="bodyStrong">{formatLoad(log.maxLoadKg, exercise.loadOnBodyweight)}</AppText>
                  ) : null
                }
              />
            ))}
          </Card>
        ) : (
          <AppText color="textSecondary" style={styles.centered}>
            No logs yet
          </AppText>
        )}
        {history.length > 0 ? (
          <Button
            title="See all"
            variant="ghost"
            onPress={() => router.navigate({ pathname: '/progress/exercises/[exerciseId]', params: { exerciseId: exercise.id } })}
          />
        ) : null}
      </Section>

      {exercise.isTestable ? (
        <Section title="References">
          {references.length > 0 ? (
            <Card style={styles.rows}>
            {references.map((reference) => (
              <ListItem
                key={reference.id}
                variant="row"
                title={formatAddedLoad(reference.valueKg)}
                subtitle={[
                  reference.edgeMm != null ? `${reference.edgeMm} mm` : null,
                  formatGrip(reference),
                  reference.durationS != null ? `${reference.durationS}s` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                right={
                  <AppText variant="bodySm" color="textSecondary">
                    {formatDate(reference.measuredOn)}
                  </AppText>
                }
              />
            ))}
            </Card>
          ) : (
            <AppText color="textSecondary" style={styles.centered}>
              No test yet
            </AppText>
          )}
        </Section>
      ) : null}
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <SectionTitle>{title}</SectionTitle>
      {children}
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <AppText color="textSecondary">{label}</AppText>
      <AppText variant="bodyStrong">{value}</AppText>
    </View>
  );
}

function ChipRow({ labels, emphasis }: { labels: string[]; emphasis?: boolean }) {
  return (
    <View style={styles.chips}>
      {labels.map((label) => (
        <Chip key={label} label={label} emphasis={emphasis} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  star: {
    width: touch.min,
    height: touch.min,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
  },
  pressed: { opacity: opacity.pressed },
  content: { gap: space[5], paddingTop: space[2] },
  centered: { textAlign: 'center' },
  rows: { gap: 0, paddingVertical: space[2] },
  trend: { alignItems: 'center', paddingVertical: space[2] },
  media: {
    aspectRatio: 16 / 9,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    borderWidth: border.hairline,
  },
  heading: { alignItems: 'center', gap: space[2] },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  section: { gap: space[3] },
  step: { flexDirection: 'row', gap: space[3] },
  stepNumber: { width: space[4] },
  stepText: { flex: 1 },
  fact: { flexDirection: 'row', justifyContent: 'space-between', gap: space[4] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space[2] },
});
