import { calculateAssessmentScore, AssessmentUserProfile } from '@/lib/score-calculators/assessment-score';
import { rstConditioningLevel } from '@/lib/score-calculators/conditioning';
import { rstDerive, shouldFeedSprintScore } from '@/lib/rst';
import { fetchNewlyUnlockedCount } from '@/lib/unlocked-exercises';
import { calculateAge } from '@/types/user-data';
import { queryKeys } from '@/queries/query-keys';
import { supabase } from '@/services/supabase/client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AchievementDef, medalForDef } from '@/constants/achievements';
import { computeNewUnlocks } from '@/lib/achievements';
import { trackerManager } from '@/lib/tracking/tracker-manager';

type CompleteAssessmentParams = {
    userAssessmentId: string;
    assessmentId: string;
    userId: string;
    metricId: string;
    value: number;
    assessmentSlug: string;
    categoryId: string;
    userProfile: AssessmentUserProfile;
    /** RST-Flow (Spec §4.4): 6 Zeiten — value trägt dann den Drop-off %. */
    rstTimes?: number[];
    /** 'derived' für RST-gespeiste Sprint-Einträge (Prioritäts-Regel, Review I2). */
    sourceType?: 'assessment' | 'derived';
    /** Innerer Feed-Call: Snapshot nur einmal pro RST schreiben (Review I7). */
    skipSnapshot?: boolean;
};

async function completeAssessment({
    userAssessmentId, assessmentId, userId, metricId, value,
    assessmentSlug, categoryId, userProfile,
    rstTimes, sourceType, skipSnapshot,
}: CompleteAssessmentParams): Promise<{ newUnlocks: AchievementDef[]; unlockedExercises: number }> {
    let score = calculateAssessmentScore(assessmentSlug, value, userProfile);
    let entryValue = value;

    // ── RST-Sonderfall (Spec §4.4): Score aus 6 Zeiten, zweiter Metric-Eintrag
    //    für die Durchschnittszeit, Lauf 1 füttert optional den Sprint-Score.
    if (assessmentSlug === 'repeated_sprint_test' && rstTimes) {
        const derived = rstDerive(rstTimes);
        if (!derived) throw new Error('RST: ungültige Zeiten');
        const age = calculateAge(userProfile.birth_date);
        score = rstConditioningLevel(rstTimes, age, userProfile.gender);
        entryValue = derived.dropOffPct;

        const { data: meanMetric } = await supabase.from('metrics').select('id').eq('slug', 'rst_mean_time').single();
        if (meanMetric) {
            const { error: meanError } = await supabase.from('metric_entries').insert({
                user_id: userId, metric_id: meanMetric.id, value: derived.meanTime,
                source_type: 'assessment', user_assessment_id: userAssessmentId,
            });
            if (meanError) throw meanError;
        }

        // Prioritäts-Regel: dedizierter Sprint-Test ≤120 Tage gewinnt.
        const { data: dedicated } = await supabase
            .from('user_assessments')
            .select('completed_at, assessment:assessments!inner ( slug ), metric_entries ( source_type )')
            .eq('user_id', userId)
            .eq('status', 'completed')
            .in('assessment.slug', ['sprint_10m', 'sprint_30m', 'sprint_10m_flying']);
        const existing = (dedicated ?? [])
            .filter((r: any) => r.completed_at)
            .map((r: any) => ({
                assessmentSlug: r.assessment.slug,
                completedAt: r.completed_at,
                sourceType: r.metric_entries?.[0]?.source_type as string | undefined,
            }));
        if (shouldFeedSprintScore(existing, new Date())) {
            // Lauf 1 ist eine echte 30m-Zeit → als Sprint-Messung über den
            // regulären Pfad (eigene user_assessment-Zeile für sprint_30m).
            const { data: sprintAssessment } = await supabase
                .from('assessments')
                .select('id, measured_metric_id, category_id')
                .eq('slug', 'sprint_30m')
                .single();
            if (sprintAssessment?.measured_metric_id && sprintAssessment.category_id) {
                const { data: ua } = await supabase
                    .from('user_assessments')
                    .insert({ user_id: userId, assessment_id: sprintAssessment.id, status: 'in_progress', started_at: new Date().toISOString() })
                    .select('id')
                    .single();
                if (ua) {
                    // Feed-Fehler degradieren sanft (Review I7): der RST selbst
                    // darf daran nicht scheitern.
                    try {
                        await completeAssessment({
                            userAssessmentId: ua.id,
                            assessmentId: sprintAssessment.id,
                            userId,
                            metricId: sprintAssessment.measured_metric_id,
                            value: derived.run1,
                            assessmentSlug: 'sprint_30m',
                            categoryId: sprintAssessment.category_id,
                            userProfile,
                            sourceType: 'derived',
                            skipSnapshot: true,
                        });
                    } catch (e) {
                        console.warn('[rst] sprint feed failed — skipping', e);
                        await supabase.from('user_assessments').delete().eq('id', ua.id);
                    }
                }
            }
        }
    }

    // 1. Insert metric entry (with score if calculable)
    const { error: metricError } = await supabase
        .from('metric_entries')
        .insert({
            user_id: userId,
            metric_id: metricId,
            value: entryValue,
            source_type: sourceType ?? 'assessment',
            user_assessment_id: userAssessmentId,
            ...(score !== null && { score }),
        });
    if (metricError) throw metricError;

    // 2. Recalculate category level before marking complete (so this assessment isn't in the query)
    // Alter/neuer Wert für „X neue Übungen freigeschaltet“ im Ergebnis
    let levelChange: { oldLevel: number; newLevel: number } | null = null;
    if (score !== null) {
        const { data: previousLevel, error: previousLevelError } = await supabase
            .from('user_category_levels')
            .select('level_score')
            .eq('user_id', userId)
            .eq('category_id', categoryId)
            .maybeSingle();
        if (previousLevelError) throw previousLevelError;

        const { data: entries, error: scoresError } = await supabase
            .from('metric_entries')
            .select(`
                score,
                user_assessment:user_assessments!inner (
                    assessment_id,
                    completed_at,
                    assessment:assessments!inner ( category_id, is_active )
                )
            `)
            .eq('user_id', userId)
            .eq('source_type', 'assessment')
            .eq('user_assessment.assessment.category_id', categoryId)
            .not('score', 'is', null);
        if (scoresError) throw scoresError;

        // Keep only the latest score per assessment_id for this category
        // Rows are unordered so track the latest completed_at per assessment
        const latestByAssessment = new Map<string, { score: number; completedAt: string }>();
        for (const me of entries ?? []) {
            const ua = me.user_assessment as any;
            if (!ua || ua.assessment?.category_id !== categoryId) continue;
            // Ausgemusterte Tests (14.12.) bleiben Historie, zählen aber nicht mehr zum Level
            if (ua.assessment?.is_active === false) continue;
            const s = me.score as number;
            const existing = latestByAssessment.get(ua.assessment_id);
            if (!existing || ua.completed_at > existing.completedAt) {
                latestByAssessment.set(ua.assessment_id, { score: s, completedAt: ua.completed_at });
            }
        }

        // Include the assessment just completed (not yet in DB)
        latestByAssessment.set(assessmentId, { score, completedAt: new Date().toISOString() });

        const allScores = [...latestByAssessment.values()].map(e => e.score);
        const avgScore = Math.round(allScores.reduce((a, b) => a + b, 0) / allScores.length);

        const { error: upsertError } = await supabase
            .from('user_category_levels')
            .upsert(
                // Phase 5 (§4.1): Assessment-Abschluss macht die Säule 'measured'
                { user_id: userId, category_id: categoryId, level_score: avgScore, source: 'measured', measured_at: new Date().toISOString() },
                { onConflict: 'user_id,category_id' },
            );
        if (upsertError) throw upsertError;
        if (previousLevel) levelChange = { oldLevel: previousLevel.level_score, newLevel: avgScore };

        // Snapshot current levels into history so the chart updates immediately
        if (!skipSnapshot) {
            const { error: snapshotError } = await supabase.rpc('fn_take_user_category_level_snapshot', {
                p_user_id: userId,
            });
            if (snapshotError) throw snapshotError;
        }
    }

    // 3. Mark assessment as completed (last step — so the query above sees correct state)
    const { error: assessmentError } = await supabase
        .from('user_assessments')
        .update({ status: 'completed', completed_at: new Date().toISOString() })
        .eq('id', userAssessmentId);
    if (assessmentError) throw assessmentError;

    // 4. Award achievements (non-fatal — never block completion on gamification)
    let newUnlocks: AchievementDef[] = [];
    try {
        const { data: existing, error: existingError } = await supabase
            .from('user_achievements')
            .select('achievement_slug')
            .eq('user_id', userId);
        if (existingError) throw existingError;

        newUnlocks = computeNewUnlocks({
            assessmentSlug,
            value,
            gender: userProfile.gender === 'female' ? 'female' : 'male',
            alreadyUnlocked: new Set((existing ?? []).map(r => r.achievement_slug)),
        });

        if (newUnlocks.length > 0) {
            const { error: unlockError } = await supabase
                .from('user_achievements')
                .upsert(
                    newUnlocks.map(def => ({ user_id: userId, achievement_slug: def.slug, value })),
                    { onConflict: 'user_id,achievement_slug', ignoreDuplicates: true },
                );
            if (unlockError) throw unlockError;

            for (const def of newUnlocks) {
                trackerManager.track('achievement_unlocked', {
                    achievement_slug: def.slug,
                    assessment_slug: def.assessmentSlug,
                    category: def.category,
                    medal: medalForDef(def),
                    threshold: def.threshold,
                });
            }
        }
    } catch (e) {
        console.warn('[achievements] award check failed', e);
        newUnlocks = [];
    }

    // 5. Neu freigeschaltete Übungen der Kategorie (non-fatal, nur Anzeige)
    let unlockedExercises = 0;
    if (levelChange) {
        try {
            unlockedExercises = await fetchNewlyUnlockedCount(userId, categoryId, levelChange.oldLevel, levelChange.newLevel);
        } catch (e) {
            console.warn('[assessment] unlocked exercises count failed', e);
        }
    }

    return { newUnlocks, unlockedExercises };
}

export function useCompleteAssessment() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: completeAssessment,
        onSuccess: async (_, { userId }) => {
            await Promise.all([
                qc.invalidateQueries({ queryKey: queryKeys.userAssessments(userId) }),
                qc.invalidateQueries({ queryKey: queryKeys.userCategoryLevels(userId) }),
                qc.invalidateQueries({ queryKey: ['category-history', userId] }),
                qc.invalidateQueries({ queryKey: ['category-assessments', userId] }),
                qc.invalidateQueries({ queryKey: queryKeys.userAchievements(userId) }),
                qc.invalidateQueries({ queryKey: queryKeys.assessmentBestValues(userId) }),
            ]);
        },
    });
}
