import {
  Figtree_400Regular,
  Figtree_500Medium,
  Figtree_600SemiBold,
  Figtree_700Bold,
} from '@expo-google-fonts/figtree';
import { IBMPlexMono_500Medium, IBMPlexMono_600SemiBold } from '@expo-google-fonts/ibm-plex-mono';
import {
  InterTight_500Medium,
  InterTight_600SemiBold,
  InterTight_700Bold,
  InterTight_800ExtraBold,
} from '@expo-google-fonts/inter-tight';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, usePathname, type Href } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { CelebrationHost } from '@/components/celebration';
import { EmptyState } from '@/components/empty-state';
import { useStackHeaderOptions } from '@/components/stack-header';
import { ThemeFade } from '@/components/theme-fade';
import { ToastHost } from '@/components/toast';
import { db } from '@/db/client';
import { DatabaseGate } from '@/db/provider';
import { getAthlete } from '@/db/queries/profile';
import { refreshDbQueries, useDbQuery } from '@/db/use-db-version';
import { listCoachClients } from '@/features/coaching/api';
import { clearClientData } from '@/features/coaching/client-data';
import { draftBox } from '@/features/coaching/drafts';
import { resetSpace, setHasClients, useSpace } from '@/features/coaching/space';
import { clearClientRings } from '@/features/profile/use-client-rings';
import { useCoachStep } from '@/features/onboarding/coach-step';
import { setActivityColors } from '@/features/timer/live-activity';
import { restoreSession } from '@/features/timer/store';
import { startSync, useSyncStatus } from '@/sync/controller';
import { readSyncState } from '@/sync/engine';
import { setHapticsEnabled } from '@/lib/haptics';
import { AppThemeProvider, DEFAULT_THEME, DEFAULT_THEME_NAME, useTheme } from '@/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Figtree_400Regular,
    Figtree_500Medium,
    Figtree_600SemiBold,
    Figtree_700Bold,
    // Film theme: titles and text, then its typewriter labels and figures.
    InterTight_500Medium,
    InterTight_600SemiBold,
    InterTight_700Bold,
    InterTight_800ExtraBold,
    IBMPlexMono_500Medium,
    IBMPlexMono_600SemiBold,
    // Dot-matrix figures of the Midnight theme (`pixelFont`): Doto with round
    // dots (ROND 100, weight 800), cut from the variable font.
    DotoRound: require('@/assets/fonts/DotoRound-ExtraBold.ttf'),
  });
  if (!fontsLoaded && fontError == null) return null;

  return (
    // Required by react-native-gesture-handler (swipes on the calendar).
    <GestureHandlerRootView style={styles.root}>
      <AppThemeProvider>
        <DatabaseGate fallback={(error) => <DatabaseError error={error} />}>
          <RootNavigator />
        </DatabaseGate>
      </AppThemeProvider>
    </GestureHandlerRootView>
  );
}

/** Hides the splash screen once the first real screen is mounted. */
function useHideSplash() {
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);
}

function DatabaseError({ error }: { error: Error }) {
  useHideSplash();
  const { colors } = useTheme();
  return (
    <View style={[styles.error, { backgroundColor: colors.bg }]}>
      <EmptyState title="Could not open your data" text={error.message} />
    </View>
  );
}

function RootNavigator() {
  useHideSplash();
  // Brings back a timer that was running when the app was closed.
  useEffect(() => restoreSession(), []);
  useEffect(() => startSync(), []);
  // Screens read the database synchronously: re-read after each navigation so
  // the screen coming into view reflects changes made elsewhere.
  const pathname = usePathname();
  useEffect(() => refreshDbQueries(), [pathname]);
  const { colors, scheme, setPreference, setName, timer: timerColors } = useTheme();
  // The Live Activity draws the timer in the colours of the current theme.
  useEffect(() => setActivityColors(timerColors), [timerColors]);
  const headerOptions = useStackHeaderOptions();
  // With a backend, sign-in comes first and lasts until this device holds the
  // signed-in account's data (docs/sync.md §3). Then, until the athlete
  // profile exists, onboarding is the only reachable screen.
  const sync = useSyncStatus();
  const deviceAccount = useDbQuery(() => readSyncState(db).userId, 'sync-account');
  const needsAccount =
    sync.auth !== 'local-only' && (sync.auth !== 'signed-in' || deviceAccount !== sync.userId);
  const onboarded = useDbQuery(() => getAthlete() != null, 'athlete');
  // New here: the pages that present the app come before the sign-in. Not when
  // this device already holds a profile or an account that signs back in.
  const introduced = deviceAccount != null || onboarded;
  // Last onboarding step, once the profile exists (docs/screens.md, S0b).
  const coachStep = useCoachStep();
  const ready = !needsAccount && onboarded && !coachStep;
  // Athlete or coach space: each has its own tab bar (docs/screens.md §1.1).
  // The switch shows once the server says this account has clients.
  const { space } = useSpace();
  // Named on every guard: by default the router opens the first available route
  // in alphabetical order. Route names, which the generated link types lack.
  const entry = (needsAccount
    ? introduced || sync.auth === 'signed-in'
      ? 'sign-in'
      : 'welcome'
    : !onboarded
      ? 'onboarding'
      : coachStep
        ? 'onboarding-coach'
        : space === 'coach'
          ? 'coach'
          : '(tabs)') as Href;
  useEffect(() => {
    // Not known yet: the stored space must survive a launch.
    if (sync.auth === 'loading') return;
    if (needsAccount) {
      resetSpace();
      clearClientData();
      clearClientRings();
      draftBox.forget();
      return;
    }
    if (sync.auth !== 'signed-in') return;
    // Drafts edited without network last time.
    void draftBox.flush();
    listCoachClients()
      .then((clients) => setHasClients(clients.some((client) => client.status === 'active')))
      .catch(() => {
        // Offline: the stored answer stays until the next launch.
      });
  }, [needsAccount, sync.auth]);
  // The theme preference lives in the profile; the provider sits above the
  // database gate, so it is synced from here.
  const theme = useDbQuery(() => getAthlete()?.theme ?? DEFAULT_THEME, 'theme');
  useEffect(() => setPreference(theme), [theme, setPreference]);
  const palette = useDbQuery(() => getAthlete()?.palette ?? DEFAULT_THEME_NAME, 'palette');
  useEffect(() => setName(palette), [palette, setName]);
  const haptics = useDbQuery(() => getAthlete()?.hapticsEnabled ?? true, 'haptics');
  useEffect(() => setHapticsEnabled(haptics), [haptics]);
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  // The stored session is read at launch: keep the splash look until then.
  if (sync.auth === 'loading') return null;
  const navigationTheme = {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.accent,
      background: colors.bg,
      card: colors.bg,
      text: colors.textPrimary,
      border: colors.border,
    },
  };

  return (
    <ThemeProvider value={navigationTheme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={headerOptions}>
        <Stack.Protected guard={needsAccount && !introduced} redirectTo={entry}>
          <Stack.Screen name="welcome" options={{ headerShown: false }} />
          <Stack.Screen name="intro/week" options={{ headerShown: false }} />
          <Stack.Screen name="intro/timer" options={{ headerShown: false }} />
          <Stack.Screen name="intro/coach" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={needsAccount} redirectTo={entry}>
          <Stack.Screen name="sign-in" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={!needsAccount && !onboarded} redirectTo={entry}>
          <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={!needsAccount && onboarded && coachStep} redirectTo={entry}>
          <Stack.Screen name="onboarding-coach" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={ready && space === 'athlete'} redirectTo={entry}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={ready && space === 'coach'} redirectTo={entry}>
          <Stack.Screen name="coach" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={ready} redirectTo={entry}>
          {/* As tall as its content; the sheet draws its own header. */}
          <Stack.Screen
            name="profile"
            options={{
              presentation: 'formSheet',
              sheetAllowedDetents: 'fitToContents',
              sheetCornerRadius: 32,
              headerShown: false,
              contentStyle: { backgroundColor: colors.surface },
            }}
          />
          <Stack.Screen name="session/[scheduledSessionId]" options={{ title: 'Session' }} />
          <Stack.Screen name="day/[date]" options={{ title: '' }} />
          <Stack.Screen name="workout/[workoutId]" options={{ title: 'Free session' }} />
          <Stack.Screen
            name="log/[exerciseLogId]"
            options={{ presentation: 'fullScreenModal', headerShown: false }}
          />
          {/* Film theme only: the end of a session. */}
          <Stack.Screen
            name="session-done/[workoutId]"
            options={{ presentation: 'fullScreenModal', headerShown: false }}
          />
          <Stack.Screen name="program/draft" options={{ title: 'Draft' }} />
          <Stack.Screen name="program/[programId]/index" options={{ title: 'Program' }} />
          <Stack.Screen name="program/[programId]/edit" options={{ title: 'Edit program' }} />
          <Stack.Screen name="program/[programId]/grid" options={{ title: 'Grid view' }} />
          <Stack.Screen name="program/[programId]/stats" options={{ title: 'Stats' }} />
          <Stack.Screen name="exercise/[exerciseId]" options={{ title: 'Exercise' }} />
          {/* The sheet draws its own header: the native one overlaps the content in a page sheet. */}
          <Stack.Screen name="add-exercise" options={{ presentation: 'modal', headerShown: false }} />
          <Stack.Screen name="settings" options={{ title: 'Settings' }} />
          <Stack.Screen name="coaching/join" options={{ title: 'My coach' }} />
          <Stack.Screen name="coaching/client/[athleteId]" options={{ title: 'Client' }} />
          <Stack.Screen name="coaching/load" options={{ title: 'Training load' }} />
          <Stack.Screen name="coaching/log" options={{ title: 'Session log' }} />
          <Stack.Screen name="coaching/program" options={{ title: 'Program' }} />
          <Stack.Screen name="coaching/draft" options={{ title: 'Draft' }} />
          <Stack.Screen name="coaching/session" options={{ title: 'Session' }} />
        </Stack.Protected>
      </Stack>
      <ThemeFade />
      <CelebrationHost />
      <ToastHost />
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  error: { flex: 1 },
});
