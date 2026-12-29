import { router } from 'expo-router';

import { Screen } from '@/components/screen';
import { FilmLibrary } from '@/features/film/library';
import { LibraryList } from '@/features/library/library-list';
import { useTheme } from '@/theme';

// S11 Library (docs/screens.md).
export default function LibraryScreen() {
  const { film } = useTheme();
  if (film) {
    return (
      <FilmLibrary
        onOpen={(group, region) =>
          router.push({ pathname: '/library/[group]', params: region ? { group, region } : { group } })
        }
      />
    );
  }
  return (
    <Screen title="Library" ownScroll>
      <LibraryList
        withHalo
        onPress={(exercise) =>
          router.push({ pathname: '/exercise/[exerciseId]', params: { exerciseId: exercise.id } })
        }
      />
    </Screen>
  );
}
