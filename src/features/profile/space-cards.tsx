import { Check } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { AppText } from '@/components/app-text';
import { PressableScale } from '@/components/pressable-scale';
import { getCalendarSessions } from '@/db/queries/schedule';
import { useDbQuery } from '@/db/use-db-version';
import type { AppSpace } from '@/features/coaching/space';
import { CARD_RADIUS } from '@/features/film/parts';
import { addDays, mondayOf } from '@/lib/dates';
import { useToday } from '@/lib/use-today';
import { filmLightColors, radius, space, useTheme } from '@/theme';

import { shownRings, todayText, trainingText, weekColumns, type ClientRing, type DayColumn } from './spaces';
import { useClientRings } from './use-client-rings';

/** Athlete and coach side by side: colour where you are, grey where you are not. */
export function SpaceCards({ current, onChoose }: { current: AppSpace; onChoose: (space: AppSpace) => void }) {
  const today = useToday();
  const monday = mondayOf(today);
  const sessions = useDbQuery(() => getCalendarSessions(monday, addDays(monday, 6)), `space-week-${monday}`);
  const clients = useClientRings();
  return (
    <View style={styles.cards}>
      <SpaceCard name="Athlete" info={todayText(today, sessions)} on={current === 'athlete'} onPress={() => onChoose('athlete')}>
        <WeekArt columns={weekColumns(monday, sessions)} on={current === 'athlete'} />
      </SpaceCard>
      <SpaceCard name="Coach" info={trainingText(clients)} on={current === 'coach'} onPress={() => onChoose('coach')}>
        <ClientsArt clients={clients ?? []} on={current === 'coach'} />
      </SpaceCard>
    </View>
  );
}

type SpaceCardProps = { name: string; info: string; on: boolean; onPress: () => void; children: ReactNode };

function SpaceCard({ name, info, on, onPress, children }: SpaceCardProps) {
  const { colors } = useTheme();
  const { lemon } = useArtColors(on);
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={`${name}, ${info}`}
      accessibilityHint={on ? 'You are here' : `Switches to the ${name.toLowerCase()} space`}
      onPress={onPress}
      style={[styles.card, { backgroundColor: colors.card, borderColor: on ? colors.textPrimary : colors.card }]}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.window, { backgroundColor: on ? lemon : colors.track }]}>
        {children}
      </View>
      <View style={styles.words}>
        <View style={styles.nameRow}>
          <AppText variant="title3" style={styles.flex}>
            {name}
          </AppText>
          {on ? (
            <View style={[styles.check, { backgroundColor: colors.textPrimary }]}>
              <Check size={14} strokeWidth={3.4} color={colors.textInverse} />
            </View>
          ) : null}
        </View>
        <AppText variant="bodySm" color="textSecondary">
          {info}
        </AppText>
      </View>
    </PressableScale>
  );
}

function useArtColors(on: boolean) {
  const { colors, film, categories } = useTheme();
  const ink = film?.ink ?? colors.textPrimary;
  return {
    lemon: film?.lemon ?? colors.accentSubtle,
    line: on ? ink : colors.textSecondary,
    faint: on ? ink : colors.textTertiary,
    print: (category: DayColumn['category']) =>
      on && category ? (film?.prints[category] ?? categories[category].main) : colors.textTertiary,
  };
}

const ART = { width: 150, height: 76 };
const COLUMN = { width: 15, step: 22, min: 18 };
const STUB = 5;

/** The week in cut paper: done in colour, to do in dashes, a stub when nothing was done. */
function WeekArt({ columns, on }: { columns: DayColumn[]; on: boolean }) {
  const { line, faint, print } = useArtColors(on);
  const most = Math.max(1, ...columns.map(({ amount }) => amount));
  const bottom = ART.height - 1;
  return (
    <Svg width={ART.width} height={ART.height}>
      {columns.map(({ date, look, amount, category }, index) => {
        const x = 1 + index * COLUMN.step;
        if (look === 'rest') {
          return <Rect key={date} x={x} y={bottom - STUB} width={COLUMN.width} height={STUB} rx={2} fill={faint} opacity={0.3} />;
        }
        const top = bottom - COLUMN.min - ((ART.height - COLUMN.min - 6) * amount) / most;
        // Slanted one way, then the other: cut by hand.
        const lean = index % 2 === 0 ? 3.5 : -2.5;
        const shape = `M${x} ${bottom}L${x + 0.5} ${top + Math.max(0, lean)}L${x + COLUMN.width} ${top + Math.max(0, -lean)}L${x + COLUMN.width - 0.5} ${bottom}Z`;
        return look === 'done' ? (
          <Path key={date} d={shape} fill={print(category)} />
        ) : (
          <Path key={date} d={shape} fill="none" stroke={line} strokeWidth={1.8} strokeDasharray={[4, 3.5]} strokeLinejoin="round" />
        );
      })}
    </Svg>
  );
}

const RING = 46;
const STROKE = 5;
/** Uneven on purpose, as on a wall. */
const LIFTS = [4, -8, 8];

/** A client each: the ring fills with the sessions done this week. */
function ClientsArt({ clients, on }: { clients: ClientRing[]; on: boolean }) {
  const { rings, more } = shownRings(clients);
  const discs: { key: string; label: string; share: number }[] = [
    ...rings.map(({ id, name, done, planned }) => ({
      key: id,
      label: name.trim().charAt(0).toUpperCase(),
      share: planned > 0 ? Math.min(1, done / planned) : 0,
    })),
    ...(more > 0 ? [{ key: 'more', label: `+${more}`, share: 0 }] : []),
  ];
  const shown = discs.length > 0 ? discs : LIFTS.map((_, index) => ({ key: String(index), label: '', share: 0 }));
  return (
    <View style={styles.rings}>
      {shown.map(({ key, label, share }, index) => (
        <View key={key} style={shown.length > 1 && { transform: [{ translateY: LIFTS[index] }] }}>
          <Ring label={label} share={share} on={on} />
        </View>
      ))}
    </View>
  );
}

function Ring({ label, share, on }: { label: string; share: number; on: boolean }) {
  const { colors, film } = useTheme();
  const { line, faint } = useArtColors(on);
  const r = (RING - STROKE) / 2;
  const length = 2 * Math.PI * r;
  const c = RING / 2;
  // White paper in dark mode too: it lies on lemon.
  const disc = on && film ? { fill: filmLightColors.card, ink: film.ink } : { fill: colors.card, ink: colors.textPrimary };
  return (
    <View style={styles.ring}>
      <Svg width={RING} height={RING} style={StyleSheet.absoluteFill}>
        <Circle cx={c} cy={c} r={r} fill={disc.fill} />
        <Circle cx={c} cy={c} r={r} fill="none" stroke={faint} strokeOpacity={0.25} strokeWidth={STROKE} />
        {share > 0 ? (
          <Circle
            cx={c}
            cy={c}
            r={r}
            fill="none"
            stroke={line}
            strokeWidth={STROKE}
            strokeDasharray={[length * share, length]}
            transform={`rotate(-90 ${c} ${c})`}
          />
        ) : null}
      </Svg>
      <AppText variant="bodyStrong" maxFontSizeMultiplier={1} style={{ color: disc.ink }}>
        {label}
      </AppText>
    </View>
  );
}

/** An account that coaches nobody yet: the way into the coach space. */
export function CoachInvite({ onPress }: { onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel="Coach athletes, Invite clients and write their programs"
      onPress={onPress}
      style={[styles.invite, { backgroundColor: colors.card }]}>
      <View style={styles.flex}>
        <AppText variant="title3">Coach athletes</AppText>
        <AppText variant="bodySm" color="textSecondary">
          Invite clients and write their programs
        </AppText>
      </View>
      <ClientsArt clients={[]} on={false} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  cards: { flexDirection: 'row', gap: space[3] },
  card: { flex: 1, borderRadius: CARD_RADIUS, borderCurve: 'continuous', borderWidth: 2.5, overflow: 'hidden' },
  window: { height: 120, alignItems: 'center', justifyContent: 'center' },
  words: { padding: space[4], paddingTop: space[3], gap: space[1] / 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', minHeight: 26 },
  check: { width: 24, height: 24, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  rings: { flexDirection: 'row', gap: space[1] },
  ring: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  invite: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: space[5],
    paddingHorizontal: space[4],
    borderRadius: CARD_RADIUS,
    borderCurve: 'continuous',
  },
});
