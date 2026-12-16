import { supabase } from '@/services/supabase/client';
import { useInvalidate } from '@/queries/use-invalidate';
import { useMutation } from '@tanstack/react-query';
import type { SwapAlternative } from '@/lib/fetch-swap-alternatives';
import { planUnitSwapUpdates, type SwapPrescription, type UnitSwapTarget } from '@/lib/swap-targets';
import type { TablesUpdate } from '@/database.types';

export type SwapScope = 'this_session' | 'this_and_future';

export async function swapExercise(input: {
    sessionId: string; blockExerciseId: string;
    planBlockExerciseId: string | null;
    scheduledAt: string; currentExerciseId: string;
    alternative: SwapAlternative; scope: SwapScope;
}) {
    // Sperre (Spec §4): Zeilen mit geloggten Sätzen sind nie tauschbar —
    // die UI graut aus, hier die harte zweite Verteidigungslinie.
    const { count: performed, error: lockError } = await supabase
        .from('workout_session_performed_sets')
        .select('id', { count: 'exact', head: true })
        .eq('workout_session_block_exercise_id', input.blockExerciseId);
    if (lockError) throw lockError;
    if ((performed ?? 0) > 0) throw new Error('swap_blocked_logged_sets');

    // Kein `notes`-Feld hier: das existiert nur auf workout_plan_session_block_exercises,
    // nicht auf dieser Session-Instanz-Tabelle — würde als Update-Patch einen Postgres-Fehler werfen.
    // Generator-Sentinel-Netz (QA 20.10.): -1 ist die In-Memory-Konvention des
    // Workers für bodyweight — savePlan nullt sie vor dem Insert, der Swap
    // schreibt aber direkt (CHECK target_load_value >= 0 schlug fehl).
    const patchFor = (prescription: SwapPrescription): TablesUpdate<'workout_session_block_exercises'> => {
        const loadValue = prescription.target_load_value;
        return {
            exercise_id: input.alternative.exercise.id,
            swapped_from_exercise_id: input.currentExerciseId,
            ...prescription,
            target_load_type: prescription.target_load_type as TablesUpdate<'workout_session_block_exercises'>['target_load_type'],
            target_load_value: loadValue != null && loadValue < 0 ? null : loadValue,
            recommended_load_value: null,
        };
    };
    const patch = patchFor(input.alternative.prescription);

    if (input.scope === 'this_session' || !input.planBlockExerciseId) {
        const { error } = await supabase
            .from('workout_session_block_exercises').update(patch).eq('id', input.blockExerciseId);
        if (error) throw error;
        return { skipped: 0 };
    }

    // v3 (Final-Review I2): je Woche eine eigene Vorlage — die Geschwister hängen
    // nicht an derselben Vorlagen-Zeile, sondern an derselben Stelle in allen
    // Vorlagen der Einheit (fn_unit_swap_targets). Jede Zielzeile behält ihre
    // Wochen-Dosierung (Woche 4 Deload). v2 läuft unverändert weiter unten.
    const { data: sessionRow, error: planError } = await supabase
        .from('workout_sessions')
        .select('workout_plans(generator_version)')
        .eq('id', input.sessionId)
        .maybeSingle();
    if (planError) throw planError;
    if (sessionRow?.workout_plans?.generator_version === 'v3') {
        const { data: targets, error: targetsError } = await supabase
            .rpc('fn_unit_swap_targets', { p_block_exercise_id: input.blockExerciseId });
        if (targetsError) throw targetsError;
        const { groups, skipped } = planUnitSwapUpdates(input.alternative.prescription, (targets ?? []) as UnitSwapTarget[]);
        const { error } = await supabase
            .from('workout_session_block_exercises').update(patch).eq('id', input.blockExerciseId);
        if (error) throw error;
        for (const group of groups) {
            const { error: groupError } = await supabase
                .from('workout_session_block_exercises').update(patchFor(group.prescription)).in('id', group.ids);
            if (groupError) throw groupError;
        }
        return { skipped };
    }
    // Alle zukünftigen Occurrences derselben Blueprint-Übung (scheduled/in_progress).
    const { data: siblings, error: selError } = await supabase
        .from('workout_session_block_exercises')
        .select('id, workout_session_blocks!inner(workout_sessions!inner(scheduled_at, status))')
        .eq('workout_plan_session_block_exercise_id', input.planBlockExerciseId)
        .gte('workout_session_blocks.workout_sessions.scheduled_at', input.scheduledAt)
        .in('workout_session_blocks.workout_sessions.status', ['scheduled', 'in_progress']);
    if (selError) throw selError;
    const siblingIds = (siblings ?? []).map(s => s.id);

    // Zweite Sperre-Prüfung für Geschwister-Zeilen (Finding 1): die Sperre
    // oben greift nur für die Referenzzeile. Eine Sibling-Occurrence kann
    // aber selbst schon geloggte Sätze haben (z.B. eine zwischenzeitlich
    // begonnene/gestartete künftige Session) — die darf trotz `this_and_future`
    // nicht überschrieben werden, sonst zeigt die Historie nachträglich
    // Sätze einer anderen Übung, als tatsächlich geloggt wurde.
    let lockedSiblingIds = new Set<string>();
    if (siblingIds.length > 0) {
        const { data: lockedRows, error: lockedError } = await supabase
            .from('workout_session_performed_sets')
            .select('workout_session_block_exercise_id')
            .in('workout_session_block_exercise_id', siblingIds);
        if (lockedError) throw lockedError;
        lockedSiblingIds = new Set((lockedRows ?? []).map((r) => r.workout_session_block_exercise_id));
    }

    const ids = [...new Set([input.blockExerciseId, ...siblingIds.filter((id) => !lockedSiblingIds.has(id))])];
    const { error } = await supabase
        .from('workout_session_block_exercises').update(patch).in('id', ids);
    if (error) throw error;
    // Teilerfolg sichtbar machen (Review 20.10., C2): übersprungene Geschwister
    // (bereits geloggte Sätze) gehen an die UI — der Erfolgs-Toast darf keinen
    // Voll-Tausch suggerieren, wenn eine Occurrence die alte Übung behielt.
    return { skipped: lockedSiblingIds.size };
}

export function useSwapExercise() {
    const { invalidatePlan, invalidateSessionDetail } = useInvalidate();
    return useMutation({
        mutationFn: swapExercise,
        onSuccess: async (_, input) => {
            // `this_and_future` ändert auch andere Sessions + die Plan-Übersicht
            // (Finding 5); der breite session-detail-Key deckt den spezifischen
            // per Prefix-Match mit ab.
            if (input.scope === 'this_and_future') {
                await Promise.all([invalidatePlan(), invalidateSessionDetail()]);
            } else {
                await invalidateSessionDetail(input.sessionId);
            }
        },
    });
}
