import { runCountTargets } from '@/lib/prescription';
import { resolveSessionDosing } from '@/lib/resolve-session-dosing';
import { supabase } from '@/services/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { queryKeys } from './query-keys';
import { SESSION_DETAIL_SELECT } from './session-detail-select';

export { SESSION_DETAIL_SELECT };


async function fetchSessionDetail(id: string) {
    // Vor dem Lesen: Dosierung auf den aktuellen Log-Stand heben (no-op für
    // gestartete/abgeschlossene Sessions und ohne Netz).
    await resolveSessionDosing(id);

    const { data } = await supabase
        .from('workout_sessions')
        .select(SESSION_DETAIL_SELECT)
        .eq('id', id)
        .single();

    if (!data) return null;

    const blocks = (data.workout_session_blocks ?? [])
        .map((b) => ({
            ...b,
            exercises: (b.workout_session_block_exercises ?? [])
                .sort((a, b) => a.order_index - b.order_index),
        }))
        .sort((a, b) => a.order_index - b.order_index);

    // Collect all exercise IDs, then fetch their equipment in one query
    const exerciseIds = blocks.flatMap(b => b.exercises.map(e => (e.exercise)?.id)).filter(Boolean) as string[];

    const { data: equipmentRows } = exerciseIds.length > 0
        ? await supabase
            .from('exercise_equipments')
            .select('exercise_id, equipment:equipments ( slug, name_i18n )')
            .in('exercise_id', exerciseIds)
        : { data: [] };

    // Map: exercise_id → equipment list
    const equipmentByExercise = new Map<string, { slug: string; name_i18n: Record<string, string> | null }[]>();
    for (const row of equipmentRows ?? []) {
        const eq = row.equipment;
        if (!eq) continue;
        if (!equipmentByExercise.has(row.exercise_id!)) equipmentByExercise.set(row.exercise_id!, []);
        equipmentByExercise.get(row.exercise_id!)!.push({
            ...eq,
            name_i18n: eq.name_i18n as Record<string, string> | null,
        });
    }

    // Attach equipment to each exercise
    const blocksWithEquipment = blocks.map(b => ({
        ...b,
        exercises: b.exercises.map(ex => ({
            ...ex,
            // Altpläne mit Meter-Vorgabe → Anzahl der Läufe bzw. Drill-Sekunden
            ...runCountTargets(ex.exercise?.measurement_type, ex.target_distance_meters),
            exercise: ex.exercise ? {
                ...ex.exercise,
                equipment: equipmentByExercise.get(ex.exercise.id) ?? [],
            } : ex.exercise,
        })),
    }));

    return { ...data, blocks: blocksWithEquipment };
}

export type SessionDetail = NonNullable<Awaited<ReturnType<typeof fetchSessionDetail>>>;

export function useSessionDetailQuery(id: string | undefined) {
    return useQuery({
        queryKey: queryKeys.sessionDetail(id),
        queryFn: () => fetchSessionDetail(id!),
        enabled: !!id,
        staleTime: 5 * 60 * 1000,
    });
}
