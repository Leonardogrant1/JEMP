// Generator v3: Datencheck des Übungskatalogs (Spec 4.4). Pure. Läuft lokal über
// supabase/test-scripts/check-v3-data.ts; die Struktur-Regeln gibt es zusätzlich
// als SQL für Prod (supabase/checks/v3-data-check.sql).
import { dosableInBlock } from '../v2/apply-dosing'
import type { DosingExercise, DosingGoal, DosingRule } from '../v2/dosing'
import { strengthHalf } from '../v2/pool'
import type { ExerciseRole, PriorityRow, V3Exercise } from './types'
import { ROLE_BLOCK } from './types'
import { isFootwork, powerKind } from './candidates'

/** is_live fehlt im V3Exercise (der Generator lädt nur aktive Übungen). Der
 *  Check bekommt den ganzen Katalog und überspringt is_live=false. */
export type CheckedExercise = V3Exercise & { is_live?: boolean }

/** Rahmen-Rollen leben in Warm-up/Cool-down/Mobility, nicht in ROLE_BLOCK. */
const FRAME_ROLE_BLOCK: Partial<Record<ExerciseRole, string>> = {
  aktivierung: 'warmup',
  puls: 'warmup',
  warmup_mobility: 'warmup',
  mini_dosis: 'warmup',
  cooldown: 'cooldown',
  mobility_main: 'mobility',
}

/** Block, in dem die Rolle dosiert wird. Kraft: Körperhälfte über das Muster. */
export function blockForRole(ex: V3Exercise, role: ExerciseRole): string | null {
  if (role === 'kraft') return strengthHalf(ex) === 'lower' ? 'lower_strength' : 'upper_strength'
  if (FRAME_ROLE_BLOCK[role]) return FRAME_ROLE_BLOCK[role]!
  return Object.keys(ROLE_BLOCK).find((block) => ROLE_BLOCK[block] === role) ?? null
}

const isLive = (ex: CheckedExercise) => ex.is_live !== false

/** Dosierungs-Merkmale wie in prepare-v2 (optionale Felder → null). */
const dosingMeta = (e: V3Exercise): DosingExercise => ({
  slug: e.slug, measurement_type: e.measurement_type, laterality: e.laterality,
  plyo_slot: e.plyo_slot ?? null, isometric_type: e.isometric_type ?? null, dosing_override: e.dosing_override ?? null,
})

export function checkExerciseData(
  exercises: CheckedExercise[], rules: DosingRule[], goal: DosingGoal,
): { errors: string[]; warnings: string[] } {
  const errors: string[] = []
  const warnings: string[] = []
  for (const ex of exercises) {
    if (!isLive(ex)) continue
    const has = (r: ExerciseRole) => ex.roles.includes(r)
    if (ex.roles.length === 0) errors.push(`${ex.slug}: keine Rolle`)
    if (has('kraft') && !ex.strength_pattern) errors.push(`${ex.slug}: kraft ⇒ strength_pattern`)
    if (has('accessory') && !ex.focus) errors.push(`${ex.slug}: accessory ⇒ focus`)
    if (has('plyo') && !ex.plyo_direction) errors.push(`${ex.slug}: plyo ⇒ plyo_direction`)
    if (has('plyo') && !ex.plyo_slot) errors.push(`${ex.slug}: plyo ⇒ plyo_slot`)
    if (has('plyo') && !ex.power_type) errors.push(`${ex.slug}: plyo ⇒ power_type`)
    if (ex.heavy_ok && !has('kraft')) errors.push(`${ex.slug}: heavy_ok ⇒ kraft`)

    for (const role of ex.roles) {
      // Ohne plyo_slot gibt es keinen Dosierungs-Slot — oben schon gemeldet.
      if (role === 'plyo' && !ex.plyo_slot) continue
      const block = blockForRole(ex, role)
      if (!block) continue
      if (!dosableInBlock(dosingMeta(ex), block, { goal, rules })) {
        errors.push(`${ex.slug}: Rolle ${role} → Block ${block}: keine Dosierungsregel (${ex.measurement_type ?? 'ohne Messart'}, goal ${goal})`)
      }
    }

    if (ex.focus && !has('accessory')) warnings.push(`${ex.slug}: focus ${ex.focus} ohne Rolle accessory`)
    for (const r of Object.keys(ex.role_max_level ?? {}) as ExerciseRole[]) {
      if (!has(r)) warnings.push(`${ex.slug}: role_max_level.${r} ohne Rolle ${r}`)
    }
  }
  return { errors, warnings }
}

/** Passt die Übung zum Prioritäten-Schlüssel? Gleiche Zuordnung wie der Slot. */
function servesKey(ex: V3Exercise, dimension: PriorityRow['dimension'], key: string): boolean {
  const has = (r: ExerciseRole) => ex.roles.includes(r)
  switch (dimension) {
    case 'plyo_direction': return has('plyo') && ex.plyo_direction === key
    case 'accessory_focus': return has('accessory') && ex.focus === key
    case 'strength_plane': {
      // Schlüssel `muster:ebene`; push/pull fassen vertical und horizontal zusammen.
      const [pattern, plane] = key.split(':')
      return has('kraft') && !!ex.strength_pattern?.startsWith(pattern) && ex.movement_type === plane
    }
    case 'core_plane': return has('core') && ex.movement_type === key
    // Das Format hängt nicht an der Übung: jede Konditions-Übung trägt jedes Format.
    case 'conditioning_format': return has('kondition')
    case 'sprint_type': return has('sprint') && ex.sprint_type === key
    case 'power_type': return has('plyo') && powerKind(ex) === key
    case 'footwork': return isFootwork(ex)
    // Kein Übungs-Schlüssel: Verhältnis der Woche.
    case 'strength_balance': return true
    case 'mini_plyo': return has('plyo')
  }
}

/** Schlüssel mit Gewicht > 0 (in irgendeiner Gruppe oder Sportart), für die es
 *  weniger als `min` aktive Übungen gibt. Format `dimension:key`. Warnung, kein Fehler. */
export function thinPriorityKeys(exercises: CheckedExercise[], priorities: PriorityRow[], min = 3): string[] {
  const live = exercises.filter(isLive)
  const out: string[] = []
  const seen = new Set<string>()
  for (const p of priorities) {
    const id = `${p.dimension}:${p.key}`
    if (p.weight <= 0 || seen.has(id)) continue
    seen.add(id)
    if (live.filter((ex) => servesKey(ex, p.dimension, p.key)).length < min) out.push(id)
  }
  return out
}

/** Einsteiger (18.12.): ohne Regel für die Rolle beginner bricht jeder
 *  Einsteiger-Plan mit Kraftblock ab — dosableInBlock prüft nur Rolle normal. */
export function missingBeginnerRules(rules: DosingRule[]): string[] {
  const out: string[] = []
  for (const block of ['lower_strength', 'upper_strength']) {
    for (const stufe of [1, 2, 3]) {
      if (!rules.some((r) => r.block_type === block && r.slot === 'beginner' && r.stufe === stufe && r.unit === 'reps')) {
        out.push(`${block} Stufe ${stufe}: keine Regel für Rolle beginner`)
      }
    }
  }
  return out
}
