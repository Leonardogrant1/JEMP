// Ergänzung im Kraftblock (03.12.): Neben den geforderten Mustern darf das LLM
// in langen Sessions EINE leichte Übung wählen. Sie darf aus dem schweren
// Muster kommen (Hip Thrust nach Deadlift), aber nicht aus dessen Familie
// (RDL nach Deadlift) und nicht aus den Übungen, die für schwere Slots
// reserviert sind. Die überwindende Isometrie (Isometric Mid-Thigh Pull)
// belegt denselben Platz, steht dann als erste Übung im Block und kommt
// höchstens einmal je Körperhälfte pro Woche vor. Pure.

import { STRENGTH_BLOCK_TYPES } from './pool'
import { movementFamily } from './week-variation'

/** Reist als Temporal-Payload in den Session-Schritt. */
export type StrengthAdditionMeta = {
  /** Übungen, die in dieser Woche für schwere Slots reserviert sind. */
  reservedHeavySlugs: string[]
  /** exercises.family je Slug — nur gesetzte Werte. Hat Vorrang vor dem Namen. */
  familyBySlug: Record<string, string>
  /** Überwindende Isometrien des Tages → Körperhälfte. */
  overcomingHalf: Record<string, 'lower' | 'upper'>
  /** Ob die Session lang genug für die leichte Ergänzung ist (ab 75 min). */
  allowLight: boolean
  /** Bevorzugte Übungen, wenn der Code die Ergänzung selbst einsetzt (einbeinig). */
  lightPreferredSlugs?: string[]
  /** Was der Code als Ergänzung einsetzen darf: Übungen mit eigenem Kraftmuster
   *  und mindestens mittlerer Intensität — keine Aktivierungs-Übung (Clamshell).
   *  Fehlt = jede Übung des Block-Pools. */
  lightCandidateSlugs?: string[]
}

type Req = { block_type: string; emphasis: string; slugs: Iterable<string> }

/** Hat die Woche schon eine überwindende Isometrie einer Körperhälfte, fallen
 *  alle Isometrien dieser Hälfte aus den Pools der Session. */
export function withoutUsedOvercoming(
  pools: Record<string, string[]>,
  overcomingHalf: StrengthAdditionMeta['overcomingHalf'],
  usedSlugs: string[],
): Record<string, string[]> {
  const usedHalves = new Set(usedSlugs.map((slug) => overcomingHalf[slug]).filter(Boolean))
  if (usedHalves.size === 0) return pools
  return Object.fromEntries(Object.entries(pools).map(([blockType, pool]) =>
    [blockType, pool.filter((slug) => !usedHalves.has(overcomingHalf[slug]))]))
}

/** Die Muster-Zeilen des Prompts nennen nur Übungen, die einen Slot füllen —
 *  die Isometrie bekommt darum ihre eigene Gruppe. */
export function overcomingPoolLine(
  pool: string[],
  overcomingHalf: StrengthAdditionMeta['overcomingHalf'],
  measurementBySlug: Record<string, string>,
): string | null {
  const slugs = pool.filter((slug) => overcomingHalf[slug])
  if (slugs.length === 0) return null
  const marked = slugs.map((slug) => measurementBySlug[slug] === 'duration' ? `${slug} (s)` : slug)
  return `isometrisch gegen festen Widerstand (optionale Ergänzung, dann als erste Übung): [${marked.join(', ')}]`
}

/**
 * Räumt die Kraftblöcke nach dem LLM-Lauf auf. Läuft VOR der Muster-Zuordnung
 * und der Dosierung:
 * - je gefordertem Muster füllt eine Übung den Slot, alles Weitere ist Ergänzung;
 * - eine Ergänzung gibt es nur in Blöcken mit schwerem Muster und nur in
 *   langen Sessions — dort genau eine: wählt das LLM keine, setzt der Code
 *   sie ein (bevorzugt einbeinig);
 * - die überwindende Isometrie hat dabei Vorrang, steht als erste Übung und
 *   kommt je Körperhälfte nur einmal vor;
 * - eine Ergänzung aus der Familie einer anderen Übung des Blocks oder aus den
 *   für schwere Slots reservierten Übungen wird aus dem Block-Pool ersetzt
 *   oder entfällt, wenn der Pool nichts hergibt.
 */
export function settleStrengthAdditions(
  blocks: Array<{ block_type: string; exercises: Array<{ exercise_slug: string; order_index?: number }> }>,
  pools: Record<string, string[]>,
  patternReqs: Req[],
  meta: StrengthAdditionMeta,
): string[] {
  const notes: string[] = []
  const reserved = new Set(meta.reservedHeavySlugs)
  const half = (slug: string) => meta.overcomingHalf[slug]
  // Dieselbe Familie: gleiche Spalte, sonst gleicher Name ohne Equipment/Haltung.
  const sameFamily = (a: string, b: string) => {
    const fa = meta.familyBySlug[a], fb = meta.familyBySlug[b]
    return (!!fa && fa === fb) || movementFamily(a) === movementFamily(b)
  }
  const inSession = new Set(blocks.flatMap((b) => b.exercises.map((e) => e.exercise_slug)))
  const halvesSeen = new Set<string>()

  for (const block of blocks) {
    if (!STRENGTH_BLOCK_TYPES.has(block.block_type)) continue
    const reqs = patternReqs.filter((r) => r.block_type === block.block_type)
      .sort((a, b) => Number(b.emphasis === 'heavy') - Number(a.emphasis === 'heavy'))
    if (reqs.length === 0) continue
    type Ex = (typeof block.exercises)[number]
    const remove = (e: Ex, why: string) => {
      block.exercises.splice(block.exercises.indexOf(e), 1)
      notes.push(`Block "${block.block_type}": ${e.exercise_slug} gestrichen — ${why}`)
    }

    const fillers = new Set<Ex>()
    for (const req of reqs) {
      const slugs = new Set(req.slugs)
      const filler = block.exercises.find((e) => !fillers.has(e) && !half(e.exercise_slug) && slugs.has(e.exercise_slug))
      if (filler) fillers.add(filler)
    }
    const additions = () => block.exercises.filter((e) => !fillers.has(e))

    if (!meta.allowLight || !reqs.some((r) => r.emphasis === 'heavy')) {
      for (const e of additions()) remove(e, meta.allowLight ? 'Block ohne schweres Muster, keine Ergänzung' : 'kurze Session, keine Ergänzung')
    } else {
      // Isometrie: eine je Körperhälfte, und sie verdrängt jede andere Ergänzung.
      let isometric: Ex | undefined
      for (const e of additions().filter((x) => half(x.exercise_slug))) {
        const h = half(e.exercise_slug)
        if (isometric || halvesSeen.has(h)) { remove(e, 'zweite Isometrie für dieselbe Körperhälfte'); continue }
        isometric = e
        halvesSeen.add(h)
      }
      const others = additions().filter((e) => e !== isometric)
      for (const e of others.slice(isometric ? 0 : 1)) remove(e, 'höchstens eine Ergänzung je Block')
      const addition = isometric ? undefined : others[0]
      if (addition) {
        const clash = (slug: string) => reserved.has(slug)
          || block.exercises.some((x) => x !== addition && sameFamily(x.exercise_slug, slug))
        if (clash(addition.exercise_slug)) {
          const replacement = (pools[block.block_type] ?? []).find((slug) => !half(slug) && !inSession.has(slug) && !clash(slug))
          if (replacement) {
            notes.push(`Block "${block.block_type}": ${addition.exercise_slug} ist als Ergänzung zu nah an der Hauptübung — ersetzt durch ${replacement}`)
            addition.exercise_slug = replacement
            inSession.add(replacement)
          } else {
            remove(addition, 'zu nah an der Hauptübung, kein Ersatz im Pool')
          }
        }
      }
      if (isometric) {
        block.exercises.splice(block.exercises.indexOf(isometric), 1)
        block.exercises.unshift(isometric)
      } else if (additions().length === 0 && block.exercises.length > 0) {
        // Code-Regel: die Ergänzung hängt nicht daran, ob das LLM sie wählt.
        const candidates = meta.lightCandidateSlugs ? new Set(meta.lightCandidateSlugs) : null
        const eligible = (pools[block.block_type] ?? []).filter((slug) => (!candidates || candidates.has(slug)) && !half(slug) && !inSession.has(slug)
          && !reserved.has(slug) && !block.exercises.some((x) => sameFamily(x.exercise_slug, slug)))
        const preferred = new Set(meta.lightPreferredSlugs ?? [])
        const pick = eligible.find((slug) => preferred.has(slug)) ?? eligible[0]
        if (pick) {
          const template = block.exercises[block.exercises.length - 1]
          block.exercises.push({ ...template, exercise_slug: pick, ...({ notes: '' } as object) })
          inSession.add(pick)
          notes.push(`Block "${block.block_type}": leichte Ergänzung eingesetzt — ${pick}`)
        }
      }
    }
    block.exercises.forEach((e, i) => { e.order_index = i })
  }
  return notes
}
