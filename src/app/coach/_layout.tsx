import { NativeTabs } from 'expo-router/native-tabs';

import { tabIcons } from '@/components/tab-icons';
import { useTheme } from '@/theme';

// Tab bar of the coach space (docs/screens.md §1.1). The athlete space is (tabs).
export default function CoachTabsLayout() {
  const { colors } = useTheme();
  return (
    <NativeTabs tintColor={colors.success}>
      <NativeTabs.Trigger name="activity">
        <NativeTabs.Trigger.Icon src={tabIcons.activity} renderingMode="template" />
        <NativeTabs.Trigger.Label>Activity</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="clients">
        <NativeTabs.Trigger.Icon src={tabIcons.clients} renderingMode="template" />
        <NativeTabs.Trigger.Label>Clients</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="programs">
        <NativeTabs.Trigger.Icon src={tabIcons.programs} renderingMode="template" />
        <NativeTabs.Trigger.Label>Programs</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="library">
        <NativeTabs.Trigger.Icon src={tabIcons.library} renderingMode="template" />
        <NativeTabs.Trigger.Label>Library</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
