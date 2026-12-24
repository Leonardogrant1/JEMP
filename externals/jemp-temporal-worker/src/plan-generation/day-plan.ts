// Tag-Vorschau (Spec 2026-12-24-spieltag-sperre): EINE Quelle für die Frage,
// welche gewählten Tage eine Session bekommen, als was, und welche mit Grund
// entfallen. Worker (placeWeek) und App (Picker, Chat-Coach) rufen dieselben
// Funktionen auf.
// ⚠️ Diese Datei hat KEINEN Import: die App importiert sie über
// @/externals/jemp-temporal-worker/... — kein Temporal, kein Supabase, kein Node.
// Pur: kein IO, kein Date.

export const WORKOUT_DAY_CAP = { low: 5, medium: 3, high: 2 } as const
/** Untergrenze für Kraft-Sessions beim Level-3-Tausch Kraft → Sprint (Generator). */
export const MIN_WORKOUT_DAYS = 2

export type LoadProfile = 'low' | 'medium' | 'high'
export type PillarSlug =
  | 'strength' | 'lower_body_plyometrics' | 'upper_body_plyometrics'
  | 'sprints' | 'cod' | 'conditioning' | 'mobility'
export type PillarLevels = Partial<Record<PillarSlug, 1 | 2 | 3>>
export type DayPlanSession = {
  day_of_week: number
  type: 'team_training' | 'game' | 'individual_training' | 'tournament'
  intensity: number
}
export type DayPlanInput = {
  available_days: number[]
  weekly_schedule: { sessions: DayPlanSession[] }
  load_profile: LoadProfile
  pillar_levels: PillarLevels
  sprints_covered_by_club: boolean
  /** Globale Session-Dauer (Minuten); Tages-Werte gewinnen. */
  session_minutes: number
  day_minutes?: Array<{ day_of_week: number; minutes: number }>
}
export type SpeedCarrier = 'standalone' | 'integrated' | 'micro' | 'none'
export type DayAllocation = {
  workouts: number
  speed_days: number
  conditioning_day: boolean
  mobility_day: boolean
  carrier: SpeedCarrier
}
export type DayKind = 'strength' | 'speed' | 'conditioning'
export type DropPosition = 'md1' | 'md2' | 'adjacent' | 'spread'
export type DroppedDay =
  | { day_of_week: number; reason: 'game_day' }
  | { day_of_week: number; reason: 'load_limit'; position: DropPosition }
export type DayAssignment = {
  speedDays: number[]
  conditioningDay: number | null
  trainingDays: number[]
  carrier: SpeedCarrier
  dropped: DroppedDay[]
  notes: string[]
}
export type DayPlan = {
  used: { day_of_week: number; kind: DayKind }[]
  dropped: DroppedDay[]
  carrier: SpeedCarrier
  allocation: DayAllocation
  notes: string[]
}

function intensityToPoints(intensity: number): number {
  if (intensity <= 2) return 1
  if (intensity <= 4) return 2
  if (intensity <= 6) return 3
  if (intensity <= 8) return 4
  return 5
}

/**
 * Belastung der Sport-Woche — EINZIGE Einstufung für App und Worker (Leonardo 24.12.).
 * Punkte je Termin nach Intensität, Summe: ≤ 4 niedrig, ≤ 10 mittel, sonst hoch.
 */
export function computeLoadProfile(sessions: { intensity: number }[]): { load_score: number; load_profile: LoadProfile } {
  const load_score = sessions.reduce((sum, s) => sum + intensityToPoints(s.intensity), 0)
  return { load_score, load_profile: load_score <= 4 ? 'low' : load_score <= 10 ? 'medium' : 'high' }
}

/** Mindestzahl Athletik-Tage im Picker: bei hoher Vereinsbelastung reicht 1 (Leonardo 24.12.). */
export function minWorkoutDays(load: LoadProfile): 1 | 2 {
  return load === 'high' ? 1 : 2
}

/** Forward distance in days from `from` to `to` on the circular week (1=Mon..7=Sun). */
export function circularDayDistance(from: number, to: number): number {
  return ((to - from) % 7 + 7) % 7
}

/** Min circular distance in either direction. */
function symmetricDistance(a: number, b: number): number {
  const f = circularDayDistance(a, b)
  return Math.min(f, 7 - f)
}

/** Spiel- und Turniertage der Woche (aufsteigend, ohne Duplikate). */
export function gameDaysOf(schedule: { sessions: DayPlanSession[] }): number[] {
  const set = new Set(schedule.sessions.filter((s) => s.type === 'game' || s.type === 'tournament').map((s) => s.day_of_week))
  return [...set].sort((a, b) => a - b)
}

/** max(sprint level, cod level); club sprint training damps sprints to 1, never cod (spec §2.1a). */
export function effectiveSpeedLevel(pillars: PillarLevels, sprintsCoveredByClub: boolean): 0 | 1 | 2 | 3 {
  const sprint = Math.min(pillars.sprints ?? 0, sprintsCoveredByClub ? 1 : 3)
  return Math.max(sprint, pillars.cod ?? 0) as 0 | 1 | 2 | 3
}

/** Wie viele Sessions welcher Art — gezählt werden NUR Nicht-Spieltage (Punkt 1). */
export function allocateDays(input: DayPlanInput): DayAllocation {
  const cap = WORKOUT_DAY_CAP[input.load_profile]
  const games = gameDaysOf(input.weekly_schedule)
  const days = new Set(input.available_days.filter((d) => !games.includes(d))).size
  let workouts = Math.min(cap, days)
  let spare = days - workouts

  const speedLevel = effectiveSpeedLevel(input.pillar_levels, input.sprints_covered_by_club)
  let speedDays = 0
  let carrier: SpeedCarrier = speedLevel === 0 ? 'none' : 'micro'

  // Sprints immer standalone (QA 09.10.): ohne eigenen Tag bleibt die
  // CNS-Mikro-Dosis im Warmup — nie ein integrierter Sprint-Block.
  if (speedLevel === 3) {
    if (workouts - 1 >= MIN_WORKOUT_DAYS) {
      workouts -= 1
      spare += 1
    }
    if (spare > 0) { speedDays = 1; spare -= 1; carrier = 'standalone' }
    else carrier = 'micro'
    if (carrier === 'standalone' && spare > 0) { speedDays += 1; spare -= 1 }
  } else if (speedLevel === 2) {
    if (spare > 0) { speedDays = 1; spare -= 1; carrier = 'standalone' }
    else carrier = 'micro'
  }

  // Kondition als eigener Tag: Level 2 nur bei niedriger Last, Level 3 immer;
  // Speed hat den freien Tag zuerst bekommen.
  const conditioningLevel = input.pillar_levels.conditioning ?? 0
  let conditioningDay = false
  if (spare > 0 && (conditioningLevel === 3 || (conditioningLevel === 2 && input.load_profile === 'low'))) {
    conditioningDay = true
    spare -= 1
  }

  // Mobility liegt auf Ruhetagen und kostet keinen gewählten Tag.
  const mobilityDay = (input.pillar_levels.mobility ?? 0) >= 2

  return { workouts, speed_days: speedDays, conditioning_day: conditioningDay, mobility_day: mobilityDay, carrier }
}

function minutesFor(input: DayPlanInput, day: number): number {
  return input.day_minutes?.find((d) => d.day_of_week === day)?.minutes ?? input.session_minutes
}

const DAY_NAMES = ['', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
const POSITION_RANK: Record<DropPosition, number> = { md1: 0, adjacent: 1, md2: 2, spread: 3 }

/** Verteilt die Tage: Sprint/Kondition auf erlaubte Tage, Rest Kraft, Überzähliges nach Lage streichen. */
export function assignDays(input: DayPlanInput, allocation: DayAllocation): DayAssignment {
  const notes: string[] = []
  const dropped: DroppedDay[] = []
  const gameDays = gameDaysOf(input.weekly_schedule)

  const gameFwd = (day: number) =>
    gameDays.length === 0 ? Infinity : Math.min(...gameDays.map((g) => circularDayDistance(day, g)))
  const dayAfterGame = (day: number) => gameDays.some((g) => circularDayDistance(g, day) === 1)
  // Speed (hart): nie < 72 h vor einem Spiel, nie am Spieltag.
  const speedLegal = (day: number) => gameFwd(day) >= 3 && !gameDays.includes(day)

  let carrier = allocation.carrier
  const selected = [...new Set(input.available_days)].sort((a, b) => a - b)
  const pool = selected.filter((d) => !gameDays.includes(d))
  for (const d of selected) if (gameDays.includes(d)) {
    dropped.push({ day_of_week: d, reason: 'game_day' })
    notes.push(`Tag ${d} ist Spiel-/Turniertag — kein Training`)
  }

  // 1. Speed-Tage: erlaubte Tage; nicht direkt nach einem Spiel, dann kürzester Tag.
  const speedDays: number[] = []
  let unplacedSpeed = 0
  if (allocation.speed_days > 0) {
    const legal = pool.filter(speedLegal).sort((a, b) =>
      (dayAfterGame(a) ? 1 : 0) - (dayAfterGame(b) ? 1 : 0) ||
      minutesFor(input, a) - minutesFor(input, b) || a - b)
    while (speedDays.length < allocation.speed_days && legal.length > 0) {
      const d = legal.shift()!
      speedDays.push(d)
      if (dayAfterGame(d)) notes.push(`Speed: Tag ${d} liegt direkt nach einem Spiel — einziges legales Fenster`)
      pool.splice(pool.indexOf(d), 1)
    }
    unplacedSpeed = allocation.speed_days - speedDays.length
    if (speedDays.length === 0) {
      carrier = 'micro'
      notes.push('Speed: kein legales Fenster (72h-Regel) — Mikro-Dosis, Tag wird Kraft-Kandidat')
    } else if (unplacedSpeed > 0) {
      notes.push(`Speed: ${unplacedSpeed} Speed-Tag(e) ohne legales Fenster — Tag wird Kraft-Kandidat`)
    }
  }

  // 2. Konditionstag: nie am Tag vor einem Spiel; kürzester Tag.
  let conditioningDay: number | null = null
  let unplacedConditioning = 0
  if (allocation.conditioning_day) {
    const legal = pool.filter((d) => gameDays.every((g) => circularDayDistance(d, g) !== 1))
      .sort((a, b) => minutesFor(input, a) - minutesFor(input, b) || a - b)
    if (legal.length > 0) { conditioningDay = legal[0]; pool.splice(pool.indexOf(legal[0]), 1) }
    else {
      unplacedConditioning = 1
      notes.push('Conditioning: kein legaler Tag (Spieltag-Nähe) — Tag wird Kraft-Kandidat')
    }
  }

  // 3. Nicht platzierte Sprint-/Konditionstage werden Kraft, soweit das
  //    Belastungs-Limit es zulässt (Punkt 2) — sonst überzählig.
  const limit = Math.min(WORKOUT_DAY_CAP[input.load_profile], allocation.workouts + unplacedSpeed + unplacedConditioning)

  // 4. Überzählige Kraft-Kandidaten nach Lage streichen (Punkt 3):
  //    MD-1 → neben einer anderen Athletik-Session → MD-2 → Rest.
  //    Gleichstand: mehr Nachbarn → kürzer → späterer Tag. Nach jedem Strich neu.
  while (pool.length > limit) {
    const kept = [...pool, ...speedDays, ...(conditioningDay !== null ? [conditioningDay] : [])]
    const neighbors = (d: number) => kept.filter((k) => k !== d && symmetricDistance(k, d) === 1).length
    const positionOf = (d: number): DropPosition => {
      const fwd = gameFwd(d)
      if (fwd === 1) return 'md1'
      if (neighbors(d) > 0) return 'adjacent'
      if (fwd === 2) return 'md2'
      return 'spread'
    }
    const ranked = [...pool].sort((a, b) =>
      POSITION_RANK[positionOf(a)] - POSITION_RANK[positionOf(b)] ||
      neighbors(b) - neighbors(a) ||
      minutesFor(input, a) - minutesFor(input, b) ||
      b - a)
    const d = ranked[0]
    const position = positionOf(d)
    pool.splice(pool.indexOf(d), 1)
    dropped.push({ day_of_week: d, reason: 'load_limit', position })
    notes.push(`Tag ${d} (${DAY_NAMES[d]}) entfällt — Belastungs-Limit ${limit}, Lage ${position}`)
  }

  dropped.sort((a, b) => a.day_of_week - b.day_of_week)
  return { speedDays, conditioningDay, trainingDays: pool, carrier, dropped, notes }
}

/** Vorschau: genutzte Tage mit Art, gestrichene Tage mit Grund. */
export function planDays(input: DayPlanInput): DayPlan {
  const allocation = allocateDays(input)
  const a = assignDays(input, allocation)
  const used: DayPlan['used'] = [
    ...a.trainingDays.map((d) => ({ day_of_week: d, kind: 'strength' as const })),
    ...a.speedDays.map((d) => ({ day_of_week: d, kind: 'speed' as const })),
    ...(a.conditioningDay !== null ? [{ day_of_week: a.conditioningDay, kind: 'conditioning' as const }] : []),
  ].sort((x, y) => x.day_of_week - y.day_of_week)
  return { used, dropped: a.dropped, carrier: a.carrier, allocation, notes: a.notes }
}

/** Größte Zahl gewählter Tage, bei der nichts gestrichen wird (Brute Force, ≤ 127 Teilmengen). */
export function maxUsableDays(input: Omit<DayPlanInput, 'available_days'>): number {
  const games = gameDaysOf(input.weekly_schedule)
  const free = [1, 2, 3, 4, 5, 6, 7].filter((d) => !games.includes(d))
  let best = 0
  for (let mask = 1; mask < 1 << free.length; mask++) {
    const sel = free.filter((_, i) => mask & (1 << i))
    if (sel.length <= best) continue
    if (planDays({ ...input, available_days: sel }).dropped.length === 0) best = sel.length
  }
  return best
}
