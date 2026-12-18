// Ort je Tag (18.12.): erst den Ort festlegen, dann die Übungen dazu holen.
// Bis dahin zog ein Tag ohne festen Ort aus allen Orten des Nutzers, und
// save-plan beschriftete die Einheit mit dem ersten Ort — so standen Band- und
// Heim-Übungen in „Gym“-Einheiten. Pure, auch von jemp-api gebündelt: hier NIE
// openai/zod/temporal importieren.
import { makeExerciseFilter, usableEquipmentIds, type ExerciseFilterMaps } from './v2/exercise-filter'
import { loadClassOf } from './v3/load-class'

type FilterableRow = Parameters<ReturnType<typeof makeExerciseFilter>>[0]

/**
 * Ort für Tage ohne festen Tages-Ort (day_environments): der Ort des Nutzers mit
 * der höchsten Lastklasse des dort nutzbaren Equipments, bei Gleichstand der mit
 * mehr verplanbaren Übungen, danach die Reihenfolge der Nutzer-Orte.
 * Ohne Nutzer-Ort null (dann gilt der Filter ohne Ort wie bisher).
 */
export function defaultEnvironmentId(
  maps: ExerciseFilterMaps,
  rows: FilterableRow[],
  equipmentSlugById: Map<string, string>,
): string | null {
  const envs = [...maps.userEnvs]
  if (envs.length <= 1) return envs[0] ?? null
  const scored = envs.map((env, order) => ({
    env, order,
    loadClass: loadClassOf([...usableEquipmentIds(maps, env)].map((id) => equipmentSlugById.get(id) ?? '')),
    count: rows.filter(makeExerciseFilter(maps, env)).length,
  }))
  scored.sort((a, b) => b.loadClass - a.loadClass || b.count - a.count || a.order - b.order)
  return scored[0].env
}

/** Ort je Wochentag: fester Tages-Ort, sonst der Standard-Ort. */
export function environmentForDay(
  dayEnvById: Map<number, string>,
  defaultEnvId: string | null,
): (dayOfWeek: number) => string | null {
  return (dayOfWeek) => dayEnvById.get(dayOfWeek) ?? defaultEnvId
}
