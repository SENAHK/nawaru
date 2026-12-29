import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { radius, size, space, useTheme } from '@/theme';

type SheetHeaderProps = {
  title: string;
  /** Text button on the left, e.g. `Cancel` or `Back`. */
  action: string;
  onAction: () => void;
  right?: ReactNode;
};

/** Handle, title and buttons of a sheet that draws its own header. */
export function SheetHeader({ title, action, onAction, right }: SheetHeaderProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.header}>
      <View style={[styles.handle, { backgroundColor: colors.track }]} />
      <View style={styles.side}>
        <Button title={action} variant="ghost" onPress={onAction} />
      </View>
      <AppText variant="title3" accessibilityRole="header" numberOfLines={1} style={styles.title}>
        {title}
      </AppText>
      <View style={[styles.side, styles.right]}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: space[5],
    paddingBottom: space[1],
    paddingHorizontal: space[2],
  },
  handle: {
    position: 'absolute',
    top: space[2],
    alignSelf: 'center',
    left: '50%',
    marginLeft: -size.handle.width / 2,
    width: size.handle.width,
    height: size.handle.height,
    borderRadius: radius.full,
  },
  side: { width: space[16] + space[8], alignItems: 'flex-start' },
  right: { alignItems: 'flex-end' },
  title: { flex: 1, textAlign: 'center' },
});
