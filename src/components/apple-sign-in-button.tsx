import {
  AppleAuthenticationButton,
  AppleAuthenticationButtonStyle,
  AppleAuthenticationButtonType,
} from 'expo-apple-authentication';
import { Platform, StyleSheet } from 'react-native';

import { touch, useTheme } from '@/theme';

/** Apple's own button, as its guidelines require. Renders nothing outside iOS. */
export function AppleSignInButton({ onPress }: { onPress: () => void }) {
  const { scheme, film } = useTheme();
  if (Platform.OS !== 'ios') return null;
  return (
    <AppleAuthenticationButton
      buttonType={AppleAuthenticationButtonType.CONTINUE}
      buttonStyle={
        scheme === 'dark'
          ? AppleAuthenticationButtonStyle.WHITE
          : film
            ? AppleAuthenticationButtonStyle.WHITE_OUTLINE
            : AppleAuthenticationButtonStyle.BLACK
      }
      cornerRadius={film ? 18 : touch.workout / 2}
      style={[styles.root, film && styles.film]}
      onPress={onPress}
    />
  );
}

const styles = StyleSheet.create({
  root: { width: '100%', height: touch.workout },
  // The height of the Film buttons.
  film: { height: 60 },
});
