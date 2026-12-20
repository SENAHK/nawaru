import { router } from 'expo-router';

import { ProfileButton } from '@/components/avatar';
import { Screen } from '@/components/screen';
import { LibraryList } from '@/features/library/library-list';

// C3 Library of the coach space (docs/screens.md): the same list as S11.
export default function CoachLibraryScreen() {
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
