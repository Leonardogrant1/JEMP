import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { computeLoadProfile,
  maxUsableDays, minWorkoutDays, planDays,
  type DayPlanInput, type DayPlanSession, type LoadProfile, type PillarLevels,
} from '../day-plan'

const sched = (sessions: DayPlanSession[]) => ({ sessions })
const s = (day_of_week: number, type: DayPlanSession['type'], intensity = 6): DayPlanSession => ({ day_of_week, type, intensity })
const base = { session_minutes: 60, sprints_covered_by_club: false }
const days = (p: { used: { day_of_week: number }[] }) => p.used.map((u) => u.day_of_week)

// Woche des 15-Jährigen: Vereinstraining Mo/Di/Mi/Fr, Spiele Sa+So, Belastung hoch
const youth = { ...base, load_profile: 'high' as const, pillar_levels: { strength: 2 } as PillarLevels,
  weekly_schedule: sched([s(1, 'team_training', 5), s(2, 'team_training', 9), s(3, 'team_training', 7), s(5, 'team_training', 9), s(6, 'game'), s(7, 'game')]) }
// Sprint-Fokus Stufe 2, Belastung mittel, Spiele Sa+So
const sprint = { ...base, load_profile: 'medium' as const, pillar_levels: { sprints: 2 } as PillarLevels,
  weekly_schedule: sched([s(2, 'team_training'), s(4, 'team_training'), s(6, 'game'), s(7, 'game')]) }

describe('day-plan: geteilte Datei', () => {
  it('hat keine Imports (läuft im Worker und in der App)', () => {
    const src = readFileSync(join(__dirname, '..', 'day-plan.ts'), 'utf8')
    expect(src).not.toMatch(/^\s*import\s/m)
    expect(src).not.toMatch(/require\(/)
  })
})

describe('Beispiel 15-Jähriger (hoch, Spiele Sa+So)', () => {
  it('Mo+Sa: Sa ist Spieltag, 1 Session, Spieltag zählt nicht mit', () => {
    const p = planDays({ ...youth, available_days: [1, 6] })
    expect(p.used).toEqual([{ day_of_week: 1, kind: 'strength' }])
    expect(p.dropped).toEqual([{ day_of_week: 6, reason: 'game_day' }])
    expect(p.allocation.workouts).toBe(1)
  })
  it('Mo+Do: 2 Kraft-Sessions, nichts gestrichen', () => {
    const p = planDays({ ...youth, available_days: [1, 4] })
    expect(p.used).toEqual([{ day_of_week: 1, kind: 'strength' }, { day_of_week: 4, kind: 'strength' }])
    expect(p.dropped).toEqual([])
  })
  it('Mo, Di, Do: Di fällt als Nachbar von Mo (vor MD-2)', () => {
    const p = planDays({ ...youth, available_days: [1, 2, 4] })
    expect(days(p)).toEqual([1, 4])
    expect(p.dropped).toEqual([{ day_of_week: 2, reason: 'load_limit', position: 'adjacent' }])
  })
  it('maximal 2 Tage', () => {
    expect(maxUsableDays(youth)).toBe(2)
  })
})

describe('Beispiel Sprint-Fokus (mittel, Sprint 2, Spiele Sa+So)', () => {
  it('Mo, Mi, Do, Fr: Sprint am Mi, sonst Kraft', () => {
    const p = planDays({ ...sprint, available_days: [1, 3, 4, 5] })
    expect(p.used).toEqual([
      { day_of_week: 1, kind: 'strength' }, { day_of_week: 3, kind: 'speed' },
      { day_of_week: 4, kind: 'strength' }, { day_of_week: 5, kind: 'strength' },
    ])
    expect(p.dropped).toEqual([])
  })
  it('Mo, Do, Fr, So: So ist Spieltag, kein Sprint-Tag mehr übrig', () => {
    const p = planDays({ ...sprint, available_days: [1, 4, 5, 7] })
    expect(days(p)).toEqual([1, 4, 5])
    expect(p.used.every((u) => u.kind === 'strength')).toBe(true)
    expect(p.dropped).toEqual([{ day_of_week: 7, reason: 'game_day' }])
    expect(p.carrier).toBe('micro')
  })
  it('Mo bis Fr: Sprint am Di, Fr fällt als MD-1', () => {
    const p = planDays({ ...sprint, available_days: [1, 2, 3, 4, 5] })
    expect(p.used).toContainEqual({ day_of_week: 2, kind: 'speed' })
    expect(p.dropped).toEqual([{ day_of_week: 5, reason: 'load_limit', position: 'md1' }])
  })
  it('maximal 4 Tage', () => {
    expect(maxUsableDays(sprint)).toBe(4)
  })
})

describe('Punkt 2: Sprint/Kondition ohne erlaubten Tag', () => {
  it('Umwandlung in Kraft, wenn das Limit es zulässt', () => {
    const p = planDays({ ...base, load_profile: 'low', pillar_levels: { sprints: 3 },
      weekly_schedule: sched([s(3, 'game'), s(6, 'game')]), available_days: [1, 2, 4, 5] })
    expect(days(p)).toEqual([1, 2, 4, 5])
    expect(p.used.every((u) => u.kind === 'strength')).toBe(true)
    expect(p.dropped).toEqual([])
    expect(p.carrier).toBe('micro')
  })
  it('über dem Limit wird nach Lage gestrichen', () => {
    const p = planDays({ ...base, load_profile: 'high', pillar_levels: { sprints: 3 },
      weekly_schedule: sched([s(3, 'game'), s(7, 'game')]), available_days: [1, 2, 4, 6] })
    expect(p.used).toEqual([
      { day_of_week: 1, kind: 'strength' }, { day_of_week: 4, kind: 'speed' }, { day_of_week: 6, kind: 'strength' },
    ])
    expect(p.dropped).toEqual([{ day_of_week: 2, reason: 'load_limit', position: 'md1' }])
  })
  it('Kondition ohne Tag außer MD-1', () => {
    const p = planDays({ ...base, load_profile: 'high', pillar_levels: { conditioning: 3 },
      weekly_schedule: sched([s(2, 'game'), s(4, 'game'), s(6, 'game')]), available_days: [1, 3, 5] })
    expect(p.used).toEqual([{ day_of_week: 1, kind: 'strength' }, { day_of_week: 3, kind: 'strength' }])
    expect(p.dropped).toEqual([{ day_of_week: 5, reason: 'load_limit', position: 'md1' }])
  })
})

describe('Randfälle', () => {
  it('Turnier sperrt wie ein Spiel', () => {
    const p = planDays({ ...base, load_profile: 'low', pillar_levels: {}, weekly_schedule: sched([s(6, 'tournament')]), available_days: [1, 6] })
    expect(p.dropped).toEqual([{ day_of_week: 6, reason: 'game_day' }])
  })
  it('Spiele an allen 7 Tagen: kein nutzbarer Tag', () => {
    const allGames = { ...base, load_profile: 'low' as const, pillar_levels: {}, weekly_schedule: sched([1, 2, 3, 4, 5, 6, 7].map((d) => s(d, 'game'))) }
    expect(maxUsableDays(allGames)).toBe(0)
    const p = planDays({ ...allGames, available_days: [1, 3] })
    expect(p.used).toEqual([])
    expect(p.dropped).toEqual([{ day_of_week: 1, reason: 'game_day' }, { day_of_week: 3, reason: 'game_day' }])
  })
  it('minWorkoutDays: hoch 1, sonst 2', () => {
    expect(minWorkoutDays('high')).toBe(1)
    expect(minWorkoutDays('medium')).toBe(2)
    expect(minWorkoutDays('low')).toBe(2)
  })
  it('ohne Sport-Woche: Cap 5 plus 1 Sprint-Tag', () => {
    expect(maxUsableDays({ ...base, load_profile: 'low', pillar_levels: { sprints: 2 }, weekly_schedule: sched([]) })).toBe(6)
  })
})

// ── Invarianten über das Raster ────────────────────────────────────────────
const SUBSETS: number[][] = []
for (let mask = 1; mask < 128; mask++) SUBSETS.push([1, 2, 3, 4, 5, 6, 7].filter((_, i) => mask & (1 << i)))
const WEEKS = { empty: sched([]), youth: youth.weekly_schedule, sprint: sprint.weekly_schedule }
const LOADS: LoadProfile[] = ['low', 'medium', 'high']
const PILLARS: PillarLevels[] = [{}, { sprints: 2 }, { sprints: 3 }, { conditioning: 3 }]
const GRID: Omit<DayPlanInput, 'available_days'>[] = []
for (const w of Object.values(WEEKS)) for (const l of LOADS) for (const p of PILLARS)
  GRID.push({ ...base, weekly_schedule: w, load_profile: l, pillar_levels: p })

describe('Invarianten', () => {
  it('jeder gewählte Tag ist genau einmal genutzt oder gestrichen', () => {
    for (const g of GRID) for (const sel of SUBSETS) {
      const p = planDays({ ...g, available_days: sel })
      const all = [...p.used.map((u) => u.day_of_week), ...p.dropped.map((d) => d.day_of_week)].sort((a, b) => a - b)
      expect(all).toEqual(sel)
      const games = g.weekly_schedule.sessions.filter((x) => x.type === 'game' || x.type === 'tournament').map((x) => x.day_of_week)
      if (sel.some((d) => !games.includes(d))) expect(p.used.length).toBeGreaterThanOrEqual(1)
    }
  })
  it('maxUsableDays ist die größte Auswahl ohne Streichung', () => {
    for (const g of GRID) {
      const max = maxUsableDays(g)
      const clean = SUBSETS.filter((sel) => planDays({ ...g, available_days: sel }).dropped.length === 0)
      const best = clean.reduce((m, sel) => Math.max(m, sel.length), 0)
      expect(max).toBe(best)
    }
  })
})

describe('computeLoadProfile (eine Einstufung für App und Worker, Leonardo 24.12.)', () => {
  const week = (training: number[], games: number[]) => [
    ...training.map((day_of_week) => ({ day_of_week, type: 'team_training' as const, intensity: 6 })),
    ...games.map((day_of_week) => ({ day_of_week, type: 'game' as const, intensity: 6 })),
  ]
  const maxFor = (sessions: ReturnType<typeof week>, pillar_levels = {}) => maxUsableDays({
    weekly_schedule: { sessions }, load_profile: computeLoadProfile(sessions).load_profile,
    pillar_levels, sprints_covered_by_club: false, session_minutes: 60,
  })

  it('4× Training + 2 Spiele → hoch, max. 2', () => {
    const w = week([1, 2, 3, 5], [6, 7])
    expect(computeLoadProfile(w)).toEqual({ load_score: 18, load_profile: 'high' })
    expect(maxFor(w)).toBe(2)
  })
  it('2× Training + 2 Spiele → hoch, max. 2', () => {
    const w = week([2, 4], [6, 7])
    expect(computeLoadProfile(w)).toEqual({ load_score: 12, load_profile: 'high' })
    expect(maxFor(w)).toBe(2)
  })
  it('2× Training, kein Spiel → mittel, max. 3, Sprint- bzw. Konditionstag kommt dazu', () => {
    const w = week([2, 4], [])
    expect(computeLoadProfile(w)).toEqual({ load_score: 6, load_profile: 'medium' })
    expect(maxFor(w)).toBe(3)
    expect(maxFor(w, { sprints: 2 })).toBe(4)
    expect(maxFor(w, { conditioning: 3 })).toBe(4)
  })
  it('Schwellen: 4 niedrig, 5–10 mittel, ab 11 hoch; Punkte je Intensität', () => {
    const of = (...xs: number[]) => computeLoadProfile(xs.map((intensity) => ({ intensity })))
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => of(i).load_score)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5])
    expect([of(8), of(10), of(10, 10), of(10, 10, 1)].map((r) => r.load_profile)).toEqual(['low', 'medium', 'medium', 'high'])
    expect(of()).toEqual({ load_score: 0, load_profile: 'low' })
  })
})
