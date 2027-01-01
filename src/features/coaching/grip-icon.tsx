import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { GripType } from '@/db/enums';
import { useTheme } from '@/theme';

// Side view: the hold, then the finger on it.
const EDGE = 'M15 14L28 13L28 28L16 28Z';
const shapes: Record<GripType, { hold: string; finger: string }> = {
  half_crimp: { hold: EDGE, finger: 'M5 27L7 10L22 10' },
  full_crimp: { hold: EDGE, finger: 'M5 27L9 4L15 10L22 10' },
  open_drag: { hold: EDGE, finger: 'M4 27L12 14.5L23 10' },
  pocket: { hold: 'M11 3L28 2L28 28L12 28L12 20L21 20L21 11L11 11Z', finger: 'M3 27L6 15.5L17 15.5' },
  pinch: { hold: 'M11 6L19 5L20 28L11 28Z', finger: 'M5 27L6.5 11M25 27L23.8 15' },
  sloper: { hold: 'M12 28C11 17 18 13 28 13L28 28Z', finger: 'M4 27C5 17 12 10 24 9' },
};

/** A grip, drawn. Decorative: its name is always next to it. */
export function GripIcon({ grip, size = 32, color }: { grip: GripType; size?: number; color?: string }) {
  const { colors, film, categories } = useTheme();
  const { hold, finger } = shapes[grip];
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size} viewBox="0 0 30 30">
        <Path d={hold} fill={film?.prints.fingers ?? categories.fingers.main} stroke={film?.ink ?? colors.textPrimary} strokeWidth={1} strokeLinejoin="round" />
        <Path d={finger} fill="none" stroke={color ?? colors.textPrimary} strokeWidth={4.6} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}
