// Generator v3: Punktwert und Gleichstand je Slot (Spec 5.2, 5.2a). Pure.
import { exerciseFamily } from '../v2/week-variation'
import { powerKind } from './candidates'
import type { V3Exercise } from './types'

/** Punktwert-Konstanten (Spec 5.2). Tunbar, nur hier. */
export const SCORE = {
  /** Lastklasse 2 und 3 gleich (Änderung 15.12.). */
  loadClassHigh: 30,
  /** Klasse 1, wenn für den Slot eine Klasse-2/3-Übung verfügbar ist … */
  loadClass1WithAlternative: -15,
  /** … sonst wie Klasse 2/3. */
  loadClass1Only: 30,
  /** Familie schon im A-Block, wenn B gewählt wird. */
  usedInA: -25,
  /** Im letzten Plan an derselben Stelle. */
  lastPlan: -10,
  /** Dasselbe bei schnellem Neu-Generieren (Spec 5.2a). */
  lastPlanQuick: -40,
  /** Sport-Präferenz (exercise_sport_groups). */
  preferred: 10,
  /** Ebene der Übung = Ebenen-Ziel des Slots (Kontingent strength_plane). */
  planeTarget: 15,
  /** Plyo-Richtung der Übung = Richtungs-Ziel des Slots (weiches Kontingent plyo_direction, Spec 5.6). */
  directionTarget: 15,
  /** min_level im oberen Drittel unter dem Nutzer-Level (nicht bei submaximalen Plyos,
   *  nicht im schweren Slot bei Lastklasse 3). */
  levelNear: 5,
  /** Schwerer Slot: + intensity_score × Faktor. */
  heavyIntensityFactor: 3,
  /** Kraft-Slot: min_level unter einem Drittel des Nutzer-Levels (zu leicht), obwohl eine passende Kandidatin existiert.
   *  Nicht im schweren Slot bei Lastklasse 3. */
  levelTooLow: -20,
} as const

export type ScoreContext = {
  /** Höchste Lastklasse unter den Kandidaten des Slots. */
  topLoadClass: 1 | 2 | 3
  heavy: boolean
  /** exerciseFamily(slug) der im A-Block gewählten Übungen (leer bei der A-Auswahl). */
  usedInA: Set<string>
  lastPlanSlug: string | null
  quickRegen: boolean
  planeTarget: string | null
  /** Weiches Richtungs-Ziel des Plyo-Slots (Kontingent plyo_direction). */
  directionTarget?: string | null
  /** Nur Plyo-Slots: tatsächlich benutzte Power-Art (null = ohne Schlüssel).
   *  Bei Sprüngen (max_jump, quick_feet) zählt die Lastklasse nicht (Spec 5.6). */
  powerType?: string | null
  /** Nur Kraft-Slots: der Slot hat eine Kandidatin mit min_level ≥ user_level / 3.
   *  Fehlt der Wert (andere Rollen), gibt es keinen Abzug „zu leicht“. */
  hasLevelFitAlternative?: boolean
}

/** Lastklasse im Punktwert: im schweren Slot zählen Klimmzüge (vertikaler Zug,
 *  volles Körpergewicht) wie Klasse 3 — sonst verliert der Klimmzug gegen jede
 *  Kabel-/Maschinen-Übung (18.12.). */
export const scoredLoadClass = (ex: Pick<V3Exercise, 'load_class' | 'strength_pattern'>, heavy: boolean): 1 | 2 | 3 =>
  heavy && ex.strength_pattern === 'pull_vertical' ? 3 : ex.load_class

/** Hat eine Kandidatin des Kraft-Slots min_level ≥ user_level / 3? (Kontext für levelTooLow.) */
export const hasLevelFitAlternative = (cands: V3Exercise[]): boolean =>
  cands.some((ex) => ex.user_level != null && ex.min_level >= ex.user_level / 3)

/** Punktwert einer Kandidatin; parts ergeben die Begründung. */
export function scoreCandidate(ex: V3Exercise, ctx: ScoreContext): { score: number; parts: string[] } {
  let score = 0
  const parts: string[] = []
  const plyoSlot = ctx.powerType !== undefined
  // Im Plyo-Slot nennt die Begründung die Power-Art (Power Clean ist dort swing, nicht hinge).
  const key = plyoSlot
    ? powerKind(ex) ?? ex.plyo_direction
    : ex.strength_pattern ?? ex.plyo_direction ?? ex.focus ?? ex.sprint_type ?? null
  if (key) parts.push(key)

  // Sprünge: der Reiz ist das Körpergewicht, eine Last-Option gewinnt nicht automatisch.
  const loadClass = scoredLoadClass(ex, ctx.heavy)
  if (ctx.powerType !== 'max_jump' && ctx.powerType !== 'quick_feet') {
    if (loadClass >= 2) score += SCORE.loadClassHigh
    else score += ctx.topLoadClass >= 2 ? SCORE.loadClass1WithAlternative : SCORE.loadClass1Only
  }
  parts.push(`Klasse ${loadClass}`)

  if (ctx.usedInA.has(exerciseFamily(ex.slug))) {
    score += SCORE.usedInA
    parts.push('schon im Block A')
  } else if (ctx.usedInA.size > 0) {
    parts.push('neu im Block B')
  }

  if (ctx.lastPlanSlug !== null && ctx.lastPlanSlug === ex.slug) {
    score += ctx.quickRegen ? SCORE.lastPlanQuick : SCORE.lastPlan
    parts.push(ctx.quickRegen ? 'im letzten Plan (Neustart)' : 'im letzten Plan')
  }

  if (ex.preferred) {
    score += SCORE.preferred
    parts.push('Sport-Präferenz')
  }

  if (ctx.planeTarget !== null && ex.movement_type === ctx.planeTarget) {
    score += SCORE.planeTarget
    parts.push(`Ebene ${ctx.planeTarget}`)
  }

  if (ctx.directionTarget != null && ex.plyo_direction === ctx.directionTarget) {
    score += SCORE.directionTarget
    parts.push(`Richtung ${ctx.directionTarget}`)
  }

  // Schnelle Füße haben bewusst niedrige min_level (Pogos 1) — kein Nachteil gegen Max-Sprünge (18.12.).
  // Last skaliert mit dem Nutzer: im schweren Slot bei Lastklasse 3 kein Level-Bonus (18.12.), wie beim Abzug unten.
  const loadScales = ctx.heavy && ex.load_class === 3
  if (!loadScales && ex.plyo_type !== 'submaximal' && ex.user_level != null && ex.min_level <= ex.user_level && ex.min_level >= (ex.user_level * 2) / 3) {
    score += SCORE.levelNear
    parts.push('Level-Nähe')
  }

  // Nicht im schweren Slot bei Lastklasse 3 (18.12.): Langhantel, Trap Bar, Maschine
  // wachsen über das Gewicht mit — zu leicht werden nur Körpergewichts-Varianten.
  if (ctx.hasLevelFitAlternative && !loadScales && ex.user_level != null && ex.min_level < ex.user_level / 3) {
    score += SCORE.levelTooLow
    parts.push('zu leicht für Level')
  }

  if (ctx.heavy) {
    const intensity = ex.intensity_score ?? 5
    score += intensity * SCORE.heavyIntensityFactor
    parts.push(`Intensität ${intensity}`)
  }

  return { score, parts }
}

/** FNV-1a (32 Bit) über `${userId}|${planCount}|${slotKey}|${slug}` (UTF-8). */
export function seedRank(userId: string, planCount: number, slotKey: string, slug: string): number {
  const bytes = new TextEncoder().encode(`${userId}|${planCount}|${slotKey}|${slug}`)
  let hash = 0x811c9dc5
  for (const b of bytes) {
    hash ^= b
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

/** Höchster Punktwert; Gleichstand über den kleinsten seedRank (Rotation je
 *  Nutzer, Plan und Slot), danach Slug — damit unabhängig von der Eingabe-Reihenfolge. */
export function pickBest(
  cands: V3Exercise[],
  ctx: ScoreContext,
  seed: { userId: string; planCount: number; slotKey: string },
): { exercise: V3Exercise; reason: string } | null {
  let best: { exercise: V3Exercise; score: number; rank: number; parts: string[] } | null = null
  for (const ex of cands) {
    const { score, parts } = scoreCandidate(ex, ctx)
    const rank = seedRank(seed.userId, seed.planCount, seed.slotKey, ex.slug)
    if (
      best === null || score > best.score
      || (score === best.score && (rank < best.rank || (rank === best.rank && ex.slug < best.exercise.slug)))
    ) {
      best = { exercise: ex, score, rank, parts }
    }
  }
  return best ? { exercise: best.exercise, reason: best.parts.join(' · ') } : null
}
