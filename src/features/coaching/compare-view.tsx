import { ArrowLeftRight } from 'lucide-react-native';
import { useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { ChoiceChip } from '@/components/choice-chip';
import { EmptyState } from '@/components/empty-state';
import { PressableScale } from '@/components/pressable-scale';
import { SegmentedControl } from '@/components/segmented-control';
import { Sheet } from '@/components/sheet';
import { getCatalogExercises } from '@/db/queries/coaching';
import { CutBar } from '@/features/film/cut-bar';
import { CutText } from '@/features/film/cut-text';
import { CARD_RADIUS, FilmCard, SectionHead } from '@/features/film/parts';
import { formatShortDate } from '@/lib/format';
import { gripTypeLabels } from '@/lib/labels';
import { radius, size, space, touch, useTheme } from '@/theme';

import {
  basesOf,
  basisFor,
  basisText,
  changes,
  exerciseChanges,
  figureChange,
  formatAmount,
  formatClock,
  headline,
  NO_GRIP,
  plannedWeeks,
  weeklyAverage,
  weeksFor,
  weekValue,
  weekValues,
  type Change,
  type GripKey,
  type Reference,
  type Unit,
  type WeekMetric,
} from './compare';
import { ChangeBar, Delta, FromTo, phaseLabel, useCompareColors } from './compare-parts';
import { chooseBasis, chooseReference, startComparison, useComparison, type Comparison } from './comparison';
import { GripIcon } from './grip-icon';
import type { ProgramDraft } from './program-draft';

const FIRST_MUSCLES = 7;
const CARD_PADDING = space[4] + space[1];
const GRIP_ICON = 44;
/** Programs before the draft in the week by week chart. */
const PAST_PROGRAMS = 3;

const gripLabel = (key: string) => (key === NO_GRIP ? 'Grip not set' : gripTypeLabels[key as Exclude<GripKey, 'none'>]);
const effort = (rpe: number | null) => (rpe == null ? '–' : formatAmount(rpe, 'rpe'));

/** The Compare side of a draft (S17c): next to a program the client follows or followed. */
export function CompareView({ draft }: { draft: ProgramDraft }) {
  const { colors } = useTheme();
  const { source, comparison } = useComparison();
  const [choosing, setChoosing] = useState(false);

  if (!source) {
    return <EmptyState illustration="hold" title="No client yet" text="Choose a client in Plan to compare this draft with their programs." />;
  }
  if (source.status === 'loading') return <ActivityIndicator color={colors.accent} />;
  if (source.status === 'error') {
    return (
      <FilmCard style={styles.card}>
        <AppText color="danger">{source.error}</AppText>
        <Button title="Try again" variant="secondary" onPress={() => void startComparison(source.athleteId, source.clientName, draft.id)} />
      </FilmCard>
    );
  }
  if (!comparison) {
    return (
      <EmptyState
        illustration="chalk"
        title="Nothing to compare with yet"
        text={
          source.clientName == null
            ? 'The programs you follow, and your other drafts, show up here.'
            : `The programs ${source.clientName} follows, and your other drafts for them, show up here.`
        }
      />
    );
  }
  if (draft.sessions.every((session) => session.items.length === 0)) {
    return <EmptyState illustration="chalk" title="This draft is empty" text="Add sessions and exercises in Plan to see what changes." />;
  }

  const { reference, basis } = comparison;
  return (
    <>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`Compared with ${reference.name}. ${basisText(reference, basis, source.clientName)}. Change`}
        onPress={() => setChoosing(true)}
        style={[styles.reference, { backgroundColor: colors.card }]}>
        <View style={styles.flex}>
          <AppText variant="title3" numberOfLines={2}>
            Next to {reference.name}
          </AppText>
          <AppText variant="bodySm" color="textSecondary">
            {basisText(reference, basis, source.clientName)}
          </AppText>
        </View>
        <ArrowLeftRight size={size.icon.md} strokeWidth={2} color={colors.textPrimary} />
      </PressableScale>
      {source.error ? (
        <AppText variant="bodySm" color="textSecondary">
          {source.error}. Compared with what was planned.
        </AppText>
      ) : null}

      <Differences key={reference.id} comparison={comparison} references={source.references} />
      <WeekByWeek draft={draft} comparison={comparison} references={source.references} />

      <ReferenceSheet
        visible={choosing}
        onClose={() => setChoosing(false)}
        references={source.references}
        comparison={comparison}
        clientName={source.clientName}
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// Figures, muscles and grips

function Differences({ comparison, references }: { comparison: Comparison; references: Reference[] }) {
  const { was, now } = comparison;
  const { width } = useWindowDimensions();
  const tints = useCompareColors();
  const [all, setAll] = useState(false);
  const [detail, setDetail] = useState<{ kind: 'muscles' | 'grips'; change: Change } | null>(null);

  const muscles = changes(was.muscles, now.muscles, 'sets');
  const grips = changes(was.grips, now.grips, 'seconds').map((change) => ({ ...change, label: gripLabel(change.key) }));
  const inner = width - 2 * (space[4] + CARD_PADDING);
  const maxOf = (items: Change[]) => Math.max(...items.map((item) => Math.max(item.was, item.now)));

  return (
    <>
      <AppText variant="title2" accessibilityRole="header" style={styles.headline}>
        {headline(muscles).join('\n')}
      </AppText>
      <FilmCard style={styles.figures}>
        <Figure label="Sets a week" was={was.sets} now={now.sets} unit="sets" />
        <Figure label="Finger min" was={was.hangSeconds} now={now.hangSeconds} unit="seconds" />
        <Figure label="Effort, RPE" was={was.rpe} now={now.rpe} unit="rpe" />
      </FilmCard>

      {muscles.length > 0 ? (
        <View style={styles.section}>
          <SectionHead title="Muscles" note="Sets a week" />
          <FilmCard style={styles.card}>
            <Legend tint={tints.muscles} />
            {(all ? muscles : muscles.slice(0, FIRST_MUSCLES)).map((change) => (
              <ChangeRow
                key={change.key}
                change={change}
                unit="sets"
                max={maxOf(muscles)}
                width={inner}
                tint={tints.muscles}
                onPress={() => setDetail({ kind: 'muscles', change })}
              />
            ))}
            {muscles.length > FIRST_MUSCLES ? (
              <Button title={all ? 'Show less' : `Show all ${muscles.length} muscles`} variant="ghost" onPress={() => setAll(!all)} />
            ) : null}
          </FilmCard>
        </View>
      ) : null}

      {grips.length > 0 ? (
        <View style={styles.section}>
          <SectionHead title="Grips" note="Minutes a week" />
          <FilmCard style={styles.card}>
            <Legend tint={tints.grips} />
            {grips.map((change) => (
              <ChangeRow
                key={change.key}
                change={change}
                unit="seconds"
                max={maxOf(grips)}
                width={inner - GRIP_ICON - space[3]}
                tint={tints.grips}
                grip
                onPress={() => setDetail({ kind: 'grips', change })}
              />
            ))}
            {now.grips.has(NO_GRIP) ? (
              <AppText variant="bodySm" color="textSecondary">
                Choose a grip for every finger exercise, in its session, to count it here.
              </AppText>
            ) : null}
          </FilmCard>
        </View>
      ) : null}

      <DetailSheet detail={detail} comparison={comparison} references={references} onClose={() => setDetail(null)} />
    </>
  );
}

function Figure({ label, was, now, unit }: { label: string; was: number | null; now: number | null; unit: Unit }) {
  const delta = figureChange(was, now, unit);
  const text = (value: number | null) => (value == null ? '–' : formatAmount(value, unit));
  return (
    <View style={styles.figure} accessible accessibilityLabel={`${label}: ${text(now)}, was ${text(was)}`}>
      <AppText variant="caption" color="textSecondary" numberOfLines={1}>
        {label}
      </AppText>
      {now == null ? <AppText variant="title1">–</AppText> : <CutText height={34} label="">{text(now)}</CutText>}
      {delta == null ? null : <Delta delta={delta} unit={unit} />}
      <AppText variant="caption" color="textSecondary">
        was {text(was)}
      </AppText>
    </View>
  );
}

function Legend({ tint }: { tint: string }) {
  const { colors } = useTheme();
  const { added, addedEdge } = useCompareColors();
  const items = [
    { label: 'Kept', piece: { amount: 1, color: tint, look: 'done' as const } },
    { label: 'Added', piece: { amount: 1, color: added, edge: addedEdge, look: 'done' as const } },
    { label: 'Removed', piece: { amount: 1, color: colors.textSecondary, look: 'missed' as const } },
  ];
  return (
    <View style={styles.legend}>
      {items.map(({ label, piece }) => (
        <View key={label} style={styles.legendItem}>
          <CutBar pieces={[piece]} width={20} height={13} seed={label} />
          <AppText variant="caption" color="textSecondary">
            {label}
          </AppText>
        </View>
      ))}
    </View>
  );
}

type ChangeRowProps = {
  change: Change;
  unit: Unit;
  max: number;
  width: number;
  tint: string;
  grip?: boolean;
  onPress: () => void;
};

function ChangeRow({ change, unit, max, width, tint, grip, onPress }: ChangeRowProps) {
  const { colors, film } = useTheme();
  const { label, was, now, rpe } = change;
  const note =
    was === 0
      ? 'New in this draft'
      : now === 0
        ? 'Not in this draft'
        : rpe.was == null && rpe.now == null
          ? null
          : `RPE ${effort(rpe.was)} → ${effort(rpe.now)}`;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${label}: from ${formatAmount(was, unit)} to ${formatAmount(now, unit)} ${unit === 'seconds' ? 'minutes' : 'sets'} a week${note ? `. ${note}` : ''}`}
      onPress={onPress}
      style={styles.change}>
      {grip ? (
        <View style={[styles.gripIcon, { backgroundColor: film?.step ?? colors.track }]}>
          {change.key === NO_GRIP ? <AppText color="textSecondary">?</AppText> : <GripIcon grip={change.key as Exclude<GripKey, 'none'>} />}
        </View>
      ) : null}
      <View style={styles.flex}>
        <View style={styles.changeHead}>
          <AppText variant="bodyStrong" numberOfLines={1} style={styles.flex}>
            {label}
          </AppText>
          <FromTo change={change} unit={unit} />
        </View>
        <ChangeBar change={change} max={max} width={width} tint={tint} />
        {note ? (
          <AppText variant="caption" color="textSecondary">
            {note}
          </AppText>
        ) : null}
      </View>
    </PressableScale>
  );
}

// ---------------------------------------------------------------------------
// One muscle or grip

const TRAIL_HEIGHT = 110;

type DetailSheetProps = {
  detail: { kind: 'muscles' | 'grips'; change: Change } | null;
  comparison: Comparison;
  references: Reference[];
  onClose: () => void;
};

function DetailSheet({ detail, comparison, references, onClose }: DetailSheetProps) {
  // Keeps its content while it slides away.
  const [shown, setShown] = useState(detail);
  if (detail && detail !== shown) setShown(detail);
  return (
    <Sheet visible={detail != null} title={shown?.change.label ?? ''} onClose={onClose}>
      {shown ? <Detail {...shown} comparison={comparison} references={references} /> : null}
    </Sheet>
  );
}

function Detail({ kind, change, comparison, references }: { kind: 'muscles' | 'grips'; change: Change; comparison: Comparison; references: Reference[] }) {
  const { colors } = useTheme();
  const { added, addedEdge, off } = useCompareColors();
  const unit: Unit = kind === 'muscles' ? 'sets' : 'seconds';
  const { was, now, reference } = comparison;
  const { rpe } = change;

  const trail = [
    ...chartPrograms(references, reference).map((program) => ({
      id: program.id,
      name: program.name,
      chosen: program.id === reference.id,
      value: weeklyAverage(weeksFor(program, basisFor(program, comparison.basis)))[kind].get(change.key)?.value ?? 0,
    })),
    { id: 'draft', name: 'This draft', chosen: false, value: change.now },
  ];
  const max = Math.max(...trail.map(({ value }) => value));

  return (
    <>
      <View>
        <AppText variant="title3">
          {formatAmount(change.was, unit)} → {formatAmount(change.now, unit)} {unit === 'sets' ? 'sets' : 'minutes'} a week
        </AppText>
        {rpe.was != null || rpe.now != null ? (
          <AppText color="textSecondary">
            RPE {effort(rpe.was)} → {effort(rpe.now)}
          </AppText>
        ) : null}
      </View>
      <FilmCard style={styles.trail}>
        {trail.map(({ id, name, chosen, value }) => (
          <View key={id} style={styles.flex} accessible accessibilityLabel={`${name}: ${formatAmount(value, unit)}`}>
            <AppText variant="title3" style={styles.tabular}>
              {formatAmount(value, unit)}
            </AppText>
            <View
              style={[
                styles.trailBar,
                { height: Math.max(4, (TRAIL_HEIGHT * value) / max), backgroundColor: chosen ? colors.textPrimary : off },
                id === 'draft' && { backgroundColor: added, borderColor: addedEdge, borderWidth: 1.3 },
              ]}
            />
            <AppText variant="caption" color="textSecondary" numberOfLines={2} style={styles.trailName}>
              {name}
            </AppText>
          </View>
        ))}
      </FilmCard>
      <View>
        <AppText variant="title3" accessibilityRole="header">
          What changes it
        </AppText>
        {exerciseChanges(was[kind].get(change.key), now[kind].get(change.key), unit).map((item) => (
          <View key={item.key} style={styles.cause}>
            <AppText variant="bodyStrong" style={styles.flex}>
              {item.label}
            </AppText>
            <FromTo change={item} unit={unit} />
          </View>
        ))}
      </View>
      {kind === 'muscles' ? (
        <AppText variant="bodySm" color="textSecondary">
          A set counts whole for the main muscles of an exercise, and half for the others.
        </AppText>
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// Week by week

/** The last programs by date, without the other drafts unless one is chosen; the chosen one always shows. */
function chartPrograms(references: Reference[], chosen: Reference): Reference[] {
  const sent = references.filter(({ phase }) => phase !== 'draft').sort((a, b) => b.start.localeCompare(a.start));
  const last = sent.slice(0, PAST_PROGRAMS);
  const shown = last.includes(chosen) ? last : [...last.slice(0, PAST_PROGRAMS - 1), chosen];
  return shown.sort((a, b) => a.start.localeCompare(b.start));
}

const metricOptions: { value: WeekMetric; label: string; unit: string }[] = [
  { value: 'sets', label: 'Sets', unit: 'Sets per week' },
  { value: 'hang', label: 'Finger time', unit: 'Minutes hanging per week' },
  { value: 'rpe', label: 'Effort', unit: 'Average effort (RPE) per week' },
];

const CHART_HEIGHT = 104;
const WEEK_WIDTH = 14;
/** Efforts below this are rare: starting there makes the changes visible. */
const RPE_FLOOR = 4;

function WeekByWeek({ draft, comparison, references }: { draft: ProgramDraft; comparison: Comparison; references: Reference[] }) {
  const { colors } = useTheme();
  const { added, addedEdge, off } = useCompareColors();
  const [metric, setMetric] = useState<WeekMetric>('sets');
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const { reference, basis } = comparison;

  const blocks = [
    ...chartPrograms(references, reference).map((program) => ({
      id: program.id,
      name: program.name,
      tag: phaseLabel(program.phase),
      draft: false,
      chosen: program.id === reference.id,
      weeks: weekValues(program, basisFor(program, basis), metric),
    })),
    {
      id: 'draft',
      name: draft.name.trim() || 'This draft',
      tag: 'This draft',
      draft: true,
      chosen: false,
      weeks: plannedWeeks(draft, getCatalogExercises()).map((week) => ({ value: weekValue(week, metric), ahead: false })),
    },
  ];
  const floor = metric === 'rpe' ? RPE_FLOOR : 0;
  const peak = Math.max(floor + 1, ...blocks.flatMap(({ weeks }) => weeks.map(({ value }) => value)));
  const say = (value: number) => (metric === 'hang' ? formatClock(value) : formatAmount(value, 'sets'));

  return (
    <View style={styles.section}>
      <SectionHead title="Week by week" />
      <FilmCard style={styles.card}>
        <View style={styles.chips}>
          {metricOptions.map(({ value, label }) => (
            <ChoiceChip key={value} label={label} selected={metric === value} onPress={() => setMetric(value)} onCard />
          ))}
        </View>
        <AppText variant="bodySm" color="textSecondary">
          {metricOptions.find(({ value }) => value === metric)!.unit}
        </AppText>
        <ScrollView
          ref={scroll}
          horizontal
          showsHorizontalScrollIndicator={false}
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}
          contentContainerStyle={styles.chart}>
          {blocks.map((block) => (
            <PressableScale
              key={block.id}
              accessibilityRole="button"
              accessibilityState={{ selected: block.chosen }}
              accessibilityLabel={`${block.name}, ${block.tag}: ${block.weeks.map(({ value }, index) => `week ${index + 1} ${say(value)}`).join(', ')}`}
              disabled={block.draft}
              onPress={() => chooseReference(block.id)}
              style={[styles.block, { flexGrow: block.weeks.length, minWidth: Math.max(80, block.weeks.length * (WEEK_WIDTH + 3)) }]}>
              <View style={styles.bars}>
                {block.weeks.map(({ value, ahead }, index) => (
                  <View
                    key={index}
                    style={[
                      styles.week,
                      { height: Math.max(4, (CHART_HEIGHT * Math.max(0, value - floor)) / (peak - floor)) },
                      block.draft
                        ? { backgroundColor: added, borderColor: addedEdge, borderWidth: 1 }
                        : ahead
                          ? { borderColor: block.chosen ? colors.textSecondary : off, borderWidth: 1.5, borderStyle: 'dashed' }
                          : { backgroundColor: block.chosen ? colors.textPrimary : off },
                    ]}
                  />
                ))}
              </View>
              <View
                style={[
                  styles.baseline,
                  { backgroundColor: block.draft ? added : block.chosen ? colors.textPrimary : off },
                  block.draft && { borderColor: addedEdge, borderWidth: 1 },
                ]}
              />
              <AppText variant="caption" numberOfLines={2} color={block.draft || block.chosen ? 'textPrimary' : 'textSecondary'}>
                {block.name}
              </AppText>
              <AppText variant="caption" color="textSecondary">
                {block.tag}
              </AppText>
            </PressableScale>
          ))}
        </ScrollView>
        <AppText variant="bodySm" color="textSecondary">
          Tap a program to compare with it.
          {blocks.some(({ weeks }) => weeks.some(({ ahead }) => ahead)) ? ' Dashed weeks are not done yet.' : ''}
        </AppText>
      </FilmCard>
    </View>
  );
}

// ---------------------------------------------------------------------------
// What to compare with

type ReferenceSheetProps = {
  visible: boolean;
  onClose: () => void;
  references: Reference[];
  comparison: Comparison;
  clientName: string | null;
};

function ReferenceSheet({ visible, onClose, references, comparison, clientName }: ReferenceSheetProps) {
  const { colors } = useTheme();
  const { reference, basis } = comparison;
  const bases = basesOf(reference);
  return (
    <Sheet visible={visible} title="Compare with" onClose={onClose}>
      <FilmCard style={styles.choices}>
        {references.map((option) => {
          const selected = option.id === reference.id;
          return (
            <PressableScale
              key={option.id}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => chooseReference(option.id)}
              style={styles.choice}>
              <View style={[styles.radio, { borderColor: selected ? colors.textPrimary : colors.textSecondary, borderWidth: selected ? 7 : 2 }]} />
              <View style={styles.flex}>
                <AppText variant="bodyStrong">{option.name}</AppText>
                <AppText variant="bodySm" color="textSecondary">
                  {phaseLabel(option.phase)}, {formatShortDate(option.start)} to {formatShortDate(option.end)}
                </AppText>
              </View>
            </PressableScale>
          );
        })}
      </FilmCard>
      {reference.phase === 'draft' ? null : (
        <View style={styles.section}>
          <AppText variant="title3" accessibilityRole="header">
            Count what {clientName ?? 'you'}
          </AppText>
          {bases.length > 1 ? (
            <SegmentedControl
              options={[
                { value: 'done', label: 'Did' },
                { value: 'planned', label: 'Had planned' },
              ]}
              value={basis}
              onChange={chooseBasis}
            />
          ) : (
            <AppText>{basis === 'done' ? 'Did: the plan of another coach stays private.' : 'Had planned: no week of it is over yet.'}</AppText>
          )}
          <AppText variant="bodySm" color="textSecondary">
            Missed sessions lower what was done. Free sessions are not counted. Figures are weekly averages, so programs of
            different lengths compare fairly.
          </AppText>
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  tabular: { fontVariant: ['tabular-nums'] },
  section: { gap: space[2] },
  card: { padding: CARD_PADDING, gap: space[3] },
  reference: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: space[3],
    paddingHorizontal: CARD_PADDING,
    borderRadius: CARD_RADIUS,
    borderCurve: 'continuous',
  },
  headline: { marginHorizontal: space[1] },
  figures: { flexDirection: 'row', gap: space[3], padding: CARD_PADDING },
  figure: { flex: 1, gap: space[1], alignItems: 'flex-start' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3] },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  change: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: touch.min, paddingVertical: space[1] },
  changeHead: { flexDirection: 'row', alignItems: 'center', gap: space[2], marginBottom: space[1] },
  gripIcon: { width: GRIP_ICON, height: GRIP_ICON, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  trail: { flexDirection: 'row', alignItems: 'flex-end', gap: space[3], padding: CARD_PADDING },
  trailBar: { borderTopLeftRadius: 5, borderTopRightRadius: 7, borderBottomLeftRadius: 2, borderBottomRightRadius: 3, marginVertical: space[1] },
  trailName: { minHeight: 36 },
  cause: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: touch.min },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[1] },
  chart: { flexGrow: 1, gap: space[2] },
  block: { flexBasis: 0, justifyContent: 'flex-start' },
  bars: { height: CHART_HEIGHT, flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  week: { flex: 1, borderTopLeftRadius: 3, borderTopRightRadius: 4, borderBottomLeftRadius: 1, borderBottomRightRadius: 2 },
  baseline: { height: 4, borderRadius: 2, marginTop: space[1], marginBottom: space[2] },
  choices: { paddingVertical: space[1], paddingHorizontal: CARD_PADDING },
  choice: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: touch.workout, paddingVertical: space[2] },
  radio: { width: 24, height: 24, borderRadius: 12 },
});
