import { JempText } from '@/components/jemp-text';
import { HintBox } from '@/components/session-logger/HintBox';
import { useLifecycle } from '@/components/session-logger/session-lifecycle-context';
import { Colors, GradientMid } from '@/constants/theme';
import { formatTimer } from '@/helpers/active-session-helpers';
import { formatRest, performedLoadUnit } from '@/helpers/format';
import { calculateProgression } from '@/helpers/progression-suggestion';
import { restDurationSeconds } from '@/helpers/rest-duration';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { bestMark } from '@/lib/exercise-records';
import { distancePrescription } from '@/lib/prescription';
import { isLoadedMobility, isTickExercise, isUnilateral, rowKind, setsOf, visibleSetCount } from '@/lib/session-progress';
import { defaultSetValues, mergeSetValues, type SetValues, type Side } from '@/lib/set-defaults';
import { useExerciseTimer } from '@/providers/timer-ref-provider';
import { useExerciseBestsQuery } from '@/queries/use-exercise-records-query';
import { usePreviousExerciseSetsQuery } from '@/queries/use-previous-exercise-sets-query';
import { useActiveSessionStore } from '@/stores/active-session-store';
import type { FlatExercise } from '@/stores/active-session-ui-store';
import { draftKey, useSessionLoggerUIStore, type DraftKey } from '@/stores/session-logger-ui-store';
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

function formatNumber(value: number | null): string {
    return value == null ? '–' : String(value).replace('.', ',');
}

/**
 * Übungs-Timer in der Zeile (Spec §4.5): Es läuft immer nur einer. Erreicht er
 * das Ziel oder wird er gestoppt, loggt die Zeile die gelaufene Zeit. Klappt
 * die Übung zu (Unmount), stoppt er OHNE zu loggen.
 */
function useRowTimer(onFinished: (key: DraftKey, seconds: number) => void) {
    const {
        startExerciseTimer, stopExerciseTimer, setExerciseTargetSeconds, setExerciseDuration,
        exerciseTimeIsActive, exerciseDuration,
    } = useExerciseTimer();
    const activeKey = useSessionLoggerUIStore(s => s.activeTimerKey);
    const setActiveKey = useSessionLoggerUIStore(s => s.setActiveTimerKey);

    const wasActive = useRef(false);
    const onFinishedRef = useRef(onFinished);
    useEffect(() => { onFinishedRef.current = onFinished; });

    useEffect(() => {
        if (wasActive.current && !exerciseTimeIsActive && activeKey) {
            setActiveKey(null);
            if (exerciseDuration > 0) onFinishedRef.current(activeKey, exerciseDuration);
            setExerciseDuration(0);
            setExerciseTargetSeconds(0);
        }
        wasActive.current = exerciseTimeIsActive;
    }, [exerciseTimeIsActive, activeKey, exerciseDuration, setActiveKey, setExerciseDuration, setExerciseTargetSeconds]);

    useEffect(() => () => {
        // Zuklappen / Screen verlassen: Timer weg, nichts loggen
        useSessionLoggerUIStore.getState().setActiveTimerKey(null);
        stopExerciseTimer();
        setExerciseDuration(0);
        setExerciseTargetSeconds(0);
    }, [stopExerciseTimer, setExerciseDuration, setExerciseTargetSeconds]);

    function play(key: DraftKey, targetSeconds: number) {
        if (activeKey) return;
        setExerciseDuration(0);
        setExerciseTargetSeconds(targetSeconds);
        setActiveKey(key);
        startExerciseTimer();
    }

    return { activeKey, elapsed: exerciseDuration, play, stop: stopExerciseTimer };
}

/** Aufgeklappter Inhalt einer Übung: Hinweis, „Letztes Mal", Satz-Zeilen, Fußzeile (Spec §4.5). */
export function SetRows({ exercise }: { exercise: FlatExercise }) {
    const { t } = useTranslation();
    const colorScheme = useColorScheme();
    const theme = Colors[(colorScheme ?? 'dark') as 'light' | 'dark'];

    const { toggleSet } = useLifecycle();
    const session = useSessionLoggerUIStore(s => s.session);
    const allExercises = useSessionLoggerUIStore(s => s.allExercises);
    const drafts = useSessionLoggerUIStore(s => s.drafts);
    const extra = useSessionLoggerUIStore(s => s.extraSets[exercise.id] ?? 0);
    const addExtraSet = useSessionLoggerUIStore(s => s.addExtraSet);
    const openNumpad = useSessionLoggerUIStore(s => s.openNumpad);
    const pendingSets = useActiveSessionStore(s => s.pendingSets);

    const { data: prevSets } = usePreviousExerciseSetsQuery(exercise.exercise.id, session?.id);
    const previous = prevSets ?? [];
    const exerciseIds = useMemo(() => [...new Set(allExercises.map(ex => ex.exercise.id))], [allExercises]);
    const { data: bests } = useExerciseBestsQuery(session?.id, exerciseIds);

    const kind = rowKind(exercise);
    const unit = performedLoadUnit(exercise.target_load_type);
    const sides: Side[] = isUnilateral(exercise) ? ['left', 'right'] : ['bilateral'];
    const ownSets = setsOf(exercise, pendingSets);
    const total = visibleSetCount(exercise, pendingSets, extra);
    const distance = distancePrescription(exercise);

    const timer = useRowTimer((key, seconds) => {
        const [, setNumber, side] = key.split('|');
        toggleSet(exercise, Number(setNumber), side as Side, { load: null, reps: null, durationSeconds: seconds }, true);
    });

    const rest = restDurationSeconds({
        targetRestSeconds: exercise.target_rest_seconds,
        blockTypeSlug: exercise.blockType?.slug,
        targetDistanceMeters: exercise.target_distance_meters,
        sessionDefaultSeconds: session?.pause_between_sets,
        adjustSeconds: session?.rest_adjust_seconds,
    });

    // „Letztes Mal" + Progressions-Vorschlag — nur mit Historie
    const lastLine = (() => {
        const first = previous[0];
        if (!first) return null;
        const value = first.performed_duration_seconds != null
            ? formatTimer(first.performed_duration_seconds)
            : first.performed_load_value != null && unit
                ? `${formatNumber(first.performed_load_value)} ${unit} × ${first.performed_reps ?? '–'}`
                : `${first.performed_reps ?? '–'} ${t('ui.reps')}`;
        // Loaded Mobility: kein Steigerungs-Vorschlag — die Position zählt, nicht die Last
        const suggestion = isLoadedMobility(exercise)
            ? null
            : calculateProgression(exercise.target_load_type, previous, 1, exercise.target_reps_max);
        const suggested = suggestion?.suggestedLoad != null
            ? `${suggestion.suggestedLoad.replace('.', ',')} ${unit}`
            : suggestion?.suggestedReps != null && unit === '' && kind === 'reps'
                ? `${suggestion.suggestedReps} ${t('ui.reps')}`
                : null;
        return [
            t('logger.last_time' as any, { value }),
            suggested ? t('logger.suggestion' as any, { value: suggested }) : null,
        ].filter(Boolean).join(' · ');
    })();

    // Marke zum Übertreffen — nur Kraft/Accessory/Optional, nicht in reduzierten Sessions
    const mark = bestMark({
        bests: bests?.[exercise.exercise.id],
        blockSlug: exercise.blockType?.slug,
        sessionMode: session?.plan_session?.mode_slug,
    });
    const bestLine = mark
        ? t('logger.best_weight' as any, {
            value: mark.kind === 'weight'
                ? `${formatNumber(mark.loadKg)} kg${mark.reps ? ` × ${mark.reps}` : ''}`
                : `${mark.reps} ${t('ui.reps')}`,
        })
        : null;

    // Der nächste offene Satz bekommt den Akzent am Haken-Knopf — er zeigt,
    // wo es weitergeht.
    const nextKey = (() => {
        for (let n = 1; n <= total; n++) {
            for (const side of sides) {
                if (!ownSets.some(s => s.set_number === n && s.side === side)) return draftKey(exercise.id, n, side);
            }
        }
        return null;
    })();

    function renderSide(setNumber: number, side: Side) {
        const key = draftKey(exercise.id, setNumber, side);
        const logged = ownSets.find(s => s.set_number === setNumber && s.side === side);
        const values: SetValues = mergeSetValues(
            defaultSetValues(exercise, setNumber, pendingSets, previous),
            drafts[key],
            logged,
        );
        const isLogged = !!logged;
        const running = timer.activeKey === key;
        const target = exercise.target_duration_seconds ?? 0;

        const field = (name: 'load' | 'reps', label: string) => (
            <Pressable
                style={[styles.pill, { borderColor: isLogged ? GradientMid : theme.borderCard, backgroundColor: theme.surface }]}
                onPress={() => openNumpad({ key, field: name, initial: values[name] })}
            >
                <JempText type="body-l" color={theme.text} style={styles.pillValue}>{formatNumber(values[name])}</JempText>
                <JempText type="caption" color={theme.textMuted}>{label}</JempText>
            </Pressable>
        );

        return (
            <View key={key} style={styles.setRow}>
                {/* Nur Beschriftung — der Knopf zum Abhaken sitzt rechts */}
                <JempText type="caption" color={theme.textMuted} style={styles.setLabel}>
                    {side === 'bilateral' ? String(setNumber) : `${setNumber} ${t(`logger.side_${side}` as any)}`}
                </JempText>

                {kind === 'load' && field('load', unit)}
                {(kind === 'load' || kind === 'reps') && field('reps', t('ui.reps'))}

                {kind === 'distance' && (
                    <View style={[styles.pill, styles.pillStatic, { borderColor: theme.borderCard }]}>
                        <JempText type="body-l" color={theme.text} style={styles.pillValue}>{distance?.meters ?? '–'}</JempText>
                        <JempText type="caption" color={theme.textMuted}>m</JempText>
                    </View>
                )}

                {kind === 'duration' && (
                    <>
                        <View style={[styles.pill, styles.pillStatic, { borderColor: running ? GradientMid : theme.borderCard }]}>
                            <JempText type="body-l" color={running ? GradientMid : theme.text} style={styles.pillValue}>
                                {isLogged
                                    ? formatTimer(values.durationSeconds ?? 0)
                                    : formatTimer(running ? Math.max(0, target - timer.elapsed) : target)}
                            </JempText>
                        </View>
                        {!isLogged && (
                            <Pressable
                                hitSlop={8}
                                disabled={!running && timer.activeKey !== null}
                                onPress={running ? timer.stop : () => timer.play(key, target)}
                                style={[styles.playBtn, { backgroundColor: theme.surface, opacity: !running && timer.activeKey !== null ? 0.4 : 1 }]}
                            >
                                <Ionicons name={running ? 'stop' : 'play'} size={18} color={GradientMid} />
                            </Pressable>
                        )}
                    </>
                )}

                <Pressable
                    hitSlop={8}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: isLogged }}
                    onPress={running ? timer.stop : () => toggleSet(exercise, setNumber, side, values)}
                    style={[
                        styles.check,
                        { borderColor: isLogged || key === nextKey ? GradientMid : theme.borderStrong },
                        isLogged && { backgroundColor: GradientMid },
                    ]}
                >
                    <Ionicons
                        name="checkmark"
                        size={20}
                        color={isLogged ? '#fff' : key === nextKey ? GradientMid : theme.textMuted}
                    />
                </Pressable>
            </View>
        );
    }

    return (
        <View style={styles.root}>
            <HintBox exercise={exercise} />
            {lastLine && <JempText type="caption" color={theme.textMuted}>{lastLine}</JempText>}
            {bestLine && <JempText type="caption" color={theme.textMuted}>{bestLine}</JempText>}

            <View style={styles.rows}>
                {Array.from({ length: total }, (_, i) => i + 1).map(setNumber => (
                    <View key={setNumber} style={sides.length > 1 ? styles.sidePair : undefined}>
                        {sides.map(side => renderSide(setNumber, side))}
                    </View>
                ))}
            </View>

            {(rest > 0 || !isTickExercise(exercise)) && (
            <View style={styles.footer}>
                {rest > 0 && (
                    <View style={styles.restInfo}>
                        <Ionicons name="timer-outline" size={13} color={theme.textMuted} />
                        <JempText type="caption" color={theme.textMuted}>{t('logger.rest' as any, { value: formatRest(rest) })}</JempText>
                    </View>
                )}
                {!isTickExercise(exercise) && (
                    <Pressable hitSlop={8} style={styles.addSet} onPress={() => addExtraSet(exercise.id)}>
                        <JempText type="caption" color={GradientMid}>{t('logger.add_set' as any)}</JempText>
                    </Pressable>
                )}
            </View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    root: { gap: 10, paddingBottom: 14, paddingLeft: 4 },
    rows: { gap: 8 },
    sidePair: { gap: 6 },
    setRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    setLabel: { width: 30, fontVariant: ['tabular-nums'] },
    check: { width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
    pill: {
        flex: 1, height: 44, borderRadius: 22, borderWidth: 1, flexDirection: 'row',
        alignItems: 'baseline', justifyContent: 'center', gap: 5, paddingTop: 9,
    },
    pillStatic: { backgroundColor: 'transparent' },
    pillValue: { fontVariant: ['tabular-nums'] },
    playBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
    footer: { flexDirection: 'row', alignItems: 'center', minHeight: 20 },
    restInfo: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    addSet: { marginLeft: 'auto' },
});
