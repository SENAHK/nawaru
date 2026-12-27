import { useLocalSearchParams } from 'expo-router';

import { SessionDone } from '@/features/film/session-done';

// End of a session (docs/screens.md S3b), reached from the Film theme only.
export default function SessionDoneScreen() {
  const { workoutId } = useLocalSearchParams<{ workoutId: string }>();
  return <SessionDone workoutId={workoutId} />;
}
