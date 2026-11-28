import * as Haptics from 'expo-haptics';

// Mirrors `user_profile.haptics_enabled`; the root navigator keeps it in sync.
let enabled = true;

export function setHapticsEnabled(value: boolean): void {
  enabled = value;
}

const run = (play: () => Promise<void>) => {
  if (enabled) play().catch(() => {});
};

/** UI feedback that follows the app's haptics setting. */
export const haptic = {
  light: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  selection: () => run(() => Haptics.selectionAsync()),
  success: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
};
