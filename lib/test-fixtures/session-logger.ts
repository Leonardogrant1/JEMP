// Test-Fabriken für die Session-Logger-Libs (bewusst außerhalb von __tests__,
// sonst hält Jest die Datei für eine leere Test-Suite).
import type { PendingSet } from '@/stores/active-session-store';
import type { FlatExercise } from '@/stores/active-session-ui-store';

type ExOverrides = Partial<FlatExercise> & { block?: string; laterality?: string; measurement?: string; mobilityType?: string | null };

export function makeExercise(o: ExOverrides = {}): FlatExercise {
    const { block = 'lower_strength', laterality = 'bilateral', measurement = 'reps', mobilityType = null, ...rest } = o;
    return {
        id: 'e1',
        workout_plan_session_block_exercise_id: null,
        blockId: 'b1',
        blockType: { slug: block },
        exercise: {
            id: 'x1', name: 'Übung', body_region: null, movement_pattern: null, youtube_url: null,
            thumbnail_storage_path: null, video_storage_path: null, laterality, measurement_type: measurement,
            mobility_type: mobilityType, category: null, equipment: [],
        },
        target_sets: 3, target_reps_min: 6, target_reps_max: 8, target_duration_seconds: null,
        target_rest_seconds: 120, target_distance_meters: null, target_rounds: null,
        target_load_type: 'kg', target_load_value: 80, is_amrap: false,
        ...rest,
    };
}

export function makeSet(o: Partial<PendingSet> = {}): PendingSet {
    return {
        workout_session_id: 's1', workout_session_block_id: 'b1', workout_session_block_exercise_id: 'e1',
        set_number: 1, side: 'bilateral', performed_reps: 5, performed_duration_seconds: null,
        performed_load_value: 80, performed_rpe: null, performed_distance_meters: null,
        ...o,
    };
}
