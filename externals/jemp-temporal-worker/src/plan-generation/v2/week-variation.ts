// Variation innerhalb der Woche (02.12.): was in einer früheren Session der
// Woche schon in einem Kraft-, Accessory-, Optional-, Core- oder Plyo-Block
// steht, fällt für die folgenden Sessions aus dem Pool — über Blockgrenzen
// hinweg und inklusive Equipment-Varianten derselben Übung. Bisher bekam das
// LLM die Vorgänger nur als Hinweis „für Abwechslung"; in 5 von 11 lokalen
// Plänen stand trotzdem dieselbe Kraftübung an zwei Tagen.
// Die Wochenvorlage selbst wiederholt sich unverändert über die 4 Wochen des
// Plans (save-plan rollt sie auf die Termine aus) — variiert wird nur
// zwischen den Tagen. Pure.

/** Blöcke, deren Übungen sich innerhalb der Woche nicht wiederholen sollen. */
export const VARIATION_BLOCK_TYPES = new Set(['lower_strength', 'upper_strength', 'accessory', 'optional', 'core', 'plyo'])

const STRENGTH_BLOCKS = new Set(['lower_strength', 'upper_strength'])

// Wörter im Slug, die nur das Equipment oder die Last benennen. Ohne sie
// bleibt die Übung selbst: dumbbell_curtsy_lunge → curtsy_lunge.
const EQUIPMENT_TOKENS = new Set([
  'dumbbell', 'db', 'kettlebell', 'kb', 'barbell', 'landmine', 'banded', 'band', 'cable',
  'loaded', 'bodyweight', 'weighted', 'machine', 'trap', 'bar', 'plate', 'smith', 'ez', 'resistance',
])

// Griff-Angaben: wide_grip_seated_cable_row ist dieselbe Übung wie
// seated_cable_row, nur anders gegriffen. Nur zusammen mit „grip" — ein
// wide_stance_squat ist keine Griff-Variante.
const GRIP_VARIANT = /(^|_)(wide|close|neutral|narrow)_grip(?=_|$)/g

/** Familie einer Übung: Equipment- und Griff-Varianten zählen als dieselbe Übung. */
export function exerciseFamily(slug: string): string {
  const withoutGrip = slug.replace(GRIP_VARIANT, '$1').replace(/^_+|_+$/g, '').replace(/__+/g, '_')
  const rest = (withoutGrip || slug).split('_').filter((token) => !EQUIPMENT_TOKENS.has(token))
  return rest.length > 0 ? rest.join('_') : slug
}

// Haltungs-Angaben: half_kneeling_kb_chops ist dieselbe Bewegung wie
// cable_chop. Nur innerhalb eines Blocks so grob — über die Woche gesehen
// sind Seated Cable Row und Dumbbell Row verschiedene Übungen.
// „split_stance" nur als Paar: ein split_squat ist eine eigene Übung.
const POSTURE_TOKENS = new Set(['half', 'tall', 'kneeling', 'standing', 'seated', 'lying'])
const SPLIT_STANCE = /(^|_)split_stance(?=_|$)/g

/** Bewegung einer Übung: wie exerciseFamily, zusätzlich ohne Haltung und Mehrzahl. */
export function movementFamily(slug: string): string {
  const family = exerciseFamily(slug)
  const rest = family.replace(SPLIT_STANCE, '$1').split('_').filter((token) => token !== '' && !POSTURE_TOKENS.has(token))
  if (rest.length === 0) return family
  const last = rest[rest.length - 1]
  if (last.length > 3 && last.endsWith('s') && !last.endsWith('ss')) rest[rest.length - 1] = last.slice(0, -1)
  return rest.join('_')
}

/**
 * Keine zwei Varianten derselben Bewegung in einem Block (03.12.: Cable Chop
 * und Half-Kneeling KB Chops im selben Core-Block). Die zweite wird durch eine
 * andere Übung ersetzt — im Kraftblock aus demselben Muster, sonst aus dem
 * Block-Pool. Gibt der Pool nichts her, bleibt sie stehen. Läuft VOR der
 * Dosierung; die neue Übung bekommt danach ihre Regel.
 */
export function dedupeWithinBlocks(
  blocks: Array<{ block_type: string; exercises: Array<{ exercise_slug: string }> }>,
  pools: Record<string, string[]>,
  patternReqs: Array<{ block_type: string; slugs: Iterable<string> }>,
): string[] {
  const notes: string[] = []
  const inSession = new Set(blocks.flatMap((b) => b.exercises.map((e) => e.exercise_slug)))
  for (const block of blocks) {
    if (!VARIATION_BLOCK_TYPES.has(block.block_type)) continue
    const families = new Set<string>()
    for (const e of block.exercises) {
      const family = movementFamily(e.exercise_slug)
      if (!families.has(family)) { families.add(family); continue }
      const req = patternReqs.find((r) => r.block_type === block.block_type && [...r.slugs].includes(e.exercise_slug))
      const taken = new Set(block.exercises.map((x) => movementFamily(x.exercise_slug)))
      const replacement = (req ? [...req.slugs] : (pools[block.block_type] ?? []))
        .find((slug) => !inSession.has(slug) && !taken.has(movementFamily(slug)))
      if (!replacement) continue
      notes.push(`Block "${block.block_type}": ${e.exercise_slug} ist dieselbe Bewegung wie eine andere Übung im Block — ersetzt durch ${replacement}`)
      e.exercise_slug = replacement
      inSession.add(replacement)
      families.add(movementFamily(replacement))
    }
  }
  return notes
}

/** Slugs der Vorgänger-Sessions, die für die Variation zählen. */
export function usedSlugsFromSummaries(
  summaries: Array<{ blocks: Array<{ block_type: string; exercises: Array<{ slug: string }> }> }>,
): string[] {
  return [...new Set(summaries.flatMap((s) => s.blocks
    .filter((b) => VARIATION_BLOCK_TYPES.has(b.block_type))
    .flatMap((b) => b.exercises.map((e) => e.slug))))]
}

/** Slot und Richtung je Plyo-Slug — reist als Temporal-Payload. */
export type PlyoMeta = Record<string, { slot: string | null; direction: string | null }>

/** So viele frische Übungen soll ein Block bzw. Muster mindestens zur Wahl haben. */
const MIN_FRESH = 2

type VariationReq = {
  block_type: string
  pattern: string
  slugs: string[]
  /** Voller Muster-Pool des Tages vor dem Fenster — Quelle zum Nachrücken. */
  fullSlugs?: string[]
  planeFocus?: 'frontal' | 'transverse'
  planeSlugs?: string[]
}

/**
 * Nimmt verbrauchte Übungen (und ihre Varianten) aus den Pools der Session.
 * Sicherheitsnetz: bleibt für ein Muster bzw. einen Block sonst nichts übrig,
 * darf wiederholt werden — dann steht es in `notes`.
 * Plyo: eine Übung fällt nur weg, wenn es im Tages-Pool eine unverbrauchte
 * Alternative mit gleichem Slot UND gleicher Richtung gibt; fehlt die im
 * Fenster, rückt sie nach.
 */
export function applyWeekVariation<R extends VariationReq>(input: {
  pools: Record<string, string[]>
  patternReqs: R[]
  usedSlugs: string[]
  plyoMeta?: PlyoMeta
  /** Volle Tages-Pools vor dem Fenster (accessory, optional, plyo) — die
   *  Fenster sind nur ein rotierender Ausschnitt; ist eines verbraucht, rückt
   *  von hier nach, bevor etwas wiederholt wird. */
  fullPools?: Record<string, string[]>
}): { pools: Record<string, string[]>; patternReqs: R[]; notes: string[] } {
  const usedFamilies = new Set(input.usedSlugs.map(exerciseFamily))
  const isUsed = (slug: string) => usedFamilies.has(exerciseFamily(slug))
  const notes: string[] = []
  if (usedFamilies.size === 0) return { pools: input.pools, patternReqs: input.patternReqs, notes }

  /** Frische Übungen des Fensters, bei Bedarf aus dem vollen Pool aufgefüllt —
   *  je Familie höchstens eine nachgerückte. */
  const freshWithRefill = (window: string[], full: string[] | undefined): string[] => {
    const fresh = window.filter((s) => !isUsed(s))
    const families = new Set(fresh.map(exerciseFamily))
    for (const candidate of full ?? []) {
      if (fresh.length >= MIN_FRESH) break
      if (isUsed(candidate) || families.has(exerciseFamily(candidate))) continue
      fresh.push(candidate)
      families.add(exerciseFamily(candidate))
    }
    return fresh
  }

  const patternReqs = input.patternReqs.map((req) => {
    const fresh = freshWithRefill(req.slugs, req.fullSlugs)
    if (fresh.length === 0) {
      notes.push(`Block "${req.block_type}", Muster ${req.pattern}: keine unverbrauchte Übung im Pool — Wiederholung innerhalb der Woche erlaubt`)
      return req
    }
    const next: R = { ...req, slugs: fresh }
    // Die Ebenen-Ansage nennt eine konkrete Übung — ist sie raus, entfällt sie.
    if (next.planeSlugs && !next.planeSlugs.every((s) => fresh.includes(s))) {
      delete next.planeFocus
      delete next.planeSlugs
    }
    return next
  })

  const pools: Record<string, string[]> = {}
  for (const [blockType, pool] of Object.entries(input.pools)) {
    if (!VARIATION_BLOCK_TYPES.has(blockType)) { pools[blockType] = pool; continue }

    if (blockType === 'plyo') {
      const meta = input.plyoMeta
      if (!meta) { pools[blockType] = pool; continue }
      const sameSlot = (a: string, b: string) =>
        !!meta[a] && !!meta[b] && meta[a].slot === meta[b].slot && meta[a].direction === meta[b].direction
      // Alternativen zählen aus dem vollen Tages-Pool: das Fenster ist nur ein
      // rotierender Ausschnitt und enthält die Schwester-Übung oft nicht.
      const full = input.fullPools?.[blockType] ?? pool
      const next: string[] = []
      for (const slug of pool) {
        if (!isUsed(slug)) { if (!next.includes(slug)) next.push(slug); continue }
        const alternatives = full.filter((other) => other !== slug && !isUsed(other) && sameSlot(slug, other))
        if (alternatives.length === 0) { next.push(slug); continue } // Wiederholung erlaubt
        const stepIn = alternatives.find((alt) => !pool.includes(alt) && !next.includes(alt))
        if (!alternatives.some((alt) => pool.includes(alt) || next.includes(alt)) && stepIn) next.push(stepIn)
      }
      pools[blockType] = next
      continue
    }

    const reqsForBlock = patternReqs.filter((r) => r.block_type === blockType)
    if (STRENGTH_BLOCKS.has(blockType) && reqsForBlock.length > 0) {
      // Was ein Muster (ggf. per Sicherheitsnetz) wählen darf, bleibt im Block-Pool.
      const allowed = reqsForBlock.flatMap((r) => r.slugs)
      const kept = pool.filter((slug) => allowed.includes(slug) || !isUsed(slug))
      pools[blockType] = [...kept, ...allowed.filter((slug) => !kept.includes(slug))]
      continue
    }

    const fresh = freshWithRefill(pool, input.fullPools?.[blockType])
    if (fresh.length === 0 && pool.length > 0) {
      notes.push(`Block "${blockType}": keine unverbrauchte Übung im Pool — Wiederholung innerhalb der Woche erlaubt`)
      pools[blockType] = pool
    } else {
      pools[blockType] = fresh
    }
  }
  return { pools, patternReqs, notes }
}
