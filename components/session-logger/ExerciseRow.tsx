import { JempText } from '@/components/jemp-text';
import { Collapsible } from '@/components/session-logger/Collapsible';
import { ProgressRing } from '@/components/session-logger/ProgressRing';
import { useLifecycle } from '@/components/session-logger/session-lifecycle-context';
import { Colors, GradientMid } from '@/constants/theme';
import { exerciseThumbnailUrl } from '@/helpers/exercise-storage';
import { formatReps } from '@/helpers/format';
import { isSwappableBlock, swapExerciseUrl } from '@/helpers/swap-support';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { distancePrescription, intervalPrescription, plannedSetCount } from '@/lib/prescription';
import { exerciseStatus, isExpandable, isPerSide, isTickExercise, loggedSetCount, setsOf } from '@/lib/session-progress';
import { useActiveSessionStore } from '@/stores/active-session-store';
import type { FlatExercise } from '@/stores/active-session-ui-store';
import { useSessionLoggerUIStore } from '@/stores/session-logger-ui-store';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

/**
 * Eine Übung in der Logger-Liste (Spec §4.3/§4.4). Haken-Zeilen (Warm-up,
 * Cooldown, Mobility) werden links direkt abgehakt; alle anderen klappen auf
 * und zeigen als children die Satz-Tabelle.
 */
export function ExerciseRow({ exercise, onMenu, registerRow, children }: {
    exercise: FlatExercise;
    /** swapUrl null: die Übung ist nicht tauschbar, das Menü zeigt nur „ansehen" */
    onMenu: (target: { exerciseId: string; swapUrl: string | null }) => void;
    /** Meldet die Zeilen-View an, damit die Fußleiste hierher scrollen kann */
    registerRow?: (id: string, view: View | null) => void;
    children?: ReactNode;
}) {
    const { t } = useTranslation();
    const router = useRouter();
    const colorScheme = useColorScheme();
    const theme = Colors[(colorScheme ?? 'dark') as 'light' | 'dark'];

    const { toggleTick } = useLifecycle();
    const session = useSessionLoggerUIStore(s => s.session);
    const expandedId = useSessionLoggerUIStore(s => s.expandedExerciseId);
    const setExpanded = useSessionLoggerUIStore(s => s.setExpanded);
    const focused = useSessionLoggerUIStore(s => s.focusedExerciseId === exercise.id);
    const pendingSets = useActiveSessionStore(s => s.pendingSets);

    const isTick = isTickExercise(exercise);
    const expandable = isExpandable(exercise);
    const expanded = expandedId === exercise.id;
    const status = exerciseStatus(exercise, pendingSets);
    const done = status === 'done';
    const planned = plannedSetCount(exercise);

    const prescription = (() => {
        if (status === 'partial') {
            return t('logger.sets_progress' as any, { logged: loggedSetCount(exercise, pendingSets), planned });
        }
        const interval = intervalPrescription(exercise);
        if (interval) return t('prescription.rounds', { rounds: interval.rounds, work: interval.workSeconds, rest: interval.restSeconds });
        const distance = distancePrescription(exercise);
        if (distance) return t('prescription.distance', { attempts: distance.attempts, meters: distance.meters });
        const reps = formatReps(exercise, t);
        if (!reps) return `${planned} ${t('ui.sets')}`;
        // Haken-Zeilen zeigen keine L/R-Zeilen — ohne den Zusatz sieht eine
        // einseitige Übung dort wie eine beidseitige aus.
        return isPerSide(exercise) ? `${planned} × ${reps} ${t('logger.per_side' as any)}` : `${planned} × ${reps}`;
    })();

    const canSwap =
        !!session &&
        (session.status === 'scheduled' || session.status === 'in_progress') &&
        !!session.scheduled_at &&
        isSwappableBlock(exercise.blockType?.slug);

    // Haken-Zeilen und Satz-Übungen teilen sich dieselben runden Symbole —
    // die Blöcke sollen links gleich aussehen.
    const statusIcon = done ? 'checkmark-circle' : status === 'partial' ? 'ellipse' : 'ellipse-outline';
    const statusColor = done ? GradientMid : status === 'partial' ? GradientMid : theme.borderStrong;

    function onRowPress() {
        if (expandable) setExpanded(expanded ? null : exercise.id);
        else toggleTick(exercise);
    }

    return (
        <View ref={view => registerRow?.(exercise.id, view)} collapsable={false}>
            <Pressable style={styles.row} onPress={onRowPress}>
                <Pressable
                    hitSlop={10}
                    onPress={isTick ? () => toggleTick(exercise) : onRowPress}
                    style={styles.status}
                >
                    <Ionicons
                        name={statusIcon}
                        size={24}
                        color={statusColor}
                        style={status === 'partial' && !isTick ? styles.partial : undefined}
                    />
                </Pressable>

                <Pressable onPress={() => router.push(`/exercise/${exercise.exercise.id}`)} hitSlop={4}>
                    <ProgressRing
                        size={52}
                        progress={planned > 0 ? loggedSetCount(exercise, pendingSets) / planned : 0}
                        color={GradientMid}
                        trackColor={theme.borderCard}
                    >
                        <Image
                            source={
                                exercise.exercise.thumbnail_storage_path
                                    ? { uri: exerciseThumbnailUrl(exercise.exercise.thumbnail_storage_path)! }
                                    : require('@/assets/images/splash-icon.png')
                            }
                            style={[styles.thumb, { backgroundColor: theme.surface }]}
                            contentFit="cover"
                        />
                    </ProgressRing>
                </Pressable>

                <View style={styles.info}>
                    <JempText
                        type="body-l"
                        color={done ? theme.textMuted : expanded || focused ? GradientMid : theme.text}
                        numberOfLines={2}
                    >
                        {exercise.exercise.name}
                    </JempText>
                    <JempText type="caption" color={theme.textSubtle}>{prescription}</JempText>
                </View>

                <Pressable
                    hitSlop={8}
                    onPress={() => onMenu({
                        exerciseId: exercise.exercise.id,
                        swapUrl: canSwap
                            ? swapExerciseUrl({
                                sessionId: session!.id,
                                blockExerciseId: exercise.id,
                                planBlockExerciseId: exercise.workout_plan_session_block_exercise_id,
                                scheduledAt: session!.scheduled_at,
                                exerciseId: exercise.exercise.id,
                                hasLoggedSets: setsOf(exercise, pendingSets).length > 0,
                            })
                            : null,
                    })}
                >
                    <Ionicons name="ellipsis-vertical" size={18} color={theme.textMuted} />
                </Pressable>
                {expandable && (
                    <Ionicons name={expanded ? 'chevron-down' : 'chevron-forward'} size={20} color={expanded ? GradientMid : theme.textMuted} />
                )}
            </Pressable>
            {expandable && <Collapsible open={expanded}>{children}</Collapsible>}
        </View>
    );
}

const styles = StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
    status: { width: 28, alignItems: 'center' },
    partial: { opacity: 0.45 },
    thumb: { width: 44, height: 44, borderRadius: 22 },
    info: { flex: 1, gap: 1 },
});
