import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useTheme } from '@/theme';

import { CUT_STROKE, cutPaths } from './glyphs';

type CutTextProps = {
  children: string;
  height: number;
  /** Shrinks the text to this width when it would be wider. */
  maxWidth?: number;
  /** Lets the parent row shrink the text when it lacks room, without knowing the width. */
  shrink?: boolean;
  color?: string;
  /** Read by screen readers instead of the text; empty to hide it from them. */
  label?: string;
  stroke?: number;
  style?: StyleProp<ViewStyle>;
};

/** Display lettering of the Film theme, as cut by hand: big figures and short titles. */
export function CutText({ children, height, maxWidth, shrink, color, label = children, stroke = CUT_STROKE, style }: CutTextProps) {
  const { colors } = useTheme();
  const cut = cutPaths(children, stroke);
  const natural = (height * cut.width) / cut.height;
  const ratio = maxWidth != null && natural > maxWidth ? maxWidth / natural : 1;
  const ink = color ?? colors.textPrimary;
  return (
    <View
      accessible={label !== ''}
      accessibilityLabel={label || undefined}
      accessibilityElementsHidden={label === ''}
      style={[shrink && { width: natural * ratio, height: height * ratio, flexShrink: 1 }, style]}>
      <Svg
        width={shrink ? '100%' : natural * ratio}
        height={shrink ? '100%' : height * ratio}
        viewBox={`0 0 ${cut.width.toFixed(2)} ${cut.height}`}
        preserveAspectRatio="xMinYMax meet">
        <Path d={cut.paths[0]} stroke={ink} strokeWidth={stroke - 0.15} strokeLinejoin="round" strokeLinecap="square" fill="none" />
        <Path d={cut.paths[1]} stroke={ink} strokeWidth={stroke - 0.35} strokeLinejoin="round" strokeLinecap="square" fill="none" />
      </Svg>
    </View>
  );
}
