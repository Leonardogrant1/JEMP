import { restDurationSeconds } from '@/helpers/rest-duration';
import { setsToUpload } from '@/lib/finish-sets';
import { plannedSetCount } from '@/lib/prescription';
import { pausedSeconds } from '@/lib/session-clock';
import { blockingSessionId, exerciseStatus, isSetLogged, isSideLogged, isUnilateral, nextAfterDone, setsOf } from '@/lib/session-progress';
import { buildSet, missingTickSets, needsRepsInput, type SetValues, type Side } from '@/lib/set-defaults';
import { trackerManager } from '@/lib/tracking/tracker-manager';
import { useUpdateSessionStatus } from '@/mutations/use-update-session-status';
import { useUpsertPerformedSets } from '@/mutations/use-upsert-performed-set';
import { usePlan } from '@/providers/plan-provider';
import { useRestTimer } from '@/providers/rest-timer-provider';
import { useActiveSessionStore } from '@/stores/active-session-store';
import type { FlatExercise } from '@/stores/active-session-ui-store';
import { draftKey, parseDraftKey, useSessionLoggerUIStore, type DraftKey } from '@/stores/session-logger-ui-store';
import { devLog } from '@/utils/dev-log';
import * as Haptics from 'expo-haptics';
import { useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';

const VARIANT = { screen_variant: 'logger' } as const;

/**
 * Starten, Loggen und Beenden im Session-Logger (Spec 2026-12-01 §4.5/§4.8).
 * Es gibt keinen Ablauf-Index: jede Aktion schreibt nur pendingSets, alles
 * Weitere wird daraus abgeleitet. Der Start braucht kein Netz — der Status
 * wird beim nächsten Loggen bzw. spätestens beim Beenden nachgeholt.
 */
export function useSessionLifecycle() {
    const { t } = useTranslation();
    const { start: startRest } = useRestTimer();
    const { sessions, isLoading: planLoading } = usePlan();

    const upsertSets = useUpsertPerformedSets();
    const updateStatus = useUpdateSessionStatus();

    const session = useSessionLoggerUIStore(s => s.session);

    const storeSessionId = useActiveSessionStore(s => s.sessionId);
    const storeStartedAt = useActiveSessionStore(s => s.startedAt);
    const hasPendingSets = useActiveSessionStore(s => s.pendingSets.length > 0);
    const storePausedMs = useActiveSessionStore(s => s.pausedMs);
    const storePausedAt = useActiveSessionStore(s => s.pausedAt);

    const sessionId = session?.id ?? null;
    const bound = sessionId !== null && storeSessionId === sessionId;

    // in_progress ist in der DB angekommen (oder war es schon beim Öffnen)
    const statusSynced = useRef(false);
    const statusInFlight = useRef(false);

    // Sätze einer ANDEREN, noch offenen Session liegen ungesichert auf dem
    // Gerät — binden würde sie verwerfen (Regeln: blockingSessionId)
    const otherSessionId = blockingSessionId({
        storeSessionId,
        hasPendingSets,
        currentSessionId: sessionId,
        planSessions: sessions,
        planLoaded: !planLoading,
    });
    const blockedByOtherSession = otherSessionId !== null;

    // Gebunden OHNE Startzeit (Reste des alten Screens) zählt nicht als
    // gestartet — sonst steht „Beenden" neben einer Uhr, die bei 00:00 hängt
    const isStarted = (bound && storeStartedAt !== null) || session?.status === 'in_progress';
    const startedAt = (bound ? storeStartedAt : null) ?? session?.started_at ?? null;
    // Die Uhr-Pause gehört zur gebundenen Session — Reste einer anderen zählen nicht
    const pausedMs = bound ? storePausedMs : 0;
    const pausedAt = bound ? storePausedAt : null;
    const isPaused = pausedAt !== null;

    const syncStatus = useCallback(() => {
        if (!session || statusSynced.current || statusInFlight.current) return;
        if (session.status !== 'scheduled') {
            statusSynced.current = true;
            return;
        }
        statusInFlight.current = true;
        updateStatus.mutate(
            {
                sessionId: session.id,
                status: 'in_progress',
                startedAt: useActiveSessionStore.getState().startedAt ?? undefined,
            },
            {
                onSuccess: () => { statusSynced.current = true; },
                // Kein Netz: still bleiben — der nächste Satz versucht es erneut
                onSettled: () => { statusInFlight.current = false; },
            },
        );
    }, [session, updateStatus]);

    const start = useCallback(() => {
        if (!session || blockedByOtherSession) return;
        const store = useActiveSessionStore.getState();
        if (store.sessionId !== session.id) {
            const fresh = session.status === 'scheduled';
            store.bindSession(session.id, fresh ? new Date().toISOString() : session.started_at ?? new Date().toISOString());
            if (fresh) trackerManager.track('session_started', { session_id: session.id, ...VARIANT });
        } else if (store.startedAt === null) {
            // Vom alten Screen begonnene Session: Startzeit nachtragen
            store.bindSession(session.id, session.started_at ?? new Date().toISOString());
        }
        // Wer startet oder loggt, trainiert wieder — die Uhr läuft weiter
        if (useActiveSessionStore.getState().pausedAt) {
            useActiveSessionStore.getState().resumeClock(new Date().toISOString());
            trackerManager.track('session_resumed', { session_id: session.id, ...VARIANT });
        }
        syncStatus();
    }, [session, blockedByOtherSession, syncStatus]);

    /** Fußleiste: hält die Session-Uhr an bzw. lässt sie weiterlaufen; vor dem Start startet der Knopf. */
    const togglePause = useCallback(() => {
        if (!session || blockedByOtherSession) return;
        const store = useActiveSessionStore.getState();
        const wasPaused = store.sessionId === session.id && store.pausedAt !== null;
        // start() bindet, falls nötig, und beendet eine laufende Pause
        start();
        // Vor dem Start ist der Knopf der Start-Knopf
        if (!isStarted || wasPaused) return;
        useActiveSessionStore.getState().pauseClock(new Date().toISOString());
        trackerManager.track('session_paused', { session_id: session.id, ...VARIANT });
        Haptics.selectionAsync();
    }, [session, blockedByOtherSession, start, isStarted]);

    const trackFirstSet = useCallback(() => {
        if (!session) return;
        if (useActiveSessionStore.getState().pendingSets.length === 0) {
            trackerManager.track('first_set_logged', { session_id: session.id, ...VARIANT });
        }
    }, [session]);

    const toggleSet = useCallback((ex: FlatExercise, setNumber: number, side: Side, values: SetValues, logOnly = false) => {
        if (!session || blockedByOtherSession) return;
        const ui = useSessionLoggerUIStore.getState();
        const before = useActiveSessionStore.getState().pendingSets;

        if (isSideLogged(ex, setNumber, side, before)) {
            // logOnly (Zeilen-Timer): ein inzwischen abgehakter Satz bleibt stehen
            if (logOnly) return;
            useActiveSessionStore.getState().removeSets(ex.id, setNumber, side);
            Haptics.selectionAsync();
            return;
        }

        if (needsRepsInput(ex, values)) {
            ui.openNumpad({ key: draftKey(ex.id, setNumber, side), field: 'reps', initial: values.reps });
            return;
        }

        start();
        trackFirstSet();
        useActiveSessionStore.getState().logSets([buildSet({ sessionId: session.id, ex, setNumber, side, values })]);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

        const after = useActiveSessionStore.getState().pendingSets;
        // Einseitig: erst mit der zweiten Seite ist der Satz fertig → dann Pause
        if (!isSetLogged(ex, setNumber, after)) return;

        const wasDone = exerciseStatus(ex, before) === 'done';
        const isDone = exerciseStatus(ex, after) === 'done';
        if (isDone && !wasDone) {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            if (ui.expandedExerciseId === ex.id) {
                const next = nextAfterDone(ui.allExercises, after, ex.id);
                // Die fertige Übung klappt zu, die nächste auf — die Liste fährt mit
                if (next) ui.requestScroll(next);
                ui.setExpanded(next);
            }
        }

        const rest = restDurationSeconds({
            targetRestSeconds: ex.target_rest_seconds,
            blockTypeSlug: ex.blockType?.slug,
            targetDistanceMeters: ex.target_distance_meters,
            sessionDefaultSeconds: session.pause_between_sets,
            adjustSeconds: session.rest_adjust_seconds,
        });
        if (rest > 0) startRest(rest);
    }, [session, blockedByOtherSession, start, trackFirstSet, startRest]);

    /** Haken-Zeile: fehlende Sätze mit Zielwerten eintragen; erst wenn alles geloggt ist, nimmt der Haken zurück. Keine Pause. */
    const toggleTick = useCallback((ex: FlatExercise) => {
        if (!session || blockedByOtherSession) return;
        const pending = useActiveSessionStore.getState().pendingSets;
        const missing = missingTickSets(session.id, ex, pending);
        if (missing.length === 0) {
            useActiveSessionStore.getState().removeSets(ex.id);
            Haptics.selectionAsync();
            return;
        }
        start();
        trackFirstSet();
        useActiveSessionStore.getState().logSets(missing);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }, [session, blockedByOtherSession, start, trackFirstSet]);

    /**
     * Nach dem Ziffernfeld: ein bereits geloggter Satz übernimmt den neuen
     * Wert sofort; ein geändertes Gewicht wandert in die noch offenen Sätze
     * derselben Übung (inkl. der anderen Seite), damit man es nicht pro Satz tippt.
     */
    const commitDraft = useCallback((key: DraftKey, field: 'load' | 'reps') => {
        if (!session) return;
        const ui = useSessionLoggerUIStore.getState();
        const { blockExerciseId, setNumber, side } = parseDraftKey(key);
        const ex = ui.allExercises.find(e => e.id === blockExerciseId);
        const draft = ui.drafts[key];
        if (!ex || !draft) return;

        const pending = useActiveSessionStore.getState().pendingSets;
        const logged = setsOf(ex, pending).find(s => s.set_number === setNumber && s.side === side);
        if (logged) {
            const values: SetValues = {
                load: field === 'load' ? draft.load ?? null : logged.performed_load_value,
                // Leere Wdh. würden den Satz entwerten — dann bleibt der alte Wert
                reps: field === 'reps' ? draft.reps ?? logged.performed_reps : logged.performed_reps,
                durationSeconds: logged.performed_duration_seconds,
            };
            useActiveSessionStore.getState().logSets([buildSet({ sessionId: session.id, ex, setNumber, side, values })]);
        }

        if (field !== 'load' || draft.load === undefined) return;
        const sides: Side[] = isUnilateral(ex) ? ['left', 'right'] : ['bilateral'];
        const total = plannedSetCount(ex) + (ui.extraSets[ex.id] ?? 0);
        for (let n = setNumber; n <= total; n++) {
            for (const s of sides) {
                if (n === setNumber && s === side) continue;
                const isLogged = setsOf(ex, pending).some(p => p.set_number === n && p.side === s);
                if (!isLogged) ui.setDraft(draftKey(ex.id, n, s), { load: draft.load });
            }
        }
    }, [session]);

    const finish = useCallback(async () => {
        if (!session) return;
        const ui = useSessionLoggerUIStore.getState();
        ui.setIsCompleting(true);
        try {
            const store = useActiveSessionStore.getState();
            const ownSets = store.sessionId === session.id ? setsToUpload(store.pendingSets, ui.allExercises) : [];
            if (ownSets.length > 0) {
                devLog('Logging sets:', ownSets);
                await upsertSets.mutateAsync(ownSets);
            }
            await updateStatus.mutateAsync({
                sessionId: session.id,
                status: 'completed',
                // Start ohne Netz: die Zusammenfassung rechnet die Dauer aus started_at
                startedAt: session.started_at ? undefined : store.startedAt ?? undefined,
                pausedSeconds: store.sessionId === session.id ? pausedSeconds(store, Date.now()) : undefined,
            });
            trackerManager.track('session_completed', { session_id: session.id, ...VARIANT });
            if (store.sessionId === session.id) store.clear();
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
            setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy), 150);
            setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy), 300);
            setTimeout(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success), 500);
            ui.setIsCompleting(false);
            ui.setShowCongrats(true);
        } catch (error) {
            devLog('Error completing session:', error);
            ui.setIsCompleting(false);
            // Die Sätze bleiben im Store — ein erneuter Tap versucht es nochmal
            Alert.alert(t('ui.error'), t('ui.session_complete_error' as any));
        }
    }, [session, upsertSets, updateStatus, t]);

    return { isStarted, startedAt, pausedMs, pausedAt, isPaused, togglePause, start, toggleSet, toggleTick, commitDraft, finish, blockedByOtherSession, otherSessionId };
}
