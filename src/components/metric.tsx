import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { CountUp } from '@/components/count-up';
import { space } from '@/theme';

type MetricProps = {
  /** Text before the number, e.g. "+" or "−". */
  prefix?: string;
  value: number;
  decimals?: number;
  /** Smaller, greyed text after the number: "kg", "/ 4". */
  unit?: string;
  accessibilityLabel?: string;
};

/** A key figure: big number, small grey unit. Counts up when it appears. */
export function Metric({ prefix = '', value, decimals = 0, unit, accessibilityLabel }: MetricProps) {
  return (
    <View
      accessible
      accessibilityLabel={accessibilityLabel ?? `${prefix}${value}${unit ? ` ${unit}` : ''}`}
      style={styles.root}>
      <CountUp value={value} decimals={decimals} prefix={prefix} variant="metric" />
      {unit ? (
        <AppText variant="metricUnit" color="textSecondary">
          {unit}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', alignItems: 'baseline', gap: space[1] },
});
