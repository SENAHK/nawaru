import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { WeekRings } from '@/components/week-rings';
import { FilmCard } from '@/features/film/parts';
import { formatNumber, formatPercent } from '@/features/stats/format';
import { LoadRatioCard, StatSection, StatTile, TileGrid } from '@/features/stats/stat-blocks';
import { weekPages } from '@/features/today/summary';
import { useToday } from '@/lib/use-today';
import { space } from '@/theme';

import type { ClientDetail } from './client-data';
import { DoneSessionRow, openLog } from './client-parts';
import { sentPrograms } from './compare';
import { ProgramRow, Rows } from './compare-parts';
import { assumedSessions, clientWeek, doneSessions, happened, programResults, ratioOn, type ClientHistory } from './history';
import { NewDraftSheet, programFacts } from './new-draft-sheet';

const PAST_WEEKS = 4;
const AHEAD_WEEKS = 2;

/** This week, load, last session, planned vs done, and the coach's programs. */
export function ClientOverview({ client, onOpenSessions }: { client: ClientDetail; onOpenSessions: () => void }) {
  const { history } = client;
  return (
    <View style={styles.root}>
      {history ? (
        <Training client={client} history={history} onOpenSessions={onOpenSessions} />
      ) : (
        <Card>
          <AppText color="textSecondary">{client.error}</AppText>
        </Card>
      )}
      <Programs client={client} />
    </View>
  );
}

function Training({
  client,
  history,
  onOpenSessions,
}: {
  client: ClientDetail;
  history: ClientHistory;
  onOpenSessions: () => void;
}) {
  const now = useToday();
  const athleteId = client.link.athlete_account_id;
  const [last] = doneSessions(history);
  const results = programResults(history, client.rows, now);
  // Placed on the day they were done, as in Activity; counted in the week they were planned for.
  const weeks = weekPages(
    now,
    history.sessions.map((session) => ({ ...session, scheduledDate: session.date })),
    PAST_WEEKS,
    AHEAD_WEEKS,
  ).map((page) => {
    const week = clientWeek(history, page.monday, now);
    return week.planned > 0
      ? { ...page, count: `${week.done} / ${week.planned} sessions${week.free > 0 ? ` · ${week.free} free` : ''}` }
      : page;
  });

  const openDay = (date: string) => {
    const done = history.sessions.filter((session) => session.date === date && happened(session));
    const only = done.length === 1 ? done[0].workoutId : null;
    if (only) openLog(athleteId, only);
    else onOpenSessions();
  };

  return (
    <>
      <Card>
        <WeekRings weeks={weeks} onPressDay={openDay} />
      </Card>

      <StatSection title="Training load">
        <LoadRatioCard ratio={ratioOn(history, now)} assumedSessions={assumedSessions(history, now)} />
        <Button
          title="See week by week"
          variant="secondary"
          glass={false}
          onPress={() => router.push({ pathname: '/coaching/load', params: { athleteId } })}
        />
      </StatSection>

      <StatSection title="Last session">
        {last ? (
          <>
            <DoneSessionRow athleteId={athleteId} session={last} />
            {last.note ? (
              <Card>
                <AppText variant="label" color="textSecondary">
                  Note from {client.name}
                </AppText>
                <AppText>{last.note}</AppText>
              </Card>
            ) : null}
          </>
        ) : (
          <Card>
            <EmptyState illustration="hold" title="Nothing logged yet" text={`The sessions ${client.name} logs show up here.`} />
          </Card>
        )}
      </StatSection>

      {results.map((result) => (
        <StatSection key={result.enrollmentId} title="Planned vs done">
          <AppText color="textSecondary" style={styles.centered}>
            {result.name} · week {result.week} of {result.totalWeeks}
          </AppText>
          <TileGrid>
            <StatTile
              label="Sessions"
              value={`${result.sessions.done} / ${result.sessions.total}`}
              detail={
                [
                  result.sessions.missed > 0 ? `${result.sessions.missed} missed` : null,
                  result.sessions.upcoming > 0 ? `${result.sessions.upcoming} to come` : null,
                ]
                  .filter(Boolean)
                  .join(' · ') || 'All done'
              }
            />
            <StatTile
              label="Volume"
              value={result.volume.planned > 0 ? formatPercent(result.volume.done / result.volume.planned) : '–'}
              detail={`${formatNumber(result.volume.done)} of ${formatNumber(result.volume.planned)} planned sets so far`}
            />
            {result.targets.total > 0 ? (
              <StatTile
                label="Target loads"
                value={formatPercent(result.targets.hit / result.targets.total)}
                detail={`${result.targets.hit} of ${result.targets.total} reached`}
              />
            ) : null}
          </TileGrid>
        </StatSection>
      ))}
    </>
  );
}

function Programs({ client }: { client: ClientDetail }) {
  const [adding, setAdding] = useState(false);
  const athleteId = client.link.athlete_account_id;
  const programs = sentPrograms(client.rows, useToday());
  return (
    <StatSection title="Programs">
      {programs.length > 0 ? (
        <FilmCard style={styles.programs}>
          <Rows>
            {programs.map(({ id, name, phase, content }) => (
              <ProgramRow
                key={id}
                name={name}
                phase={phase}
                info={programFacts(content)}
                onPress={() => router.push({ pathname: '/coaching/program', params: { athleteId, programId: id } })}
              />
            ))}
          </Rows>
        </FilmCard>
      ) : (
        <EmptyState illustration="chalk" title="No programs yet" text="Programs you write for this client show up here." />
      )}
      <Button
        title="New draft"
        onPress={() =>
          programs.length > 0 ? setAdding(true) : router.push({ pathname: '/coaching/draft', params: { athleteId } })
        }
      />
      <NewDraftSheet
        visible={adding}
        onClose={() => setAdding(false)}
        athleteId={athleteId}
        title={`New draft for ${client.name}`}
        editor={(draftId) => ({ pathname: '/coaching/draft', params: draftId ? { draftId } : { athleteId } })}
        programs={programs}
        drafts={[]}
      />
    </StatSection>
  );
}

const styles = StyleSheet.create({
  root: { gap: space[4] },
  programs: { paddingVertical: space[1] },
  centered: { textAlign: 'center' },
});
