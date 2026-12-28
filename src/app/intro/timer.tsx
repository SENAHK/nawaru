import { TimerPage } from '@/features/film/intro';
import { useTheme } from '@/theme';

// S0c.3 (docs/screens.md). Before a profile exists the theme is Film; the check
// covers the frame after signing out of another theme.
export default function TimerScreen() {
  const { film } = useTheme();
  return film ? <TimerPage /> : null;
}
