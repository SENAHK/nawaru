import { Stack } from 'expo-router';

import { useStackHeaderOptions } from '@/components/stack-header';

// The calendar draws its own title, cut out, with its buttons beside it.
export default function TabStackLayout() {
  return <Stack screenOptions={{ ...useStackHeaderOptions(), headerShown: false }} />;
}
