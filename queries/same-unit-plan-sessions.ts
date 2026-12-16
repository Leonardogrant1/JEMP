import { sameUnitIds } from '@/lib/plan-unit';
import { supabase } from '@/services/supabase/client';

/**
 * Vorlagen-IDs derselben Einheit über alle Plan-Wochen (siehe lib/plan-unit).
 * Lesefehler werfen — ein stiller Rückfall auf die eine Vorlage würde bei
 * v3 „für alle" unbemerkt auf eine Woche verkürzen.
 */
export async function fetchSameUnitPlanSessionIds(planSessionId: string): Promise<string[]> {
    const { data: own, error } = await supabase
        .from('workout_plan_sessions')
        .select('plan_id')
        .eq('id', planSessionId)
        .maybeSingle();
    if (error) throw error;
    if (!own?.plan_id) return [planSessionId];
    const { data: templates, error: listError } = await supabase
        .from('workout_plan_sessions')
        .select('id, plan_id, day_of_week, session_type')
        .eq('plan_id', own.plan_id);
    if (listError) throw listError;
    return sameUnitIds(planSessionId, templates ?? []);
}
