import { JempText } from '@/components/jemp-text';
import { Sparks } from '@/components/session-summary/Sparks';
import { SummaryRing } from '@/components/session-summary/SummaryRing';
import { Colors, Cyan, Electric, GradientMid } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { streakWeek, type StreakDay } from '@/lib/streak';
import { usePlan } from '@/providers/plan-provider';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
    Easing, FadeInDown, FadeInUp, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming, ZoomIn,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const RING_SIZE = 180;
// Erst steht der alte Stand, dann springt die Zahl um
const FLIP_AFTER_MS = 900;
const WEEKDAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

function DayDot({ day, index }: { day: StreakDay; index: number }) {
    const colorScheme = useColorScheme();
    const theme = Colors[(colorScheme ?? 'dark') as 'light' | 'dark'];
    if (day.state === 'done') {
        return (
            <Animated.View
                entering={ZoomIn.delay(FLIP_AFTER_MS + 200 + index * 90).duration(320).springify().damping(11)}
                style={[styles.dot, styles.dotDone]}
            >
                <Ionicons name="checkmark" size={16} color="#fff" />
            </Animated.View>
        );
    }
    return (
        <View
            style={[
                styles.dot,
                day.state === 'rest'
                    ? { backgroundColor: theme.surface }
                    : { borderWidth: 1.5, borderColor: day.state === 'planned' ? theme.borderStrong : theme.borderCard },
            ]}
        />
    );
}

/**
 * Streak-Screen nach einer abgeschlossenen Session, wenn die Serie gewachsen
 * ist: die Zahl springt vom alten auf den neuen Stand, darunter die laufende
 * Woche. Kommt nach dem Schließen der Zusammenfassung.
 */
export default function SessionStreakScreen() {
    // streak: nur für die DEV-Vorschau — erzwingt einen Stand unabhängig vom Plan
    const { before, streak: previewStreak } = useLocalSearchParams<{ before?: string; streak?: string }>();
    const router = useRouter();
    const { t } = useTranslation();
    const colorScheme = useColorScheme();
    const theme = Colors[(colorScheme ?? 'dark') as 'light' | 'dark'];
    const insets = useSafeAreaInsets();

    const { streak: planStreak, calendarSessions } = usePlan();
    const streak = (__DEV__ && Number(previewStreak)) || planStreak;
    const week = useMemo(() => streakWeek(calendarSessions), [calendarSessions]);

    const previous = Math.max(0, Math.min(streak, Number(before) || 0));
    const [shown, setShown] = useState(previous);
    const pop = useSharedValue(1);

    useEffect(() => {
        if (previous === streak) return;
        const timer = setTimeout(() => {
            setShown(streak);
            pop.value = withSequence(
                withTiming(1.3, { duration: 140, easing: Easing.out(Easing.quad) }),
                withSpring(1, { damping: 9 }),
            );
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }, FLIP_AFTER_MS);
        return () => clearTimeout(timer);
    }, [previous, streak, pop]);

    const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));

    return (
        <View style={[styles.root, { backgroundColor: theme.background, paddingTop: insets.top }]}>
            <View style={styles.content}>
                <Animated.View entering={FadeInDown.duration(420)} style={styles.titleBlock}>
                    <JempText type="h1" style={styles.centerText}>{t('streak.title' as any)}</JempText>
                    <JempText type="body-l" color={theme.textMuted} style={styles.centerText}>
                        {streak <= 1 ? t('streak.first_day' as any) : t('streak.days_in_a_row' as any, { count: streak })}
                    </JempText>
                </Animated.View>

                <Animated.View entering={ZoomIn.delay(150).duration(450).springify().damping(12)} style={styles.ringWrap}>
                    <Sparks width={RING_SIZE * 0.7} rise={RING_SIZE * 0.75} />
                    <SummaryRing size={RING_SIZE} strokeWidth={7} progress={1} trackColor={theme.borderCard} delay={250}>
                        <Animated.View style={[styles.count, popStyle]}>
                            <JempText type="hero" style={styles.countText}>{shown}</JempText>
                            <Ionicons name="flame" size={40} color={GradientMid} />
                        </Animated.View>
                    </SummaryRing>
                </Animated.View>

                <Animated.View entering={FadeInUp.delay(500).duration(420)} style={styles.week}>
                    {week.map((day, i) => (
                        <View key={day.date} style={styles.day}>
                            <JempText type="caption" color={day.isToday ? theme.text : theme.textMuted}>
                                {t(`onboarding.workout_prefs_day_${WEEKDAY_KEYS[i]}` as any)}
                            </JempText>
                            <DayDot day={day} index={i} />
                        </View>
                    ))}
                </Animated.View>
            </View>

            <Animated.View entering={FadeInUp.delay(FLIP_AFTER_MS + 400).duration(400)} style={[styles.btnWrap, { paddingBottom: insets.bottom + 16 }]}>
                <Pressable onPress={() => router.back()} style={styles.btn} accessibilityRole="button">
                    <LinearGradient colors={[Cyan[500], Electric[500]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.btnGradient}>
                        <JempText type="button" color="#fff">{t('ui.continue')}</JempText>
                    </LinearGradient>
                </Pressable>
            </Animated.View>
        </View>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1 },
    content: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 44, paddingHorizontal: 24 },
    titleBlock: { alignItems: 'center', gap: 6 },
    centerText: { textAlign: 'center' },
    ringWrap: { width: RING_SIZE, height: RING_SIZE },
    count: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    countText: { fontVariant: ['tabular-nums'] },
    week: { flexDirection: 'row', alignSelf: 'stretch', justifyContent: 'space-between' },
    day: { alignItems: 'center', gap: 8, flex: 1 },
    dot: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
    dotDone: { backgroundColor: GradientMid },
    btnWrap: { paddingHorizontal: 24 },
    btn: { borderRadius: 100, overflow: 'hidden', width: '100%' },
    btnGradient: { height: 56, alignItems: 'center', justifyContent: 'center' },
});
