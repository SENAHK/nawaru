import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { cutStrips } from './strips';

export type CutPiece = {
  amount: number;
  color: string;
  /** Filled once done, an outline before, dashes when missed. */
  look: 'done' | 'todo' | 'missed';
  /** Outline of a filled piece, when its colour is too light to stand out. */
  edge?: string;
};

type CutBarProps = {
  pieces: CutPiece[];
  width: number;
  height: number;
  /** The same text always gives the same cut. */
  seed: string;
  style?: StyleProp<ViewStyle>;
};

/** A bar in hand-cut pieces. Decorative: what it shows is always written next to it. */
export function CutBar({ pieces, width, height, seed, style }: CutBarProps) {
  const paths = cutStrips(pieces, width, height, seed);
  const small = height <= 14;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ width, height }, style]}>
      <Svg width={width} height={height}>
        {pieces.map(({ color, look, edge }, index) => (
          <Path
            key={index}
            d={paths[index]}
            fill={look === 'done' ? color : 'none'}
            stroke={(look === 'done' && edge) || color}
            strokeWidth={look === 'done' ? (edge ? 1.3 : 1) : small ? 1.4 : 2}
            strokeLinejoin="round"
            strokeDasharray={look === 'missed' ? (small ? [2, 2.5] : [4, 4]) : undefined}
          />
        ))}
      </Svg>
    </View>
  );
}
