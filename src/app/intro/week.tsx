import { WeekPage } from '@/features/film/intro';
import { useTheme } from '@/theme';

// S0c.2 (docs/screens.md). Before a profile exists the theme is Film; the check
// covers the frame after signing out of another theme.
export default function WeekScreen() {
  const { film } = useTheme();
  return film ? <WeekPage /> : null;
}
