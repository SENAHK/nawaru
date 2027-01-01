import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, Trash2 } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { IconButton } from '@/components/icon-button';
import { PressableScale } from '@/components/pressable-scale';
import { Stepper } from '@/components/stepper';
import { TextField } from '@/components/text-field';
import { gripTypes, type GripType } from '@/db/enums';
import type { CatalogExercise } from '@/db/queries/coaching';
import { FilmCard } from '@/features/film/parts';
import { dosageFields, LOAD_SCHEMES } from '@/features/library/dosage-fields';
import { effortStepper, snapEffort } from '@/lib/effort';
import { formatDuration, formatLoad, loadStepper } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { gripTypeLabels } from '@/lib/labels';
import { radius, size, space, touch, useTheme } from '@/theme';

import { changes } from './compare';
import { FromTo, useCompareColors } from './compare-parts';
import type { Comparison } from './comparison';
import { GripIcon } from './grip-icon';
import type { PrescriptionDraft } from './program-draft';

/** "6 × 10s · RPE 9 · Half crimp": a prescription in one line. */
function summary(item: PrescriptionDraft, exercise: CatalogExercise): string {
  const d = item.dosage;
  const seconds = (value: number | null | undefined) => formatDuration(value ?? 0);
  const dosage = {
    reps: `${d.sets ?? 0} × ${d.reps ?? 0}`,
    isometric: `${d.sets ?? 0} × ${seconds(d.durationS)}`,
    intervals: `${d.sets ?? 0} × ${d.reps ?? 0} × ${seconds(d.onS)}`,
    circuit: `${d.rounds ?? 0} × ${d.itemsPerRound ?? 0}`,
    slots: `${d.sets ?? 0} × ${seconds(d.slotDurationS)}`,
    free_duration: seconds(d.totalDurationS),
  }[exercise.scheme];
  const effort = effortStepper(item.effortScale);
  return [
    dosage,
    item.loadKg != null ? formatLoad(item.loadKg, exercise.loadOnBodyweight) : item.loadPercent != null ? `${item.loadPercent}% of test` : null,
    item.targetEffort == null ? null : `${item.effortScale === 'feel' ? 'Feel' : item.effortScale.toUpperCase()} ${effort.format?.(item.targetEffort) ?? item.targetEffort}`,
    item.gripType ? gripTypeLabels[item.gripType] : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

type ItemCardProps = {
  item: PrescriptionDraft;
  exercise: CatalogExercise | undefined;
  open: boolean;
  onToggle: () => void;
  onChange: (update: (item: PrescriptionDraft) => PrescriptionDraft) => void;
  onMove: { up: (() => void) | null; down: (() => void) | null };
  onRemove: () => void;
};

/** An exercise of a session: one line, or its settings when open. */
export function ItemCard({ item, exercise, open, onToggle, onChange, onMove, onRemove }: ItemCardProps) {
  const { colors, film, categories } = useTheme();
  const name = exercise?.name ?? item.exerciseId;
  const line = exercise ? summary(item, exercise) : '';
  const Toggle = open ? ChevronUp : ChevronDown;
  return (
    <FilmCard style={styles.card}>
      <PressableScale
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${name}, ${line}`}
        onPress={onToggle}
        style={styles.head}>
        {exercise ? (
          <View style={[styles.dot, { backgroundColor: film?.prints[exercise.category] ?? categories[exercise.category].main }]} />
        ) : null}
        <View style={styles.flex}>
          <AppText variant="title3">{name}</AppText>
          <AppText variant="bodySm" color="textSecondary">
            {line}
          </AppText>
        </View>
        <Toggle size={size.icon.md} strokeWidth={2} color={colors.textSecondary} />
      </PressableScale>
      {open ? (
        <View style={styles.fields}>
          {exercise ? <Fields item={item} exercise={exercise} onChange={onChange} /> : null}
          <TextField
            value={item.notes}
            onChangeText={(notes) => onChange((current) => ({ ...current, notes }))}
            placeholder="Notes (optional)"
            multiline
          />
          <View style={styles.actions}>
            {onMove.up ? <IconButton icon={ArrowUp} label="Move up" variant="plain" glass={false} onPress={onMove.up} /> : null}
            {onMove.down ? <IconButton icon={ArrowDown} label="Move down" variant="plain" glass={false} onPress={onMove.down} /> : null}
            <View style={styles.flex} />
            <IconButton icon={Trash2} label="Remove" variant="plain" glass={false} onPress={onRemove} />
          </View>
        </View>
      ) : null}
    </FilmCard>
  );
}

function Fields({ item, exercise, onChange }: Pick<ItemCardProps, 'item' | 'onChange'> & { exercise: CatalogExercise }) {
  const effort = effortStepper(item.effortScale);
  const showLoad = exercise.hasLoad && LOAD_SCHEMES.has(exercise.scheme);
  return (
    <>
      {dosageFields[exercise.scheme].map((field) => (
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
              onChange={(value) => onChange((current) => ({ ...current, dosage: { ...current.dosage, [field.key]: value } }))}
            />
          </View>
        </View>
      ))}
      {showLoad ? (
        <View style={styles.line}>
          <AppText color="textSecondary" style={styles.label}>
            Load
          </AppText>
          <View style={styles.stepper}>
            <Stepper
              label="load"
              value={item.loadKg}
              {...loadStepper(exercise.loadOnBodyweight)}
              onChange={(loadKg) => onChange((current) => ({ ...current, loadKg, loadPercent: undefined }))}
            />
          </View>
        </View>
      ) : null}
      {item.loadKg == null && item.loadPercent != null ? (
        <AppText variant="bodySm" color="textSecondary">
          Set to {item.loadPercent}% of the last test. A load in kg replaces it.
        </AppText>
      ) : null}
      {showLoad && (item.loadKg != null || item.loadPercent != null) ? (
        <Button
          title="No target load"
          variant="ghost"
          onPress={() => onChange((current) => ({ ...current, loadKg: null, loadPercent: undefined }))}
        />
      ) : null}
      <View style={styles.line}>
        <AppText color="textSecondary" style={styles.label}>
          {effort.label.charAt(0).toUpperCase() + effort.label.slice(1)}
        </AppText>
        <View style={styles.stepper}>
          <Stepper
            {...effort}
            value={item.targetEffort}
            onChange={(value) => onChange((current) => ({ ...current, targetEffort: snapEffort(current.effortScale, value) }))}
          />
        </View>
      </View>
      {item.targetEffort != null ? (
        <Button title={`No ${effort.label}`} variant="ghost" onPress={() => onChange((current) => ({ ...current, targetEffort: null }))} />
      ) : null}
      {exercise.hasGrip ? (
        <GripPicker value={item.gripType ?? null} onChange={(gripType) => onChange((current) => ({ ...current, gripType }))} />
      ) : null}
    </>
  );
}

/** One grip, or none: tapping the chosen one clears it. */
function GripPicker({ value, onChange }: { value: GripType | null; onChange: (grip: GripType | null) => void }) {
  const { colors, film } = useTheme();
  const { added, onAdded } = useCompareColors();
  return (
    <View style={styles.gripBlock}>
      <AppText color="textSecondary">Grip</AppText>
      <View style={styles.grips}>
        {gripTypes.map((grip) => {
          const selected = grip === value;
          const ink = selected ? onAdded : colors.textPrimary;
          return (
            <PressableScale
              key={grip}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => {
                haptic.selection();
                onChange(selected ? null : grip);
              }}
              style={[styles.grip, { backgroundColor: selected ? added : (film?.step ?? colors.track) }]}>
              <GripIcon grip={grip} color={ink} />
              <AppText variant="caption" style={{ color: ink }}>
                {gripTypeLabels[grip]}
              </AppText>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

/** What the open exercise moves, over the whole week: its grip, then its main muscles. */
export function LiveChange({ item, catalog, comparison }: { item: PrescriptionDraft; catalog: Map<string, CatalogExercise>; comparison: Comparison }) {
  const { was, now, reference } = comparison;
  const main = new Set(catalog.get(item.exerciseId)?.muscles.filter(({ role }) => role === 'primary').map(({ id }) => id));
  const rows = [
    ...changes(was.grips, now.grips, 'seconds')
      .filter(({ key }) => key === item.gripType)
      .map((change) => ({ ...change, label: gripTypeLabels[change.key as GripType], unit: 'seconds' as const, suffix: 'min' })),
    ...changes(was.muscles, now.muscles, 'sets')
      .filter(({ key }) => main.has(key))
      .map((change) => ({ ...change, unit: 'sets' as const, suffix: 'sets' })),
  ].slice(0, 2);
  return (
    <View style={styles.live}>
      <AppText variant="bodySm" color="textSecondary" numberOfLines={1}>
        Average week, next to {reference.name}
      </AppText>
      {rows.map((row) => (
        <View key={row.key} style={styles.liveRow}>
          <AppText variant="bodyStrong" numberOfLines={1} style={styles.flex}>
            {row.label}
          </AppText>
          <FromTo change={row} unit={row.unit} suffix={row.suffix} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { paddingVertical: space[1] },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: touch.workout, paddingVertical: space[2] },
  dot: { width: 14, height: 14, borderTopLeftRadius: 4, borderTopRightRadius: 5, borderBottomLeftRadius: 4, borderBottomRightRadius: 3 },
  fields: { gap: space[3], paddingBottom: space[3] },
  line: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  label: { width: space[16] + space[4] },
  stepper: { flex: 1, flexDirection: 'row' },
  actions: { flexDirection: 'row' },
  gripBlock: { gap: space[2] },
  grips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  grip: {
    flexBasis: '30%',
    flexGrow: 1,
    minHeight: 72,
    paddingVertical: space[2],
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: radius.md,
    borderCurve: 'continuous',
  },
  live: { gap: space[2], paddingHorizontal: space[1] },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
});
