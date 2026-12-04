import { JempText } from '@/components/jemp-text';
import { useLifecycle } from '@/components/session-logger/session-lifecycle-context';
import { Colors, Cyan, Electric, GradientMid } from '@/constants/theme';
import { formatTimer } from '@/helpers/active-session-helpers';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { elapsedSeconds, type ClockPause } from '@/lib/session-clock';
import { formatVolume } from '@/lib/session-summary-stats';
import { openSetCount, sessionStats } from '@/lib/session-progress';
import { useActiveSessionStore } from '@/stores/active-session-store';
import { useSessionLoggerUIStore } from '@/stores/session-logger-ui-store';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

function useElapsedSeconds(startedAt: string | null, clock: ClockPause): number {
    const [now, setNow] = useState(() => Date.now());
    // Tickt auch während einer Pause weiter: so ist `now` beim Fortsetzen frisch
    useEffect(() => {
        if (!startedAt) return;
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, [startedAt]);
    return elapsedSeconds(startedAt, clock, now);
}

function formatElapsed(seconds: number): string {
    if (seconds < 3600) return formatTimer(seconds);
    const hours = Math.floor(seconds / 3600);
    return `${hours}:${formatTimer(seconds % 3600)}`;
}

/** Kopf des Session-Loggers: Schließen, Name, Start/Beenden, drei Kennzahlen (Spec §4.1). */
export function LoggerHeader({ name, onClose, onFinishPress }: {
    name: string;
    onClose: () => void;
    onFinishPress: () => void;
}) {
    const { t, i18n } = useTranslation();
    const colorScheme = useColorScheme();
    const theme = Colors[(colorScheme ?? 'dark') as 'light' | 'dark'];

    const { isStarted, startedAt, pausedMs, pausedAt, isPaused, start, blockedByOtherSession } = useLifecycle();
    const allExercises = useSessionLoggerUIStore(s => s.allExercises);
    const isCompleting = useSessionLoggerUIStore(s => s.isCompleting);
    const pendingSets = useActiveSessionStore(s => s.pendingSets);

    const elapsed = useElapsedSeconds(isStarted ? startedAt : null, { pausedMs, pausedAt });
    const stats = sessionStats(allExercises, pendingSets);
    const allLogged = stats.loggedSets > 0 && openSetCount(allExercises, pendingSets) === 0;
    // Start und „alles geloggt" sind die beiden Momente, in denen der Knopf ruft
    const highlighted = !isStarted || allLogged;

    return (
        <View style={styles.root}>
            <View style={styles.topRow}>
                <Pressable onPress={onClose} hitSlop={12} style={[styles.closeBtn, { backgroundColor: theme.surface }]}>
                    <Ionicons name="chevron-down" size={22} color={theme.text} />
                </Pressable>
                <JempText type="h2" numberOfLines={1} style={styles.name}>{name}</JempText>
                <Pressable
                    onPress={isStarted ? onFinishPress : start}
                    disabled={isCompleting || blockedByOtherSession}
                    style={[styles.actionBtn, !highlighted && { backgroundColor: theme.surface }]}
                >
                    {highlighted && (
                        <LinearGradient
                            colors={[Cyan[500], Electric[500]]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={StyleSheet.absoluteFill}
                        />
                    )}
                    {isCompleting
                        ? <ActivityIndicator color="#fff" />
                        : (
                            <JempText type="button" color={highlighted ? '#fff' : theme.text}>
                                {isStarted ? t('ui.finish') : t('logger.start' as any)}
                            </JempText>
                        )}
                </Pressable>
            </View>

            <View style={[styles.stats, { borderBottomColor: theme.borderDivider }]}>
                <View style={styles.stat}>
                    <JempText type="caption" color={theme.textMuted}>{t('logger.duration' as any)}</JempText>
                    <JempText type="h2" color={isPaused ? theme.textMuted : isStarted ? GradientMid : theme.text} style={styles.statValue}>
                        {formatElapsed(elapsed)}
                    </JempText>
                </View>
                <View style={styles.stat}>
                    <JempText type="caption" color={theme.textMuted}>{t('logger.volume' as any)}</JempText>
                    <JempText type="h2" style={styles.statValue}>{formatVolume(stats.volumeKg, i18n.language)}</JempText>
                </View>
                <View style={styles.stat}>
                    <JempText type="caption" color={theme.textMuted}>{t('logger.sets' as any)}</JempText>
                    <JempText type="h2" style={styles.statValue}>{stats.loggedSets}/{stats.plannedSets}</JempText>
                </View>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    root: { paddingHorizontal: 20, paddingTop: 8 },
    topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    closeBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
    name: { flex: 1 },
    actionBtn: {
        minWidth: 92, height: 40, borderRadius: 20, paddingHorizontal: 18,
        alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    },
    stats: { flexDirection: 'row', paddingTop: 16, paddingBottom: 14, borderBottomWidth: StyleSheet.hairlineWidth },
    stat: { flex: 1, gap: 2 },
    statValue: { fontVariant: ['tabular-nums'] },
});
