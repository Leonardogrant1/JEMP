// Kraftmuster-Balance je Woche (18.12., nur v3 — v2 ruft composeWeek ohne sie).
// Läuft nach der Block-Auswahl von composeWeek auf den tatsächlich gewählten Blöcken:
// - Unterkörper: Knie/Hinge innerhalb der Woche ausgleichen (Differenz ≤ 1); der
//   A/B-Tausch in v3/slots.ts bleibt Fallback für den Rest.
// - Oberkörper: ab 60 min jede Musterfamilie (Drücken, Ziehen) mind. 2× → alle
//   vier Muster; Ziehen mind. so oft wie Drücken (Gewicht 2, z. B. Klettern: 1,5×);
//   die Ebene (vertikal/horizontal) per Wochen-Zähler statt nach Tagesindex.
// Pure, ohne Mutation der Eingabe.
import type { PlacedDay, PlannedWorkoutBlock } from '../week-layout'

/** Ziehen : Drücken je Woche: min = Pflicht im Wochenaufbau, target/max = die
 *  leichten Ergänzungen beim Auffüllen (v3/fill.ts). Aus den Daten (18.12.):
 *  sport_priorities strength_balance/pull — 1 = mind. 1 : 1, Ziel 1 : 1,2;
 *  ab 2 = 1 : 1,5–2 (Klettern, Schwimmen). */
export type PullRatio = { min: number; target: number; max: number }
const DEFAULT_PULL_RATIO: PullRatio = { min: 1, target: 1.2, max: Infinity }
const PULL_HEAVY_RATIO: PullRatio = { min: 1.5, target: 2, max: 2 }
export const pullRatioForWeight = (weight: number): PullRatio =>
  weight >= 2 ? { ...PULL_HEAVY_RATIO } : { ...DEFAULT_PULL_RATIO }
/** Ab dieser Tagesdauer gehören alle vier Oberkörper-Muster in die Woche. */
export const ALL_UPPER_PATTERNS_MINUTES = 60
/** Ab dieser Tagesdauer je Woche Knie und Hinge einbeinig (wie v3/balance.ts). */
const SINGLE_LEG_MINUTES = 60

type Pattern = NonNullable<PlannedWorkoutBlock['patterns']>[number]
type Family = 'push' | 'pull'

const familyOf = (pattern: string): Family | null =>
  pattern.startsWith('push') ? 'push' : pattern.startsWith('pull') ? 'pull' : null

/** Ebene per Wochen-Zähler: die seltenere Ebene der Familie, bei Gleichstand
 *  Drücken vertikal und Ziehen horizontal (wie bisher am ersten Tag). */
function nextPlane(family: Family, counts: Map<string, number>): string {
  const [first, second] = family === 'push' ? ['push_vertical', 'push_horizontal'] : ['pull_horizontal', 'pull_vertical']
  return (counts.get(second) ?? 0) < (counts.get(first) ?? 0) ? second : first
}

export function balanceStrengthWeek(
  days: PlacedDay[],
  plan: Map<number, PlannedWorkoutBlock[]>,
  pullRatio: PullRatio,
): Map<number, PlannedWorkoutBlock[]> {
  const sorted = [...days].sort((a, b) => a.day_of_week - b.day_of_week)
  const out = new Map<number, PlannedWorkoutBlock[]>()
  for (const [dow, blocks] of plan) out.set(dow, blocks.map((b) => (b.patterns ? { ...b, patterns: b.patterns.map((p) => ({ ...p })) } : b)))
  const blocksOf = (type: string) => sorted.flatMap((d) =>
    (out.get(d.day_of_week) ?? []).filter((b) => b.block_type === type).map((block) => ({ day: d, block })))

  // ── Unterkörper: Knie/Hinge innerhalb der Woche ─────────────────────────
  const lower = blocksOf('lower_strength')
  const lowerCount = (p: string) => lower.flatMap(({ block }) => block.patterns ?? []).filter((x) => x.pattern === p).length
  for (let guard = 0; guard < lower.length; guard++) {
    const hinge = lowerCount('hinge')
    const knee = lowerCount('knee_dominant')
    if (Math.abs(hinge - knee) < 2) break
    const surplus = hinge > knee ? 'hinge' : 'knee_dominant'
    const singles = lower.filter(({ block }) => block.patterns?.length === 1 && block.patterns[0].pattern === surplus)
    // Normale zuerst; schwere nur, wenn das andere Muster ganz fehlt (wie der A/B-Tausch).
    const pick = singles.find(({ block }) => block.patterns![0].emphasis !== 'heavy')
      ?? (Math.min(hinge, knee) === 0 ? singles[0] : undefined)
    if (!pick) break
    pick.block.patterns = [{ ...pick.block.patterns![0], pattern: surplus === 'hinge' ? 'knee_dominant' : 'hinge' }]
  }
  // Ab 60 min braucht jedes Muster einen normalen Platz — der schwere bleibt
  // beidbeinig, einbeinig geht nur dort (v3/balance.ts). Fehlt er, tauscht ein
  // normaler Ein-Muster-Block des anderen Musters, wenn dieses einen behält.
  if (lower.some(({ day }) => day.minutes >= SINGLE_LEG_MINUTES)) {
    const normals = (p: string) => lower.flatMap(({ block }) => block.patterns ?? []).filter((x) => x.pattern === p && x.emphasis !== 'heavy').length
    for (const p of ['knee_dominant', 'hinge']) {
      const q = p === 'hinge' ? 'knee_dominant' : 'hinge'
      if (normals(p) > 0 || normals(q) < 2 || Math.abs(lowerCount(p) + 1 - (lowerCount(q) - 1)) > 1) continue
      const pick = lower.find(({ block }) => block.patterns?.length === 1 && block.patterns[0].pattern === q && block.patterns[0].emphasis !== 'heavy')
      if (pick) pick.block.patterns = [{ ...pick.block.patterns![0], pattern: p }]
    }
  }

  // ── Oberkörper ───────────────────────────────────────────────────────────
  const upper = blocksOf('upper_strength')
  const count = (family: Family) => upper.flatMap(({ block }) => block.patterns ?? []).filter((p) => familyOf(p.pattern) === family).length
  const add = (target: { block: PlannedWorkoutBlock }, family: Family) => {
    target.block.patterns = [...(target.block.patterns ?? []), { pattern: family === 'push' ? 'push_vertical' : 'pull_horizontal', emphasis: 'normal' } as Pattern]
  }
  const fewest = (of: typeof upper, family: Family) => [...of].sort((a, b) =>
    (a.block.patterns ?? []).filter((p) => familyOf(p.pattern) === family).length
    - (b.block.patterns ?? []).filter((p) => familyOf(p.pattern) === family).length)[0]

  // Ab 60 min: je Familie mind. 2 Muster, damit der Zähler beide Ebenen vergibt.
  const long = upper.filter(({ day }) => day.minutes >= ALL_UPPER_PATTERNS_MINUTES)
  if (long.length > 0) {
    for (const family of ['push', 'pull'] as Family[]) {
      while (count(family) < 2) add(fewest(long, family), family)
    }
  }
  // Ziehen : Drücken mindestens 1 : 1 (Gewicht 2: 1 : 1,5).
  const ratio = pullRatio.min
  const withPush = upper.filter(({ block }) => (block.patterns ?? []).some((p) => familyOf(p.pattern) === 'push'))
  while (withPush.length > 0 && count('pull') < Math.ceil(ratio * count('push'))) add(fewest(withPush, 'pull'), 'pull')

  // Ebenen per Wochen-Zähler.
  const planes = new Map<string, number>()
  for (const { block } of upper) {
    block.patterns = (block.patterns ?? []).map((p) => {
      const family = familyOf(p.pattern)
      if (!family) return p
      const pattern = nextPlane(family, planes)
      planes.set(pattern, (planes.get(pattern) ?? 0) + 1)
      return { ...p, pattern }
    })
  }
  return out
}
