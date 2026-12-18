// Pure Übungs-Taxonomie — auch von jemp-api (Swap-Endpoint) gebundelt: hier NIE openai/zod/temporal importieren.

import { equipmentSatisfied } from '../equipment-groups'

export type ExerciseFilterMaps = {
  envByExercise: Map<string, Set<string>>
  /** Alle Geräte je Übung (Lastklasse, Anzeige). */
  equipByExercise: Map<string, Set<string>>
  /** Gerätegruppen je Übung (equipment-groups.ts): je Gruppe muss ein Gerät nutzbar sein. */
  equipGroupsByExercise: Map<string, Set<string>[]>
  /** Geräte, die immer da sind (equipments.always_available, z. B. Erhöhung: Stuhl, Sofa, Stufe). */
  alwaysAvailableEquip: Set<string>
  userEnvs: Set<string>
  userEquip: Set<string>
  /** equipment_id → environment_ids: nur ortsgebundenes Equipment hat Einträge. */
  equipmentEnvs: Map<string, Set<string>>
  levelByCategoryId: Map<string, number>
  hasLevelData: boolean
}

// categories bleibt untypisiert: Supabase inferiert die Join-Spalte als Array,
// zur Laufzeit ist es das Einzel-Objekt der Relation (wie im Legacy-Filter).
type FilterableRow = { id: string; min_level: number; max_level: number; categories?: unknown }

/** Equipment des Users, das am Tag nutzbar ist: ohne Tages-Umgebung alles,
 *  sonst ortsgebundenes Equipment nur in seiner Umgebung (equipment_environments).
 *  Geteilt von makeExerciseFilter und der v3-Lastklasse des Tages. */
export function usableEquipmentIds(maps: ExerciseFilterMaps, dayEnvId: string | null): Set<string> {
  const usable = new Set<string>(maps.alwaysAvailableEquip)
  for (const id of maps.userEquip) {
    if (dayEnvId === null) { usable.add(id); continue }
    const envs = maps.equipmentEnvs.get(id)
    if (!envs || envs.size === 0 || envs.has(dayEnvId)) usable.add(id)
  }
  return usable
}

/** Übungs-Filter, optional auf eine Tages-Umgebung verengt (dayEnvId).
 *  Mit null entspricht er dem bisherigen Any-Match über alle User-Umgebungen;
 *  mit Tages-Umgebung zählen nur dort erlaubte Übungen und dort verfügbares
 *  Equipment (equipment_environments). */
export function makeExerciseFilter(
  maps: ExerciseFilterMaps, dayEnvId: string | null,
  /** ignoreMaxLevel (02.12.): das Höchstlevel heißt „als Hauptübung zu
   *  leicht" — im Warm-up, Cooldown und Mobility-Einstieg ist leicht richtig.
   *  Mindestlevel, Equipment und Umgebung gelten weiter. */
  opts: { ignoreMaxLevel?: boolean } = {},
) {
  const usable = usableEquipmentIds(maps, dayEnvId)
  const equipUsable = (id: string): boolean => usable.has(id)
  return (row: FilterableRow): boolean => {
    // Leeres User-Equipment heißt "nichts", nicht "unbekannt" (QA 15.10.):
    // der frühere size>0-Skip ließ Langhantel-Übungen zu Bodyweight-Usern durch.
    // Gerätegruppen (18.12.): je Gruppe ein Gerät, z. B. Langhantel UND Rack.
    if (!equipmentSatisfied(maps.equipGroupsByExercise.get(row.id), equipUsable)) return false
    // Ohne Ort-Zuordnung nirgends erlaubt (18.12.): bis dahin galt sie überall —
    // so landeten durch das 1000er-Limit Gym-Übungen auch zu Hause.
    const allowed = maps.envByExercise.get(row.id)
    if (!allowed || allowed.size === 0) return false
    if (dayEnvId !== null) {
      if (!allowed.has(dayEnvId)) return false
    } else if (maps.userEnvs.size > 0 && ![...allowed].some((id) => maps.userEnvs.has(id))) {
      return false
    }
    const categoryId = (row.categories as { id?: string } | null)?.id
    if (maps.hasLevelData && categoryId) {
      const level = maps.levelByCategoryId.get(categoryId)
      if (level === undefined) return false
      if (level < row.min_level) return false
      if (!opts.ignoreMaxLevel && level > row.max_level) return false
    }
    return true
  }
}

/** Übungen ohne Ort-Zuordnung (makeExerciseFilter sperrt sie): eine Warnung je
 *  Ladevorgang, damit Datenlücken im Log auffallen statt still zu fehlen. */
export function warnMissingEnvironments(
  rows: Array<{ id: string; slug?: string | null }>,
  envByExercise: Map<string, Set<string>>,
  where: string,
): string[] {
  const missing = rows.filter((r) => (envByExercise.get(r.id)?.size ?? 0) === 0).map((r) => r.slug ?? r.id)
  if (missing.length > 0) console.warn(`[${where}] ${missing.length} Übung(en) ohne Ort-Zuordnung, nicht verplanbar: ${missing.join(', ')}`)
  return missing
}

/** Passt eine Zuordnung aus exercise_sport_groups zum Sport? Sie kennt die grobe
 *  Gruppe (sports.group_name, z. B. combat_sports) und seit 18.12. auch die feine
 *  (sports.athletic_group, z. B. combat_striking) — beide Ebenen zählen. */
export function inSportGroups(
  groups: Set<string> | undefined,
  groupName: string | null | undefined,
  athleticGroup?: string | null,
): boolean {
  if (!groups) return false
  return (!!groupName && groups.has(groupName)) || (!!athleticGroup && groups.has(athleticGroup))
}

/** Sport-Gate (QA 10.10., v2-Portierung des Legacy-Verhaltens): is_sport_specific-
 *  Übungen sind nur für ihre zugeordneten Sportgruppen sichtbar (grob oder fein);
 *  ohne Zuordnung für niemanden. Nicht-spezifische Übungen passieren immer. */
export function makeSportGate(
  sportGroupsByExercise: Map<string, Set<string>>,
  groupName: string | undefined,
  athleticGroup?: string | null,
) {
  return (row: { id: string; is_sport_specific?: boolean | null }): boolean => {
    if (!row.is_sport_specific) return true
    return inSportGroups(sportGroupsByExercise.get(row.id), groupName, athleticGroup)
  }
}
