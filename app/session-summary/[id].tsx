import { JempText } from '@/components/jemp-text';
import { CountUp } from '@/components/session-summary/CountUp';
import { milestoneLabel, SessionHighlights, topSetLabel } from '@/components/session-summary/SessionHighlights';
import { ShareStoryCard, type ShareStoryCardProps } from '@/components/session-summary/ShareStoryCard';
import { ShareButton } from '@/components/share/ShareButton';
import { ShareStoryModal } from '@/components/share/ShareStoryModal';
import { SummaryExerciseList } from '@/components/session-summary/SummaryExerciseList';
import { SummaryRing } from '@/components/session-summary/SummaryRing';
import { WorkoutPulse } from '@/components/session-summary/WorkoutPulse';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Colors, GradientMid } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { durationMinutes } from '@/lib/session-clock';
import { sessionHighlights, type HighlightExercise, type Milestone } from '@/lib/session-highlights';
import { formatVolume, summaryStats } from '@/lib/session-summary-stats';
import { useDismissExerciseRecord, useSessionRecordsQuery } from '@/queries/use-exercise-records-query';
import { useSessionRepeatsQuery } from '@/queries/use-session-repeats-query';
import { usePlan } from '@/providers/plan-provider';
import { useSessionSummaryQuery } from '@/queries/use-session-summary-query';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState, type ComponentProps, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useSessionText } from '@/hooks/use-session-text';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

const RING_SIZE = 232;
// Platz, den der schwebende Teilen-Knopf über der Safe-Area braucht
const SHARE_BAR_HEIGHT = 64;
// Mehr Erfolge sprengen die Story-Karte
const MAX_STORY_ACHIEVEMENTS = 3;
// Der Screen baut sich von oben nach unten auf
const STEP_MS = 110;
const enter = (step: number) => FadeInDown.duration(420).delay(step * STEP_MS);

// ── Helpers ──────────────────────────────────────────────────────────────

function TopBar({ onClose }: { onClose: () => void }) {
    const { t } = useTranslation();
    const colorScheme = useColorScheme();
    const theme = Colors[(colorScheme ?? 'dark') as 'light' | 'dark'];
    return (
        <View style={styles.topBar}>
            <Pressable
                onPress={onClose}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel={t('ui.close')}
                style={[styles.closeBtn, { backgroundColor: theme.surface }]}
            >
                <Ionicons name="close" size={22} color={theme.text} />
            </Pressable>
            <JempText type="h2" style={styles.topTitle}>{t('ui.session_completed')}</JempText>
            <View style={styles.closeBtn} />
        </View>
    );
}

function Stat({ icon, label, children }: {
    icon: ComponentProps<typeof Ionicons>['name'];
    label: string;
    children: ReactNode;
}) {
    const colorScheme = useColorScheme();
    const theme = Colors[(colorScheme ?? 'dark') as 'light' | 'dark'];
    return (
        <View style={styles.stat}>
            {children}
            <View style={styles.statLabel}>
                <Ionicons name={icon} size={14} color={GradientMid} />
                <JempText type="caption" color={theme.textMuted} numberOfLines={1}>{label}</JempText>
            </View>
        </View>
    );
}

/** Layout-treuer Platzhalter: Titel, Ring, Kennzahlen, Übungs-Karten */
function SessionSummarySkeleton() {
    return (
        <View style={styles.skeleton}>
            <Skeleton width="65%" height={30} />
            <Skeleton width="35%" height={14} />
            <Skeleton width={RING_SIZE} height={RING_SIZE} borderRadius={RING_SIZE / 2} style={styles.skeletonRing} />
            <Skeleton height={48} borderRadius={12} />
            {[0, 1].map(row => <Skeleton key={row} height={140} borderRadius={14} />)}
        </View>
    );
}

// ── Screen ───────────────────────────────────────────────────────────────

export default function SessionSummaryScreen() {
    const { id, fresh, streakBefore } = useLocalSearchParams<{ id: string; fresh?: string; streakBefore?: string }>();
    const router = useRouter();
    const { t, i18n } = useTranslation();
    const sessionText = useSessionText();
    const colorScheme = useColorScheme();
    const theme = Colors[(colorScheme ?? 'dark') as 'light' | 'dark'];

    const insets = useSafeAreaInsets();

    const { data: session, isLoading } = useSessionSummaryQuery(id);

    const { data: repeats } = useSessionRepeatsQuery(session);

    const performedExercises = useMemo<HighlightExercise[]>(() => (session?.blocks ?? []).flatMap(block =>
        block.exercises
            .filter(ex => ex.performed_sets.length > 0)
            .map(ex => ({
                exerciseId: ex.exercise.id,
                name: ex.exercise.name,
                target_load_type: ex.target_load_type,
                performed_sets: ex.performed_sets,
            })),
    ), [session]);
    const { data: records } = useSessionRecordsQuery(session?.id);
    // Ohne Bestwert-Zeilen (lädt noch / offline) erscheinen die Highlights ohne Meilensteine
    const highlights = useMemo(() => sessionHighlights(performedExercises, records ?? []), [performedExercises, records]);
    const dismissRecord = useDismissExerciseRecord(session?.id);
    const [dismissTarget, setDismissTarget] = useState<{ milestone: Milestone; name: string } | null>(null);

    const stats = useMemo(() => (session ? summaryStats(session.blocks) : null), [session]);
    const minutes = session ? durationMinutes(session.started_at, session.completed_at, session.paused_seconds) : null;

    // Direkt nach dem Workout: ist die Serie gewachsen, folgt der Streak-Screen
    const { streak } = usePlan();
    function onClose() {
        const before = Number(streakBefore);
        if (fresh === '1' && Number.isFinite(before) && streak > before) {
            router.replace(`/session-streak?before=${before}` as any);
        } else {
            router.back();
        }
    }

    const [shareOpen, setShareOpen] = useState(false);

    function onSharePress() {
        Haptics.selectionAsync();
        setShareOpen(true);
    }

    if (isLoading) {
        return (
            <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]} edges={['top']}>
                <TopBar onClose={onClose} />
                <SessionSummarySkeleton />
            </SafeAreaView>
        );
    }

    if (!session || !stats) {
        return (
            <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]}>
                <TopBar onClose={onClose} />
                <View style={styles.centered}>
                    <JempText type="body-l" color={theme.textMuted}>{t('ui.session_not_found')}</JempText>
                </View>
            </SafeAreaView>
        );
    }

    const date = session.completed_at
        ? new Date(session.completed_at).toLocaleDateString(i18n.language, { day: 'numeric', month: 'long' })
        : null;
    const subline = [date, minutes !== null ? `${minutes} ${t('ui.min')}` : null].filter(Boolean).join(' · ');

    // Story-Karte: die Minuten stehen dort groß, darum nur das Datum darunter
    const shareCard: ShareStoryCardProps = {
        title: sessionText.name(session.name),
        subline: date ?? '',
        minutes: minutes !== null ? String(minutes) : '–',
        minutesLabel: t('ui.min'),
        stats: [
            { label: t('logger.volume' as any), value: formatVolume(stats.volumeKg, i18n.language) },
            { label: t('ui.sets'), value: String(stats.sets) },
            { label: t('ui.reps'), value: String(stats.reps) },
        ],
        // Nur echte Bestwerte — verdächtige Werte werden nicht gefeiert
        achievements: highlights
            .filter(h => h.milestone && !h.milestone.suspect)
            .slice(0, MAX_STORY_ACHIEVEMENTS)
            .map(h => ({ name: h.name, value: topSetLabel(h.top, t, i18n.language), label: milestoneLabel(h.milestone!, t, i18n.language) })),
    };

    return (
        <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]} edges={['top']}>
            <TopBar onClose={onClose} />

            <ScrollView
                contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + SHARE_BAR_HEIGHT + 32 }]}
                showsVerticalScrollIndicator={false}
            >
                <Animated.View entering={enter(0)} style={styles.titleBlock}>
                    <JempText type="h1" style={styles.centerText}>{sessionText.name(session.name)}</JempText>
                    {subline !== '' && <JempText type="body-sm" color={theme.textMuted}>{subline}</JempText>}
                </Animated.View>

                <Animated.View entering={enter(1)} style={styles.ringWrap}>
                    <SummaryRing size={RING_SIZE} progress={stats.completion} trackColor={theme.borderCard} delay={STEP_MS + 200}>
                        {minutes !== null ? (
                            <CountUp
                                type="h1"
                                value={minutes}
                                delay={STEP_MS + 200}
                                format={n => `${n} ${t('ui.min')}`}
                                style={styles.ringValue}
                            />
                        ) : (
                            <JempText type="h1" style={styles.ringValue}>–</JempText>
                        )}
                        <JempText type="body-sm" color={theme.textMuted}>
                            {t('summary.sets_done' as any, { done: stats.sets, planned: Math.max(stats.plannedSets, stats.sets) })}
                        </JempText>
                    </SummaryRing>
                </Animated.View>

                <Animated.View entering={enter(2)} style={styles.stats}>
                    <Stat icon="barbell-outline" label={t('logger.volume' as any)}>
                        <CountUp
                            type="h2"
                            value={Math.round(stats.volumeKg)}
                            delay={2 * STEP_MS + 200}
                            format={n => formatVolume(n, i18n.language)}
                            style={styles.statValue}
                        />
                    </Stat>
                    <Stat icon="list-outline" label={t('ui.exercises')}>
                        <CountUp type="h2" value={stats.exercises} delay={2 * STEP_MS + 200} style={styles.statValue} />
                    </Stat>
                    <Stat icon="repeat-outline" label={t('ui.sets')}>
                        <CountUp type="h2" value={stats.sets} delay={2 * STEP_MS + 200} style={styles.statValue} />
                    </Stat>
                    <Stat icon="sync-outline" label={t('ui.reps')}>
                        <CountUp type="h2" value={stats.reps} delay={2 * STEP_MS + 200} style={styles.statValue} />
                    </Stat>
                </Animated.View>

                <Animated.View entering={enter(3)} style={styles.pulse}>
                    <WorkoutPulse stats={stats} repeats={repeats ?? []} />
                </Animated.View>

                {highlights.length > 0 && (
                    <Animated.View entering={enter(4)} style={styles.pulse}>
                        <SessionHighlights
                            highlights={highlights}
                            onMilestonePress={(milestone, name) => setDismissTarget({ milestone, name })}
                        />
                    </Animated.View>
                )}

                <Animated.View entering={enter(5)} style={styles.body}>
                    <SummaryExerciseList blocks={session.blocks} />
                </Animated.View>
            </ScrollView>

            {/* Schwebender Teilen-Knopf — öffnet die Story-Vorschau mit Foto */}
            <Animated.View
                entering={FadeInUp.duration(420).delay(6 * STEP_MS)}
                style={[styles.shareWrap, { paddingBottom: insets.bottom + 8 }]}
                pointerEvents="box-none"
            >
                <ShareButton
                    label={t('summary.share' as any)}
                    onPress={onSharePress}
                    delay={6 * STEP_MS + 420}
                    textColor={theme.text}
                    idleColor={theme.cardElevated}
                    borderColor={theme.borderCard}
                />
            </Animated.View>

            <ShareStoryModal
                visible={shareOpen}
                onClose={() => setShareOpen(false)}
                title={t('summary.share' as any)}
                card={<ShareStoryCard {...shareCard} />}
                kind="session"
                trackProps={{ achievements: shareCard.achievements.length }}
            />

            <ConfirmDialog
                visible={dismissTarget !== null}
                title={t('summary.dismiss_record_title' as any)}
                message={t(
                    (dismissTarget?.milestone.suspect ? 'summary.dismiss_record_suspect' : 'summary.dismiss_record_message') as any,
                    { exercise: dismissTarget?.name },
                )}
                confirmLabel={t('summary.dismiss_record_confirm' as any)}
                destructive
                onConfirm={() => {
                    if (dismissTarget) dismissRecord.mutate(dismissTarget.milestone.recordId);
                    setDismissTarget(null);
                }}
                onClose={() => setDismissTarget(null)}
            />
        </SafeAreaView>
    );
}

// ── Styles ────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
    root: { flex: 1 },
    centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    scroll: {},
    body: { paddingHorizontal: 20, paddingTop: 36, gap: 24 },

    topBar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 8 },
    closeBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
    topTitle: { flex: 1, textAlign: 'center' },

    titleBlock: { alignItems: 'center', gap: 6, paddingHorizontal: 20, paddingTop: 20 },
    centerText: { textAlign: 'center' },
    ringWrap: { alignItems: 'center', paddingTop: 32, paddingBottom: 36 },
    ringValue: { fontVariant: ['tabular-nums'] },

    stats: { flexDirection: 'row', paddingHorizontal: 20, gap: 8 },
    pulse: { paddingHorizontal: 20, paddingTop: 44 },
    stat: { flex: 1, gap: 6 },
    statValue: { fontVariant: ['tabular-nums'] },
    statLabel: { flexDirection: 'row', alignItems: 'center', gap: 4 },

    shareWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16 },

    skeleton: { alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingTop: 20 },
    skeletonRing: { marginVertical: 24 },
});
