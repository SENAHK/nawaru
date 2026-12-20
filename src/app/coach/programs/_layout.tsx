import { Stack } from 'expo-router';

import { useStackHeaderOptions } from '@/components/stack-header';

// Native tabs have no header of their own: each tab hosts a native stack
// for its translucent header.
export default function TabStackLayout() {
  return <Stack screenOptions={useStackHeaderOptions()} />;
}
