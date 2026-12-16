import { Colors, GRADIENT, GradientMid } from "@/constants/theme";
import { getSportLabelI18n } from "@/constants/sports";
import { blockTypeLabelKey } from "@/helpers/block-label";
import { generationStepMode, generationViewState, getStageLabel, MIN_GENERATION_VIEW_MS } from "@/helpers/plan-generation-helpers";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { startPlanGeneration } from "@/lib/start-plan-generation";
import { useCurrentUser } from "@/providers/current-user-provider";
import { usePlanGenerationSummaryQuery } from "@/queries/use-plan-generation-summary-query";
import { ensureInjuryGate } from "@/stores/injury-gate-store";
import { usePlanGenerationStore } from "@/stores/plan-generation-store";
import { useToastStore } from "@/stores/toast-store";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter } from "expo-router";
import LottieView from "lottie-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown, FadeOut, ZoomIn } from 'react-native-reanimated';
import { JempText } from "../jemp-text";
import { useTabBarInset } from "../tab-bar";

// Die Phasen der Generierung in Backend-Reihenfolge
const PHASES = [
    { status: 'fetching_data', labelKey: 'planGeneration.fetching_data' },
    { status: 'planning_week', labelKey: 'planGeneration.planning_week' },
    { status: 'generating_session', labelKey: 'planGeneration.generating_sessions' },
    { status: 'saving', labelKey: 'planGeneration.saving' },
] as const;

// DEV preview cycles through the real stages so the phase list can be designed live
const PREVIEW_STATUSES = ['fetching_data', 'planning_week', 'generating_session', 'saving', 'completed'];

export function PlanGenerationScreen({ preview = false }: { preview?: boolean } = {}) {
    const { t } = useTranslation();
    const { job, isGenerating, isError, startedAt } = usePlanGenerationStore();
    const { profile } = useCurrentUser();
    const router = useRouter();
    const colorScheme = useColorScheme();
    const theme = Colors[(colorScheme ?? 'dark') as 'light' | 'dark'];

    // autoPlay startet nicht zuverlässig, wenn der Screen beim Mount nicht
    // sichtbar ist — deshalb bei jedem Fokus explizit von vorn abspielen
    const lottieRef = useRef<LottieView>(null);
    useFocusEffect(useCallback(() => {
        lottieRef.current?.reset();
        lottieRef.current?.play();
    }, []));

    const [previewStage, setPreviewStage] = useState(0);
    useEffect(() => {
        if (!preview) return;
        const id = setInterval(() => setPreviewStage(s => (s + 1) % PREVIEW_STATUSES.length), 2500);
        return () => clearInterval(id);
    }, [preview]);

    const status = job?.status ?? (preview ? PREVIEW_STATUSES[previewStage] : null);

    // Takt für die Mindestdauer (Task 24): nur bei einer in dieser App-Sitzung
    // gestarteten Generierung. Bei Fehler bleibt der Stand stehen.
    const holdStart = preview ? null : startedAt;
    const [now, setNow] = useState(() => Date.now());

    // Index der aktiven Phase = Zahl der abgehakten Schritte. Ohne Start in
    // dieser Sitzung gilt der echte Status; completed hakt alles ab.
    const { doneSteps: activeIndex } = generationViewState({ status, startedAt: holdStart, now });
    const isCompleted = activeIndex >= PHASES.length;

    // Der Takt läuft nur, solange er etwas ändern kann: bis alles abgehakt
    // ist bzw. die Mindestdauer vorbei ist (danach gilt der echte Status)
    const clockDone = holdStart == null || isError || isCompleted || now - holdStart >= MIN_GENERATION_VIEW_MS;
    useEffect(() => {
        if (clockDone) return;
        setNow(Date.now());
        const id = setInterval(() => setNow(Date.now()), 250);
        return () => clearInterval(id);
    }, [holdStart, clockDone]);

    // v3: echte Zahlen aus dem gespeicherten Plan, lesbar erst nach completed.
    // Bis dahin Platzhalter; v2 oder fehlende Daten → bisherige Phasen-Texte.
    const summaryQuery = usePlanGenerationSummaryQuery(status === 'completed' ? job?.plan_id : null);
    const stepMode = generationStepMode({
        profileVersion: profile?.generator_version,
        planLoaded: summaryQuery.isSuccess || summaryQuery.isError,
        planVersion: summaryQuery.data?.generatorVersion,
        summary: summaryQuery.data?.summary,
    });
    const summary = stepMode === 'v3' ? summaryQuery.data?.summary ?? null : null;
    const sportSlug = profile?.sport?.slug;
    const sportLabel = sportSlug && sportSlug !== 'other' ? getSportLabelI18n(sportSlug, t) : null;
    const focusLine = (summary?.focusBlocks ?? [])
        .map(slug => t(blockTypeLabelKey(slug, []) ?? `block_type.${slug}`))
        .join(' · ');
    const v3Labels = [
        sportLabel ? t('planGeneration.v3_focus', { sport: sportLabel }) : t('planGeneration.v3_focus_generic'),
        summary ? t('planGeneration.v3_weeks_one_two', { n: summary.weekOneCount }) : t('planGeneration.v3_weeks_one_two_pending'),
        summary ? t('planGeneration.v3_weeks_three_four', { m: summary.newInWeekThreeCount }) : t('planGeneration.v3_weeks_three_four_pending'),
        t('planGeneration.v3_deload'),
    ];
    const isV3Steps = stepMode !== 'legacy';
    // Vertikal etwas nach oben zentrieren — der halbe Tab-Bar-Inset trifft die optische Mitte
    const bottomInset = useTabBarInset() / 2;

    // Haptik rastet mit der Checkliste ein: Tick pro geschafftem Step, Success am Ende.
    // Beim Mount mitten in einer laufenden Generation bleibt es still (prev === -1).
    const prevIndexRef = useRef(-1);
    useEffect(() => {
        const prev = prevIndexRef.current;
        prevIndexRef.current = activeIndex;
        if (prev === -1 || activeIndex <= prev) return;
        if (isCompleted) {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } else {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
    }, [activeIndex, isCompleted]);

    useEffect(() => {
        if (isError) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }, [isError]);

    return (
        <View style={styles.pgRoot}>
            {/* ── Completed-Overlay: Rest fadet weg, Check-Animation fadet rein ── */}
            {isCompleted && (
                <Animated.View entering={FadeIn.delay(150).duration(350)} style={[StyleSheet.absoluteFill, styles.pgContent, { paddingBottom: bottomInset }]}>
                    <LottieView
                        source={require('@/assets/animations/check.json')}
                        autoPlay
                        loop={false}
                        style={styles.pgAnimation}
                    />
                    <JempText type="h1" color={theme.text} style={styles.pgTitle}>
                        {t('planGeneration.completed_label')}
                    </JempText>
                </Animated.View>
            )}

            {!isCompleted && (
            <Animated.View exiting={FadeOut.duration(250)} style={[StyleSheet.absoluteFill, styles.pgContent, { paddingBottom: bottomInset }]}>
                {!isError && (
                    <LottieView
                        ref={lottieRef}
                        source={require('@/assets/animations/clipboard-loading.json')}
                        loop
                        style={styles.pgAnimation}
                    />
                )}

                <JempText type="h1" color={theme.text} style={styles.pgTitle}>
                    {isError ? t('planGeneration.error_title') : t('planGeneration.title')}
                </JempText>

                {/* ── Phasen-Checkliste: ✓ erledigt, Spinner aktiv (✕ bei Fehler), offen muted ── */}
                <View style={[styles.pgPhases, isV3Steps && styles.pgPhasesFixed]}>
                    {PHASES.map((phase, i) => {
                        const state = i < activeIndex ? 'done' : i === activeIndex ? 'active' : 'pending';
                        const label = isV3Steps
                            ? v3Labels[i]
                            : phase.status === 'generating_session' && state === 'active' && job?.phase_detail
                                ? getStageLabel(t, 'generating_session', job.phase_detail)
                                : t(phase.labelKey);
                        // Stichworte unter Schritt 1: Zeile steht im v3-Modus immer
                        // (leer bis die Daten da sind), damit die Liste nicht springt
                        const subline = isV3Steps && i === 0 ? focusLine : null;
                        return (
                            <Animated.View
                                key={phase.status}
                                entering={FadeInDown.delay(i * 120 + 200).duration(400)}
                                style={styles.pgPhaseRow}
                            >
                                <View style={styles.pgPhaseIcon}>
                                    {/* key remountet beim Zustandswechsel → Icon poppt weich rein statt hart zu tauschen */}
                                    <Animated.View key={`${state}-${isError ? 'err' : 'ok'}`} entering={ZoomIn.duration(250)}>
                                        {state === 'done' && (
                                            <Ionicons name="checkmark-circle" size={26} color={GradientMid} />
                                        )}
                                        {state === 'active' && (isError
                                            ? <Ionicons name="close-circle" size={26} color="#ef4444" />
                                            : <LottieView
                                                source={require('@/assets/animations/spinner-arc.json')}
                                                autoPlay
                                                loop
                                                style={styles.pgSpinner}
                                            />
                                        )}
                                        {state === 'pending' && (
                                            <Ionicons name="ellipse-outline" size={24} color={theme.textSubtle} />
                                        )}
                                    </Animated.View>
                                </View>
                                {/* key mit Label: eintreffende Zahlen faden weich ein statt hart zu tauschen */}
                                <Animated.View key={`${state}-${label}`} entering={FadeIn.duration(300)} style={isV3Steps && styles.pgPhaseText}>
                                    <JempText
                                        type="body-l"
                                        color={state === 'active' ? theme.text : state === 'done' ? theme.textMuted : theme.textSubtle}
                                        style={[styles.pgPhaseLabel, state === 'done' && styles.pgPhaseDone]}
                                    >
                                        {label}
                                    </JempText>
                                    {subline !== null && (
                                        <JempText type="caption" color={theme.textMuted} style={styles.pgPhaseSub} numberOfLines={1}>
                                            {subline}
                                        </JempText>
                                    )}
                                </Animated.View>
                            </Animated.View>
                        );
                    })}
                </View>

                {isGenerating && (
                    <JempText type="caption" color={theme.textMuted} style={styles.pgHint}>
                        {t('planGeneration.notify_hint')}
                    </JempText>
                )}

                {isError && (
                    <>
                        <JempText type="caption" color="#ef4444" style={styles.pgHint}>
                            {job?.error ?? t('planGeneration.error_generic')}
                        </JempText>
                        {/* Retry (QA 09.10.): ohne diese Buttons hing der Tab bis zum
                            App-Neustart im Fehler-Screen fest. Kein Paywall-Gate —
                            die fehlgeschlagene Generierung war bereits freigegeben. */}
                        <Pressable
                            onPress={async () => {
                                const trigger = () => {
                                    usePlanGenerationStore.getState().clear();
                                    startPlanGeneration().catch(() => {
                                        useToastStore.getState().show(t('ui.plan_generate_start_error'));
                                    });
                                };
                                let gatePassed: boolean;
                                try {
                                    gatePassed = await ensureInjuryGate(router, trigger);
                                } catch {
                                    // Fail-closed: ensureInjuryGate wirft statt stillschweigend
                                    // "kein Gate nötig" anzunehmen — ohne diesen Catch wäre das
                                    // eine unhandled rejection ohne jede Rückmeldung an den User.
                                    useToastStore.getState().show(t('ui.plan_generate_start_error'));
                                    return;
                                }
                                if (!gatePassed) return;
                                trigger();
                            }}
                            style={styles.pgRetryBtn}
                        >
                            <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.pgRetryGradient}>
                                <Ionicons name="refresh" size={18} color="#fff" />
                                <JempText type="button" color="#fff">{t('planGeneration.retry')}</JempText>
                            </LinearGradient>
                        </Pressable>
                        <Pressable
                            onPress={() => usePlanGenerationStore.getState().clear()}
                            style={styles.pgDismissBtn}
                            hitSlop={8}
                        >
                            <JempText type="body-sm" color={theme.textMuted}>{t('ui.close')}</JempText>
                        </Pressable>
                    </>
                )}
            </Animated.View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    // Plan generation fullscreen
    pgRoot: { flex: 1 },
    pgContent: { flex: 1, justifyContent: 'center', paddingHorizontal: 32, gap: 20 },
    pgAnimation: { width: 120, height: 120, alignSelf: 'center', marginBottom: -8 },
    pgTitle: { textAlign: 'center' },
    pgPhases: { gap: 22, marginTop: 12, alignSelf: 'center' },
    // v3-Schritte: feste Spaltenbreite, damit eintreffende Zahlen die zentrierte Liste nicht verschieben
    pgPhasesFixed: { width: '100%', maxWidth: 320 },
    pgPhaseText: { flex: 1 },
    pgPhaseSub: { minHeight: 18, marginTop: 2 },
    pgPhaseRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    pgPhaseIcon: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
    pgSpinner: { width: 30, height: 30 },
    pgPhaseLabel: { fontSize: 18, lineHeight: 26 },
    pgPhaseDone: { textDecorationLine: 'line-through', opacity: 0.6 },
    pgHint: { textAlign: 'center', marginTop: 4 },
    pgRetryBtn: { borderRadius: 100, overflow: 'hidden', marginTop: 16, alignSelf: 'center' },
    pgRetryGradient: { height: 48, paddingHorizontal: 28, borderRadius: 100, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
    pgDismissBtn: { alignSelf: 'center', paddingVertical: 10 },
})
