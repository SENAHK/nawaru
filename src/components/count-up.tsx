import { useEffect, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import { AppText } from '@/components/app-text';
import { motion, typography, type ColorTokens } from '@/theme';

type CountUpProps = {
  value: number;
  decimals?: number;
  prefix?: string;
  variant?: keyof typeof typography;
  color?: keyof ColorTokens;
};

const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** A number that counts from zero to its value when it appears or changes. */
export function CountUp({ value, decimals = 0, prefix = '', variant = 'metric', color }: CountUpProps) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (reduced) return;
    let frame = 0;
    const start = Date.now();
    const tick = () => {
      const progress = Math.min(1, (Date.now() - start) / motion.slow);
      setShown(value * easeOut(progress));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, reduced]);

  const current = reduced ? value : shown;
  // Plain text: fixed-width cells (Digits) are kept for numbers that tick
  // continuously; here the width only moves during the short count.
  return (
    <AppText variant={variant} color={color}>
      {prefix}
      {current.toFixed(decimals)}
    </AppText>
  );
}
