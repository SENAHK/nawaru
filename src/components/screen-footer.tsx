import { Stack } from 'expo-router';
import { useId, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Button } from '@/components/button';
import { HAS_FLOATING_BARS } from '@/lib/platform';
import { space, touch, useTheme } from '@/theme';

export type FooterAction = {
  title: string;
  onPress: () => void;
  /** The main action of the screen: filled. */
  primary?: boolean;
  disabled?: boolean;
};

type Props = {
  actions: FooterAction[];
  /**
   * Draw the footer over the content instead of using the native toolbar.
   * Needed in modals: iOS only shows the bottom toolbar of a navigation
   * controller, and a modal screen has none.
   */
  floating?: boolean;
  /** Colour the floating footer fades into; the screen background. */
  background?: string;
  /** Drawn above the actions, such as the running timer's bar. */
  accessory?: ReactNode;
};

/**
 * The native toolbar is kept for iOS 26 and later. Before, it is an opaque bar
 * too short for our buttons, and expo-router never hides it when the screen
 * goes away: it stayed, empty, under the tab bar.
 */
function usesToolbar(floating: boolean | undefined) {
  return HAS_FLOATING_BARS && !floating;
}

/**
 * Bottom space a scroll view must leave so its last rows clear the footer:
 * `rows` of actions, plus the accessory when there is one. With the native
 * toolbar, `contentInsetAdjustmentBehavior` already clears the actions.
 */
export function useFooterSpace(floating?: boolean, rows = 1, accessory = false) {
  const insets = useSafeAreaInsets();
  const accessoryRows = accessory ? 1 : 0;
  if (usesToolbar(floating) && rows > 0) return touch.workout * accessoryRows + space[3] * accessoryRows;
  const all = rows + accessoryRows;
  if (all === 0) return 0;
  return touch.workout * all + space[3] * (all + 1) + insets.bottom;
}

/**
 * The actions at the bottom of a screen, floating over the content with a
 * fade, like the header. On iOS 26+ (pushed screens) they live in the native
 * bottom toolbar, with the system's blur and edge fade; the
 * screen's scroll view needs `contentInsetAdjustmentBehavior="automatic"`.
 * Elsewhere, and in modals, they sit over a gradient into the background.
 */
export function ScreenFooter({ actions, floating, background, accessory }: Props) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const id = useId();

  const buttons = actions.map((action) => (
    <Button
      key={action.title}
      title={action.title}
      size="lg"
      variant={action.primary ? 'primary' : 'secondary'}
      disabled={action.disabled}
      onPress={action.onPress}
      style={styles.button}
    />
  ));

  if (usesToolbar(floating) && buttons.length > 0) {
    // Native bar buttons size to their label: the app's own buttons go in a
    // custom item instead, full width like the other main actions. The
    // toolbar stays mounted when the accessory comes and goes: removing it
    // while the screen is covered left its button drawn at the top.
    return (
      <>
        <Stack.Toolbar>
          <Stack.Toolbar.View hidesSharedBackground>
            <View style={[styles.row, { width: width - space[4] * 2 }]}>{buttons}</View>
          </Stack.Toolbar.View>
        </Stack.Toolbar>
        {accessory != null ? (
          // A provider of its own reads the screen's insets, which include the toolbar.
          <SafeAreaProvider style={StyleSheet.absoluteFill} pointerEvents="box-none">
            <AboveToolbar>{accessory}</AboveToolbar>
          </SafeAreaProvider>
        ) : null}
      </>
    );
  }

  const fill = background ?? colors.bg;
  return (
    <View
      pointerEvents="box-none"
      style={[styles.floating, { paddingBottom: insets.bottom + space[3] }]}>
      <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={fill} stopOpacity={0} />
            <Stop offset="0.4" stopColor={fill} stopOpacity={0.92} />
            <Stop offset="1" stopColor={fill} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
      {accessory}
      {buttons.length > 0 ? <View style={styles.row}>{buttons}</View> : null}
    </View>
  );
}

function AboveToolbar({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.aboveToolbar, { bottom: insets.bottom + space[3] }]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  aboveToolbar: { position: 'absolute', left: space[4], right: space[4] },
  floating: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    gap: space[3],
    paddingTop: space[3] * 2,
    paddingHorizontal: space[4],
  },
  button: { flex: 1 },
  row: { flexDirection: 'row', gap: space[3] },
});
