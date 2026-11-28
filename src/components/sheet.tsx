import type { ReactNode } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { radius, size, space, useTheme } from '@/theme';

type SheetProps = {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Extra actions shown left of "Done". */
  footer?: ReactNode;
  /** Called once the sheet is fully closed (navigate from here, not before). */
  onDismiss?: () => void;
  /** False when the content scrolls by itself (a list). */
  scroll?: boolean;
};

/** Native iOS page sheet with a discreet handle, dismissed by swiping down or "Done" (design-system BottomSheet). */
export function Sheet({ visible, title, onClose, children, footer, onDismiss, scroll = true }: SheetProps) {
  const { colors } = useTheme();
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
      onDismiss={onDismiss}>
      <View style={[styles.root, { backgroundColor: colors.surface }]}>
        <View style={[styles.handle, { backgroundColor: colors.track }]} />
        <View style={styles.header}>
          <AppText variant="title3" accessibilityRole="header" style={styles.title}>
            {title}
          </AppText>
          {footer}
          <Button title="Done" variant="ghost" onPress={onClose} />
        </View>
        {scroll ? (
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        ) : (
          <View style={styles.fixed}>{children}</View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderCurve: 'continuous',
  },
  handle: {
    alignSelf: 'center',
    width: size.handle.width,
    height: size.handle.height,
    marginTop: space[2],
    borderRadius: radius.full,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    paddingTop: space[3],
    paddingBottom: space[2],
    paddingLeft: space[4],
    paddingRight: space[2],
  },
  title: { flex: 1 },
  content: { padding: space[4], gap: space[4] },
  fixed: { flex: 1, paddingHorizontal: space[4], paddingTop: space[3] },
});
