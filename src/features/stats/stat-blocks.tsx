import { CircleAlert, CircleCheck, CircleMinus, TriangleAlert, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { SectionTitle } from '@/components/section-title';
import { SegmentedControl } from '@/components/segmented-control';
import type { Distribution } from '@/db/queries/stats';
import type { FingerCount, GripType } from '@/db/enums';
import { formatAddedLoad, formatShortDate } from '@/lib/format';
import type { BoulderGradeSystem } from '@/lib/grades';
import { fingerCountLabels, gripTypeLabels } from '@/lib/labels';
import { radius, size, space, useTheme } from '@/theme';

import { formatHangTime, formatMinutes, formatNumber, formatPercent, formatTonnage } from './format';
import {
  DEFAULT_RPE,
  gradeLabel,
  perWeek,
  type LoadRatio,
  type LoadZone,
  type ReferenceChange,
  type Share,
  type WeekStats,
} from './metrics';

export function StatSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <SectionTitle>{title}</SectionTitle>
      {children}
    </View>
  );
}

/** A key figure with its label above and a detail line below. */
export function StatTile({ label, value, detail }: { label: string; value: string; detail?: string | null }) {
  return (
    <Card style={styles.tile}>
      <AppText variant="label" color="textSecondary">
        {label}
      </AppText>
      <AppText variant="metric" numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </AppText>
      {detail ? (
        <AppText variant="bodySm" color="textSecondary">
          {detail}
        </AppText>
      ) : null}
    </Card>
  );
}

export function TileGrid({ children }: { children: React.ReactNode }) {
  return <View style={styles.grid}>{children}</View>;
}

const LIST_LIMIT = 6;

/** Horizontal bars, largest first: a label and its value above each bar. */
export function BarList({
  items,
  format,
  color,
}: {
  items: Share[];
  format: (value: number) => string;
  color?: string;
}) {
  const { colors } = useTheme();
  const [all, setAll] = useState(false);
  const max = Math.max(...items.map((item) => item.value), 0);
  const shown = all ? items : items.slice(0, LIST_LIMIT);
  return (
    <View style={styles.list}>
      {shown.map((item) => (
        <View key={item.key} accessible accessibilityLabel={`${item.label}: ${format(item.value)}`} style={styles.listItem}>
          <View style={styles.listLine}>
            <AppText style={styles.flex} numberOfLines={1}>
              {item.label}
            </AppText>
            <AppText variant="bodyStrong">{format(item.value)}</AppText>
          </View>
          <View style={[styles.track, { backgroundColor: colors.track }]}>
            <View
              style={[
                styles.fill,
                { width: `${max > 0 ? Math.max(2, (item.value / max) * 100) : 0}%`, backgroundColor: color ?? colors.accent },
              ]}
            />
          </View>
        </View>
      ))}
      {items.length > LIST_LIMIT ? (
        <Button title={all ? 'Show less' : `Show all ${items.length}`} variant="ghost" onPress={() => setAll((value) => !value)} />
      ) : null}
    </View>
  );
}

export const zoneInfo: Record<LoadZone, { label: string; text: string; icon: LucideIcon }> = {
  low: { label: 'Low', text: 'Training less than usual: fine for a deload, fitness fades if it lasts.', icon: CircleMinus },
  optimal: { label: 'Optimal', text: 'Load in line with what you are used to.', icon: CircleCheck },
  caution: { label: 'Caution', text: 'Load rising fast. Watch your fingers and recovery.', icon: CircleAlert },
  high: { label: 'High risk', text: 'Much more than usual: the injury risk goes up. Consider easing off.', icon: TriangleAlert },
};

const RATIO_MAX = 2;
const zoneBounds: { zone: LoadZone; from: number; to: number }[] = [
  { zone: 'low', from: 0, to: 0.8 },
  { zone: 'optimal', from: 0.8, to: 1.3 },
  { zone: 'caution', from: 1.3, to: 1.5 },
  { zone: 'high', from: 1.5, to: RATIO_MAX },
];

/** Colour of each load zone, always shown with its icon and word. */
export function useZoneColors(): Record<LoadZone, string> {
  const { colors, categories } = useTheme();
  return {
    low: colors.info,
    optimal: colors.success,
    caution: categories.conditioning.main,
    high: colors.danger,
  };
}

/** Acute : chronic workload ratio, with its zone given by an icon and a word, never colour alone. */
export function LoadRatioCard({ ratio, assumedSessions }: { ratio: LoadRatio; assumedSessions: number }) {
  const { colors } = useTheme();
  const zoneColor = useZoneColors();

  return (
    <Card glow style={styles.ratio}>
      <AppText variant="label" color="textSecondary">
        Acute : chronic load
      </AppText>
      {ratio.ratio == null || ratio.zone == null ? (
        <>
          <AppText variant="title3">Not enough history</AppText>
          <AppText variant="bodySm" color="textSecondary">
            The ratio needs three weeks of logged sessions.
          </AppText>
        </>
      ) : (
        <>
          <View style={styles.ratioLine}>
            <AppText variant="metric">{ratio.ratio.toFixed(2)}</AppText>
            <View style={styles.zone}>
              {(() => {
                const Icon = zoneInfo[ratio.zone].icon;
                return <Icon size={size.icon.md} strokeWidth={size.iconStroke} color={zoneColor[ratio.zone]} />;
              })()}
              <AppText variant="bodyStrong">{zoneInfo[ratio.zone].label}</AppText>
            </View>
          </View>
          {/* Gauge: the four zones, a marker on the ratio. */}
          <View accessibilityElementsHidden style={styles.gauge}>
            {zoneBounds.map((bound) => (
              <View
                key={bound.zone}
                style={[
                  styles.gaugeZone,
                  {
                    flex: bound.to - bound.from,
                    backgroundColor: zoneColor[bound.zone],
                    opacity: bound.zone === ratio.zone ? 1 : 0.3,
                  },
                ]}
              />
            ))}
            <View
              style={[
                styles.marker,
                { left: `${(Math.min(ratio.ratio, RATIO_MAX) / RATIO_MAX) * 100}%`, backgroundColor: colors.textPrimary, borderColor: colors.card },
              ]}
            />
          </View>
          <AppText variant="bodySm" color="textSecondary">
            {zoneInfo[ratio.zone].text}
          </AppText>
        </>
      )}
      <AppText variant="caption" color="textSecondary">
        Last 7 days {formatNumber(ratio.acute)} · weekly average over 4 weeks {formatNumber(ratio.chronic)}
        {assumedSessions > 0
          ? `. ${assumedSessions} ${assumedSessions === 1 ? 'session' : 'sessions'} without effort count as RPE ${DEFAULT_RPE}.`
          : '.'}
      </AppText>
    </Card>
  );
}

type TotalsProps = {
  data: Pick<Distribution, 'totals'>;
  bodyweightKg: number | null;
  gradeSystem: BoulderGradeSystem;
  /** False for a plan: no session load before sessions happen. */
  showSessions: boolean;
};

/** Volume and intensity per family of exercise. */
export function FamilyTiles({ data, bodyweightKg, gradeSystem, showSessions }: TotalsProps) {
  const { fingers, strength, climbing, sessions } = data.totals;
  const tiles: React.ReactNode[] = [];
  if (showSessions && sessions.count > 0) {
    tiles.push(
      <StatTile
        key="sessions"
        label="Session load"
        value={formatNumber(sessions.load)}
        detail={[
          `${sessions.count} ${sessions.count === 1 ? 'session' : 'sessions'}`,
          formatMinutes(sessions.minutes),
          sessions.avgRpe != null ? `RPE ${formatNumber(Math.round(sessions.avgRpe * 10) / 10)}` : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      />,
    );
  }
  if (fingers.hangSeconds > 0 || fingers.sets > 0) {
    tiles.push(
      <StatTile
        key="fingers"
        label="Hang time"
        value={formatHangTime(fingers.hangSeconds)}
        detail={[
          `${formatNumber(fingers.sets)} sets`,
          fingers.avgLoadKg != null ? `avg ${formatAddedLoad(Math.round(fingers.avgLoadKg * 10) / 10)}` : null,
          fingers.avgPercentBw != null && bodyweightKg != null ? `${fingers.avgPercentBw}% BW` : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      />,
    );
  }
  if (strength.sets > 0) {
    tiles.push(
      <StatTile
        key="strength"
        label="Strength reps"
        value={formatNumber(strength.reps)}
        detail={[
          `${formatNumber(strength.sets)} sets`,
          strength.tonnageKg != null ? formatTonnage(strength.tonnageKg) : null,
          strength.avgRpe != null ? `RPE ${formatNumber(Math.round(strength.avgRpe * 10) / 10)}` : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      />,
    );
  }
  if (climbing.climbs > 0) {
    tiles.push(
      <StatTile
        key="climbing"
        label="Climbs"
        value={formatNumber(climbing.climbs)}
        detail={[
          showSessions ? `${climbing.sent} sent` : null,
          climbing.avgGrade != null ? `avg ${gradeLabel(climbing.avgGrade, gradeSystem)}` : null,
          climbing.maxGrade != null ? `max ${gradeLabel(climbing.maxGrade, gradeSystem)}` : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      />,
    );
  }
  if (tiles.length === 0) return null;
  return <TileGrid>{tiles}</TileGrid>;
}

export type DistributionPeriod = 'average' | 'week' | 'total';

/**
 * Muscles, grips and failures: the distribution blocks shared by Progress and
 * a program. Muscles and grips read as a weekly average, the week selected in
 * the weekly chart, or the total; failures are always the total.
 */
export function DistributionSections({
  data,
  planned,
  weeks,
  selectedWeek,
  weekLabel,
  elapsedWeeks,
  weekPicker,
}: {
  data: Distribution;
  /** Figures of a plan: no failures. */
  planned: boolean;
  weeks: WeekStats[];
  /** Index of the week selected in the weekly chart. */
  selectedWeek: number;
  /** Short name of that week: "W3", "7 Dec". */
  weekLabel: string;
  /** Weeks the total covers, for the average. */
  elapsedWeeks: number;
  /** Picks the week here when no weekly chart is on the screen; shown with the week period. */
  weekPicker?: React.ReactNode;
}) {
  const { categories } = useTheme();
  const [period, setPeriod] = useState<DistributionPeriod>('average');
  const week = weeks[Math.max(0, Math.min(selectedWeek, weeks.length - 1))];
  const source =
    period === 'week' && week
      ? { muscles: week.muscles, grips: week.grips }
      : period === 'average'
        ? {
            muscles: perWeek(data.muscles, elapsedWeeks),
            grips: { grips: perWeek(data.grips.grips, elapsedWeeks), fingers: perWeek(data.grips.fingers, elapsedWeeks) },
          }
        : { muscles: data.muscles, grips: data.grips };
  const { grips, fingers } = source.grips;
  const hasMuscles = data.muscles.length > 0;
  const hasGrips = data.grips.grips.length > 0 || data.grips.fingers.length > 0;
  const periodText =
    period === 'average'
      ? `Weekly average over ${elapsedWeeks} ${elapsedWeeks === 1 ? 'week' : 'weeks'}`
      : period === 'week'
        ? weekPicker
          ? weekLabel
          : `${weekLabel}: the week selected in the chart`
        : `Total over ${elapsedWeeks} ${elapsedWeeks === 1 ? 'week' : 'weeks'}`;
  const selector =
    hasMuscles || hasGrips ? (
      <SegmentedControl
        options={[
          { value: 'average', label: 'Per week' },
          { value: 'week', label: weekPicker ? 'One week' : weekLabel },
          { value: 'total', label: 'Total' },
        ]}
        value={period}
        onChange={setPeriod}
      />
    ) : null;
  const controls = (
    <>
      {selector}
      {period === 'week' ? weekPicker : null}
    </>
  );
  const nothing = (
    <AppText color="textSecondary" style={styles.centered}>
      Nothing that week.
    </AppText>
  );

  return (
    <>
      {hasMuscles ? (
        <StatSection title="Muscles">
          {controls}
          <Card>
            {source.muscles.length > 0 ? (
              <BarList items={source.muscles} format={(value) => `${formatNumber(value)} sets`} />
            ) : (
              nothing
            )}
          </Card>
          <AppText variant="caption" color="textSecondary" style={styles.centered}>
            {periodText}. Effective sets: a main muscle counts the whole set, a secondary one half.
          </AppText>
        </StatSection>
      ) : null}

      {hasGrips ? (
        <StatSection title="Grips">
          {hasMuscles ? null : controls}
          <Card style={styles.cardGap}>
            {grips.length === 0 && fingers.length === 0 ? nothing : null}
            {grips.length > 0 ? (
              <BarList
                items={grips.map((item) => ({ ...item, label: gripTypeLabels[item.key as GripType] ?? item.key }))}
                format={formatHangTime}
                color={categories.fingers.main}
              />
            ) : null}
            {fingers.length > 1 ? (
              <BarList
                items={fingers.map((item) => ({ ...item, label: fingerCountLabels[item.key as FingerCount] ?? item.key }))}
                format={formatHangTime}
                color={categories.fingers.main}
              />
            ) : null}
          </Card>
          <AppText variant="caption" color="textSecondary" style={styles.centered}>
            {periodText}. Time under tension per grip{fingers.length > 1 ? ' and per finger count' : ''}.
          </AppText>
        </StatSection>
      ) : null}

      {!planned && data.failures.total > 0 ? (
        <StatSection title="Failed sets">
          <Card style={styles.cardGap}>
            <AppText>
              <AppText variant="bodyStrong">{formatPercent(data.failures.rate ?? 0)}</AppText> of sets failed (
              {data.failures.fails} / {data.failures.total})
            </AppText>
            {data.failures.exercises.length > 0 ? (
              <BarList
                items={data.failures.exercises.map((row) => ({
                  key: row.exerciseId,
                  label: `${row.name} · ${row.fails} / ${row.total}`,
                  value: row.fails / row.total,
                }))}
                format={formatPercent}
                color={categories.strength.main}
              />
            ) : (
              <AppText color="textSecondary">No failed set.</AppText>
            )}
          </Card>
        </StatSection>
      ) : null}
    </>
  );
}

/** Test results at the start and at the end of a period. */
export function ReferenceChanges({ changes, bodyweightKg }: { changes: ReferenceChange[]; bodyweightKg: number | null }) {
  const { colors } = useTheme();
  return (
    <Card style={styles.cardGap}>
      {changes.map((change) => (
        <View key={change.key} style={styles.change}>
          <View style={styles.flex}>
            <AppText variant="bodyStrong">{change.exerciseName}</AppText>
            <AppText variant="bodySm" color="textSecondary">
              {change.label} · {formatShortDate(change.before.date)} → {formatShortDate(change.after.date)}
            </AppText>
          </View>
          <View style={styles.changeRight}>
            <AppText variant="bodySm" color="textSecondary">
              {formatAddedLoad(change.before.kg)} → {formatAddedLoad(change.after.kg)}
            </AppText>
            <AppText variant="bodyStrong" style={{ color: change.changeKg >= 0 ? colors.success : colors.danger }}>
              {change.changeKg >= 0 ? '+' : '−'}
              {formatNumber(Math.abs(change.changeKg))} kg
              {bodyweightKg != null
                ? ` · ${change.changeKg >= 0 ? '+' : '−'}${Math.abs(Math.round((change.changeKg / bodyweightKg) * 100))}% BW`
                : ''}
            </AppText>
          </View>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  section: { gap: space[3] },
  centered: { textAlign: 'center' },
  flex: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3] },
  tile: { flexGrow: 1, flexBasis: '45%', gap: space[1] },
  list: { gap: space[3] },
  listItem: { gap: space[1] },
  listLine: { flexDirection: 'row', alignItems: 'baseline', gap: space[2] },
  track: { height: space[2], borderRadius: radius.full, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.full },
  cardGap: { gap: space[4] },
  ratio: { gap: space[2] },
  ratioLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  zone: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  gauge: { flexDirection: 'row', height: space[2], gap: 2, marginVertical: space[2] },
  gaugeZone: { borderRadius: radius.full },
  marker: {
    position: 'absolute',
    top: -space[1],
    width: space[4],
    height: space[4],
    marginLeft: -space[2],
    borderRadius: radius.full,
    borderWidth: 2,
  },
  change: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  changeRight: { alignItems: 'flex-end' },
});
