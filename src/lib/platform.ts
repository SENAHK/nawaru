import { Platform } from 'react-native';

/**
 * iOS 26 and later: floating system bars, scroll edge effects and the
 * accessory above the tab bar. Earlier versions have opaque, full-width bars.
 */
export const HAS_FLOATING_BARS = Platform.OS === 'ios' && parseInt(String(Platform.Version), 10) >= 26;
