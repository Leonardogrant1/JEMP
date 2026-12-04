// Mobility im Rahmen (Warm-up/Cooldown) — Regeln vom 02.12.: dynamisch ins
// Warm-up, statisch in den Cooldown, Loaded nur in die Mobility-Session.
// Die Freigabe je Block steckt in den Pools (exercise_blocks); hier stehen die
// Regeln, die ein Pool nicht ausdrücken kann: Anzahl, Reihenfolge, Haltezeit.
// Pure — läuft deterministisch nach dem LLM.

import type { V2Exercise } from './pool'

export type MobilityType = 'dynamic' | 'static' | 'loaded'

/** Art je Slug plus Schulter-Bezug — reist als Temporal-Payload, darum plain JSON. */
export type MobilityMeta = Record<string, { type: MobilityType; shoulder: boolean }>

/** Lange Holds vor Plyos und Sprints senken kurzfristig die Explosivkraft. */
export const WARMUP_MAX_HOLD_SECONDS = 30

const SHOULDER_REGIONS = new Set(['shoulder', 'upper_back', 'chest'])

type FrameExercise = { exercise_slug: string; order_index?: number; target_duration_seconds?: number }
type FrameBlock<E extends FrameExercise> = { block_type: string; exercises: E[] }

export function mobilityMetaFor(exercises: V2Exercise[], slugs: Iterable<string>): MobilityMeta {
  const wanted = new Set(slugs)
  const meta: MobilityMeta = {}
  for (const e of exercises) {
    if (!wanted.has(e.slug) || !e.mobility_type) continue
    const regions = [e.body_region, e.dominant_region, ...(e.regions ?? []).map((r) => r.region)]
    meta[e.slug] = {
      type: e.mobility_type as MobilityType,
      shoulder: regions.some((r) => !!r && SHOULDER_REGIONS.has(r)),
    }
  }
  return meta
}

function reindex(exercises: FrameExercise[]): void {
  exercises.forEach((e, i) => { e.order_index = i })
}

/**
 * Cooldown: höchstens EINE dynamische Übung, und die steht am Anfang — als
 * Übergang vom Training. Weitere dynamische werden durch die nächste freie
 * statische aus dem Pool ersetzt (die Dosierung setzt danach die Regel) oder
 * fallen weg, wenn der Pool keine mehr hat.
 */
export function enforceCooldownOrder<E extends FrameExercise>(
  blocks: FrameBlock<E>[], meta: MobilityMeta, cooldownPool: string[],
): void {
  const isDynamic = (slug: string) => meta[slug]?.type === 'dynamic'
  for (const b of blocks) {
    if (b.block_type !== 'cooldown') continue
    const dynamics = b.exercises.filter((e) => isDynamic(e.exercise_slug))
    if (dynamics.length === 0) continue
    const used = new Set(b.exercises.map((e) => e.exercise_slug))
    const spare = cooldownPool.filter((s) => meta[s]?.type === 'static' && !used.has(s))
    const surplus = new Set(dynamics.slice(1))
    const rest: E[] = []
    for (const e of b.exercises) {
      if (e === dynamics[0]) continue
      if (!surplus.has(e)) { rest.push(e); continue }
      const replacement = spare.shift()
      if (replacement) rest.push({ ...e, exercise_slug: replacement })
    }
    b.exercises = [dynamics[0], ...rest]
    reindex(b.exercises)
  }
}

/**
 * Warm-up: eine statische Übung (dead_hang ist die einzige freigegebene) steht
 * nie kalt da, sondern erst nach einer dynamischen Schulter-Übung. Fehlt die
 * im Warm-up, kommt stattdessen eine aus dem Pool; gibt es auch dort keine,
 * fällt die statische Übung weg.
 */
export function placeWarmupStatics<E extends FrameExercise>(
  blocks: FrameBlock<E>[], meta: MobilityMeta, warmupPool: string[],
): void {
  const isShoulderDynamic = (slug: string) => meta[slug]?.type === 'dynamic' && meta[slug].shoulder
  for (const b of blocks) {
    if (b.block_type !== 'warmup') continue
    const statics = b.exercises.filter((e) => meta[e.exercise_slug]?.type === 'static')
    for (const s of statics) {
      const at = b.exercises.indexOf(s)
      if (b.exercises.slice(0, at).some((e) => isShoulderDynamic(e.exercise_slug))) continue
      const anchor = b.exercises.findIndex((e) => isShoulderDynamic(e.exercise_slug))
      if (anchor !== -1) {
        b.exercises.splice(at, 1)
        b.exercises.splice(b.exercises.findIndex((e) => isShoulderDynamic(e.exercise_slug)) + 1, 0, s)
        continue
      }
      const used = new Set(b.exercises.map((e) => e.exercise_slug))
      const replacement = warmupPool.find((slug) => isShoulderDynamic(slug) && !used.has(slug))
      if (replacement) b.exercises[at] = { ...s, exercise_slug: replacement }
      else b.exercises.splice(at, 1)
    }
    reindex(b.exercises)
  }
}

/** Warm-up: kein Mobility-Hold über 30 s — läuft NACH der Regel-Dosierung. */
export function capWarmupHolds<E extends FrameExercise>(blocks: FrameBlock<E>[], meta: MobilityMeta): void {
  for (const b of blocks) {
    if (b.block_type !== 'warmup') continue
    for (const e of b.exercises) {
      if (!meta[e.exercise_slug]) continue
      if ((e.target_duration_seconds ?? 0) > WARMUP_MAX_HOLD_SECONDS) e.target_duration_seconds = WARMUP_MAX_HOLD_SECONDS
    }
  }
}
