import { Check } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { PressableScale } from '@/components/pressable-scale';
import type { SessionItem } from '@/db/queries/schedule';
import { isLogged } from '@/features/schedule/schedule';
import { categoryLabels } from '@/lib/labels';
import { space, touch, useTheme } from '@/theme';

import { groupByCategory, shortDosage, volumeLabel } from './figures';
import { CategoryPhoto, Chevron, Mono, printInk, useFilm } from './parts';

/** "20 mm, +5 kg": what an exercise needs besides its sets. */
export const itemDetail = (item: SessionItem) =>
  [
    item.edgeMm != null ? `${item.edgeMm} mm` : null,
    item.loadLabel || null,
    item.dosage.side === 'alternate' ? 'each side' : null,
    item.isTest ? 'test' : null,
  ]
    .filter(Boolean)
    .join(', ');

type ExerciseGroupsProps = {
  items: SessionItem[];
  /** Opens an exercise; without it the rows are read only. */
  onPress?: (item: SessionItem) => void;
  footer?: ReactNode;
};

/** Exercises of a session by category, each with its photo. */
export function ExerciseGroups({ items, onPress, footer }: ExerciseGroupsProps) {
  const { colors } = useTheme();
  const film = useFilm();
  const line = { borderTopWidth: 1, borderTopColor: colors.border };
  return (
    <View>
      {groupByCategory(items).map(({ category, items: own }, index) => (
        <View key={category} style={[styles.group, index > 0 && line]}>
          <View style={styles.head}>
            <AppText variant="title3" accessibilityRole="header" style={styles.name}>
              {categoryLabels[category]}
            </AppText>
            <AppText variant="label" color="textSecondary" style={styles.flex}>
              {volumeLabel(own)}
            </AppText>
            <CategoryPhoto category={category} width={74} height={46} />
          </View>
          {own.map((item) => {
            const skipped = item.state === 'skipped';
            const detail = [skipped ? 'Skipped' : null, itemDetail(item)].filter(Boolean).join(', ');
            const row = (
              <>
                {isLogged(item) ? (
                  <View accessible accessibilityLabel="Done" style={[styles.check, { backgroundColor: film.prints[category] }]}>
                    <Check size={13} strokeWidth={3} color={printInk(category)} />
                  </View>
                ) : null}
                <View style={styles.flex}>
                  <AppText numberOfLines={2} color={item.state === 'todo' ? 'textPrimary' : 'textSecondary'}>
                    {item.name}
                  </AppText>
                  {detail ? (
                    <AppText variant="caption" color="textSecondary" numberOfLines={1}>
                      {detail}
                    </AppText>
                  ) : null}
                </View>
                <Mono strong numberOfLines={1}>
                  {shortDosage(item.dosage)}
                </Mono>
                {onPress ? <Chevron /> : null}
              </>
            );
            return onPress ? (
              <PressableScale
                key={item.key}
                accessibilityRole="button"
                accessibilityLabel={[item.name, skipped ? 'skipped' : null, item.summary, item.loadLabel].filter(Boolean).join(', ')}
                onPress={() => onPress(item)}
                style={[styles.row, styles.tall]}>
                {row}
              </PressableScale>
            ) : (
              <View key={item.key} style={styles.row}>
                {row}
              </View>
            );
          })}
        </View>
      ))}
      {footer ? <View style={items.length > 0 && line}>{footer}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { paddingBottom: space[2] },
  head: { height: 56, flexDirection: 'row', alignItems: 'center', gap: space[2] },
  name: { fontSize: 19 },
  flex: { flex: 1 },
  row: { minHeight: 44, paddingVertical: space[1], flexDirection: 'row', alignItems: 'center', gap: space[2] },
  tall: { minHeight: touch.workout },
  check: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
});
