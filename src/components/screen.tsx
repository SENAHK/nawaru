import { Stack } from 'expo-router';
import type { ComponentRef, ReactNode, Ref } from 'react';
import { Platform, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Halo } from '@/components/halo';
import { useHeaderInset } from '@/components/stack-header';
import { space, useTheme } from '@/theme';

type ScreenProps = {
  /** Shown in the native header. */
  title?: string;
  /** Replaces the back button of a pushed screen. */
  headerLeft?: ReactNode;
  headerRight?: ReactNode;
  /** The content scrolls under the transparent header. */
  scroll?: boolean;
  /** The scroll view of a `scroll` screen, to move it from code. */
  scrollRef?: Ref<ComponentRef<typeof ScrollView>>;
  /**
   * The children bring their own scroll view (a list, a view with a footer).
   * It must come first in them, with `contentInsetAdjustmentBehavior="automatic"`
   * and a `ScreenHalo` at the top of its content.
   */
  ownScroll?: boolean;
  /** False on dense editing screens. */
  halo?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

// iOS insets the scroll content under the header by itself; elsewhere the
// content is pushed down by hand.
const AUTO_INSET = Platform.OS === 'ios';

/** Padding that clears the transparent header where the system does not do it. */
export function useManualHeaderPadding(): number {
  const inset = useHeaderInset();
  return AUTO_INSET ? 0 : inset;
}

/**
 * The halo, placed as the first element of a screen's scroll content.
 * `bleed` is the horizontal padding of that content, when it has one.
 */
export function ScreenHalo({ bleed = 0 }: { bleed?: number }) {
  const inset = useHeaderInset();
  const manualPadding = useManualHeaderPadding();
  return <Halo offset={AUTO_INSET ? inset : manualPadding} mirrored bleed={bleed} />;
}

/**
 * Scroll offset of the top of a list under the native header: iOS rests at
 * minus the header height, not at zero.
 */
export function useTopScrollOffset(): number {
  const inset = useHeaderInset();
  return AUTO_INSET ? -inset : 0;
}

/**
 * Body of a screen in a native stack: sets the header (title and buttons)
 * and lays the content out under it. The scroll view is the first child of
 * the screen, which is what lets iOS fade the content under the header and
 * the tab bar.
 */
export function Screen({
  title,
  headerLeft,
  headerRight,
  scroll,
  scrollRef,
  ownScroll,
  halo = true,
  style,
  children,
}: ScreenProps) {
  const { colors } = useTheme();
  const inset = useHeaderInset();
  const manualPadding = useManualHeaderPadding();
  const header = (
    <Stack.Screen
      options={{
        title: title ?? '',
        ...(headerLeft ? { headerLeft: () => headerLeft } : null),
        ...(headerRight ? { headerRight: () => headerRight } : null),
      }}
    />
  );

  if (scroll) {
    return (
      <ScrollView
        ref={scrollRef}
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        style={[styles.root, { backgroundColor: colors.bg }]}
        contentContainerStyle={[styles.scrollContent, { paddingTop: manualPadding }]}>
        {header}
        {halo ? <ScreenHalo /> : null}
        <View style={[styles.scrollBody, style]}>{children}</View>
      </ScrollView>
    );
  }

  return (
    // Not collapsable: the system looks for the scroll view through these views.
    <View collapsable={false} style={[styles.root, { backgroundColor: colors.bg }]}>
      {header}
      {ownScroll ? (
        <View collapsable={false} style={[styles.root, style]}>
          {children}
        </View>
      ) : (
        <>
          {halo ? <Halo /> : null}
          <View style={[styles.content, { paddingTop: inset }, style]}>{children}</View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { flex: 1, paddingHorizontal: space[4] },
  // Bottom room for the tab bar and the session bar.
  scrollContent: { paddingBottom: space[16] },
  scrollBody: { paddingHorizontal: space[4] },
});
