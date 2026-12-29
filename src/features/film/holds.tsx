import { Image } from 'expo-image';
import { StyleSheet, View, type ImageStyle, type StyleProp } from 'react-native';

import { pileHolds, type PiledHold } from './pile';

const photos = {
  edge: require('@/assets/images/film/holds/edge.webp'),
  pinch: require('@/assets/images/film/holds/pinch.webp'),
  pocket: require('@/assets/images/film/holds/pocket.webp'),
  sloper: require('@/assets/images/film/holds/sloper.webp'),
  ridge: require('@/assets/images/film/holds/ridge.webp'),
  crescent: require('@/assets/images/film/holds/crescent.webp'),
  stump: require('@/assets/images/film/holds/stump.webp'),
  pyramid: require('@/assets/images/film/holds/pyramid.webp'),
  plank: require('@/assets/images/film/holds/plank.webp'),
  'edge-orange': require('@/assets/images/film/holds/edge-orange.webp'),
  'edge-pink': require('@/assets/images/film/holds/edge-pink.webp'),
  'edge-purple': require('@/assets/images/film/holds/edge-purple.webp'),
  'edge-red': require('@/assets/images/film/holds/edge-red.webp'),
  'edge-teal': require('@/assets/images/film/holds/edge-teal.webp'),
  'pinch-orange': require('@/assets/images/film/holds/pinch-orange.webp'),
  'pinch-pink': require('@/assets/images/film/holds/pinch-pink.webp'),
  'pinch-purple': require('@/assets/images/film/holds/pinch-purple.webp'),
  'pinch-red': require('@/assets/images/film/holds/pinch-red.webp'),
  'pinch-teal': require('@/assets/images/film/holds/pinch-teal.webp'),
  'pocket-grey': require('@/assets/images/film/holds/pocket-grey.webp'),
  'pocket-orange': require('@/assets/images/film/holds/pocket-orange.webp'),
  'pocket-pink': require('@/assets/images/film/holds/pocket-pink.webp'),
  'pocket-purple': require('@/assets/images/film/holds/pocket-purple.webp'),
  'pocket-red': require('@/assets/images/film/holds/pocket-red.webp'),
  'pocket-teal': require('@/assets/images/film/holds/pocket-teal.webp'),
  'sloper-grey': require('@/assets/images/film/holds/sloper-grey.webp'),
  'sloper-orange': require('@/assets/images/film/holds/sloper-orange.webp'),
  'sloper-pink': require('@/assets/images/film/holds/sloper-pink.webp'),
  'sloper-purple': require('@/assets/images/film/holds/sloper-purple.webp'),
  'sloper-red': require('@/assets/images/film/holds/sloper-red.webp'),
  'sloper-teal': require('@/assets/images/film/holds/sloper-teal.webp'),
  'ridge-orange': require('@/assets/images/film/holds/ridge-orange.webp'),
  'ridge-pink': require('@/assets/images/film/holds/ridge-pink.webp'),
  'ridge-purple': require('@/assets/images/film/holds/ridge-purple.webp'),
  'ridge-red': require('@/assets/images/film/holds/ridge-red.webp'),
  'ridge-teal': require('@/assets/images/film/holds/ridge-teal.webp'),
  'crescent-orange': require('@/assets/images/film/holds/crescent-orange.webp'),
  'crescent-pink': require('@/assets/images/film/holds/crescent-pink.webp'),
  'crescent-purple': require('@/assets/images/film/holds/crescent-purple.webp'),
  'crescent-red': require('@/assets/images/film/holds/crescent-red.webp'),
  'crescent-teal': require('@/assets/images/film/holds/crescent-teal.webp'),
  'stump-orange': require('@/assets/images/film/holds/stump-orange.webp'),
  'stump-pink': require('@/assets/images/film/holds/stump-pink.webp'),
  'stump-purple': require('@/assets/images/film/holds/stump-purple.webp'),
  'stump-red': require('@/assets/images/film/holds/stump-red.webp'),
  'stump-teal': require('@/assets/images/film/holds/stump-teal.webp'),
  'pyramid-orange': require('@/assets/images/film/holds/pyramid-orange.webp'),
  'pyramid-pink': require('@/assets/images/film/holds/pyramid-pink.webp'),
  'pyramid-purple': require('@/assets/images/film/holds/pyramid-purple.webp'),
  'pyramid-red': require('@/assets/images/film/holds/pyramid-red.webp'),
  'pyramid-teal': require('@/assets/images/film/holds/pyramid-teal.webp'),
  'plank-orange': require('@/assets/images/film/holds/plank-orange.webp'),
  'plank-pink': require('@/assets/images/film/holds/plank-pink.webp'),
  'plank-purple': require('@/assets/images/film/holds/plank-purple.webp'),
  'plank-red': require('@/assets/images/film/holds/plank-red.webp'),
  'plank-teal': require('@/assets/images/film/holds/plank-teal.webp'),
} as const;

export type Hold = PiledHold<keyof typeof photos>;

/** A single hold. Decorative: the grade is always written next to it. */
export function HoldPhoto({ name, style }: { name: keyof typeof photos; style?: StyleProp<ImageStyle> }) {
  return <Image source={photos[name]} contentFit="contain" accessible={false} style={style} />;
}

type HoldPileProps = {
  holds: readonly Hold[];
  /** Horizontal middle, top and bottom of the pile in its parent. */
  axis: number;
  top: number;
  bottom: number;
  /** Holds turned off, by index from the top. */
  dimmed?: (index: number) => boolean;
};

/** Climbing holds stacked one above the other. Decorative. */
export function HoldPile({ holds, axis, top, bottom, dimmed }: HoldPileProps) {
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
      {pileHolds(holds, { axis, top, bottom }).map(({ name, rotation, ...frame }, index) => (
        <Image
          key={index}
          source={photos[name]}
          contentFit="contain"
          style={[styles.hold, frame, { transform: [{ rotate: `${rotation}deg` }] }, dimmed?.(index) && styles.dimmed]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  hold: { position: 'absolute' },
  dimmed: { opacity: 0.26 },
});
