import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen, useManualHeaderPadding } from '@/components/screen';
import { space, useTheme } from '@/theme';

type EditorScreenProps = {
  title: string;
  headerRight?: ReactNode;
  /** Stays at the bottom while the content scrolls under it. */
  footer?: ReactNode;
  children: ReactNode;
};

/** A screen of the program editor: its content, and the figures and actions that stay in view. */
export function EditorScreen({ title, headerRight, footer, children }: EditorScreenProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const headerPadding = useManualHeaderPadding();
  const [footerHeight, setFooterHeight] = useState(0);
  return (
    <Screen title={title} headerRight={headerRight} ownScroll>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: headerPadding,
          paddingBottom: space[6] + (footer ? footerHeight : insets.bottom),
        }}>
        <View style={styles.content}>{children}</View>
      </ScrollView>
      {footer ? (
        <View
          onLayout={({ nativeEvent }) => setFooterHeight(nativeEvent.layout.height)}
          style={[styles.footer, { backgroundColor: colors.surface, borderColor: colors.track, paddingBottom: insets.bottom + space[3] }]}>
          {footer}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space[4], paddingTop: space[2], paddingHorizontal: space[4] },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    gap: space[3],
    paddingTop: space[3],
    paddingHorizontal: space[4],
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderCurve: 'continuous',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
