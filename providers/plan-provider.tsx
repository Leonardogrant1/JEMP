import type { Enums, Tables } from '@/database.types';
import { computeStreak } from '@/lib/streak';
import { useInvalidate } from '@/queries/use-invalidate';
import { usePlanQuery } from '@/queries/use-plan-query';
import { createContext, useCallback, useContext, useMemo } from 'react';

export type WorkoutSession = Pick<
    Tables<'workout_sessions'>,
    'id' | 'name' | 'description' | 'session_type' | 'scheduled_at' | 'original_scheduled_at' | 'status' | 'estimated_duration_minutes' | 'workout_plan_session_id' | 'rest_adjust_seconds'
> & { primary_exercise_slug?: string | null; primary_image_group?: string | null; focus_categories?: string[]; place_slug?: string | null };

export type ActivePlan = Pick<
    Tables<'workout_plans'>,
    'id' | 'name' | 'start_date' | 'end_date' | 'description' | 'injury_adjusted' | 'injury_conflicts'
>;

export type PlanSession = Pick<
    Tables<'workout_plan_sessions'>,
    'id' | 'name' | 'description' | 'session_type' | 'day_of_week' | 'estimated_duration_minutes' | 'flexible_window'
> & { week_index?: number | null; primary_exercise_slug?: string | null; primary_image_group?: string | null; mode_slug?: string | null; focus_categories?: string[]; has_heavy_lower?: boolean; place_slug?: string | null };

export type SessionStatus = Enums<'session_status'>;

type PlanContextType = {
    plan: ActivePlan | null;
    sessions: WorkoutSession[];
    /** Sessions ohne unplatzierte flexible Instanzen — für Kalender/Hero-Flächen. */
    calendarSessions: WorkoutSession[];
    /** Flexible Session (Mobility/Sprint), die der User noch nicht aktiv eingeplant hat. */
    isUnplacedFlexible: (s: WorkoutSession) => boolean;
    planSessions: PlanSession[];
    isLoading: boolean;
    streak: number;
    refresh: () => Promise<void>;
};

const PlanContext = createContext<PlanContextType | null>(null);

export function PlanProvider({ children }: { children: React.ReactNode }) {
    const { data, isLoading } = usePlanQuery();
    const { invalidatePlan } = useInvalidate();

    const plan = data?.plan ?? null;
    const sessions = (data?.sessions ?? []) as WorkoutSession[];
    const planSessions = (data?.planSessions ?? []) as PlanSession[];
    const streak = useMemo(() => computeStreak(sessions), [sessions]);

    // Unplatzierte flexible Sessions (Mobility/Sprint): scheduled_at ist nur die
    // Generator-Empfehlung (week-layout: »day_of_week bleibt die Empfehlung«).
    // Bis der User sie aktiv einplant (erster Reschedule setzt
    // original_scheduled_at) oder abschließt, leben sie ausschließlich in der
    // FlexibleWeekList — Kalender, Wochenpunkte und Today-Hero nutzen
    // calendarSessions ohne sie.
    const flexibleTemplateIds = useMemo(() => new Set(
        planSessions.filter((ps) => (ps.flexible_window?.length ?? 0) > 0).map((ps) => ps.id)
    ), [planSessions]);
    const isUnplacedFlexible = useCallback((s: WorkoutSession) =>
        s.status === 'scheduled'
        && s.original_scheduled_at === null
        && s.workout_plan_session_id !== null
        && flexibleTemplateIds.has(s.workout_plan_session_id),
    [flexibleTemplateIds]);
    const calendarSessions = useMemo(
        () => sessions.filter((s) => !isUnplacedFlexible(s)),
        [sessions, isUnplacedFlexible],
    );

    const refresh = useCallback(async () => { await invalidatePlan(); }, [invalidatePlan]);

    return (
        <PlanContext.Provider value={{ plan, sessions, calendarSessions, isUnplacedFlexible, planSessions, isLoading, streak, refresh }}>
            {children}
        </PlanContext.Provider>
    );
}

export function usePlan() {
    const ctx = useContext(PlanContext);
    if (!ctx) throw new Error('usePlan must be used within PlanProvider');
    return ctx;
}
