import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ChoiceChip } from '@/components/choice-chip';
import { IconButton } from '@/components/icon-button';
import { ListItem } from '@/components/list-item';
import { SectionTitle } from '@/components/section-title';
import { Stepper } from '@/components/stepper';
import { TextField } from '@/components/text-field';
import { uuidv7 } from '@/db/ids';
import { mondayOf } from '@/lib/dates';
import { formatDate } from '@/lib/format';
import { useToday } from '@/lib/use-today';
import { space } from '@/theme';

import { updateDraft } from './draft-store';
import { copyWeekForward, DAY_LABELS, MAX_WEEKS, sessionsOfWeek, setWeeks, type ProgramDraft } from './program-draft';

type ProgramFormProps = {
  draft: ProgramDraft;
  /** Mondays the program can start on; null once the start is fixed. */
  starts: string[] | null;
  startNote?: string;
};

/** Name, length, start and sessions of the program in the draft store (S17, S17c). */
export function ProgramForm({ draft, starts, startNote }: ProgramFormProps) {
  const [week, setWeek] = useState(1);
  const thisMonday = mondayOf(useToday());
  const shownWeek = Math.min(week, draft.weeks);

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

  return (
    <>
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
          {starts ? (
            <View style={styles.gap}>
              <AppText color="textSecondary">Starts on</AppText>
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
    </>
  );
}

const styles = StyleSheet.create({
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
