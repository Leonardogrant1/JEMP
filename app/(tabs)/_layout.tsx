import Logo from '@/assets/icons/logo.svg';
import { SessionCongrats } from '@/components/active-session/SessionCongrats';
import { TabBar } from '@/components/tab-bar';
import { Colors, Cyan, Electric } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { acquireBackgroundAudio, addBackgroundTickListener, releaseBackgroundAudio } from '@/lib/background-timer-audio';
import { useAuth } from '@/providers/auth-provider';
import { useCurrentUser } from '@/providers/current-user-provider';
import { useNotifications } from '@/providers/notification-provider';
import { queryKeys } from '@/queries/query-keys';
import { PREMIUM_IDENTIFIER } from '@/services/purchases/revenuecat/constants';
import { useRevenueCat } from '@/services/purchases/revenuecat/providers/RevenueCatProvider';
import { supabase } from '@/services/supabase/client';
import { useDevToolsStore } from '@/stores/dev-tools-store';
import { useOnboardingStore } from '@/stores/onboarding-store';
import { usePlanGenerationStore } from '@/stores/plan-generation-store';
import { useTutorialStore } from '@/stores/tutorial-store';
import { devResetPlan } from '@/utils/dev-reset-plan';
import { resetOnboardingProfile } from '@/utils/reset-onboarding';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import { AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useActiveSessionStore } from '@/stores/active-session-store';
import { useBlockIntroStore } from '@/stores/block-intro-store';
import { router, Tabs } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { NoCapture } from '@/components/ui/no-capture';

export default function TabLayout() {
  const { session, signOut } = useAuth();
  const { refreshProfile, profile } = useCurrentUser();
  const { registerPushNotificationsAndSaveToken } = useNotifications();
  const { hasEntitlement } = useRevenueCat();
  const resetOnboardingStore = useOnboardingStore(s => s.reset);
  const setHasSeenTutorial = useTutorialStore(s => s.setHasSeenTutorial);
  const queryClient = useQueryClient();
  const [devOpen, setDevOpen] = useState(false);
  const devButtonsVisible = useDevToolsStore(s => s.devButtonsVisible);
  const hideSparklineData = useDevToolsStore(s => s.hideSparklineData);
  const forcePlanEmpty = useDevToolsStore(s => s.forcePlanEmpty);
  const bypassPaywall = useDevToolsStore(s => s.bypassPaywall);
  const [showDevCongrats, setShowDevCongrats] = useState(false);
  const [showWelcomeDialog, setShowWelcomeDialog] = useState(false);
  const hasSeenTutorial = useTutorialStore(s => s.hasSeenTutorial);
  const { t } = useTranslation();
  const colorScheme = useColorScheme();
  const theme = Colors[(colorScheme ?? 'dark') as 'light' | 'dark'];
  const isSubscribed = hasEntitlement(PREMIUM_IDENTIFIER);

  useEffect(() => {
    if (session?.user?.id) {
      usePlanGenerationStore.getState().subscribe(session.user.id);
      return () => usePlanGenerationStore.getState().unsubscribe();
    }
  }, [session?.user?.id]);

  // DEV timer test — same mechanics as the in-session timers (wall-clock,
  // background audio keeper, countdown sounds) without needing an active session
  const TIMER_TEST_SECONDS = 20;
  const [timerTestRemaining, setTimerTestRemaining] = useState<number | null>(null);
  const timerTestIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timerTestEndsAtRef = useRef<number | null>(null);
  const timerTestAnnouncedRef = useRef<number | null>(null);
  const timerTestTickRef = useRef<AudioPlayer | null>(null);
  const timerTestEndRef = useRef<AudioPlayer | null>(null);
  const timerTestRemoveListenerRef = useRef<(() => void) | null>(null);

  function stopTimerTest() {
    if (timerTestIntervalRef.current) {
      clearInterval(timerTestIntervalRef.current);
      timerTestIntervalRef.current = null;
    }
    if (timerTestRemoveListenerRef.current) {
      timerTestRemoveListenerRef.current();
      timerTestRemoveListenerRef.current = null;
    }
    timerTestEndsAtRef.current = null;
    releaseBackgroundAudio('dev-timer-test');
    setTimerTestRemaining(null);
  }

  async function startTimerTest() {
    if (timerTestIntervalRef.current) {
      stopTimerTest();
      return;
    }
    await setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'mixWithOthers',
    });
    if (!timerTestTickRef.current) timerTestTickRef.current = createAudioPlayer(require('@/assets/sounds/countdown.mp3'));
    if (!timerTestEndRef.current) timerTestEndRef.current = createAudioPlayer(require('@/assets/sounds/countdown_end.mp3'));
    acquireBackgroundAudio('dev-timer-test');
    timerTestEndsAtRef.current = Date.now() + TIMER_TEST_SECONDS * 1000;
    timerTestAnnouncedRef.current = null;
    setTimerTestRemaining(TIMER_TEST_SECONDS);
    const tick = () => {
      if (timerTestEndsAtRef.current === null) return;
      const remaining = Math.ceil((timerTestEndsAtRef.current - Date.now()) / 1000);
      if (remaining !== timerTestAnnouncedRef.current) {
        timerTestAnnouncedRef.current = remaining;
        if (remaining > 0 && remaining <= 3) {
          timerTestTickRef.current?.seekTo(0).then(() => timerTestTickRef.current?.play());
        } else if (remaining <= 0) {
          timerTestEndRef.current?.seekTo(0).then(() => timerTestEndRef.current?.play());
        }
      }
      if (remaining <= 0) {
        stopTimerTest();
      } else {
        setTimerTestRemaining(remaining);
      }
    };
    timerTestIntervalRef.current = setInterval(tick, 250);
    // Background audio events keep ticking on Android while the screen is
    // locked (JS interval timers pause there)
    timerTestRemoveListenerRef.current = addBackgroundTickListener(tick);
  }

  useEffect(() => () => {
    if (timerTestIntervalRef.current) clearInterval(timerTestIntervalRef.current);
    if (timerTestRemoveListenerRef.current) timerTestRemoveListenerRef.current();
    releaseBackgroundAudio('dev-timer-test');
    timerTestTickRef.current?.remove();
    timerTestEndRef.current?.remove();
  }, []);

  useEffect(() => {
    if (!hasSeenTutorial || !profile?.id) return;

    (async () => {
      const shown = await AsyncStorage.getItem('welcome_dialog_shown');
      if (shown) return;

      // Check whether a plan already exists
      const { data } = await supabase
        .from('workout_plans')
        .select('id')
        .eq('user_id', profile.id)
        .limit(1)
        .maybeSingle();

      if (!data) {
        await AsyncStorage.setItem('welcome_dialog_shown', 'true');
        setShowWelcomeDialog(true);
      }
    })();
  }, [hasSeenTutorial, profile?.id]);

  return (
    <View style={{ flex: 1 }}>
      <Tabs
        tabBar={props => <TabBar {...props} />}
        // Workaround für react-navigation#12755: mit Tab-Animation werden bei
        // schnellem Wechsel Szenen von react-native-screens abgehängt → blank screen
        detachInactiveScreens={false}
        screenOptions={{ headerShown: false, animation: "shift" }}
      >
        <Tabs.Screen name="index" />
        <Tabs.Screen name="plan" />
        <Tabs.Screen name="assessments" />
        <Tabs.Screen name="progress" />
        <Tabs.Screen name="profile" />
      </Tabs>

      {__DEV__ && devButtonsVisible && (
        <View style={styles.debugContainer} pointerEvents="box-none">
          <TouchableOpacity
            style={[styles.debugToggle, devOpen && styles.debugToggleActive]}
            onPress={() => setDevOpen(o => !o)}
          >
            <Text style={styles.debugButtonText}>🛠</Text>
          </TouchableOpacity>

          {devOpen && (
            <>
              <View style={[styles.debugButton, { backgroundColor: isSubscribed ? 'rgba(34,197,94,0.85)' : 'rgba(100,100,100,0.85)' }]}>
                <Text style={styles.debugButtonText}>
                  {isSubscribed ? '✅ full_access active' : '🔒 no subscription'}
                </Text>
              </View>

              <TouchableOpacity
                style={styles.debugButton}
                onPress={async () => {
                  await signOut();
                }}
              >
                <Text style={styles.debugButtonText}>🚪 Sign Out</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.debugButton}
                onPress={async () => {
                  if (!session) return;
                  try {
                    await resetOnboardingProfile(session.user.id);
                    resetOnboardingStore();
                    await refreshProfile();
                  } catch (e: any) {
                    Alert.alert('Reset failed', e.message);
                  }
                }}
              >
                <Text style={styles.debugButtonText}>🔄 Reset Onboarding</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.debugButton}
                onPress={() => {
                  setHasSeenTutorial(false);
                }}
              >
                <Text style={styles.debugButtonText}>🎓 Reset Tutorial</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.debugButton}
                onPress={async () => {
                  await AsyncStorage.removeItem('welcome_dialog_shown');
                  setShowWelcomeDialog(true);
                }}
              >
                <Text style={styles.debugButtonText}>👋 Show Welcome Dialog</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.debugButton}
                onPress={async () => {
                  if (!session) return;
                  await supabase
                    .from('user_profiles')
                    .update({ has_onboarded: false })
                    .eq('id', session.user.id);
                  resetOnboardingStore();
                  setHasSeenTutorial(false);
                  await refreshProfile();
                }}
              >
                <Text style={styles.debugButtonText}>🔁 Reset All</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.debugButton}
                onPress={() => {
                  setDevOpen(false);
                  router.push('/session-streak?before=2&streak=3' as any);
                }}
              >
                <Text style={styles.debugButtonText}>🔥 Streak Screen</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.debugButton}
                onPress={() => useBlockIntroStore.getState().reset()}
              >
                <Text style={styles.debugButtonText}>📘 Reset Block-Einführungen</Text>
              </TouchableOpacity>

              {/* Start und abgehakte Sätze liegen bis zum Beenden nur auf dem Gerät */}
              <TouchableOpacity
                style={styles.debugButton}
                onPress={() => {
                  useActiveSessionStore.getState().clear();
                  Alert.alert('Session-Stand gelöscht', 'Start und abgehakte Sätze auf diesem Gerät sind verworfen.');
                }}
              >
                <Text style={styles.debugButtonText}>🧹 Reset laufende Session (Gerät)</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.debugButton}
                onPress={async () => {
                  if (!session) return;
                  try {
                    const { sessionsCreated } = await devResetPlan(session.user.id);
                    await queryClient.invalidateQueries({ queryKey: ['plan'] });
                    await queryClient.invalidateQueries({ queryKey: ['session-detail'] });
                    await queryClient.invalidateQueries({ queryKey: ['plan-exercise-progress'] });
                    Alert.alert('Plan Reset', `${sessionsCreated} sessions rescheduled for the next 4 weeks`);
                  } catch (e: any) {
                    Alert.alert('Reset failed', e.message);
                  }
                }}
              >
                <Text style={styles.debugButtonText}>♻️ Reset Plan</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.debugButton}
                onPress={async () => {
                  if (!session) return;
                  // Backfill-MMKV-Flag bleibt gesetzt, sonst stellt der Backfill
                  // alle Unlocks sofort still wieder her (keine Celebration testbar)
                  const { error } = await supabase
                    .from('user_achievements')
                    .delete()
                    .eq('user_id', session.user.id);
                  if (error) {
                    Alert.alert('Reset failed', error.message);
                    return;
                  }
                  await queryClient.invalidateQueries({ queryKey: queryKeys.userAchievements(session.user.id) });
                  Alert.alert('Achievements', 'All unlocks deleted');
                }}
              >
                <Text style={styles.debugButtonText}>🏅 Reset Achievements</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.debugButton}
                onPress={async () => {
                  try {
                    const { data, error } = await supabase.functions.invoke('create-user-assessments');
                    if (error) throw error;
                    await queryClient.invalidateQueries({ queryKey: ['assessments'] });
                    Alert.alert('Assessments', `Created for ${data?.users_notified ?? 0} user(s)`);
                  } catch (e: any) {
                    Alert.alert('Error', e.message);
                  }
                }}
              >
                <Text style={styles.debugButtonText}>📋 Create Assessments</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.debugButton}
                onPress={async () => {
                  const { error } = await supabase.rpc('fn_take_category_level_snapshot');
                  if (error) Alert.alert('Snapshot failed', error.message);
                  else Alert.alert('Done', 'Category level snapshot written');
                }}
              >
                <Text style={styles.debugButtonText}>📸 Snapshot Levels</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.debugButton, hideSparklineData && { backgroundColor: 'rgba(34,197,94,0.85)' }]}
                onPress={() => useDevToolsStore.getState().toggleHideSparklineData()}
              >
                <Text style={styles.debugButtonText}>
                  {hideSparklineData ? '📉 Charts: empty state ON' : '📉 Charts: empty state'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.debugButton, forcePlanEmpty && { backgroundColor: 'rgba(34,197,94,0.85)' }]}
                onPress={() => useDevToolsStore.getState().toggleForcePlanEmpty()}
              >
                <Text style={styles.debugButtonText}>
                  {forcePlanEmpty ? '🗓 Plan: empty state ON' : '🗓 Plan: empty state'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.debugButton, !bypassPaywall && { backgroundColor: 'rgba(234,179,8,0.85)' }]}
                onPress={() => useDevToolsStore.getState().toggleBypassPaywall()}
              >
                <Text style={styles.debugButtonText}>
                  {bypassPaywall ? '🔓 Paywall Bypass: ON' : '🔒 Paywall Bypass: OFF'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.debugButton}
                onPress={async () => {
                  if (!session) return;
                  const { error } = await supabase.rpc('fn_dev_seed_category_history', {
                    p_days: 10,
                  });
                  if (error) Alert.alert('Seed failed', error.message);
                  else {
                    await queryClient.invalidateQueries({ queryKey: ['category-history'] });
                    Alert.alert('Done', '10 days of history seeded');
                  }
                }}
              >
                <Text style={styles.debugButtonText}>🌱 Seed History</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.debugButton}
                onPress={async () => {
                  try {
                    await registerPushNotificationsAndSaveToken();
                    Alert.alert('Notifications', 'Token registered successfully');
                  } catch (e: any) {
                    Alert.alert('Error', e.message);
                  }
                }}
              >
                <Text style={styles.debugButtonText}>🔔 Register Notifications</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.debugButton}
                onPress={async () => {
                  try {
                    const { error } = await supabase.functions.invoke('test-push-notification');
                    if (error) throw error;
                    Alert.alert('Remote Notification', 'Push sent');
                  } catch (e: any) {
                    Alert.alert('Error', e.message);
                  }
                }}
              >
                <Text style={styles.debugButtonText}>📲 Remote Notification</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.debugButton, timerTestRemaining !== null && { backgroundColor: 'rgba(34,197,94,0.85)' }]}
                onPress={startTimerTest}
              >
                <Text style={styles.debugButtonText}>
                  {timerTestRemaining !== null ? `⏱ Timer Test… ${timerTestRemaining}s` : `⏱ Timer Test (${TIMER_TEST_SECONDS}s)`}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.debugButton}
                onPress={() => {
                  setDevOpen(false);
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
                  setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy), 150);
                  setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy), 300);
                  setTimeout(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success), 500);
                  setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy), 700);
                  setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy), 850);
                  setShowDevCongrats(true);
                }}
              >
                <Text style={styles.debugButtonText}>🏆 Congrats Dialog</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      )}

      {/* DEV-Preview des echten Finish-Screens der Active Session — Dummy-Daten,
          exakt wie nach einer echten Session; der Summary-Button schließt hier nur */}
      <Modal animationType="fade" visible={showDevCongrats} statusBarTranslucent>
        <SessionCongrats
          sessionName="Unterkörper Power — Woche 3"
          buttonLabel={t('ui.view_summary')}
          onPress={() => setShowDevCongrats(false)}
        />
      </Modal>

      <Modal transparent animationType="fade" visible={showWelcomeDialog} statusBarTranslucent>
        <View style={styles.congratsOverlay}>
          <View style={[styles.congratsCard, { backgroundColor: theme.surface }]}>
            <Logo width={64} height={64} />
            <NoCapture>
              <Text style={[styles.congratsTitle, { color: theme.text }]}>
                {t('ui.welcome_dialog_title', { name: profile?.first_name ?? '' })}
              </Text>
            </NoCapture>
            <Text style={[styles.congratsSubtitle, { color: theme.textMuted }]}>
              {t('ui.welcome_dialog_body')}
            </Text>
            <Pressable
              onPress={() => {
                setShowWelcomeDialog(false);
                router.navigate('/(tabs)/plan');
              }}
              style={styles.congratsBtn}
            >
              <LinearGradient
                colors={[Cyan[500], Electric[500]]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.congratsBtnGradient}
              >
                <Text style={styles.congratsBtnText}>{t('ui.welcome_dialog_cta')}</Text>
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  debugContainer: {
    position: 'absolute',
    top: 80,
    right: 16,
    gap: 8,
    alignItems: 'flex-end',
    zIndex: 9999,
  },
  debugToggle: {
    backgroundColor: 'rgba(255,59,48,0.5)',
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  debugToggleActive: {
    backgroundColor: 'rgba(255,59,48,0.85)',
  },
  debugButton: {
    backgroundColor: 'rgba(255,59,48,0.85)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  debugButtonText: {
    color: 'white',
    fontSize: 12,
    fontWeight: '600',
  },
  congratsOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  congratsCard: {
    width: '100%',
    borderRadius: 24,
    padding: 32,
    alignItems: 'center',
    gap: 16,
  },
  congratsEmoji: { fontSize: 64, lineHeight: 72 },
  congratsTitle: { fontSize: 28, fontWeight: '800', textAlign: 'center' },
  congratsSubtitle: { fontSize: 16, textAlign: 'center' },
  congratsBtn: { marginTop: 8, width: '100%', borderRadius: 100, overflow: 'hidden' },
  congratsBtnGradient: { height: 52, alignItems: 'center', justifyContent: 'center' },
  congratsBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
