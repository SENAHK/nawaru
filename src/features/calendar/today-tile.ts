import { useTheme } from '@/theme';

/** Today sits on lemon, in ink. The deprecated themes have neither. */
export function useTodayTile(): { background: string; ink: string } {
  const { film, colors } = useTheme();
  return { background: film?.lemon ?? colors.accentSubtle, ink: film?.ink ?? colors.textPrimary };
}
