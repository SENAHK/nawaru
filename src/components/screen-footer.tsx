import { Stack } from 'expo-router';
import { Fragment, useId } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Button } from '@/components/button';
import { space, touch, typography, useTheme } from '@/theme';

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
};

function usesToolbar(floating: boolean | undefined) {
  return Platform.OS === 'ios' && !floating;
}

/**
 * Bottom space a scroll view must leave so its last rows clear a floating
 * footer. Zero with the native toolbar: `contentInsetAdjustmentBehavior`
 * handles it.
 */
export function useFooterSpace(floating?: boolean) {
  const insets = useSafeAreaInsets();
  if (usesToolbar(floating)) return 0;
  return touch.workout + space[3] * 2 + insets.bottom;
}

/**
 * The actions at the bottom of a screen, floating over the content with a
 * fade, like the header. On iOS (pushed screens) they live in the native
 * bottom toolbar, with the system's blur (Liquid Glass from iOS 26); the
 * screen's scroll view needs `contentInsetAdjustmentBehavior="automatic"`.
 * Elsewhere, and in modals, they sit over a gradient into the background.
 */
export function ScreenFooter({ actions, floating, background }: Props) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const id = useId();

  if (usesToolbar(floating)) {
    return (
      <Stack.Toolbar>
        <Stack.Toolbar.Spacer />
        {actions.map((action) => (
          <Fragment key={action.title}>
            <Stack.Toolbar.Button
              variant={action.primary ? 'prominent' : 'plain'}
              tintColor={action.primary ? colors.prominent : colors.textPrimary}
              disabled={action.disabled}
              onPress={action.onPress}
              style={styles.label}>
              {action.title}
            </Stack.Toolbar.Button>
            <Stack.Toolbar.Spacer />
          </Fragment>
        ))}
      </Stack.Toolbar>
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
      {actions.map((action) => (
        <Button
          key={action.title}
          title={action.title}
          size="lg"
          variant={action.primary ? 'primary' : 'secondary'}
          disabled={action.disabled}
          onPress={action.onPress}
          style={styles.button}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  floating: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    gap: space[3],
    paddingTop: space[3] * 2,
    paddingHorizontal: space[4],
  },
  button: { flex: 1 },
  label: { fontFamily: typography.bodyStrong.fontFamily, fontSize: typography.bodyStrong.fontSize },
});
