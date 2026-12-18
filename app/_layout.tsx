import { Toast } from '@/components/ui/toast';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { initI18n, loadAndApplyLanguage } from '@/i18n';
import { shouldHidePlanReadyNotification } from '@/lib/plan-ready-notification';
import { trackerManager } from '@/lib/tracking/tracker-manager';
// import { AppsFlyerTracker } from '@/lib/tracking/trackers/appsflyer-tracker';
import { PostHogTracker } from '@/lib/tracking/trackers/posthog-tracker';
import { AuthProvider } from '@/providers/auth-provider';
import { CurrentUserProvider, useCurrentUser } from '@/providers/current-user-provider';
import { NotificationProvider } from '@/providers/notification-provider';
import { PlanProvider } from '@/providers/plan-provider';
import { VersionCheckProvider } from '@/providers/version-check-provider';
import { initPosthog } from '@/services/posthog/init';
import { PurchaseWrapper } from '@/services/purchases/PurchasesWrapper';
import { RevenueCatProvider } from '@/services/purchases/revenuecat/providers/RevenueCatProvider';
import { useTutorialStore } from '@/stores/tutorial-store';
import { devLog } from '@/utils/dev-log';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { PostHogProvider, PostHogSurveyProvider } from 'posthog-react-native';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import 'react-native-reanimated';

SplashScreen.preventAutoHideAsync();

initI18n();

trackerManager.register(new PostHogTracker());
// trackerManager.register(new AppsFlyerTracker());
trackerManager.init();

const queryClient = new QueryClient();


Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    devLog('🔔 handleNotification triggered:', JSON.stringify(notification))
    // „Plan ist bereit" bei offener App still — die Lade-Ansicht zeigt es schon
    const hide = shouldHidePlanReadyNotification(notification.request.content.data, AppState.currentState)
    return {
      shouldPlaySound: false,
      shouldSetBadge: false,
      shouldShowBanner: !hide,
      shouldShowList: !hide,
    }
  },
  handleSuccess: (id) => devLog('✅ handleSuccess:', id),
  handleError: (id, error) => devLog('❌ handleError:', id, error),
})


export default function RootLayout() {
  const colorScheme = useColorScheme();
  const [languageReady, setLanguageReady] = useState(false);



  useEffect(() => {
    const notificationSub = Notifications.addNotificationResponseReceivedListener(() => {
      trackerManager.track('notification_opened');
    });
    loadAndApplyLanguage().then(() => setLanguageReady(true));

    return () => {
      notificationSub.remove();

    }
  }, []);

  const posthog = initPosthog();

  return (
    <PostHogProvider client={posthog}>
      <VersionCheckProvider>
        <GestureHandlerRootView style={{ flex: 1 }}>
          <PostHogSurveyProvider>
            <QueryClientProvider client={queryClient}>
              <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
                <KeyboardProvider>
                  <AuthProvider>
                    <CurrentUserProvider>
                      <NotificationProvider>
                        <RevenueCatProvider>
                          <PurchaseWrapper>
                            <PlanProvider>
                              <MainStack languageReady={languageReady} />
                              <Toast />
                            </PlanProvider>
                          </PurchaseWrapper>
                        </RevenueCatProvider>
                      </NotificationProvider>
                    </CurrentUserProvider>
                  </AuthProvider>
                </KeyboardProvider>
                <StatusBar style="auto" />
              </ThemeProvider>
            </QueryClientProvider>
          </PostHogSurveyProvider>
        </GestureHandlerRootView>
      </VersionCheckProvider>
    </PostHogProvider>
  );
}



function MainStack({ languageReady }: { languageReady: boolean }) {
  const { profile, isLoading } = useCurrentUser();
  const { hasSeenTutorial } = useTutorialStore();
  const [fontsLoaded] = useFonts({
    SatoshiBlack: require('@/assets/fonts/Satoshi-Black.otf'),
    SatoshiBlackItalic: require('@/assets/fonts/Satoshi-BlackItalic.otf'),
    SatoshiBold: require('@/assets/fonts/Satoshi-Bold.otf'),
    SatoshiBoldItalic: require('@/assets/fonts/Satoshi-BoldItalic.otf'),
    SatoshiItalic: require('@/assets/fonts/Satoshi-Italic.otf'),
    SatoshiLight: require('@/assets/fonts/Satoshi-Light.otf'),
    SatoshiLightItalic: require('@/assets/fonts/Satoshi-LightItalic.otf'),
    SatoshiMedium: require('@/assets/fonts/Satoshi-Medium.otf'),
    SatoshiMediumItalic: require('@/assets/fonts/Satoshi-MediumItalic.otf'),
    SatoshiRegular: require('@/assets/fonts/Satoshi-Regular.otf'),
  });

  useEffect(() => {
    if (fontsLoaded && !isLoading && languageReady) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, isLoading, languageReady]);

  if (!fontsLoaded || isLoading || !languageReady) return null;

  return (
    <Stack>
      <Stack.Protected guard={!profile}>
        <Stack.Screen name="start" options={{ animation: 'fade', headerShown: false }} />
        <Stack.Screen name="magic-link" options={{ headerShown: false }} />
        <Stack.Screen name="auth" options={{ presentation: 'transparentModal', animation: 'none', headerShown: false }} />
      </Stack.Protected>

      <Stack.Protected guard={!!profile && !profile.has_onboarded}>
        <Stack.Screen name="onboarding" options={{ animation: 'slide_from_right', headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={!!profile?.has_onboarded && !hasSeenTutorial}>
        <Stack.Screen name="tutorial" options={{ animation: 'fade', headerShown: false }} />
      </Stack.Protected>

      <Stack.Protected guard={!!profile?.has_onboarded && hasSeenTutorial}>
        <Stack.Screen name="(tabs)" options={{ animation: 'slide_from_right', headerShown: false }} />
        <Stack.Screen name="session/[id]" options={{ headerShown: false }} />
        <Stack.Screen
          name="exercise/[id]"
          options={{
            headerShown: false,
            // Android blendet bei 'fade' praktisch ohne Übergang ein und aus
            animation: Platform.OS === 'android' ? 'fade_from_bottom' : 'fade',
          }}
        />
        <Stack.Screen name="active-session/[id]" options={{ animation: 'slide_from_bottom', headerShown: false }} />
        <Stack.Screen name="session-summary/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="session-streak" options={{ animation: 'fade', headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="assessment/[id]" options={{ animation: 'slide_from_right', headerShown: false }} />
        <Stack.Screen name="achievements" options={{ animation: 'slide_from_right', headerShown: false }} />
        <Stack.Screen name="jump-measure" options={{ animation: 'slide_from_bottom', headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="support-ticket" options={{ presentation: 'transparentModal', animation: 'none', headerShown: false }} />
        <Stack.Screen name="edit-profile" options={{ presentation: 'transparentModal', animation: 'none', headerShown: false }} />
        <Stack.Screen name="delete-account" options={{ presentation: 'transparentModal', animation: 'none', headerShown: false }} />
        <Stack.Screen name="sign-out-confirm" options={{ presentation: 'transparentModal', animation: 'none', headerShown: false }} />
        <Stack.Screen name="assessment-confirm" options={{ presentation: 'transparentModal', animation: 'none', headerShown: false }} />
        <Stack.Screen name="session-manage" options={{ presentation: 'transparentModal', animation: 'none', headerShown: false }} />
        <Stack.Screen name="swap-exercise" options={{ presentation: 'transparentModal', animation: 'none', headerShown: false }} />
        <Stack.Screen name="session-reschedule" options={{ presentation: 'transparentModal', animation: 'none', headerShown: false }} />
        <Stack.Screen name="session-rest-adjust" options={{ presentation: 'transparentModal', animation: 'none', headerShown: false }} />
        <Stack.Screen name="equipment" options={{ animation: 'slide_from_bottom', headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="goals" options={{ animation: 'slide_from_bottom', headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="sport" options={{ animation: 'slide_from_bottom', headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="generate-plan" options={{ animation: 'slide_from_bottom', headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="plan-chat" options={{ animation: 'slide_from_bottom', headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="new-plan" options={{ presentation: 'transparentModal', animation: 'none', headerShown: false }} />
        <Stack.Screen name="injury-gate" options={{ presentation: 'transparentModal', animation: 'none', headerShown: false }} />
        <Stack.Screen name="injury-settings" options={{ presentation: 'transparentModal', animation: 'none', headerShown: false }} />
        <Stack.Screen name="injury-plan-info" options={{ presentation: 'transparentModal', animation: 'none', headerShown: false }} />
        <Stack.Screen name="subscription" options={{ presentation: 'transparentModal', animation: 'none', headerShown: false }} />
      </Stack.Protected>


      <Stack.Screen name="language" options={{ presentation: 'transparentModal', animation: 'none', headerShown: false }} />
      <Stack.Screen name="units" options={{ presentation: 'transparentModal', animation: 'none', headerShown: false }} />
      {/* Außerhalb des has_onboarded-Guards — die Sheets werden auch vom Onboarding gepusht (source=onboarding) */}
      <Stack.Screen name="sport-day-editor" options={{ presentation: 'transparentModal', animation: 'none', headerShown: false }} />
      <Stack.Screen name="training-day-editor" options={{ presentation: 'transparentModal', animation: 'none', headerShown: false }} />
    </Stack>
  )
}
