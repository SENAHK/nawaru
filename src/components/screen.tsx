import { router } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Halo } from '@/components/halo';
import { IconButton } from '@/components/icon-button';
import { space, touch, useTheme } from '@/theme';

type ScreenProps = {
  /** Centred in the header row. */
  title?: string;
  headerLeft?: ReactNode;
  headerRight?: ReactNode;
  /** Shows a round back button on the left (pushed screens). */
  back?: boolean;
  /** False on dense editing screens and the timer. */
  halo?: boolean;
  /** The header and the content scroll together over the halo. */
  scroll?: boolean;
  edges?: readonly Edge[];
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

export function Screen({
  title,
  headerLeft,
  headerRight,
  back,
  halo = true,
  scroll,
  edges = ['top'],
  style,
  children,
}: ScreenProps) {
  const { colors } = useTheme();
  const left = back ? <IconButton icon={ArrowLeft} label="Back" onPress={() => router.back()} /> : headerLeft;
  const hasHeader = title != null || left != null || headerRight != null;
  const header = hasHeader ? (
    <View style={styles.header}>
      <View style={styles.side}>{left}</View>
      <AppText variant="title2" accessibilityRole="header" numberOfLines={1} style={styles.title}>
        {title}
      </AppText>
      <View style={[styles.side, styles.right]}>{headerRight}</View>
    </View>
  ) : null;
  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      {halo ? <Halo /> : null}
      <SafeAreaView edges={edges} style={styles.root}>
        {scroll ? (
          <ScrollView
            contentInsetAdjustmentBehavior="automatic"
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}>
            {header}
            <View style={[styles.scrollBody, style]}>{children}</View>
          </ScrollView>
        ) : (
          <>
            {header}
            <View style={[styles.content, style]}>{children}</View>
          </>
        )}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    minHeight: touch.workout,
    paddingHorizontal: space[4],
  },
  side: { minWidth: touch.min, flexDirection: 'row', alignItems: 'center' },
  right: { justifyContent: 'flex-end' },
  title: { flex: 1, textAlign: 'center' },
  content: { flex: 1, paddingHorizontal: space[4] },
  // Bottom room for the tab bar and the session bar.
  scrollContent: { paddingBottom: space[16] },
  scrollBody: { paddingHorizontal: space[4] },
});
