import { JempText } from '@/components/jemp-text';
import { EmptyPlanCard } from '@/components/plan/EmptyPlanCard';
import { FlexibleWeekList } from '@/components/plan/FlexibleWeekList';
import { RecoveryWeekBadge, RecoveryWeekModal } from '@/components/plan/RecoveryWeek';
import { InjuryAdjustedBadge } from '@/components/plan/InjuryAdjustedBadge';
import { PlanCompletedCard } from '@/components/plan/PlanCompletedCard';
import { PlanGenerationScreen } from '@/components/plan/PlanGenerationScreen';
import { PlanSessionCard } from '@/components/plan/PlanSessionCard';
import { SessionCard } from '@/components/plan/SessionCard';
import { SessionPager } from '@/components/plan/SessionPager';
import { StatsCard } from '@/components/plan/StatsCard';
import { SpotlightGuide } from '@/components/guide/spotlight-guide';
import { WeekStrip } from '@/components/plan/WeekStrip';
import { useTabBarInset } from '@/components/tab-bar';
import { Skeleton } from '@/components/ui/skeleton';
import { type DayVariant, RestDayCard } from '@/components/rest-day-card';
import { MONTHS } from '@/constants/date-constants';
import { Colors, Cyan, Electric, GradientMid } from '@/constants/theme';
import { Ionicons } from '@expo/vector-icons';
import { getISOWeek, getPreviewSession, getWeekDays, toDateStr } from '@/helpers/date-helpers';
import { getDayVariant, isPlanCompleted, toDatabaseDow } from '@/helpers/session-helpers';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useGuide } from '@/hooks/use-guide';
import { useCompletedSessionCountQuery } from '@/queries/use-completed-session-count-query';
import { templatesForWeek, weekIndexFor } from '@/lib/plan-week-index';
import { DELOAD_WEEK_INDEX } from '@/lib/swap-targets';
import { trackerManager } from '@/lib/tracking/tracker-manager';
import { useOpenNewPlan } from '@/hooks/use-open-new-plan';
import { useEquipmentSanityCheck } from '@/hooks/use-equipment-sanity-check';
import { useNewEquipmentPrompt } from '@/hooks/use-new-equipment-prompt';
import { useUpdateSessionStatus } from '@/mutations/use-update-session-status';
import { useCurrentUser } from '@/providers/current-user-provider';
import { type PlanSession, type WorkoutSession, usePlan } from '@/providers/plan-provider';
import { useDevToolsStore } from '@/stores/dev-tools-store';
import { useRecoveryWeekStore } from '@/stores/recovery-week-store';
import { usePlanGenerationStore } from '@/stores/plan-generation-store';
import { useToastStore } from '@/stores/toast-store';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TouchableOpacity, View } from 'react-native';
import Reanimated, { Easing, FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';


export default function PlanScreen() {
    const { t } = useTranslation();
    const colorScheme = useColorScheme();
    const theme = Colors[(colorScheme ?? 'dark') as 'light' | 'dark'];

    const { plan, sessions, calendarSessions, planSessions, isLoading, streak, refresh } = usePlan();
    const { mutate: updateSessionStatus, isPending: isReactivating } = useUpdateSessionStatus();
    const { profile } = useCurrentUser();
    const openNewPlan = useOpenNewPlan();

    const subscribe = usePlanGenerationStore(s => s.subscribe);
    const unsubscribe = usePlanGenerationStore(s => s.unsubscribe);
    const clear = usePlanGenerationStore(s => s.clear);
    const jobStatus = usePlanGenerationStore(s => s.job?.status);
    const jobId = usePlanGenerationStore(s => s.job?.id);
    const isGenerating = usePlanGenerationStore(s => s.isGenerating);
    const isError = usePlanGenerationStore(s => s.isError);

    // Kaputte Equipment-Profile (Gym ohne Hanteln, Onboarding-Bug) einmal pro
    // App-Start zur Korrektur anbieten — Ursache für Bodyweight-only-Pläne
    useEquipmentSanityCheck(profile?.id);
    // Einmal-Hinweis auf die neuen Cardio-Geräte (Conditioning-Formate 10.10.)
    useNewEquipmentPrompt(profile?.id);


    useEffect(() => {
        if (profile?.id) {
            subscribe(profile.id);
            return () => unsubscribe();
        }
    }, [profile?.id]);

    // Bei completed sofort neu laden (die Lade-Ansicht steht noch, Task 24),
    // den Job aber erst leeren, wenn die Ansicht ihre Mindestdauer hinter sich hat
    // clear(jobId) leert nur diesen Job — ein inzwischen neu gestarteter bleibt stehen
    const refreshOnCompleteRef = useRef<Promise<unknown> | null>(null);
    useEffect(() => {
        if (jobStatus !== 'completed' || !jobId) {
            refreshOnCompleteRef.current = null;
            return;
        }
        if (!refreshOnCompleteRef.current) refreshOnCompleteRef.current = refresh().catch(() => {});
        if (!isGenerating) refreshOnCompleteRef.current.then(() => clear(jobId));
    }, [jobStatus, jobId, isGenerating]);


    const [selectedDay, setSelectedDay] = useState<Date>(new Date());

    const today = new Date();
    const weekDays = useMemo(() => getWeekDays(today), [today]);

    // Plan is past its end date — or on the end date itself with nothing left
    // open — so show a completion state with a CTA instead of an empty week
    const planExpired = isPlanCompleted(plan?.end_date, sessions, toDateStr(today));

    const weekNumber = getISOWeek(today);
    const month = MONTHS[today.getMonth()];
    const todayIndex = useMemo(() => weekDays.findIndex(
        d => d.getDate() === today.getDate() && d.getMonth() === today.getMonth()
    ), [weekDays, today]);

    // Map day_of_week (1=Mo…7=So) → plan template session. Flexible Templates
    // (Mobility/Sprint) bleiben draußen: ihr day_of_week ist nur die Generator-
    // Empfehlung, der User platziert sie selbst über die FlexibleWeekList.
    // v3-Pläne haben vier Wochen-Vorlagen: nur die der angezeigten Woche.
    const planStartDate = plan?.start_date ?? null;
    const shownWeekIndex = planStartDate ? weekIndexFor(weekDays[0], planStartDate) : null;
    // Erholungswoche nur für v3-Pläne (die haben eigene Vorlagen für Woche 4).
    const isDeloadWeek = shownWeekIndex === DELOAD_WEEK_INDEX && planSessions.some((ps) => ps.week_index === DELOAD_WEEK_INDEX);
    // Einmaliger Hinweis beim ersten Öffnen in dieser Woche (je Plan und Woche).
    const recoveryKey = plan ? `${plan.id}:${toDateStr(weekDays[0])}` : null;
    const recoverySeen = useRecoveryWeekStore(s => (recoveryKey ? !!s.seen[recoveryKey] : true));
    const recoveryHydrated = useRecoveryWeekStore(s => s.hydrated);
    const markRecoverySeen = useRecoveryWeekStore(s => s.markSeen);
    const showRecoveryIntro = isDeloadWeek && recoveryHydrated && !recoverySeen;
    const planSessionByDow = useMemo(() => {
        const map = new Map<number, PlanSession>();
        const weekTemplates = shownWeekIndex
            ? templatesForWeek(planSessions, shownWeekIndex)
            : planSessions;
        for (const ps of weekTemplates) {
            if ((ps.flexible_window?.length ?? 0) > 0) continue;
            map.set(ps.day_of_week, ps);
        }
        return map;
    }, [planSessions, shownWeekIndex]);


    // Days in current week that have at least one session (real or plan-template preview)
    const weekSessionDays = useMemo(() => {
        const set = new Set(
            calendarSessions
                .map(s => toDateStr(new Date(s.scheduled_at!)))
                .filter(dateStr => weekDays.some(wd => toDateStr(wd) === dateStr))
        );
        // Add plan-template previews for days without a real session
        for (const day of weekDays) {
            if (!set.has(toDateStr(day))) {
                const preview = getPreviewSession(day, calendarSessions, planSessionByDow);
                if (preview) set.add(toDateStr(day));
            }
        }
        return set;
    }, [calendarSessions, weekDays, planSessionByDow]);

    // Sessions for the tapped day
    const selectedDayStr = toDateStr(selectedDay);
    const selectedDaySessions = useMemo(() => calendarSessions.filter(
        s => toDateStr(new Date(s.scheduled_at!)) === selectedDayStr
    ), [calendarSessions, selectedDayStr]);

    // Plan-template preview for tapped day (only when no real session scheduled for that exact day)
    const selectedDayPreview = useMemo(() => {
        return getPreviewSession(selectedDay, calendarSessions, planSessionByDow);
    }, [selectedDay, calendarSessions, planSessionByDow]);

    // Day variant from weekly_schedule
    const selectedDayVariant = useMemo((): DayVariant => {
        return getDayVariant(selectedDay, profile?.weekly_schedule, profile?.sport?.slug);
    }, [selectedDay, profile]);

    function renderSessionCard(session: WorkoutSession) {
        return (
            <SessionCard
                session={session}
                theme={theme}
            />
        );
    }

    function renderSessionActions(session: WorkoutSession) {
        // Abgesagte Session ab heute zurückholen — vergangene würde der
        // Auto-Skip-Cron sofort wieder auf 'skipped' setzen
        if (session.status === 'cancelled' && toDateStr(new Date(session.scheduled_at!)) >= toDateStr(new Date())) {
            return (
                <View style={styles.sessionActionRow}>
                    <TouchableOpacity
                        style={[styles.actionBtn, { backgroundColor: theme.surface }]}
                        disabled={isReactivating}
                        onPress={() => updateSessionStatus(
                            { sessionId: session.id, status: 'scheduled' },
                            {
                                onSuccess: () => {
                                    trackerManager.track('session_reactivated', { session_id: session.id, scheduled_at: session.scheduled_at });
                                    useToastStore.getState().show(t('ui.session_reactivated_toast'));
                                },
                            },
                        )}
                    >
                        <Ionicons name="refresh-outline" size={18} color={theme.text} />
                        <JempText type="button" color={theme.text}>{t('ui.session_reactivate')}</JempText>
                    </TouchableOpacity>
                </View>
            );
        }
        if (session.status !== 'scheduled') return null;
        return (
            <View style={styles.sessionActionRow}>
                <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: theme.surface }]}
                    onPress={() => {
                        router.push({ pathname: '/session-manage', params: { sessionId: session.id } });
                    }}
                >
                    <JempText type="button" color={theme.text}>{t('ui.session_manage_title')}</JempText>
                </TouchableOpacity>
                <TouchableOpacity
                    style={styles.actionBtnGradient}
                    onPress={() => router.push(`/session/${session.id}`)}
                >
                    <LinearGradient
                        colors={[Cyan[500], Electric[500]]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.actionBtnGradientInner}
                    >
                        <JempText type="button" color="#fff">{t('ui.view_details')}</JempText>
                    </LinearGradient>
                </TouchableOpacity>
            </View>
        );
    }

    function renderSelectedDayContent() {
        if (selectedDaySessions.length > 0) {
            return (
                <SessionPager
                    sessions={selectedDaySessions}
                    theme={theme}
                    renderCard={renderSessionCard}
                    renderActions={renderSessionActions}
                />
            );
        }

        if (selectedDayPreview) {
            return (
                <PlanSessionCard
                    key={selectedDayPreview.id}
                    planSession={selectedDayPreview}
                    theme={theme}
                />
            );
        }

        return <RestDayCard variant={selectedDayVariant} sport={profile?.sport} />;
    }

    // Einstieg „Plan erstellen": Routing (Chat/Wizard/Direktstart/Sheet) lebt in
    // useOpenNewPlan — Flag aus = bisheriges Verhalten.
    function handleGeneratePress() {
        return openNewPlan({ hasPlan: !!plan });
    }

    const forcePlanEmpty = useDevToolsStore(s => s.forcePlanEmpty);
    const devForceEmpty = __DEV__ && forcePlanEmpty;
    const showGenerationScreen = isGenerating || isError;
    const tabBarInset = useTabBarInset();

    // Erst-Erklärung, sobald ein Plan da ist (nur bis zur ersten absolvierten Einheit)
    const [isFocused, setIsFocused] = useState(false);
    useFocusEffect(useCallback(() => {
        setIsFocused(true);
        return () => setIsFocused(false);
    }, []));
    const { data: completedSessions } = useCompletedSessionCountQuery();
    const statsRef = useRef<View>(null);
    const weekRef = useRef<View>(null);
    const dayRef = useRef<View>(null);
    const newPlanRef = useRef<View>(null);
    const guide = useGuide('plan', {
        ready: !isLoading && !!plan && !planExpired && !showGenerationScreen,
        focused: isFocused,
        audience: completedSessions == null ? null : completedSessions === 0,
    });

    return (
        <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]} edges={['top']}>

            {showGenerationScreen ? (
                <PlanGenerationScreen />
            ) : (
                // Completed-State scrollt selbst hinter die Bar (eigener Inset in PlanCompletedCard)
                <View style={[styles.content, { paddingBottom: planExpired ? 0 : tabBarInset }]} >

                    {/* Header — the completed state brings its own collapsing title */}
                    {!planExpired && (
                        <View style={styles.headerRow}>
                            <JempText type="h1" style={styles.title}>{t('ui.plan')}</JempText>
                            {plan && (
                                <Pressable
                                    onPress={handleGeneratePress}
                                    hitSlop={8}
                                    style={styles.newPlanBtn}
                                >
                                    <View ref={newPlanRef} collapsable={false}>
                                        <Ionicons name="sparkles" size={22} color={GradientMid} />
                                    </View>
                                </Pressable>
                            )}
                        </View>
                    )}

                    {isLoading ? (
                        <>
                            {/* Layout-treues Skeleton: StatsCard, Week-Info + Kacheln, Session-Card */}
                            <Skeleton height={110} borderRadius={16} />
                            <View style={styles.weekBlock}>
                                <View style={styles.weekInfoRow}>
                                    <Skeleton width={90} height={14} />
                                    <Skeleton width={60} height={14} />
                                </View>
                                <View style={styles.skeletonWeekRow}>
                                    {Array.from({ length: 7 }, (_, i) => (
                                        <Skeleton key={i} height={62} borderRadius={10} style={styles.skeletonDayTile} />
                                    ))}
                                </View>
                            </View>
                            <Skeleton borderRadius={20} style={styles.skeletonDayContent} />
                        </>
                    ) : !plan || devForceEmpty ? (
                        <EmptyPlanCard onGenerate={handleGeneratePress} />
                    ) : planExpired ? (
                        <PlanCompletedCard onGenerate={handleGeneratePress} />
                    ) : (
                        <>
                            <View ref={statsRef} collapsable={false}>
                                <StatsCard />
                            </View>

                            {/* Week strip — Monat + KW sitzen horizontal direkt über den Tagen */}
                            <View ref={weekRef} collapsable={false} style={styles.weekBlock}>
                                <View style={styles.weekInfoRow}>
                                    <JempText type="body-sm" color={theme.textMuted}>{month} {today.getFullYear()}</JempText>
                                    <View style={styles.weekLabel}>
                                        {isDeloadWeek && <RecoveryWeekBadge />}
                                        <JempText type="body-sm" gradient color={theme.primary}>Week {weekNumber}</JempText>
                                    </View>
                                </View>
                                <WeekStrip
                                    weekDays={weekDays}
                                    todayIndex={todayIndex}
                                    selectedDay={selectedDay}
                                    setSelectedDay={setSelectedDay}
                                    weekSessionDays={weekSessionDays}
                                />
                            </View>

                            {/* Prio-1-Verletzungskonflikte + Arzt-Note leben nur im Detail-Sheet
                                (Task 8) — das Badge ist der einzige sichtbare Hinweis in der Liste. */}
                            {plan.injury_adjusted && <InjuryAdjustedBadge />}
                            <RecoveryWeekModal visible={showRecoveryIntro} onClose={() => { if (recoveryKey) markRecoverySeen(recoveryKey); }} />

                            {/* Sessions for selected day — remounts per day so the switch fades in */}
                            <Reanimated.View
                                key={selectedDayStr}
                                entering={FadeInDown.duration(250).easing(Easing.out(Easing.cubic))}
                                ref={dayRef}
                                style={styles.dayContent}
                            >
                                {renderSelectedDayContent()}
                            </Reanimated.View>

                            {/* Flexible Wochen-Sessions (Sprint/Mobility) als To-do-Checkliste */}
                            <FlexibleWeekList theme={theme} />
                        </>
                    )}
                </View>
            )}

            {guide.visible ? (
                <SpotlightGuide
                    guide="plan"
                    steps={[
                        { id: 'intro', text: t('guide.plan_intro') },
                        { id: 'stats', text: t('guide.plan_stats'), target: statsRef },
                        { id: 'week', text: t('guide.plan_week'), target: weekRef },
                        { id: 'day', text: t('guide.plan_day'), target: dayRef },
                        { id: 'new_plan', text: t('guide.plan_new_plan'), target: newPlanRef },
                    ]}
                    onDone={() => guide.done()}
                />
            ) : null}

        </SafeAreaView>
    );
}

// ── Styles ────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
    root: { flex: 1 },
    content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32, gap: 20, flex: 1 },

    headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    title: { letterSpacing: -0.5 },
    newPlanBtn: { padding: 4 },
    weekBlock: { gap: 8 },
    weekInfoRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 2 },
    weekLabel: { flexDirection: 'row', alignItems: 'center', gap: 8 },

    centered: { paddingTop: 60, alignItems: 'center', flex: 1, justifyContent: "center" },

    dayContent: { flex: 1, gap: 20 },

    // Loading skeleton
    skeletonWeekRow: { flexDirection: 'row', gap: 4 },
    skeletonDayTile: { flex: 1 },
    skeletonDayContent: { flex: 1 },


    // Sessions
    // sessionList: { gap: 16, height: "100%" },
    sessionCard: { position: "relative", borderRadius: 20, overflow: 'hidden', flex: 1 },
    cardContent: { position: 'absolute', bottom: 20, left: 20, right: 20, gap: 8 },
    sessionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    cta: { borderRadius: 100, overflow: 'hidden', marginTop: 4 },
    ctaGradient: { height: 52, alignItems: 'center', justifyContent: 'center' },

    // Rest
    restCard: { borderRadius: 16, alignItems: 'center', gap: 8, flex: 1, justifyContent: "center" },


    // Session action buttons
    sessionActionRow: {
        flexDirection: 'row',
        gap: 10,
    },
    actionBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 14,
        borderRadius: 14,
        gap: 6,
    },
    actionBtnGradient: {
        flex: 1,
        borderRadius: 14,
        overflow: 'hidden',
    },
    actionBtnGradientInner: {
        flex: 1,
        paddingVertical: 14,
        alignItems: 'center',
        justifyContent: 'center',
    },
});
