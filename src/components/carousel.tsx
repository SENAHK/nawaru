import type { LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { AppText } from '@/components/app-text';
import { IconCircle } from '@/components/icon-circle';
import { PressableScale } from '@/components/pressable-scale';
import { haptic } from '@/lib/haptics';
import { border, radius, space, useTheme, type Tone } from '@/theme';

export type CarouselItem = {
  key: string;
  icon: LucideIcon;
  tone: Tone;
  title: string;
  /** Second line of the centred capsule, e.g. the load. */
  value?: string;
  accessibilityLabel: string;
};

// A capsule is laid out at its centred size and scaled down on the sides.
const SLOT = 116;
const CAPSULE = { width: 136, height: 196 } as const;
const SIDE_SCALE = 0.62;
const ICON = 72;

type CapsuleProps = {
  item: CarouselItem;
  index: number;
  scrollX: SharedValue<number>;
  onPress: () => void;
};

function Capsule({ item, index, scrollX, onPress }: CapsuleProps) {
  const { colors } = useTheme();
  const range = [(index - 1) * SLOT, index * SLOT, (index + 1) * SLOT];
  const capsule = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(scrollX.value, range, [SIDE_SCALE, 1, SIDE_SCALE], Extrapolation.CLAMP) }],
  }));
  // On the sides only the icon remains, centred in the capsule.
  const icon = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(scrollX.value, range, [space[8], 0, space[8]], Extrapolation.CLAMP) },
      { scale: interpolate(scrollX.value, range, [1.15, 1, 1.15], Extrapolation.CLAMP) },
    ],
  }));
  const text = useAnimatedStyle(() => ({
    opacity: interpolate(scrollX.value, range, [0, 1, 0], Extrapolation.CLAMP),
  }));

  return (
    <View style={styles.slot}>
      <Animated.View style={capsule}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={item.accessibilityLabel}
          onPress={onPress}
          style={[styles.capsule, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Animated.View style={icon}>
            <IconCircle icon={item.icon} tone={item.tone} filled size={ICON} />
          </Animated.View>
          <Animated.View style={[styles.text, text]}>
            <AppText variant="bodyStrong" numberOfLines={2} style={styles.centered}>
              {item.title}
            </AppText>
            {item.value ? (
              <AppText variant="label" color="textSecondary" numberOfLines={1} style={styles.centered}>
                {item.value}
              </AppText>
            ) : null}
          </Animated.View>
        </PressableScale>
      </Animated.View>
    </View>
  );
}

type CarouselProps = {
  items: CarouselItem[];
  /** Called when another item reaches the centre. */
  onIndexChange?: (index: number) => void;
  /** Tap on the centred capsule. */
  onPressItem?: (index: number) => void;
};

/**
 * Coverflow of vertical capsules: the centred one is larger and shows its
 * label, its neighbours shrink and are cut by the screen edges.
 */
export function Carousel({ items, onIndexChange, onPressItem }: CarouselProps) {
  const [width, setWidth] = useState(0);
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const scrollX = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollX.value = event.contentOffset.x;
  });

  const centred = (index: number) => {
    haptic.light();
    onIndexChange?.(index);
  };
  useAnimatedReaction(
    () => Math.max(0, Math.min(items.length - 1, Math.round(scrollX.value / SLOT))),
    (current, previous) => {
      if (previous != null && current !== previous) scheduleOnRN(centred, current);
    },
  );

  const press = (index: number) => {
    if (Math.round(scrollX.value / SLOT) === index) onPressItem?.(index);
    else scrollRef.current?.scrollTo({ x: index * SLOT, animated: true });
  };

  return (
    <View onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)} style={styles.root}>
      {width > 0 ? (
        <Animated.ScrollView
          ref={scrollRef}
          horizontal
          accessibilityRole="adjustable"
          showsHorizontalScrollIndicator={false}
          snapToInterval={SLOT}
          decelerationRate="fast"
          scrollEventThrottle={16}
          onScroll={onScroll}
          contentContainerStyle={{ paddingHorizontal: (width - SLOT) / 2 }}>
          {items.map((item, index) => (
            <Capsule key={item.key} item={item} index={index} scrollX={scrollX} onPress={() => press(index)} />
          ))}
        </Animated.ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { height: CAPSULE.height + space[4], justifyContent: 'center' },
  slot: { width: SLOT, height: CAPSULE.height + space[4], alignItems: 'center', justifyContent: 'center' },
  capsule: {
    width: CAPSULE.width,
    height: CAPSULE.height,
    alignItems: 'center',
    gap: space[3],
    paddingTop: space[5],
    paddingHorizontal: space[2],
    borderRadius: radius.full,
    borderWidth: border.hairline,
  },
  text: { alignItems: 'center', gap: space[1] / 2 },
  centered: { textAlign: 'center' },
});
