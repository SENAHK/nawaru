import { ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Stepper } from '@/components/stepper';
import { editDetails, setLoadForSets, type Session } from '@/features/timer/store';
import { formatGrip, loadStepper } from '@/lib/format';
import { opacity, size, radius, space, touch, useTheme } from '@/theme';

import { GripSheet } from './grip-sheet';

const LOAD_SCHEMES = new Set(['reps', 'isometric', 'intervals']);

/**
 * Parameters block of S5: grip, edge and load, shown only for the measures
 * the exercise declares (docs/screens.md, S5).
 */
export function LogParams({ session, loadNote }: { session: Session; loadNote?: string }) {
  const { colors, film } = useTheme();
  const [gripOpen, setGripOpen] = useState(false);
  const [loadChanged, setLoadChanged] = useState(false);
  const { details, measures, dosage } = session;

  const showGrip = measures.includes('grip');
  const showEdge = measures.includes('edge');
  const showLoad = measures.includes('load') && LOAD_SCHEMES.has(dosage.scheme);
  if (!showGrip && !showEdge && !showLoad) return null;

  const grip = formatGrip(details);
  const someDone = session.rows.some((row) => row.done);

  return (
    <View style={[styles.root, { backgroundColor: colors.card }, film && styles.film]}>
      {showGrip ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={grip ? `Grip ${grip}` : 'Choose grip'}
          onPress={() => setGripOpen(true)}
          style={({ pressed }) => [styles.line, pressed && styles.pressed]}>
          <AppText color="textSecondary" style={[styles.name, film && styles.wideName]}>
            Grip
          </AppText>
          <View style={film ? [styles.filmValue, { backgroundColor: film.step }] : styles.value}>
            <AppText variant="bodyStrong" color={grip ? 'textPrimary' : 'textTertiary'}>
              {grip || 'Choose'}
            </AppText>
            <ChevronRight size={size.icon.md} strokeWidth={size.iconStroke} color={colors.textTertiary} />
          </View>
        </Pressable>
      ) : null}

      {showEdge ? (
        <View style={styles.line}>
          <AppText color="textSecondary" style={[styles.name, film && styles.wideName]}>
            Edge
          </AppText>
          <View style={styles.stepper}>
            <Stepper
              label="edge"
              value={details.edgeMm}
              min={4}
              max={60}
              initial={20}
              format={(mm) => `${mm} mm`}
              inputHint="Millimetres (4 to 60)"
              onChange={(edgeMm) => editDetails({ edgeMm })}
            />
          </View>
        </View>
      ) : null}

      {showLoad ? (
        <View style={styles.line}>
          <View style={[styles.name, film && styles.wideName]}>
            <AppText color="textSecondary">Load</AppText>
            {loadNote ? (
              <AppText variant="caption" color="textSecondary" numberOfLines={1}>
                {loadNote}
              </AppText>
            ) : null}
          </View>
          <View style={styles.stepper}>
            <Stepper
              label="load"
              value={session.targetLoadKg}
              {...loadStepper(session.loadOnBodyweight)}
              onChange={(loadKg) => {
                // Sets still to do follow the load; done sets keep theirs unless asked.
                setLoadForSets(loadKg, false);
                setLoadChanged(true);
              }}
            />
          </View>
        </View>
      ) : null}
      {showLoad && loadChanged && someDone && session.targetLoadKg != null ? (
        <Button
          title="Apply to all sets"
          variant="ghost"
          onPress={() => {
            setLoadForSets(session.targetLoadKg ?? 0, true);
            setLoadChanged(false);
          }}
        />
      ) : null}

      <GripSheet
        visible={gripOpen}
        value={details}
        onChange={(value) => editDetails(value)}
        onClose={() => setGripOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    paddingHorizontal: space[3],
    paddingVertical: space[1],
    borderRadius: radius.md,
    borderCurve: 'continuous',
  },
  film: { borderRadius: 26, paddingHorizontal: space[4] },
  line: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: touch.workout },
  name: { width: space[16] },
  wideName: { width: 92 },
  value: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  filmValue: {
    flex: 1,
    minHeight: touch.min,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[1],
    borderRadius: 14,
    borderCurve: 'continuous',
  },
  stepper: { flex: 1, flexDirection: 'row' },
  pressed: { opacity: opacity.pressed },
});
