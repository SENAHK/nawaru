import { Host, Switch } from '@expo/ui';
import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useMemo, useState, type ReactNode } from 'react';
import { Alert, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { ChoiceChip } from '@/components/choice-chip';
import { PressableScale } from '@/components/pressable-scale';
import { Sheet } from '@/components/sheet';
import { Stepper } from '@/components/stepper';
import { TextField } from '@/components/text-field';
import { uuidv7 } from '@/db/ids';
import { getCatalogExercises } from '@/db/queries/coaching';
import { CutBar } from '@/features/film/cut-bar';
import { CARD_RADIUS, Chevron, FilmCard, Mono } from '@/features/film/parts';
import { effectiveSets } from '@/features/stats/metrics';
import { mondayOf } from '@/lib/dates';
import { formatDate, formatShortDate } from '@/lib/format';
import { useToday } from '@/lib/use-today';
import { space, touch, useTheme } from '@/theme';

import { plural } from './client-parts';
import { plannedWeeks } from './compare';
import { useCompareColors } from './compare-parts';
import { updateDraft } from './draft-store';
import {
  copyWeekForward,
  DAY_LABELS,
  isDeloadWeek,
  MAX_WEEKS,
  sessionsOfWeek,
  setDeloadWeek,
  setWeeks,
  type ProgramDraft,
} from './program-draft';

type ProgramFormProps = {
  draft: ProgramDraft;
  /** Who it is for: starts the line under the name. Undefined when athletes write their own. */
  clientName?: string | null;
  /** Mondays the program can start on; null once the start is fixed. */
  starts: string[] | null;
  startNote?: string;
  /** More settings at the end of the sheet. */
  children?: ReactNode;
};

/** The plan of the program in the draft store (S9, S17, S17c): its settings in a sheet, then its weeks and sessions. */
export function ProgramForm({ draft, clientName, starts, startNote, children }: ProgramFormProps) {
  const [settings, setSettings] = useState(false);
  const length = `${plural(draft.weeks, 'week')} from ${formatShortDate(draft.startDate)}`;
  const facts = clientName === undefined ? length : `${clientName ?? 'No client yet'}, ${length}`;
  return (
    <>
      <EditCard title={draft.name.trim() || 'Untitled program'} info={facts} onPress={() => setSettings(true)} />
      <Sheet visible={settings} title="Program" onClose={() => setSettings(false)}>
        <Settings draft={draft} starts={starts} startNote={startNote} />
        {children}
      </Sheet>
      <Weeks draft={draft} own={clientName === undefined} />
    </>
  );
}

/** What is being edited, and the way to its settings. */
export function EditCard({ title, info, onPress }: { title: string; info: string; onPress: () => void }) {
  return (
    <FilmCard onPress={onPress} accessibilityLabel={`${title}, ${info}. Edit`} style={styles.editCard}>
      <View style={styles.flex}>
        <AppText variant="title3" numberOfLines={2}>
          {title}
        </AppText>
        <AppText variant="bodySm" color="textSecondary">
          {info}
        </AppText>
      </View>
      <AppText variant="bodySm" color="textSecondary">
        Edit
      </AppText>
      <Chevron />
    </FilmCard>
  );
}

function Settings({ draft, starts, startNote }: Pick<ProgramFormProps, 'draft' | 'starts' | 'startNote'>) {
  const thisMonday = mondayOf(useToday());

  const changeWeeks = (weeks: number) => {
    const dropped = draft.sessions.filter((session) => session.week > weeks).length;
    if (dropped === 0) {
      updateDraft((current) => setWeeks(current, weeks));
      return;
    }
    Alert.alert(`Remove week ${weeks + 1}${draft.weeks > weeks + 1 ? ` to ${draft.weeks}` : ''}?`, `${dropped} session${dropped === 1 ? '' : 's'} will be removed.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => updateDraft((current) => setWeeks(current, weeks)) },
    ]);
  };

  return (
    <>
      <TextField
        value={draft.name}
        onChangeText={(name) => updateDraft((current) => ({ ...current, name }))}
        placeholder="Name"
        autoCapitalize="sentences"
      />
      <TextField
        value={draft.description}
        onChangeText={(description) => updateDraft((current) => ({ ...current, description }))}
        placeholder="Description (optional)"
        multiline
      />
      <View style={styles.gap}>
        <AppText variant="bodyStrong">Length</AppText>
        <View style={styles.stepper}>
          <Stepper
            label="weeks"
            value={draft.weeks}
            min={1}
            max={MAX_WEEKS}
            format={(weeks) => plural(weeks, 'week')}
            onChange={changeWeeks}
          />
        </View>
      </View>
      {starts ? (
        <View style={styles.gap}>
          <AppText variant="bodyStrong">Starts on</AppText>
          <View style={styles.chips}>
            {starts.map((monday) => (
              <ChoiceChip
                key={monday}
                label={monday === thisMonday ? `This week · ${formatDate(monday)}` : formatDate(monday)}
                selected={draft.startDate === monday}
                onPress={() => updateDraft((current) => ({ ...current, startDate: monday }))}
              />
            ))}
          </View>
          {startNote ? (
            <AppText variant="bodySm" color="textSecondary">
              {startNote}
            </AppText>
          ) : null}
        </View>
      ) : (
        <AppText variant="bodySm" color="textSecondary">
          Started on {formatDate(draft.startDate)}. Sessions already past stay as they are.
        </AppText>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Weeks and sessions

const WEEK_BAR = 34;
/** More weeks than this scroll sideways. */
const WEEKS_IN_ROW = 4;

function Weeks({ draft, own }: { draft: ProgramDraft; own: boolean }) {
  const { colors } = useTheme();
  const { added, onAdded, off } = useCompareColors();
  const { width } = useWindowDimensions();
  const [week, setWeek] = useState(1);
  const catalog = useMemo(() => getCatalogExercises(), []);
  const planned = useMemo(() => plannedWeeks(draft, catalog), [draft, catalog]);
  const totals = planned.map((logs) => Math.round(logs.reduce((sum, log) => sum + effectiveSets(log), 0)));
  const most = Math.max(1, ...totals);
  const shown = Math.min(week, draft.weeks);
  const sessions = sessionsOfWeek(draft, shown);
  // The logs of a week follow the items of its sessions, under the same ids.
  const sets = new Map(planned[shown - 1].map((log) => [log.id, effectiveSets(log)]));

  const addSession = () => {
    const id = uuidv7();
    const taken = new Set(sessions.map((session) => session.day));
    const day = [1, 2, 3, 4, 5, 6, 7].find((value) => !taken.has(value)) ?? 1;
    updateDraft((current) => ({
      ...current,
      sessions: [...current.sessions, { id, week: shown, day, name: '', notes: '', items: [] }],
    }));
    router.push({ pathname: '/coaching/session', params: { sessionId: id } });
  };

  const copyForward = () =>
    Alert.alert(
      `Copy week ${shown} to the next weeks?`,
      `${draft.weeks === shown + 1 ? `Week ${draft.weeks} is` : `Weeks ${shown + 1} to ${draft.weeks} are`} replaced by a copy of week ${shown}.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Copy', onPress: () => updateDraft((current) => copyWeekForward(current, shown, uuidv7)) },
      ],
    );

  const inRow = Math.min(WEEKS_IN_ROW, Math.max(2, draft.weeks));
  const weekWidth = (width - 2 * space[4] - (inRow - 1) * space[2]) / inRow;

  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.weeks}>
        {totals.map((total, index) => {
          const selected = index + 1 === shown;
          const deload = isDeloadWeek(draft, index + 1);
          return (
            <PressableScale
              key={index}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={`Week ${index + 1}, ${plural(total, 'set')}${deload ? ', deload' : ''}`}
              onPress={() => setWeek(index + 1)}
              style={[styles.week, { width: weekWidth, backgroundColor: selected ? colors.textPrimary : colors.card }]}>
              <View style={[styles.weekBar, { height: Math.max(3, (WEEK_BAR * total) / most), backgroundColor: selected ? added : off }, selected && { borderColor: onAdded, borderWidth: 1 }]} />
              <AppText variant="bodyStrong" color={selected ? 'textInverse' : 'textPrimary'}>
                W{index + 1}
              </AppText>
              <AppText variant="caption" color={selected ? 'textInverse' : 'textSecondary'}>
                {plural(total, 'set')}
              </AppText>
              {/* An empty line on the other weeks keeps the bars on one level. */}
              {draft.deloadWeeks?.length ? (
                <AppText variant="caption" numberOfLines={1} color={selected ? 'textInverse' : 'textPrimary'}>
                  {deload ? 'Deload' : ' '}
                </AppText>
              ) : null}
            </PressableScale>
          );
        })}
      </ScrollView>

      <View style={styles.section}>
        <View style={styles.weekHead}>
          <AppText variant="title2" accessibilityRole="header">
            Week {shown}
          </AppText>
          {shown < draft.weeks && sessions.length > 0 ? <Button title="Copy to next weeks" variant="ghost" onPress={copyForward} /> : null}
        </View>
        <DeloadToggle
          value={isDeloadWeek(draft, shown)}
          note={own ? 'A reminder on your sessions. It changes nothing in the plan.' : 'Your client sees it on their sessions. It changes nothing in the plan.'}
          onChange={(deload) => updateDraft((current) => setDeloadWeek(current, shown, deload))}
        />
        {sessions.map((session) => {
          const pieces = session.items.flatMap((item) => {
            const exercise = catalog.get(item.exerciseId);
            return exercise ? [{ category: exercise.category, amount: sets.get(item.id) ?? 0 }] : [];
          });
          return (
            <SessionCard
              key={session.id}
              day={DAY_LABELS[session.day - 1]}
              name={session.name.trim() || 'Session'}
              exercises={session.items.length}
              pieces={pieces}
              seed={session.id}
              width={width - 2 * (space[4] + space[5])}
              onPress={() => router.push({ pathname: '/coaching/session', params: { sessionId: session.id } })}
            />
          );
        })}
        <AddRow title="Add a session" onPress={addSession} />
      </View>
    </>
  );
}

function DeloadToggle({ value, note, onChange }: { value: boolean; note: string; onChange: (value: boolean) => void }) {
  const { colors, scheme } = useTheme();
  return (
    <FilmCard style={styles.deload}>
      <View style={styles.flex}>
        <AppText variant="bodyStrong">Deload week</AppText>
        <AppText variant="bodySm" color="textSecondary">
          {note}
        </AppText>
      </View>
      <Host matchContents seedColor={colors.accent} colorScheme={scheme}>
        <Switch value={value} onValueChange={onChange} />
      </Host>
    </FilmCard>
  );
}

type SessionCardProps = {
  day: string;
  name: string;
  exercises: number;
  pieces: { category: keyof ReturnType<typeof useTheme>['categories']; amount: number }[];
  seed: string;
  width: number;
  onPress: () => void;
};

function SessionCard({ day, name, exercises, pieces, seed, width, onPress }: SessionCardProps) {
  const { film, categories } = useTheme();
  const total = Math.round(pieces.reduce((sum, { amount }) => sum + amount, 0));
  const filled = pieces.filter(({ amount }) => amount > 0);
  const info = exercises === 0 ? 'No exercise yet' : `${plural(exercises, 'exercise')} · ${plural(total, 'set')}`;
  return (
    <FilmCard onPress={onPress} accessibilityLabel={`${day}, ${name}, ${info}`} style={styles.session}>
      <View style={styles.sessionHead}>
        <Mono strong color="textSecondary" size={14} style={styles.day}>
          {day}
        </Mono>
        <AppText variant="title3" numberOfLines={1} style={styles.flex}>
          {name}
        </AppText>
        <Chevron />
      </View>
      {filled.length > 0 ? (
        <CutBar
          pieces={filled.map(({ category, amount }) => ({ amount, color: film?.prints[category] ?? categories[category].main, look: 'done' }))}
          width={width}
          height={16}
          seed={seed}
        />
      ) : null}
      <AppText variant="bodySm" color="textSecondary">
        {info}
      </AppText>
    </FilmCard>
  );
}

/** Dashed row that adds something at the end of a list. */
export function AddRow({ title, onPress }: { title: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <PressableScale accessibilityRole="button" onPress={onPress} style={[styles.add, { borderColor: colors.textSecondary }]}>
      <Plus size={20} strokeWidth={2.2} color={colors.textPrimary} />
      <AppText variant="bodyStrong">{title}</AppText>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: space[2] },
  gap: { gap: space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  stepper: { flexDirection: 'row' },
  editCard: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingVertical: space[3] },
  bleed: { marginHorizontal: -space[4], flexGrow: 0 },
  weeks: { gap: space[2], paddingHorizontal: space[4] },
  week: {
    minHeight: 96,
    paddingVertical: space[2],
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: space[1] / 2,
    borderRadius: 18,
    borderCurve: 'continuous',
  },
  weekBar: { width: 26, borderTopLeftRadius: 3, borderTopRightRadius: 4, borderBottomLeftRadius: 1, borderBottomRightRadius: 2 },
  weekHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: touch.min, marginLeft: space[1] },
  deload: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[3] },
  session: { gap: space[2] },
  sessionHead: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  day: { width: 36 },
  add: {
    minHeight: touch.workout,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: CARD_RADIUS,
    borderCurve: 'continuous',
  },
});
