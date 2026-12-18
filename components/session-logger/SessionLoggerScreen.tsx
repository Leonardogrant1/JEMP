import { SessionCongrats } from '@/components/active-session/SessionCongrats';
import { JempText } from '@/components/jemp-text';
import { BlockIntroModal } from '@/components/session-logger/BlockIntroModal';
import { BlockSection } from '@/components/session-logger/BlockSection';
import { ExerciseRow } from '@/components/session-logger/ExerciseRow';
import { LoggerHeader } from '@/components/session-logger/LoggerHeader';
import { isRecoveryWeekSession, RecoveryWeekBanner } from '@/components/plan/RecoveryWeek';
import { LoggerSkeleton } from '@/components/session-logger/LoggerSkeleton';
import { NumpadSheet } from '@/components/session-logger/NumpadSheet';
import { SESSION_BAR_HEIGHT, SessionBar } from '@/components/session-logger/SessionBar';
import { SessionLifecycleProvider, useLifecycle } from '@/components/session-logger/session-lifecycle-context';
import { SetRows } from '@/components/session-logger/SetRows';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ExerciseActionsMenu } from '@/components/ui/exercise-actions-menu';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { currentExerciseId, isExpandable, nextOpenExerciseId, openSetCount } from '@/lib/session-progress';
import { blockIntroKey } from '@/lib/block-intro';
import { trackerManager } from '@/lib/tracking/tracker-manager';
import { usePlan } from '@/providers/plan-provider';
import { RestTimerProvider } from '@/providers/rest-timer-provider';
import { ExerciseTimerProvider } from '@/providers/timer-ref-provider';
import { useSessionDetailQuery, type SessionDetail } from '@/queries/use-session-detail-query';
import { useActiveSessionStore } from '@/stores/active-session-store';
import type { FlatExercise } from '@/stores/active-session-ui-store';
import { useBlockIntroStore } from '@/stores/block-intro-store';
import { useSessionLoggerUIStore } from '@/stores/session-logger-ui-store';
import { useKeepAwake } from 'expo-keep-awake';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSessionText } from '@/hooks/use-session-text';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Session-Logger (Spec 2026-12-01): die ganze Einheit als Liste in Blöcken,
 * Sätze werden in der aufgeklappten Übung abgehakt, Reihenfolge frei. Ersetzt
 * per Weiche den seriellen Screen; Fortschritt steckt allein in den pendingSets.
 */
export function SessionLoggerScreen() {
    useKeepAwake();
    const { id } = useLocalSearchParams<{ id: string }>();
    const { t } = useTranslation();
    const colorScheme = useColorScheme();
    const theme = Colors[(colorScheme ?? 'dark') as 'light' | 'dark'];

    const { data: session, isLoading } = useSessionDetailQuery(id);

    if (isLoading) {
        return (
            <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]} edges={['top']}>
                <LoggerSkeleton />
            </SafeAreaView>
        );
    }

    if (!session) {
        return (
            <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]}>
                <View style={styles.centered}>
                    <JempText type="body-l" color={theme.textMuted}>{t('ui.session_not_found')}</JempText>
                </View>
            </SafeAreaView>
        );
    }

    return (
        <ExerciseTimerProvider>
            <RestTimerProvider>
                {/* key: Wechsel zu einer anderen Session (Sperr-Screen) startet Lifecycle und Inhalt frisch */}
                <SessionLifecycleProvider key={session.id}>
                    <LoggerContent session={session} />
                </SessionLifecycleProvider>
            </RestTimerProvider>
        </ExerciseTimerProvider>
    );
}

function LoggerContent({ session }: { session: SessionDetail }) {
    const router = useRouter();
    const { t } = useTranslation();
    const sessionText = useSessionText();
    const colorScheme = useColorScheme();
    const theme = Colors[(colorScheme ?? 'dark') as 'light' | 'dark'];
    const insets = useSafeAreaInsets();

    const { finish, commitDraft, blockedByOtherSession, otherSessionId, isStarted } = useLifecycle();
    // Stand VOR dieser Session — die Zusammenfassung zeigt danach den Streak-Screen, wenn er gewachsen ist
    const { streak, planSessions } = usePlan();
    const streakAtOpen = useRef(streak);
    const [menuTarget, setMenuTarget] = useState<{ exerciseId: string; swapUrl: string | null } | null>(null);
    // Bleibt über das Schließen hinaus stehen — das Menü ruft die Aktion erst nach der Raus-Animation
    const menuSwapUrl = menuTarget?.swapUrl ?? null;
    const [confirmFinish, setConfirmFinish] = useState(false);
    const [confirmDiscard, setConfirmDiscard] = useState(false);

    const setSession = useSessionLoggerUIStore(s => s.setSession);
    const showCongrats = useSessionLoggerUIStore(s => s.showCongrats);
    const pendingSets = useActiveSessionStore(s => s.pendingSets);

    const exercisesByBlock = useMemo(() => {
        const map = new Map<string, FlatExercise[]>();
        for (const block of session.blocks) {
            map.set(block.id, block.exercises.map(ex => ({ ...ex, blockId: block.id, blockType: block.block_type })));
        }
        return map;
    }, [session]);
    const allExercises = useMemo(() => [...exercisesByBlock.values()].flat(), [exercisesByBlock]);

    useEffect(() => {
        setSession(session, allExercises);
    }, [session, allExercises, setSession]);

    // Einmal beim Öffnen: frische Einheit zeigt den reinen Überblick; wer schon
    // Sätze geloggt hat, landet auf der nächsten unfertigen Übung
    useEffect(() => {
        const ui = useSessionLoggerUIStore.getState();
        const store = useActiveSessionStore.getState();
        const own = store.sessionId === session.id ? store.pendingSets : [];
        ui.setExpanded(own.length > 0 ? nextOpenExerciseId(allExercises, own) : null);
        if (session.status === 'in_progress') {
            trackerManager.track('session_continued', { session_id: session.id, screen_variant: 'logger' });
        }
        return () => useSessionLoggerUIStore.getState().reset();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Zeilen melden ihre View an, damit die Fußleiste zu einer Übung scrollen kann
    const scrollRef = useRef<ScrollView>(null);
    const contentRef = useRef<View>(null);
    const rowRefs = useRef(new Map<string, View>());
    const registerRow = useCallback((id: string, view: View | null) => {
        if (view) rowRefs.current.set(id, view);
        else rowRefs.current.delete(id);
    }, []);

    const focusExercise = useCallback((id: string) => {
        const ui = useSessionLoggerUIStore.getState();
        const ex = ui.allExercises.find(e => e.id === id);
        if (!ex) return;
        ui.requestScroll(id);
        ui.setExpanded(isExpandable(ex) ? id : null);
        ui.setFocused(id);
    }, []);

    // Scrollt gleichzeitig mit der Klapp-Animation: das Ziel wird aus dem Stand
    // VOR der Animation berechnet. Klappt weiter oben eine Übung zu, rutscht die
    // Zielzeile um deren Satz-Tabelle nach oben.
    const scrollRequest = useSessionLoggerUIStore(s => s.scrollRequest);
    useEffect(() => {
        if (!scrollRequest) return;
        const content = contentRef.current;
        const target = rowRefs.current.get(scrollRequest.id);
        if (!content || !target) return;
        const order = useSessionLoggerUIStore.getState().allExercises.map(e => e.id);
        const collapsing = scrollRequest.collapsingId ? rowRefs.current.get(scrollRequest.collapsingId) : undefined;
        const collapsesAbove = !!collapsing
            && order.indexOf(scrollRequest.collapsingId!) < order.indexOf(scrollRequest.id);

        target.measureLayout(content, (_x, y, _w, targetHeight) => {
            const scrollTo = (shift: number) =>
                scrollRef.current?.scrollTo({ y: Math.max(0, y - shift - 12), animated: true });
            if (!collapsing || !collapsesAbove) return scrollTo(0);
            // Die Zielzeile ist noch zugeklappt — ihre Höhe ist die einer geschlossenen Zeile
            collapsing.measureLayout(content, (_cx, _cy, _cw, openHeight) => scrollTo(Math.max(0, openHeight - targetHeight)));
        });
    }, [scrollRequest]);

    // Block-Einführung: erreicht der User einen Blocktyp zum allerersten Mal,
    // erklärt ein Modal dessen Ziel. „Erreicht" = die aktuelle Übung liegt dort —
    // durch Antippen oder weil alles davor erledigt ist.
    const focusedId = useSessionLoggerUIStore(s => s.focusedExerciseId);
    const seenIntros = useBlockIntroStore(s => s.seen);
    const markIntroSeen = useBlockIntroStore(s => s.markSeen);
    const introKey = useMemo(() => {
        if (!isStarted && focusedId === null) return null;
        const currentId = currentExerciseId(allExercises, pendingSets, focusedId);
        const block = session.blocks.find(b => b.exercises.some(ex => ex.id === currentId));
        if (!block) return null;
        const key = blockIntroKey(
            block.block_type?.slug,
            block.exercises.map(ex => ex.exercise?.category?.slug),
            session.plan?.hypertrophy_focus ?? false,
        );
        return key && !seenIntros[key] ? key : null;
    }, [isStarted, focusedId, allExercises, pendingSets, session, seenIntros]);

    if (showCongrats) {
        return (
            <SessionCongrats
                sessionName={sessionText.name(session.name)}
                buttonLabel={t('ui.view_summary')}
                onPress={() => router.replace(`/session-summary/${session.id}?fresh=1&streakBefore=${streakAtOpen.current}` as any)}
            />
        );
    }

    if (blockedByOtherSession) {
        return (
            <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]}>
                <View style={styles.centered}>
                    <JempText type="body-l" color={theme.textMuted} style={styles.blockedText}>
                        {t('logger.other_session_running' as any)}
                    </JempText>
                    {/* Nie eine Sackgasse: die andere Einheit öffnen oder ihre Sätze verwerfen */}
                    <Pressable
                        onPress={() => router.replace(`/active-session/${otherSessionId}` as any)}
                        style={[styles.backBtn, { backgroundColor: theme.primary }]}
                    >
                        <JempText type="button" color="#fff">{t('logger.open_other_session' as any)}</JempText>
                    </Pressable>
                    <Pressable onPress={() => setConfirmDiscard(true)} style={[styles.backBtn, { backgroundColor: theme.surface }]}>
                        <JempText type="button">{t('logger.discard_other_session' as any)}</JempText>
                    </Pressable>
                    <Pressable onPress={() => router.back()} hitSlop={8}>
                        <JempText type="caption" color={theme.textMuted}>{t('logger.back' as any)}</JempText>
                    </Pressable>
                </View>
                <ConfirmDialog
                    visible={confirmDiscard}
                    title={t('logger.discard_other_title' as any)}
                    message={t('logger.discard_other_message' as any)}
                    confirmLabel={t('logger.discard_other_session' as any)}
                    destructive
                    onConfirm={() => { setConfirmDiscard(false); useActiveSessionStore.getState().clear(); }}
                    onClose={() => setConfirmDiscard(false)}
                />
            </SafeAreaView>
        );
    }

    const open = openSetCount(allExercises, pendingSets);

    function onFinishPress() {
        if (open > 0) setConfirmFinish(true);
        else finish();
    }

    return (
        <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]} edges={['top']}>
            <LoggerHeader name={sessionText.name(session.name)} onClose={() => router.back()} onFinishPress={onFinishPress} />

            <ScrollView
                ref={scrollRef}
                contentContainerStyle={{ paddingBottom: insets.bottom + SESSION_BAR_HEIGHT + 32 }}
                showsVerticalScrollIndicator={false}
            >
                <View ref={contentRef} collapsable={false} style={styles.content}>
                {isRecoveryWeekSession(session.workout_plan_session_id, planSessions) && <RecoveryWeekBanner />}
                {session.blocks.map((block, index) => {
                    const exercises = exercisesByBlock.get(block.id) ?? [];
                    return (
                        <BlockSection key={block.id} block={block} index={index} exercises={exercises}>
                            {exercises.map(ex => (
                                <ExerciseRow key={ex.id} exercise={ex} onMenu={setMenuTarget} registerRow={registerRow}>
                                    <SetRows exercise={ex} />
                                </ExerciseRow>
                            ))}
                        </BlockSection>
                    );
                })}
                </View>
            </ScrollView>

            <SessionBar onFocusExercise={focusExercise} onFinishPress={onFinishPress} />
            <NumpadSheet onCommit={commitDraft} />
            <BlockIntroModal introKey={introKey} onClose={() => { if (introKey) markIntroSeen(introKey); }} />

            <ExerciseActionsMenu
                visible={menuTarget !== null}
                onClose={() => setMenuTarget(null)}
                onView={() => { if (menuTarget) router.push(`/exercise/${menuTarget.exerciseId}` as never); }}
                onSwap={menuSwapUrl ? () => router.push(menuSwapUrl as never) : undefined}
            />
            <ConfirmDialog
                visible={confirmFinish}
                title={t('ui.finish_session_title')}
                message={t('logger.open_sets_warning' as any, { count: open })}
                confirmLabel={t('ui.finish')}
                onConfirm={() => { setConfirmFinish(false); finish(); }}
                onClose={() => setConfirmFinish(false)}
            />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1 },
    centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 20 },
    content: { paddingHorizontal: 20, paddingTop: 20, gap: 28 },
    blockedText: { textAlign: 'center' },
    backBtn: { height: 44, borderRadius: 22, paddingHorizontal: 24, alignItems: 'center', justifyContent: 'center' },
});
