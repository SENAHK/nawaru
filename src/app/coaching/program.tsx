import { router, useLocalSearchParams } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ChoiceChip } from '@/components/choice-chip';
import { IconButton } from '@/components/icon-button';
import { ListItem } from '@/components/list-item';
import { Screen } from '@/components/screen';
import { SectionTitle } from '@/components/section-title';
import { Stepper } from '@/components/stepper';
import { TextField } from '@/components/text-field';
import { showToast } from '@/components/toast';
import { uuidv7 } from '@/db/ids';
import { getCatalogExercises } from '@/db/queries/coaching';
import { listCoachClients, pullClient, pushToClient } from '@/features/coaching/api';
import { startEditing, stopEditing, updateDraft, useEditing } from '@/features/coaching/draft-store';
import {
  canMoveStartDate,
  copyWeekForward,
  DAY_LABELS,
  draftFromRows,
  draftProblems,
  MAX_WEEKS,
  newProgramDraft,
  programRows,
  sessionsOfWeek,
  setWeeks,
  type ExerciseInfo,
} from '@/features/coaching/program-draft';
import { enrollMondays } from '@/features/schedule/schedule';
import { today } from '@/lib/dates';
import { formatDate } from '@/lib/format';
import { programColors, space, useTheme } from '@/theme';

/** Loads a client's program into the draft store, or starts a new one. */
async function load(athleteId: string, programId: string | undefined) {
  const [clients, { rows, logged_enrollments: logged }] = await Promise.all([listCoachClients(), pullClient(athleteId)]);
  const client = clients.find((entry) => entry.athlete_account_id === athleteId && entry.status === 'active');
  if (!client) throw new Error('You no longer coach this client.');
  const link = { coachProfileId: client.coach_profile_id, athleteProfileId: client.athlete_profile_id };
  if (programId) {
    const draft = draftFromRows(programId, rows);
    const canMoveStart = canMoveStartDate(draft, rows, logged);
    startEditing({ athleteId, link, existing: rows, isNew: false, canMoveStart, draft });
    return;
  }
  const used = new Set(rows.filter((row) => row.t === 'enrollment').map((row) => row.r.color));
  const color = programColors.find((candidate) => !used.has(candidate)) ?? programColors[0];
  const { defaultMonday } = enrollMondays(today());
  const draft = newProgramDraft({ id: uuidv7(), enrollmentId: uuidv7() }, defaultMonday, color);
  startEditing({ athleteId, link, existing: rows, isNew: true, canMoveStart: true, draft });
}

// S17 Program editor for a client (docs/screens.md): the simple coach version.
export default function CoachProgramScreen() {
  const { colors } = useTheme();
  const { athleteId, programId } = useLocalSearchParams<{ athleteId: string; programId?: string }>();
  const editing = useEditing();
  const [error, setError] = useState<string | null>(null);
  const [week, setWeek] = useState(1);
  const [saving, setSaving] = useState(false);
  const [{ mondays }] = useState(() => enrollMondays(today()));

  useEffect(() => {
    load(athleteId, programId).catch((failure: unknown) =>
      setError(failure instanceof Error ? failure.message : String(failure)),
    );
    return stopEditing;
  }, [athleteId, programId]);

  if (error) {
    return (
      <Screen scroll title="Program" style={styles.content}>
        <AppText color="danger">{error}</AppText>
        <Button title="Back" variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }
  if (!editing) {
    return (
      <Screen title="Program">
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }

  const { draft, isNew, canMoveStart } = editing;
  // The saved start may be before this week: keep it among the choices.
  const savedStart = editing.existing.find((row) => row.t === 'enrollment' && row.r.id === draft.enrollmentId)?.r.start_date;
  const starts = [...new Set([...mondays, ...(savedStart ? [String(savedStart)] : [])])].sort();
  const shownWeek = Math.min(week, draft.weeks);
  const problems = draftProblems(draft);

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

  const addSession = (day: number) => {
    const id = uuidv7();
    updateDraft((current) => ({
      ...current,
      sessions: [...current.sessions, { id, week: shownWeek, day, name: '', notes: '', items: [] }],
    }));
    router.push({ pathname: '/coaching/session', params: { sessionId: id } });
  };

  const copyForward = () =>
    Alert.alert(
      `Copy week ${shownWeek} to the next weeks?`,
      `Weeks ${shownWeek + 1} to ${draft.weeks} are replaced by a copy of week ${shownWeek}.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Copy', onPress: () => updateDraft((current) => copyWeekForward(current, shownWeek, uuidv7)) },
      ],
    );

  const save = async () => {
    setSaving(true);
    try {
      const catalog = getCatalogExercises();
      const exercises = new Map<string, ExerciseInfo>(
        [...catalog].map(([id, entry]) => [id, { loadOnBodyweight: entry.loadOnBodyweight, unilateral: entry.unilateral }]),
      );
      const rows = programRows(draft, {
        link: editing.link,
        exercises,
        existing: editing.existing,
        now: Date.now(),
        today: today(),
        newId: uuidv7,
      });
      if (rows.length > 0) await pushToClient(editing.athleteId, rows);
      showToast(isNew ? 'Program sent' : 'Program saved');
      router.back();
    } catch (failure) {
      Alert.alert('Could not save', failure instanceof Error ? failure.message : String(failure));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen scroll title={isNew ? 'New program' : 'Edit program'} style={styles.content}>
      <View style={styles.section}>
        <SectionTitle>Program</SectionTitle>
        <Card style={styles.card}>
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
          <View style={styles.line}>
            <AppText color="textSecondary" style={styles.label}>
              Weeks
            </AppText>
            <Stepper
              label="weeks"
              value={draft.weeks}
              min={1}
              max={MAX_WEEKS}
              format={(weeks) => `${weeks} week${weeks === 1 ? '' : 's'}`}
              onChange={changeWeeks}
            />
          </View>
          {canMoveStart ? (
            <View style={styles.gap}>
              <AppText color="textSecondary">Starts on</AppText>
              <View style={styles.chips}>
                {starts.map((monday) => (
                  <ChoiceChip
                    key={monday}
                    label={monday === mondays[0] ? `This week · ${formatDate(monday)}` : formatDate(monday)}
                    selected={draft.startDate === monday}
                    onPress={() => updateDraft((current) => ({ ...current, startDate: monday }))}
                  />
                ))}
              </View>
              {isNew ? null : (
                <AppText variant="bodySm" color="textSecondary">
                  You can change the start until your client logs a session. Every session moves with it.
                </AppText>
              )}
            </View>
          ) : (
            <AppText variant="bodySm" color="textSecondary">
              Started on {formatDate(draft.startDate)}. Sessions already past stay as they are.
            </AppText>
          )}
        </Card>
      </View>

      <View style={styles.section}>
        <SectionTitle>Sessions</SectionTitle>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.weeks}>
          {Array.from({ length: draft.weeks }, (_, index) => index + 1).map((value) => (
            <ChoiceChip key={value} label={`Week ${value}`} selected={value === shownWeek} onPress={() => setWeek(value)} />
          ))}
        </ScrollView>
        <Card style={styles.days}>
          {DAY_LABELS.map((label, index) => {
            const day = index + 1;
            const sessions = sessionsOfWeek(draft, shownWeek).filter((session) => session.day === day);
            return (
              <View key={label} style={styles.day}>
                <View style={styles.dayHeader}>
                  <AppText variant="bodyStrong" style={styles.dayLabel}>
                    {label}
                  </AppText>
                  <IconButton icon={Plus} label={`Add a session on ${label}`} variant="plain" glass={false} onPress={() => addSession(day)} />
                </View>
                {sessions.map((session) => (
                  <ListItem
                    key={session.id}
                    variant="row"
                    title={session.name.trim() || 'Session'}
                    subtitle={`${session.items.length} exercise${session.items.length === 1 ? '' : 's'}`}
                    onPress={() => router.push({ pathname: '/coaching/session', params: { sessionId: session.id } })}
                  />
                ))}
              </View>
            );
          })}
        </Card>
        {shownWeek < draft.weeks ? (
          <Button title={`Copy week ${shownWeek} to the next weeks`} variant="ghost" onPress={copyForward} />
        ) : null}
      </View>

      <View style={styles.section}>
        {problems.map((problem) => (
          <AppText key={problem} variant="bodySm" color="textSecondary">
            {problem}
          </AppText>
        ))}
        <Button
          title={saving ? 'Saving…' : isNew ? 'Send to client' : 'Save changes'}
          size="lg"
          disabled={saving || problems.length > 0}
          onPress={save}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space[6], paddingTop: space[2] },
  section: { gap: space[2] },
  card: { gap: space[4] },
  gap: { gap: space[2] },
  line: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  label: { width: space[16] + space[4] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  weeks: { gap: space[2] },
  days: { gap: space[2] },
  day: { gap: space[1] },
  dayHeader: { flexDirection: 'row', alignItems: 'center' },
  dayLabel: { flex: 1 },
});
