import { NativeTabs } from 'expo-router/native-tabs';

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
        {/* The logo in one colour, tinted by the tab bar like the SF Symbols. */}
        <NativeTabs.Trigger.Icon
          src={{
            default: require('@/assets/images/tab-home.png'),
            selected: require('@/assets/images/tab-home-selected.png'),
          }}
          renderingMode="template"
        />
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="calendar">
        <NativeTabs.Trigger.Icon sf="calendar" />
        <NativeTabs.Trigger.Label>Calendar</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="programs">
        <NativeTabs.Trigger.Icon
          sf={{ default: 'square.stack.3d.up', selected: 'square.stack.3d.up.fill' }}
        />
        <NativeTabs.Trigger.Label>Programs</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="library">
        <NativeTabs.Trigger.Icon sf={{ default: 'book', selected: 'book.fill' }} />
        <NativeTabs.Trigger.Label>Library</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="progress">
        <NativeTabs.Trigger.Icon sf="chart.line.uptrend.xyaxis" />
        <NativeTabs.Trigger.Label>Progress</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
