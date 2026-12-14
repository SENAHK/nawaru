import { ArrowUpRight, ChevronDown, ChevronRight, CircleCheck, Layers, TriangleAlert, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Card } from '@/components/card';
import { border, radius, size, space, touch, useTheme } from '@/theme';

import type { Pyramid, PyramidProfile, PyramidTier } from './pyramid';

const LABEL_WIDTH = space[10];
const COUNT_WIDTH = space[16];
const BAR_HEIGHT = space[6];

/**
 * One row per level, the max on top: a centred outline as wide as the target
 * of the level, filled with the boulders sent. Count and what is missing on the right.
 */
export function PyramidBars({ tiers, goalOnTop = false }: { tiers: PyramidTier[]; goalOnTop?: boolean }) {
  const { colors, categories } = useTheme();
  const base = tiers.at(-1)?.target ?? 1;
  return (
    <View style={styles.bars}>
      {tiers.map((tier, index) => {
        const goal = goalOnTop && index === 0;
        const fill = Math.min(tier.sent, tier.target) / tier.target;
        return (
          <View
            key={tier.level}
            accessible
            accessibilityLabel={`${tier.label}: ${tier.sent} of ${tier.target}${tier.missing > 0 ? `, ${tier.missing} more` : ', full'}`}
            style={styles.row}>
            <AppText variant="bodyStrong" style={styles.label}>
              {tier.label}
            </AppText>
            <View style={styles.barArea}>
              <View
                style={[
                  styles.outline,
                  {
                    width: `${(tier.target / base) * 100}%`,
                    borderColor: colors.trackStrong,
                    backgroundColor: colors.track,
                    borderStyle: goal ? 'dashed' : 'solid',
                  },
                ]}>
                {fill > 0 ? (
                  <View style={[styles.fill, { width: `${fill * 100}%`, backgroundColor: categories.climbing.main }]} />
                ) : null}
              </View>
            </View>
            <View style={styles.count}>
              <AppText variant="bodyStrong">
                {tier.sent} / {tier.target}
              </AppText>
              <AppText variant="caption" color={tier.missing > 0 ? 'textSecondary' : 'success'}>
                {goal ? 'Goal' : tier.missing > 0 ? `${tier.missing} more` : 'Full'}
              </AppText>
            </View>
          </View>
        );
      })}
    </View>
  );
}

export const pyramidProfiles: Record<PyramidProfile, { label: string; icon: LucideIcon }> = {
  balanced: { label: 'Balanced', icon: CircleCheck },
  peak: { label: 'Peak', icon: TriangleAlert },
  plateau: { label: 'Plateau', icon: ArrowUpRight },
  building: { label: 'Building', icon: Layers },
};

function verdict(pyramid: Pyramid): string {
  const [top, ...lower] = pyramid.tiers;
  const nextTop = pyramid.next[0]?.label;
  switch (pyramid.profile) {
    case 'balanced':
      return nextTop ? `Every level is full: ready to aim for ${nextTop}.` : 'Every level is full.';
    case 'peak': {
      const weakest = lower.reduce((low, tier) => (tier.sent / tier.target < low.sent / low.target ? tier : low));
      return `Your ${top.label} rests on a narrow base. Consolidate ${weakest.label} before pushing higher.`;
    }
    case 'plateau':
      return `Wide base, but ${pyramid.attemptsAbove} ${pyramid.attemptsAbove === 1 ? 'attempt' : 'attempts'} above ${top.label} over the period: you can probably go higher, try harder boulders.`;
    case 'building': {
      const missing = lower.reduce((sum, tier) => sum + tier.missing, 0);
      return `${missing} more ${missing === 1 ? 'boulder' : 'boulders'} to fill this pyramid.`;
    }
  }
}

/** Profile of the pyramid, given by an icon and a word, with what to do next. */
export function PyramidVerdict({ pyramid }: { pyramid: Pyramid }) {
  const { colors, categories } = useTheme();
  const tone: Record<PyramidProfile, string> = {
    balanced: colors.success,
    peak: categories.conditioning.main,
    plateau: colors.info,
    building: colors.textSecondary,
  };
  const { label, icon: Icon } = pyramidProfiles[pyramid.profile];
  return (
    <View style={styles.verdict}>
      <View style={styles.verdictTitle}>
        <Icon size={size.icon.md} strokeWidth={size.iconStroke} color={tone[pyramid.profile]} />
        <AppText variant="bodyStrong">{label}</AppText>
      </View>
      <AppText color="textSecondary">{verdict(pyramid)}</AppText>
    </View>
  );
}

/** The pyramid of the boulders sent, its profile, and the next pyramid folded under it. */
export function PyramidCard({ pyramid }: { pyramid: Pyramid }) {
  const { colors } = useTheme();
  const [nextOpen, setNextOpen] = useState(false);
  const nextTop = pyramid.next[0];
  return (
    <>
      <Card style={styles.card}>
        <PyramidBars tiers={pyramid.tiers} />
        <View style={[styles.divider, { backgroundColor: colors.border }]} />
        <PyramidVerdict pyramid={pyramid} />
      </Card>
      {nextTop ? (
        <Card style={styles.card}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: nextOpen }}
            onPress={() => setNextOpen((open) => !open)}
            style={styles.nextHeader}>
            <AppText variant="bodyStrong" style={styles.flex}>
              Next pyramid: {nextTop.label}
            </AppText>
            {nextOpen ? (
              <ChevronDown size={size.icon.md} strokeWidth={size.iconStroke} color={colors.textSecondary} />
            ) : (
              <ChevronRight size={size.icon.md} strokeWidth={size.iconStroke} color={colors.textSecondary} />
            )}
          </Pressable>
          {nextOpen ? (
            <>
              <PyramidBars tiers={pyramid.next} goalOnTop />
              <AppText variant="bodySm" color="textSecondary">
                Fill the levels below before working {nextTop.label} seriously.
              </AppText>
            </>
          ) : null}
        </Card>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: space[4] },
  flex: { flex: 1 },
  bars: { gap: space[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  label: { width: LABEL_WIDTH, textAlign: 'right' },
  barArea: { flex: 1, alignItems: 'center' },
  outline: {
    height: BAR_HEIGHT,
    minWidth: BAR_HEIGHT,
    alignItems: 'center',
    borderWidth: border.hairline,
    borderRadius: radius.sm,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  fill: { height: '100%', borderRadius: radius.sm, borderCurve: 'continuous' },
  count: { width: COUNT_WIDTH },
  divider: { height: border.hairline },
  verdict: { gap: space[1] },
  verdictTitle: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  nextHeader: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: touch.min },
});
