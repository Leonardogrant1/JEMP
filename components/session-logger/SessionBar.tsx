import { JempText } from '@/components/jemp-text';
import { useLifecycle } from '@/components/session-logger/session-lifecycle-context';
import { Colors, Cyan, Electric, GradientMid } from '@/constants/theme';
import { formatTimer } from '@/helpers/active-session-helpers';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { plannedSetCount } from '@/lib/prescription';
import { allExercisesDone, currentExerciseId, loggedSetCount, upcomingExerciseId } from '@/lib/session-progress';
import { useRestTimer } from '@/providers/rest-timer-provider';
import { useActiveSessionStore } from '@/stores/active-session-store';
import { useActiveSessionUIStore } from '@/stores/active-session-ui-store';
import { useSessionLoggerUIStore } from '@/stores/session-logger-ui-store';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import LottieView from 'lottie-react-native';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Reanimated, { FadeIn, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Feste Fußleiste des Session-Loggers: links Pause/Play für die Session-Uhr,
 * in der Mitte die aktuelle Übung, rechts Weiter zur nächsten unfertigen.
 * Während einer Satzpause zeigt die Mitte den Countdown. Ist alles geloggt,
 * wird die ganze Leiste zum Beenden-Knopf. Die Rest-Felder liegen im alten
 * UI-Store, weil der RestTimerProvider dorthin schreibt.
 */
export function SessionBar({ onFocusExercise, onFinishPress }: {
    onFocusExercise: (id: string) => void;
    onFinishPress: () => void;
}) {
    const { t } = useTranslation();
    const colorScheme = useColorScheme();
    const theme = Colors[(colorScheme ?? 'dark') as 'light' | 'dark'];
    const insets = useSafeAreaInsets();

    const { isStarted, isPaused, togglePause, blockedByOtherSession } = useLifecycle();
    const { stop, addTime } = useRestTimer();
    const isResting = useActiveSessionUIStore(s => s.isResting);
    const restSeconds = useActiveSessionUIStore(s => s.restSeconds);
    const totalRestSeconds = useActiveSessionUIStore(s => s.totalRestSeconds);

    const allExercises = useSessionLoggerUIStore(s => s.allExercises);
    const focusedId = useSessionLoggerUIStore(s => s.focusedExerciseId);
    const isCompleting = useSessionLoggerUIStore(s => s.isCompleting);
    const pendingSets = useActiveSessionStore(s => s.pendingSets);

    const currentId = currentExerciseId(allExercises, pendingSets, focusedId);
    const current = allExercises.find(ex => ex.id === currentId);
    const upcomingId = upcomingExerciseId(allExercises, pendingSets, currentId);

    // Der Beenden-Knopf unten erscheint erst, wenn WIRKLICH alles erledigt ist —
    // auch die Haken-Zeilen in Warm-up und Cooldown. Der Kopf
    // zählt nur die Satz-Übungen und bleibt jederzeit zum Beenden frei.
    const allLogged = allExercisesDone(allExercises, pendingSets);
    const finishGlow = useSharedValue(allLogged ? 1 : 0);
    useEffect(() => {
        finishGlow.value = withTiming(allLogged ? 1 : 0, { duration: 320 });
    }, [allLogged, finishGlow]);
    const glowStyle = useAnimatedStyle(() => ({ opacity: finishGlow.value }));

    const fraction = isResting && totalRestSeconds > 0 ? Math.min(1, restSeconds / totalRestSeconds) : 0;
    const running = isStarted && !isPaused;

    const caption = (() => {
        if (isPaused) return t('logger.clock_paused' as any);
        if (!current) return null;
        const planned = plannedSetCount(current);
        const set = Math.min(planned, loggedSetCount(current, pendingSets) + 1);
        return t('logger.set_of' as any, { current: set, total: planned });
    })();

    return (
        <View style={[styles.wrap, { paddingBottom: insets.bottom + 8 }]} pointerEvents="box-none">
            <View style={[styles.bar, { backgroundColor: theme.cardElevated, borderColor: theme.borderCard }]}>
                <Reanimated.View style={[StyleSheet.absoluteFill, glowStyle]} pointerEvents="none">
                    <LinearGradient
                        colors={[Cyan[500], Electric[500]]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={StyleSheet.absoluteFill}
                    />
                </Reanimated.View>
                {allLogged ? (
                    <Reanimated.View key="finish" entering={FadeIn.duration(280)}>
                        <Pressable
                            onPress={onFinishPress}
                            disabled={isCompleting}
                            accessibilityRole="button"
                            style={styles.finish}
                        >
                            {isCompleting
                                ? <ActivityIndicator color="#fff" />
                                : (
                                    <>
                                        {/* Spielt einmal ab, wenn der Knopf erscheint; auf dem Verlauf ganz in Weiß */}
                                        <LottieView
                                            autoPlay
                                            loop={false}
                                            source={require('@/assets/animations/check.json')}
                                            colorFilters={[{ keypath: '**', color: '#FFFFFF' }]}
                                            style={styles.finishCheck}
                                        />
                                        <JempText type="button" color="#fff">{t('ui.finish_session')}</JempText>
                                    </>
                                )}
                        </Pressable>
                    </Reanimated.View>
                ) : (
                    <Reanimated.View key="controls" entering={FadeIn.duration(200)}>
                    <View style={[styles.track, { backgroundColor: isResting ? theme.borderDivider : 'transparent' }]}>
                        <View style={[styles.fill, { width: `${fraction * 100}%` }]} />
                    </View>
                    <View style={styles.content}>
                        <Pressable
                            hitSlop={6}
                            onPress={togglePause}
                            disabled={blockedByOtherSession}
                            accessibilityRole="button"
                            accessibilityLabel={t((running ? 'logger.pause_clock' : 'logger.resume_clock') as any)}
                            style={[styles.roundBtn, { backgroundColor: theme.surface }]}
                        >
                            <Ionicons name={running ? 'pause' : 'play'} size={20} color={isPaused ? GradientMid : theme.text} />
                        </Pressable>

                        {isResting ? (
                            <View style={styles.middleRow}>
                                <View style={styles.middle}>
                                    <JempText type="caption" color={theme.textMuted}>{t('logger.rest_running' as any)}</JempText>
                                    <JempText type="h2" color={GradientMid} style={styles.time}>{formatTimer(restSeconds)}</JempText>
                                </View>
                                <Pressable hitSlop={8} onPress={() => addTime(15)} style={[styles.pill, { backgroundColor: theme.surface }]}>
                                    <JempText type="caption" color={theme.text}>{t('logger.plus_15s' as any)}</JempText>
                                </Pressable>
                                <Pressable
                                    hitSlop={8}
                                    onPress={stop}
                                    accessibilityRole="button"
                                    accessibilityLabel={t('logger.skip' as any)}
                                    style={[styles.pill, { backgroundColor: theme.surface }]}
                                >
                                    <Ionicons name="close" size={18} color={theme.text} />
                                </Pressable>
                            </View>
                        ) : (
                            <Pressable
                                style={styles.middle}
                                disabled={!current}
                                onPress={() => { if (current) onFocusExercise(current.id); }}
                            >
                                <JempText type="body-l" numberOfLines={1} color={current ? theme.text : theme.textMuted}>
                                    {current ? current.exercise.name : t('logger.all_done' as any)}
                                </JempText>
                                {caption && <JempText type="caption" color={theme.textSubtle} numberOfLines={1}>{caption}</JempText>}
                            </Pressable>
                        )}

                        <Pressable
                            hitSlop={6}
                            onPress={() => { if (upcomingId) onFocusExercise(upcomingId); }}
                            disabled={!upcomingId}
                            accessibilityRole="button"
                            accessibilityLabel={t('logger.next_exercise' as any)}
                            style={[styles.roundBtn, { backgroundColor: theme.surface }, !upcomingId && styles.disabled]}
                        >
                            <Ionicons name="play-skip-forward" size={18} color={theme.text} />
                        </Pressable>
                    </View>
                    </Reanimated.View>
                )}
            </View>
        </View>
    );
}

/** Platz, den die Leiste über der Safe-Area braucht — für das ScrollView-Padding. */
export const SESSION_BAR_HEIGHT = 76;

const styles = StyleSheet.create({
    wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 12, zIndex: 4 },
    bar: { borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
    track: { height: 3 },
    fill: { height: 3, backgroundColor: GradientMid },
    content: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 10, minHeight: 64 },
    finish: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, height: 67 },
    finishCheck: { width: 28, height: 28 },
    roundBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
    disabled: { opacity: 0.35 },
    middleRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
    middle: { flex: 1, gap: 1 },
    time: { fontVariant: ['tabular-nums'] },
    pill: { height: 34, minWidth: 34, borderRadius: 17, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
});
