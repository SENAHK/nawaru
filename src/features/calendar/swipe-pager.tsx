import { useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { haptic } from '@/lib/haptics';
import { motion } from '@/theme';

import { releaseStep } from './period';

type SwipePagerProps = {
  /** Page shown. To jump elsewhere without a swipe, remount with a new `key`. */
  index: number;
  onChange: (index: number) => void;
  renderPage: (index: number) => ReactNode;
};

// Horizontal travel that starts the drag, vertical travel that leaves it to the scroll.
const DRAG_START = 12;
const SCROLL_START = 10;

/**
 * Pages that follow the finger: drag past half a page, or flick, to turn it;
 * otherwise it springs back. The previous and next pages are already mounted.
 *
 * Each page has a fixed place (its index) and `position` moves past them, so
 * nothing is reset when a page turns. Pages are one screen width apart: the parent must
 * be centred on the screen.
 */
export function SwipePager({ index, onChange, renderPage }: SwipePagerProps) {
  const { width } = useWindowDimensions();
  // Offsets are relative to the first page, to keep them small.
  const [origin] = useState(index);
  const position = useSharedValue(0);
  const current = useSharedValue(0);
  const dragStart = useSharedValue(0);

  const turn = (page: number) => {
    haptic.light();
    onChange(origin + page);
  };

  const pan = usePanGesture({
    activeOffsetX: [-DRAG_START, DRAG_START],
    failOffsetY: [-SCROLL_START, SCROLL_START],
    maxPointers: 1,
    onActivate: () => {
      'worklet';
      dragStart.set(position.get());
    },
    onUpdate: (event) => {
      'worklet';
      const dragged = dragStart.get() - event.translationX / width;
      position.set(Math.min(current.get() + 1, Math.max(current.get() - 1, dragged)));
    },
    onDeactivate: (event) => {
      'worklet';
      const velocity = event.canceled ? 0 : -event.velocityX / width;
      // Judged on the finger, not on the page: it may have been caught while still settling.
      const step = event.canceled ? 0 : releaseStep(-event.translationX / width, velocity);
      const target = current.get() + step;
      current.set(target);
      position.set(withSpring(target, { ...motion.spring, velocity, overshootClamping: true }));
      if (step !== 0) scheduleOnRN(turn, target);
    },
  });

  return (
    <GestureDetector gesture={pan}>
      {/* This view stays still: it is where touches land. Only the pages move. */}
      <View collapsable={false}>
        {[index - 1, index, index + 1].map((page) => (
          <Page key={page} offset={page - origin} position={position} shown={page === index}>
            {renderPage(page)}
          </Page>
        ))}
      </View>
    </GestureDetector>
  );
}

type PageProps = {
  /** Fixed place of the page, in pages. */
  offset: number;
  position: SharedValue<number>;
  shown: boolean;
  children: ReactNode;
};

function Page({ offset, position, shown, children }: PageProps) {
  const { width } = useWindowDimensions();
  const place = useAnimatedStyle(() => ({ transform: [{ translateX: (offset - position.get()) * width }] }));
  return (
    <Animated.View
      // The neighbours are off screen: out of reach of touches and screen readers.
      pointerEvents={shown ? 'auto' : 'none'}
      accessibilityElementsHidden={!shown}
      importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}
      style={[!shown && styles.neighbour, place]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  neighbour: { position: 'absolute', top: 0, left: 0, right: 0 },
});
