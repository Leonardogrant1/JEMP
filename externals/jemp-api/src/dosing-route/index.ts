// POST /api/sessions/:sessionId/resolve-dosing (Spec 2026-12-01).
// Löst Regel-Dosierung UND Last (03.12.) einer NOCH NICHT GESTARTETEN Session
// nach aktuellem Log-Stand neu auf: ein Plan läuft 4 Wochen, die Stufe einer Übung steigt
// aber mit jedem Abschluss — ohne diesen Schritt bliebe sie auf dem Stand der
// Planerzeugung eingefroren. Idempotent; geänderte Zeilen bleiben unberührt.
// DEPLOY-KOPPLUNG: bundelt Worker-Logik (v2/dosing, v2/apply-dosing, v2/load) —
// Änderungen dort erfordern auch einen jemp-api-Deploy.
import type { Request, Response } from 'express'
import { createClient } from '@supabase/supabase-js'
import {
  planSessionDosingUpdates, RULE_DOSED_BLOCK_TYPES, type SessionDosingRow,
} from '../../../jemp-temporal-worker/src/plan-generation/v2/apply-dosing'
import type { DosingRule } from '../../../jemp-temporal-worker/src/plan-generation/v2/dosing'
import {
  buildLoadInputs, isLegacyLoadRow, isPowerLoadRow, LOAD_BLOCK_TYPES, planSessionLoadUpdates, type SessionLoadRow,
} from '../../../jemp-temporal-worker/src/plan-generation/v2/load'

function must<T>(r: { data: T | null; error: { message: string } | null }, what: string): T {
  if (r.error) throw new Error(`${what}: ${r.error.message}`)
  return r.data as T
}

export async function resolveSessionDosingHandler(req: Request, res: Response): Promise<void> {
  const token = req.headers.authorization?.replace('Bearer ', '')
  if (!token) { res.status(401).json({ error: 'Unauthorized' }); return }
  const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
  const { data: { user }, error: authError } = await supabase.auth.getUser(token)
  if (authError || !user) { res.status(401).json({ error: 'Unauthorized' }); return }

  try {
    // 1. Session + Zeilen (Service-Role: Ownership selbst prüfen!)
    const session = must(await supabase
      .from('workout_sessions')
      .select(`id, user_id, status,
        workout_plans ( hypertrophy_focus ),
        workout_session_blocks ( block_types ( slug ),
          workout_session_block_exercises ( id, exercise_id,
            target_sets, target_reps_min, target_reps_max, target_duration_seconds,
            target_distance_meters, target_rest_seconds, resolved_dosing,
            target_load_type, target_load_value, resolved_load,
            exercises!workout_session_block_exercises_exercise_id_fkey (
              slug, measurement_type, laterality, plyo_slot, isometric_type, dosing_override,
              one_rm_metric_id, load_adds_bodyweight ) ) )`)
      .eq('id', req.params.sessionId)
      .maybeSingle(), 'session fetch') as any
    if (!session || session.user_id !== user.id) { res.status(404).json({ error: 'Not found' }); return }

    // 2. Nur noch nicht gestartete Sessions — und nur, wenn nichts geloggt ist
    //    (ein offline begonnener Start steht evtl. noch auf 'scheduled').
    if (session.status !== 'scheduled') { res.json({ updated: 0, reason: 'not_scheduled' }); return }
    const { count: performedCount, error: performedError } = await supabase
      .from('workout_session_performed_sets')
      .select('id', { count: 'exact', head: true })
      .eq('workout_session_id', session.id)
    if (performedError) throw new Error(`performed sets count: ${performedError.message}`)
    if ((performedCount ?? 0) > 0) { res.json({ updated: 0, reason: 'already_logged' }); return }

    const rows: SessionDosingRow[] = []
    const loadRows: Array<SessionLoadRow & { exercise: { id: string; one_rm_metric_id: string | null; load_adds_bodyweight: boolean | null } }> = []
    for (const block of session.workout_session_blocks ?? []) {
      const blockType = block.block_types?.slug as string | undefined
      if (!blockType) continue
      for (const e of block.workout_session_block_exercises ?? []) {
        if (!e.exercises) continue
        if (RULE_DOSED_BLOCK_TYPES.has(blockType) && e.resolved_dosing) {
          rows.push({
            id: e.id, exercise_id: e.exercise_id, block_type: blockType, exercise: e.exercises,
            target_sets: e.target_sets, target_reps_min: e.target_reps_min, target_reps_max: e.target_reps_max,
            target_duration_seconds: e.target_duration_seconds, target_distance_meters: e.target_distance_meters,
            target_rest_seconds: e.target_rest_seconds, resolved_dosing: e.resolved_dosing,
          })
        }
        // Altpläne (vor dem 05.12.) haben keinen Schnappschuss, sonst blieben sie 4 Wochen ohne Gewicht.
        // v3-Power-Zeilen (Block plyo, Schnappschuss mit power: true) löst planSessionLoadUpdates
        // wie der Generator über resolvePowerLoad auf — der Blocktyp des letzten Satzes kommt
        // aus fn_exercise_last_top_sets.
        const powerRow = isPowerLoadRow({ block_type: blockType, resolved_load: e.resolved_load })
        if ((LOAD_BLOCK_TYPES.has(blockType) && (e.resolved_load || isLegacyLoadRow(e))) || powerRow) {
          loadRows.push({
            id: e.id, exercise_id: e.exercise_id, block_type: blockType, measurement_type: e.exercises.measurement_type,
            target_reps_min: e.target_reps_min, target_reps_max: e.target_reps_max,
            target_distance_meters: e.target_distance_meters,
            target_load_type: e.target_load_type, target_load_value: e.target_load_value, resolved_load: e.resolved_load,
            deload: e.resolved_dosing?.mode === 'deload',
            exercise: { id: e.exercise_id, one_rm_metric_id: e.exercises.one_rm_metric_id, load_adds_bodyweight: e.exercises.load_adds_bodyweight },
          })
        }
      }
    }
    if (rows.length === 0 && loadRows.length === 0) { res.json({ updated: 0, reason: 'no_rule_dosed_rows' }); return }

    // 3. Regeln + Historie (EINE Abfrage für alle Übungen der Session)
    let updates: ReturnType<typeof planSessionDosingUpdates> = []
    if (rows.length > 0) {
      const [rulesRes, historyRes] = await Promise.all([
        supabase.from('dosing_rules').select('block_type, goal, slot, stufe, unit, sets, reps_min, reps_max, seconds, rest_seconds'),
        supabase.rpc('fn_exercise_dosing_history', { p_user_id: user.id, p_exercise_ids: [...new Set(rows.map((r) => r.exercise_id))] }),
      ])
      const rules = must(rulesRes, 'dosing rules') as DosingRule[]
      const history = must(historyRes, 'dosing history') as Array<{ exercise_id: string; completed_count: number }>

      updates = planSessionDosingUpdates(rows, {
        goal: session.workout_plans?.hypertrophy_focus ? 'hypertrophy' : 'strength',
        rules,
        completedByExerciseId: Object.fromEntries(history.map((h) => [h.exercise_id, h.completed_count])),
        onMissingRule: (message) => console.error(`resolve-dosing ${session.id}: ${message}`),
      })
    }

    // 4. Lasten (03.12.): letztes Gewicht → Assessment-1RM → Hinweis (Power-Zeilen:
    //    Spec §5.6, Faktor 0,6). Mit den
    //    eben neu aufgelösten Wiederholungen, weil die Umrechnung daran hängt.
    let loadUpdates: ReturnType<typeof planSessionLoadUpdates> = []
    if (loadRows.length > 0) {
      const repsById = new Map(updates.map((u) => [u.id, u.patch]))
      const current = loadRows.map((r) => {
        const patch = repsById.get(r.id)
        return patch ? { ...r, target_reps_min: patch.target_reps_min, target_reps_max: patch.target_reps_max } : r
      })
      const exerciseIds = [...new Set(loadRows.map((r) => r.exercise_id))]
      const metricIds = [...new Set(loadRows.map((r) => r.exercise.one_rm_metric_id).filter((id): id is string => !!id))]
      const [topSetsRes, oneRmRes, profileRes] = await Promise.all([
        supabase.rpc('fn_exercise_last_top_sets', { p_user_id: user.id, p_exercise_ids: exerciseIds }),
        metricIds.length > 0
          ? supabase.from('metric_entries').select('metric_id, value, created_at')
            .eq('user_id', user.id).in('metric_id', metricIds).order('created_at', { ascending: false })
          : Promise.resolve({ data: [], error: null }),
        supabase.from('user_profiles').select('weight_in_kg').eq('id', user.id).maybeSingle(),
      ])
      const inputs = buildLoadInputs({
        exercises: loadRows.map((r) => r.exercise),
        topSets: must(topSetsRes, 'last top sets') as any[],
        oneRmEntries: must(oneRmRes as any, '1rm metrics') as any[],
      })
      const weight = (must(profileRes as any, 'profile') as { weight_in_kg: number | string | null } | null)?.weight_in_kg
      loadUpdates = planSessionLoadUpdates(current, {
        bodyweightKg: weight != null ? Number(weight) : null,
        // Übungen ohne Eingaben bleiben auflösbar (→ Hinweis), darum jede ID.
        exercisesById: Object.fromEntries(exerciseIds.map((id) => [id, inputs.get(id) ?? {}])),
      })
    }

    for (const u of [...updates, ...loadUpdates]) {
      const { error } = await supabase.from('workout_session_block_exercises').update(u.patch).eq('id', u.id)
      if (error) throw new Error(`update ${u.id}: ${error.message}`)
    }
    res.json({ updated: updates.length, loads_updated: loadUpdates.length })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('resolve-dosing: failed', message)
    res.status(500).json({ error: 'Internal error' })
  }
}
