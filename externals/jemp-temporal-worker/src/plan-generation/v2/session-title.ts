// Deterministischer Session-Titel (QA 09.10., Fokus-Rework 10.10., Schwerpunkt 12.12.):
// Jede Trainings-Session ist Ganzkörper (Plyo, beide Kraftblöcke, Core) — der
// Titel nennt deshalb nur, was sich unterscheidet: wo es heute SCHWER wird.
// „Beintag" versprach reine Beine, obwohl der Oberkörper immer mittrainiert.
// Die Unterzeile (description) listet die Bausteine. Nie die Sportart, nie die Tag-Nummer.
// Neue Texte → App-Übersetzung in lib/session-title.ts ergänzen.

type TitleBlock = {
  block_type: string
  emphasis?: string
  variant?: string | null
  patterns?: Array<{ pattern: string; emphasis: string }>
}
type TitleDay = { carries_conditioning_finisher?: boolean }

const STRENGTH_BLOCKS = new Set(['push', 'pull', 'lower_body', 'lower_strength', 'upper_strength'])
const LOWER_BLOCKS = new Set(['lower_strength', 'lower_body'])

function patternLabel(pattern: string | null | undefined): string | null {
  if (!pattern) return null
  if (pattern === 'knee_dominant') return 'Kniebeuge'
  if (pattern === 'hinge') return 'Hüftzug'
  if (pattern.startsWith('pull')) return 'Ziehen'
  if (pattern.startsWith('push')) return 'Drücken'
  return null
}

/** Muster eines Kraftblocks: beim schweren Block nur das schwere, sonst alle (Reihenfolge wie geplant). */
function blockPatternLabels(block: TitleBlock): string[] {
  const heavy = block.emphasis === 'heavy'
  const fromPatterns = (block.patterns ?? [])
    .filter((p) => !heavy || p.emphasis === 'heavy')
    .map((p) => patternLabel(p.pattern))
  const labels = [...new Set(fromPatterns.filter((l): l is string => l !== null))]
  if (labels.length > 0) return labels
  // Legacy-Blöcke (Alt-Pläne): Variante bzw. Blocktyp
  const legacy = patternLabel(block.variant) ?? patternLabel(block.block_type)
  return legacy ? [legacy] : []
}

export function trainingSessionTitle(blocks: TitleBlock[], _day: TitleDay): string {
  // Säulen-Lead (Spec 2026-10-10 §3.1): führt Plyo die Session, führt es den Titel.
  if (blocks.some((b) => b.block_type === 'plyo' && b.emphasis === 'heavy')) return 'Schwerpunkt Sprungkraft'

  const strength = blocks.filter((b) => STRENGTH_BLOCKS.has(b.block_type))
  const heavy = strength.filter((b) => b.emphasis === 'heavy')

  // Doppel-heavy-Tag (§3.3): Lead UND Begleitblock schwer.
  if (heavy.length >= 2) return 'Schwerpunkt Ganzkörper'
  if (heavy.length === 1) {
    return LOWER_BLOCKS.has(heavy[0].block_type) ? 'Schwerpunkt Beine' : 'Schwerpunkt Oberkörper'
  }
  // Kein heavy Lead (z. B. §1.6.1-gedämpfter Tag)
  if (strength.length > 0) return 'Lockerer Tag'
  return 'Ganzkörper'
}

/**
 * Unterzeile: die Bausteine in Session-Reihenfolge, z. B.
 * „Sprünge · Hüftzug schwer · Drücken + Ziehen · Rumpf". Warm-up, Cool-down und
 * Ergänzungen sind immer dabei und bleiben ungenannt. Ersetzt die frühere
 * LLM-Beschreibung (Jargon, teils Englisch, für die App nicht übersetzbar).
 */
/** MD-1 (v3, 18.12.): feste Beschreibung statt der Bausteine. */
export const MATCH_PREP_DESCRIPTION = 'Spielvorbereitung: kurz und locker, damit du morgen frisch bist.'

export function trainingSessionDescription(blocks: TitleBlock[], opts: { conditioning: boolean }): string {
  const parts: string[] = []
  for (const b of blocks) {
    const heavy = b.emphasis === 'heavy'
    if (b.block_type === 'plyo') parts.push(heavy ? 'Sprünge schwer' : 'Sprünge')
    else if (STRENGTH_BLOCKS.has(b.block_type)) {
      const labels = blockPatternLabels(b)
      const label = labels.length > 0 ? labels.join(' + ') : (LOWER_BLOCKS.has(b.block_type) ? 'Beine' : 'Oberkörper')
      parts.push(heavy ? `${label} schwer` : label)
    } else if (b.block_type === 'core') parts.push('Rumpf')
  }
  if (opts.conditioning) parts.push('Kondition')
  return [...new Set(parts)].join(' · ')
}
