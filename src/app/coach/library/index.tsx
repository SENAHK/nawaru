import { router } from 'expo-router';

import { ProfileButton } from '@/components/avatar';
import { Screen } from '@/components/screen';
import { FilmLibrary } from '@/features/film/library';
import { LibraryList } from '@/features/library/library-list';
import { useTheme } from '@/theme';

// C3 Library of the coach space (docs/screens.md): the same screens as S11.
export default function CoachLibraryScreen() {
  const { film } = useTheme();
  if (film) {
    return (
      <FilmLibrary
        headerLeft={<ProfileButton />}
        onOpen={(group, region) =>
          router.push({ pathname: '/coach/library/[group]', params: region ? { group, region } : { group } })
        }
      />
    );
  }
  return (
    <Screen title="Library" headerLeft={<ProfileButton />} ownScroll>
      <LibraryList
        withHalo
        onPress={(exercise) =>
          router.push({ pathname: '/exercise/[exerciseId]', params: { exerciseId: exercise.id } })
        }
      />
    </Screen>
  );
}
