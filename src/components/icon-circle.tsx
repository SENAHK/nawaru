import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { linearGradient, radius, size as sizes, useTheme, type Tone } from '@/theme';

type IconCircleProps = {
  icon: LucideIcon;
  /** Pastel family; the accent when omitted. */
  tone?: Tone;
  /** Gradient fill with a light icon, for the highlighted element. */
  filled?: boolean;
  size?: number;
};

/** Round pastel background with an icon: the mark of a category or a program. */
export function IconCircle({ icon: Icon, tone, filled, size = sizes.iconCircle }: IconCircleProps) {
  const { colors, gradients } = useTheme();
  const main = tone?.main ?? colors.accent;
  return (
    <View
      style={[
        styles.root,
        { width: size, height: size },
        filled
          ? { backgroundImage: linearGradient(tone ? [tone.main, tone.text] : gradients.accentFill) }
          : { backgroundColor: tone?.soft ?? colors.accentSubtle },
      ]}>
      <Icon size={Math.round(size * 0.46)} strokeWidth={sizes.iconStroke} color={filled ? colors.bg : main} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.full },
});
