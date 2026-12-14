// „Neuen Plan erstellen“ als Chat: lädt die aktuellen Einstellungen in den
// Onboarding-Store, spielt den Plan-Ablauf auf der Chat-Engine ab und speichert
// am Ende wie der alte Wizard, dann startet die Generierung.
import { ChatEngine, type FinishControls } from '@/components/chat-onboarding/chat-onboarding';
import type { ChatLocal, ChatNode } from '@/components/chat-onboarding/flow-types';
import { trackChat } from '@/components/chat-onboarding/nodes/shared';
import { GradientButton } from '@/components/chat-onboarding/widgets/gradient-button';
import { LinkButton } from '@/components/chat-onboarding/widgets/link-button';
import { JempText } from '@/components/jemp-text';
import { buildPlanFlow, type PlanChatMode } from '@/components/plan-chat/flow';
import { autoAddedSchedule } from '@/components/plan-chat/nodes';
import { Colors } from '@/constants/theme';
import { confirmInjuryConstraints } from '@/lib/injury-constraints';
import { createFinishGuard } from '@/lib/plan-chat/finish-guard';
import { runPlanFinish } from '@/lib/plan-chat/finish-plan';
import { loadPlanChatState } from '@/lib/plan-chat/hydrate';
import { savePlanChatSettings } from '@/lib/plan-chat/save';
import { PLAN_TOPICS } from '@/lib/plan-chat/topics';
import { startPlanGeneration } from '@/lib/start-plan-generation';
import { useCurrentUser } from '@/providers/current-user-provider';
import { ensureInjuryGate } from '@/stores/injury-gate-store';
import { useOnboardingStore } from '@/stores/onboarding-store';
import { useToastStore } from '@/stores/toast-store';
import { devError } from '@/utils/dev-log';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { TFunction } from 'i18next';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// Ein Titel für den ganzen Ablauf (statt Onboarding-Kapitel)
const planTitle = (_node: ChatNode, t: TFunction) => t('plan_chat.title');

export default function PlanChatScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { mode: rawMode } = useLocalSearchParams<{ mode?: string }>();
    const mode: PlanChatMode = rawMode === 'incomplete' ? 'incomplete' : 'returning';
    const { profile, isLoading: profileLoading, refreshProfile } = useCurrentUser();

    const [status, setStatus] = useState<'loading' | 'error' | 'ready'>('loading');
    const [attempt, setAttempt] = useState(0);
    // schedule_notes beim Laden — Speichern erkennt daran eine Änderung
    const previousNotesRef = useRef<string | null>(null);
    const startedTrackedRef = useRef(false);
    const [guard] = useState(createFinishGuard);
    const profileId = profile?.id ?? null;

    useEffect(() => {
        if (!profile) return;
        let cancelled = false;
        useOnboardingStore.getState().reset();
        loadPlanChatState(profile)
            .then((patch) => {
                if (cancelled) return;
                useOnboardingStore.getState().set(patch);
                previousNotesRef.current = patch.schedule_notes ?? null;
                setStatus('ready');
                if (!startedTrackedRef.current) {
                    startedTrackedRef.current = true;
                    trackChat('plan_chat', 'plan_chat_started', { mode });
                }
            })
            .catch((err) => {
                if (cancelled) return;
                devError('Plan-Chat: Einstellungen laden fehlgeschlagen', err);
                setStatus('error');
            });
        return () => { cancelled = true; };
    // Nur beim Öffnen / Retry laden — refreshProfile nach dem Speichern darf den Chat nicht neu befüllen
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [profileId, attempt]);

    // Verlassen auf jedem Weg (auch Android-Zurück): Arbeitsspeicher leeren; ein später
    // fertig werdender Abschluss fasst danach weder Toast noch Router noch Engine an
    const mountedRef = useRef(true);
    useEffect(() => () => {
        mountedRef.current = false;
        useOnboardingStore.getState().reset();
    }, []);

    function close() {
        useOnboardingStore.getState().reset();
        router.back();
    }

    async function finish(local: ChatLocal, controls: FinishControls) {
        controls.setLocal({ buildFailed: false });

        // Fehler: Guard ist wieder frei, Chat bleibt offen — build erneut mit Hinweis + „Nochmal versuchen“
        const fail = (err: unknown) => {
            devError('Plan-Chat: Speichern/Generierung fehlgeschlagen', err);
            if (!mountedRef.current) return;
            useToastStore.getState().show(t('ui.plan_generate_start_error'));
            controls.setLocal({ buildFailed: true });
            controls.jumpTo('build');
        };

        const complete = async () => {
            await startPlanGeneration();
            trackChat('plan_chat', 'plan_chat_completed', {
                topics: local.planTopics ?? [...PLAN_TOPICS],
                auto_added_schedule: autoAddedSchedule(local),
            });
            if (!mountedRef.current) return;
            useOnboardingStore.getState().reset();
            router.back();
            router.navigate('/(tabs)/plan');
        };

        let result: 'done' | 'gated' | null = null;
        try {
            await guard.run(async () => {
                // Ohne Profil kein Speichern — gleicher Fehlerweg wie jeder andere Fehler
                if (!profileId) throw new Error('Plan-Chat: kein Profil');
                result = await runPlanFinish(local, {
                    save: async (injuriesConfirmed) => {
                        await savePlanChatSettings(useOnboardingStore.getState(), {
                            profileId,
                            previousNotes: previousNotesRef.current,
                            injuriesConfirmed,
                        });
                        // Profil-Cache auffrischen (Plan-Tab, Einstellungen) — blockiert nichts
                        refreshProfile().catch((err) => devError('Plan-Chat: refreshProfile fehlgeschlagen', err));
                    },
                    confirmInjuries: async (choices, note) => {
                        // Wirft bei Fehler → normaler Fehlerweg, Wiederholen schreibt beides erneut
                        await confirmInjuryConstraints(choices, note, 'manual');
                        trackChat('plan_chat', 'injury_confirm_completed', {
                            blocked: choices.filter((c) => c.mode === 'block').length,
                            light_only: choices.filter((c) => c.mode === 'light_only').length,
                            dismissed: choices.filter((c) => c.mode === 'ok').length,
                        });
                    },
                    gate: (onPassed) => ensureInjuryGate(router, onPassed),
                    complete,
                    // Gate bestanden: eigener Guard-Lauf (idempotent gegen „Nochmal versuchen“)
                    onGatePassed: () => { guard.run(complete).catch(fail); },
                });
            });
        } catch (err) {
            fail(err);
            return;
        }
        if (result === 'gated') {
            // Gate-Sheet offen: Abschluss freigeben, damit der Chat nach Wegwischen nicht hängt
            guard.release();
            if (!mountedRef.current) return;
            controls.setLocal({ buildFailed: true });
            controls.jumpTo('build');
        }
    }

    // Ohne Profil (nach dem ersten Laden) nicht ewig drehen: Fehlerzustand mit Retry + Schließen
    const view = !profile && !profileLoading ? 'error' : status;

    function retry() {
        setStatus('loading');
        if (!profile) refreshProfile().catch((err) => devError('Plan-Chat: refreshProfile fehlgeschlagen', err));
        setAttempt((a) => a + 1);
    }

    if (view !== 'ready') {
        return (
            <View style={[styles.center, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
                {view === 'loading' ? (
                    <View style={styles.errorBox}>
                        <ActivityIndicator color="white" />
                        <LinkButton label={t('ui.close')} onPress={close} />
                    </View>
                ) : (
                    <View style={styles.errorBox}>
                        <JempText type="body-l" color={Colors.dark.text} style={styles.errorText}>
                            {t('plan_chat.load_error')}
                        </JempText>
                        <GradientButton label={t('plan_chat.retry')} onPress={retry} />
                        <LinkButton label={t('ui.close')} onPress={close} />
                    </View>
                )}
            </View>
        );
    }

    return (
        <ChatEngine
            flow={buildPlanFlow(mode)}
            variant="plan_chat"
            onClose={close}
            onFinish={finish}
            title={planTitle}
            initialLocal={mode === 'incomplete' ? { planTopics: [...PLAN_TOPICS] } : undefined}
            // Ein Segment, das sich über den ganzen Ablauf füllt
            progressSegments={1}
        />
    );
}

const styles = StyleSheet.create({
    center: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: Colors.dark.background,
    },
    errorBox: {
        alignSelf: 'stretch',
        paddingHorizontal: 24,
        gap: 16,
    },
    errorText: { textAlign: 'center' },
});
