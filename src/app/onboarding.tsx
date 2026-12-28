import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { PressableScale } from '@/components/pressable-scale';
import { Stepper } from '@/components/stepper';
import { completeOnboarding, type OnboardingValues } from '@/db/queries/profile';
import { AccountPage, FilmField } from '@/features/film/account-page';
import type { Hold } from '@/features/film/holds';
import { CARD_RADIUS, FilmButton, useFilm } from '@/features/film/parts';
import { openCoachStep } from '@/features/onboarding/coach-step';
import { haptic } from '@/lib/haptics';
import { useSyncStatus } from '@/sync/controller';
import { space, touch, useTheme } from '@/theme';

type Units = Required<Pick<OnboardingValues, 'weightUnit' | 'boulderGradeSystem' | 'routeGradeSystem'>>;

const KG_PER_LB = 0.45359237;

const HOLDS: Hold[] = [
  { name: 'pinch-red', width: 46, rotation: 64, dx: 6 },
  { name: 'edge-pink', width: 146, rotation: -6, dx: -4 },
];

// S0 Onboarding (docs/screens.md). The navigator leaves this screen by itself
// once the athlete profile exists. Without a profile the theme is always the
// default one, Film: this screen has no other look.
export default function OnboardingScreen() {
  const { film } = useTheme();
  // One frame with the theme of the account that just signed out.
  return film ? <Setup /> : null;
}

function Setup() {
  const { auth, suggestedName } = useSyncStatus();
  /** Null until edited: the suggested name can arrive after the screen opens. */
  const [typedName, setName] = useState<string | null>(null);
  const name = typedName ?? suggestedName ?? '';
  const [units, setUnits] = useState<Units>({
    weightUnit: 'kg',
    boulderGradeSystem: 'font',
    routeGradeSystem: 'french',
  });
  /** In the unit selected above. */
  const [bodyweight, setBodyweight] = useState<number | null>(null);

  const submit = () => {
    // A coach is only reached through the server.
    if (auth === 'signed-in') openCoachStep();
    completeOnboarding({
      displayName: name.trim(),
      ...units,
      bodyweightKg:
        bodyweight == null ? null : units.weightUnit === 'kg' ? bodyweight : bodyweight * KG_PER_LB,
    });
  };

  return (
    <AccountPage
      holds={HOLDS}
      pile={{ top: 40, bottom: 176 }}
      title={['Your', 'setup']}
      footer={<FilmButton title="Continue" disabled={name.trim().length === 0} onPress={submit} />}>
      <FilmField
        label="Name"
        value={name}
        onChangeText={setName}
        placeholder="Your name"
        autoCapitalize="words"
        autoCorrect={false}
        returnKeyType="done"
      />
      <Rows>
        <Row label="Weight">
          <Choice
            label="Weight"
            options={[
              { value: 'kg', label: 'kg' },
              { value: 'lbs', label: 'lbs' },
            ]}
            value={units.weightUnit}
            onChange={(weightUnit) => {
              setUnits({ ...units, weightUnit });
              setBodyweight(null);
            }}
          />
        </Row>
        <Row label="Boulders">
          <Choice
            label="Boulder grades"
            options={[
              { value: 'font', label: 'Font' },
              { value: 'v_scale', label: 'V-scale' },
            ]}
            value={units.boulderGradeSystem}
            onChange={(boulderGradeSystem) => setUnits({ ...units, boulderGradeSystem })}
          />
        </Row>
        <Row label="Routes">
          <Choice
            label="Route grades"
            options={[
              { value: 'french', label: 'French' },
              { value: 'yds', label: 'YDS' },
            ]}
            value={units.routeGradeSystem}
            onChange={(routeGradeSystem) => setUnits({ ...units, routeGradeSystem })}
          />
        </Row>
        <Row label="Bodyweight" last>
          <Stepper
            label="bodyweight"
            value={bodyweight}
            onChange={setBodyweight}
            step={units.weightUnit === 'kg' ? 0.5 : 1}
            min={20}
            max={units.weightUnit === 'kg' ? 250 : 550}
            initial={units.weightUnit === 'kg' ? 70 : 155}
            format={(value) => `${value} ${units.weightUnit}`}
          />
        </Row>
      </Rows>
      <AppText variant="bodySm" color="textSecondary" style={styles.note}>
        Bodyweight is optional. It lets the app show your hangs as a % of it.
      </AppText>
    </AccountPage>
  );
}

function Rows({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return <View style={[styles.rows, { backgroundColor: colors.card }]}>{children}</View>;
}

function Row({ label, last, children }: { label: string; last?: boolean; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}>
      <AppText variant="bodyStrong" numberOfLines={1} style={styles.rowLabel}>
        {label}
      </AppText>
      <View style={styles.control}>{children}</View>
    </View>
  );
}

type ChoiceProps<T extends string> = {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
};

function Choice<T extends string>({ label, options, value, onChange }: ChoiceProps<T>) {
  const film = useFilm();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[styles.choice, { backgroundColor: film.step }]}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <PressableScale
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={`${label}, ${option.label}`}
            onPress={() => {
              if (selected) return;
              haptic.selection();
              onChange(option.value);
            }}
            style={[styles.option, selected && { backgroundColor: film.lemon }]}>
            <AppText variant="bodyStrong" color="textSecondary" numberOfLines={1} style={[styles.optionText, selected && { color: film.ink }]}>
              {option.label}
            </AppText>
          </PressableScale>
        );
      })}
    </View>
  );
}

const CONTROL_WIDTH = 184;

const styles = StyleSheet.create({
  note: { paddingHorizontal: space[1] },
  rows: { borderRadius: CARD_RADIUS, borderCurve: 'continuous', paddingLeft: 18, paddingRight: space[3] },
  row: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: space[2] },
  rowLabel: { flex: 1 },
  control: { width: CONTROL_WIDTH, flexDirection: 'row' },
  choice: { flex: 1, flexDirection: 'row', padding: space[1], borderRadius: 16, borderCurve: 'continuous' },
  option: { flex: 1, minHeight: touch.min - space[1], alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderCurve: 'continuous' },
  optionText: { fontSize: 16 },
});
