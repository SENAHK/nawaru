import { StyleSheet, TextInput, type TextInputProps } from 'react-native';

import { border, radius, space, touch, typography, useTheme } from '@/theme';

export function TextField({ style, multiline, ...rest }: TextInputProps) {
  const { colors, fontFamily } = useTheme();
  return (
    <TextInput
      multiline={multiline}
      placeholderTextColor={colors.textTertiary}
      selectionColor={colors.accent}
      style={[
        typography.body,
        { fontFamily: fontFamily('body') },
        styles.root,
        multiline ? styles.multiline : styles.single,
        { backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border },
        style,
      ]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  root: {
    minHeight: touch.min,
    paddingHorizontal: space[4],
    borderWidth: border.hairline,
    // The line height of the text style clips the caret in a single-line input.
    lineHeight: undefined,
  },
  single: { borderRadius: radius.full },
  multiline: { borderRadius: radius.md, borderCurve: 'continuous', paddingVertical: space[3] },
});
