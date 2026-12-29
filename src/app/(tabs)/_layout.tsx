import { NativeTabs } from 'expo-router/native-tabs';

import { tabIcons } from '@/components/tab-icons';
import { SessionBarAccessory } from '@/features/session/session-bar';
import { useSession } from '@/features/timer/store';
import { useTheme } from '@/theme';

export default function TabsLayout() {
  const { colors } = useTheme();
  // State lives here: iOS renders the accessory content twice.
  const session = useSession();
  const showBar = session?.timer != null;

  return (
    <NativeTabs tintColor={colors.accent}>
      {showBar ? (
        <NativeTabs.BottomAccessory>
          <SessionBarAccessory session={session} />
        </NativeTabs.BottomAccessory>
      ) : null}

      <NativeTabs.Trigger name="(today)">
        <NativeTabs.Trigger.Icon src={tabIcons.home} renderingMode="template" />
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="calendar">
        <NativeTabs.Trigger.Icon src={tabIcons.calendar} renderingMode="template" />
        <NativeTabs.Trigger.Label>Calendar</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="programs">
        <NativeTabs.Trigger.Icon src={tabIcons.programs} renderingMode="template" />
        <NativeTabs.Trigger.Label>Programs</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="library">
        <NativeTabs.Trigger.Icon src={tabIcons.library} renderingMode="template" />
        <NativeTabs.Trigger.Label>Library</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="progress">
        <NativeTabs.Trigger.Icon src={tabIcons.progress} renderingMode="template" />
        <NativeTabs.Trigger.Label>Progress</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
