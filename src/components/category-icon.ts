import { Dumbbell, Flame, Hand, Mountain, Sun, Waves, type LucideIcon } from 'lucide-react-native';

import type { Category } from '@/db/enums';

/** Icon of each exercise category, shown in its pastel circle. */
export const categoryIcons: Record<Category, LucideIcon> = {
  fingers: Hand,
  strength: Dumbbell,
  climbing: Mountain,
  mobility: Waves,
  conditioning: Flame,
  warmup: Sun,
};
