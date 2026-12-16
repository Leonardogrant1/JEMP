// externals/jemp-temporal-worker/src/workflows/generate-plan-workflow.ts
import { proxyActivities, ActivityOptions } from '@temporalio/workflow'
import type * as activities from '../activities'
import type { PreviousSessionSummary } from '../plan-generation/prompts'
import type { PlannedSession } from '../plan-generation/generate-plan'
import { isSummaryBlock } from './summary-filter'

const activityOptions: ActivityOptions = {
  startToCloseTimeout: '30 minutes',
  retry: {
    maximumAttempts: 3,
    initialInterval: '10 seconds',
    backoffCoefficient: 2,
  },
}

const {
  updateJobStatus,
  preparePlanGeneration,
  runSessionPhasesCD,
  savePlan,
  sendPlanNotification,
  trackPlanGeneration,
} = proxyActivities<typeof activities>(activityOptions)

export async function generatePlanWorkflow(input: {
  userId: string
  jobId: string
}): Promise<void> {
  const { userId, jobId } = input

  try {
    await updateJobStatus({ jobId, status: 'fetching_data' })
    const prepareResult = await preparePlanGeneration({ userId })

    await updateJobStatus({ jobId, status: 'planning_week' })

    const totalSessions = prepareResult.sessionBuildInputs.length
    const plannedSessions: PlannedSession[] = []
    const previousSessionSummaries: PreviousSessionSummary[] = []

    for (let i = 0; i < totalSessions; i++) {
      await updateJobStatus({ jobId, status: 'generating_session', phaseDetail: `${i + 1}/${totalSessions}` })

      const session = await runSessionPhasesCD({
        sessionBuildInput: prepareResult.sessionBuildInputs[i],
        sessionIndex: i,
        totalSessions,
        weekPlanSummary: prepareResult.weekPlanSummary,
        userContext: prepareResult.userContext,
        planName: prepareResult.weekPlan.name,
        planDescription: prepareResult.weekPlan.description,
        previousSessionSummaries,
        exerciseSlugToMeasurementType: prepareResult.exerciseSlugToMeasurementType,
        exerciseSlugToBodyRegion: prepareResult.exerciseSlugToBodyRegion,
        allExerciseSlugs: prepareResult.allExerciseSlugs,
      })

      plannedSessions.push(session)
      // Build compact summary for next session's prompt context (pure data — ok in workflow)
      previousSessionSummaries.push({
        day_of_week: session.day_of_week,
        mode_slug: session.mode_slug,
        blocks: session.blocks
          .filter(b => isSummaryBlock(b.block_type))
          .map(b => ({
            block_type: b.block_type as any,
            category_slug: b.focused_category_slug,
            exercises: b.exercises.map(e => ({
              slug: e.exercise_slug,
              sets: e.target_sets,
              load_type: e.target_load_type,
              load_value: e.target_load_value,
            })),
          })),
      })
    }

    // v2 (phase 2b): deterministic speed/mobility/conditioning sessions
    plannedSessions.push(...((prepareResult.prebuiltSessions ?? []) as PlannedSession[]))

    await updateJobStatus({ jobId, status: 'saving' })
    const planId = await savePlan({
      userId,
      planName: prepareResult.weekPlan.name,
      planDescription: prepareResult.weekPlan.description,
      sessions: plannedSessions,
      environmentIds: prepareResult.environmentIds,
      injuryAdjusted: prepareResult.injuryAdjusted,
      injuryConflicts: prepareResult.injuryConflicts,
      hypertrophyFocus: prepareResult.hypertrophyFocus,
      generatorVersion: prepareResult.pathVersion === 'v3' ? 'v3' : 'v2',
    })

    await updateJobStatus({ jobId, status: 'completed', planId })
    await trackPlanGeneration({ userId, event: 'plan_generation_success', properties: { job_id: jobId, plan_id: planId } })
    await sendPlanNotification({ userId })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err)
    await updateJobStatus({ jobId, status: 'error', errorMessage: message })
    await trackPlanGeneration({ userId, event: 'plan_generation_failed', properties: { job_id: jobId, error: message } })
    throw err
  }
}
