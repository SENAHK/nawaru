import { useLocalSearchParams } from 'expo-router';

import { FilmLibraryPage } from '@/features/film/library';

// S11a Library page (docs/screens.md), Film theme only.
export default function CoachLibraryPageScreen() {
  const { group, region } = useLocalSearchParams<{ group: string; region?: string }>();
  return <FilmLibraryPage group={group} region={region} root="/coach/library" />;
}
