// Startwerte der Tabelle dosing_rules (Spec 2026-12-01). Zur Laufzeit ist die
// DB die Quelle — diese Liste speist nur die Seed-Migrationen
// (20261201100100_dosing_rules.sql + 20261203100000_dosing_accessory_optional.sql,
// per Test dagegen gepinnt) und die Tests.

import type { DosingRule } from './dosing'

type Goal = DosingRule['goal']
type Dose = { sets: number; reps?: [number, number]; seconds?: number }

/** Eine Zeile je Stufe; `doses` mit 2 Einträgen heißt „Stufe 1 | Stufe 2+3". */
function rows(block_type: string, goal: Goal, slot: string, rest_seconds: number, doses: Dose[]): DosingRule[] {
  const perStufe = doses.length === 3 ? doses : [doses[0], doses[1], doses[1]]
  return perStufe.map((d, i) => ({
    block_type, goal, slot, stufe: (i + 1) as 1 | 2 | 3,
    unit: d.seconds !== undefined ? 'seconds' as const : 'reps' as const,
    sets: d.sets,
    reps_min: d.reps?.[0] ?? null, reps_max: d.reps?.[1] ?? null,
    seconds: d.seconds ?? null,
    rest_seconds,
  }))
}
const reps = (sets: number, min: number, max = min): Dose => ({ sets, reps: [min, max] })
const secs = (sets: number, seconds: number): Dose => ({ sets, seconds })

const strengthBlock = (block: 'lower_strength' | 'upper_strength'): DosingRule[] => {
  const lower = block === 'lower_strength'
  return [
    ...rows(block, 'strength', 'heavy', lower ? 180 : 150, [reps(3, 3, 5), reps(4, 3, 5)]),
    ...rows(block, 'strength', 'normal', lower ? 120 : 90, [reps(2, 5, 8), reps(3, 5, 8)]),
    ...rows(block, 'strength', 'light', lower ? 75 : 60, [reps(2, 8, 10), reps(2, 8, 10)]),
    ...rows(block, 'hypertrophy', 'heavy', lower ? 120 : 90, [reps(3, 6, 10), reps(4, 6, 10)]),
    ...rows(block, 'hypertrophy', 'normal', lower ? 90 : 75, [reps(2, 8, 12), reps(3, 8, 12)]),
    ...rows(block, 'hypertrophy', 'light', 60, [reps(2, 10, 15), reps(3, 10, 15)]),
    ...rows(block, null, 'isometric_overcoming', 90, [secs(3, 5), secs(4, 5)]),
  ]
}

export const DOSING_RULE_SEED: DosingRule[] = [
  // Plyo: ein Block-Typ für Unter- und Oberkörper, reps_min = reps_max
  ...rows('plyo', null, 'landing', 75, [reps(3, 3), reps(3, 4), reps(3, 5)]),
  ...rows('plyo', null, 'explosive', 105, [reps(3, 4), reps(4, 4), reps(4, 5)]),
  ...rows('plyo', null, 'reactive', 75, [reps(3, 6), reps(3, 8), reps(3, 10)]),
  ...rows('plyo', null, 'reactive', 50, [secs(3, 10), secs(3, 12), secs(3, 15)]),
  ...strengthBlock('lower_strength'),
  ...strengthBlock('upper_strength'),
  ...rows('accessory', 'strength', 'default', 60, [reps(2, 8, 12), reps(3, 8, 12)]),
  ...rows('accessory', 'hypertrophy', 'default', 45, [reps(2, 10, 15), reps(3, 10, 15)]),
  ...rows('core', null, 'default', 50, [reps(3, 8, 12), reps(3, 10, 15)]),
  ...rows('core', null, 'isometric_yielding', 50, [secs(3, 20), secs(3, 35)]),
  ...rows('mobility', null, 'default', 0, [secs(1, 30), secs(2, 30)]),
  ...rows('warmup', null, 'default', 0, [reps(1, 8, 10), reps(1, 8, 10)]),
  ...rows('warmup', null, 'default', 0, [secs(1, 25), secs(1, 25)]),
  ...rows('cooldown', null, 'default', 0, [secs(1, 45), secs(1, 45)]),
  // 03.12.: Füller auf Zeit ohne Isometrie (Vertical Bar Catch, Heel Walk)
  // und der Optional-Block, der seitdem über Regeln läuft.
  ...rows('accessory', null, 'default', 30, [secs(2, 20), secs(3, 30)]),
  ...rows('optional', null, 'default', 45, [reps(2, 10, 15), reps(3, 10, 15)]),
  ...rows('optional', null, 'default', 30, [secs(2, 20), secs(3, 30)]),
]
