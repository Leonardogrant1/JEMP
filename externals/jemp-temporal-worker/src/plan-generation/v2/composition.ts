// Session-Composition-Rework (Spec 2026-10-09 §1). Pure, deterministisch:
// plant die Woche als Ganzes — ein Primary pro Session (Kraft-Rotation),
// Fokus-Blöcke nach Wochen-Budget, Core als Standard-Block.

import { applyMatchDayRules } from './match-day'
import type { PillarLevels, PillarSlug, PlacedDay, PlannedWorkoutBlock } from '../week-layout'
import { COMPACT_SESSION_THRESHOLD_MINUTES, contentBlockCount, estimateMinutes } from '../week-layout-constants'
import { balanceStrengthWeek, type PullRatio } from './strength-balance'

/** Fokus-Säulen, die Content-Blöcke INNERHALB einer Training-Session erzeugen.
 *  sprints/cod/mobility werden vom Week-Layout als eigene Session-Typen platziert.
 *  conditioning läuft über den bestehenden carries_conditioning_finisher-
 *  Mechanismus (placeWeek), nicht über composeWeek — daher hier nicht gelistet. */
const CONTENT_FOCUS_PILLARS: PillarSlug[] = ['lower_body_plyometrics', 'upper_body_plyometrics']
const PLYO_PILLARS: PillarSlug[] = ['lower_body_plyometrics', 'upper_body_plyometrics']

const sumValues = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0)

/** §1.4: Säulen-Level → Blöcke/Woche (linear 1/2/3), min 1 je gesetzter Säule,
 *  proportionaler Clamp auf freeSlots (niedrigste Level zuerst gekürzt),
 *  Plyo −1 bei vorhandener Speed-Session (ZNS-Schutz, min 1). */
export function focusBlockBudget(
  pillarLevels: PillarLevels,
  freeSlots: number,
  hasSpeedSession: boolean,
): Partial<Record<PillarSlug, number>> {
  const desired: Partial<Record<PillarSlug, number>> = {}
  for (const p of CONTENT_FOCUS_PILLARS) {
    const level = pillarLevels[p] ?? 0
    if (level <= 0) continue
    const want = PLYO_PILLARS.includes(p) && hasSpeedSession ? Math.max(1, level - 1) : level
    desired[p] = want
  }

  if (sumValues(desired) <= freeSlots) return desired

  // Clamp: Säulen nach Level absteigend (Schwerpunkt zuerst), Tiebreak feste Reihenfolge.
  const byLevel = (Object.keys(desired) as PillarSlug[]).sort((a, b) =>
    ((pillarLevels[b] ?? 0) - (pillarLevels[a] ?? 0)) ||
    (CONTENT_FOCUS_PILLARS.indexOf(a) - CONTENT_FOCUS_PILLARS.indexOf(b)))

  const result: Partial<Record<PillarSlug, number>> = {}
  let remaining = freeSlots
  // A: min-1 je Säule, höchste Level zuerst (bei Budget < Säulenzahl fallen niedrigste raus).
  for (const p of byLevel) {
    if (remaining <= 0) break
    result[p] = 1
    remaining -= 1
  }
  // B: Rest nach Level absteigend bis zum Wunsch auffüllen.
  for (const p of byLevel) {
    if (remaining <= 0) break
    const current = result[p]
    if (current == null) continue
    const canAdd = Math.min((desired[p] ?? 0) - current, remaining)
    if (canAdd > 0) { result[p] = current + canAdd; remaining -= canAdd }
  }
  return result
}

// Lead-Rotation (Spec 2026-10-10 §2): lower ↔ upper; die Kraftmuster leben
// als Pattern-Anforderungen IM Block, nicht mehr als eigene Block-Typen.
const STRENGTH_LEAD_ROTATION = ['lower_strength', 'upper_strength'] as const
// Pro Tag eine vertikale + eine horizontale Achse (wie das alte coarse-Pairing).
const upperAxes = (i: number): { push: string; pull: string } =>
  i % 2 === 0 ? { push: 'push_vertical', pull: 'pull_horizontal' } : { push: 'push_horizontal', pull: 'pull_vertical' }

// ── Spielfenster-Schutz (Spec 31.10., Survey-Befund: Back Squat 5×3–5 am
// Vorspieltag). Pro Sportgruppe konfigurierbar, welche Regionen im Fenster vor
// einem Spiel nicht heavy sein dürfen; Default für unbekannte Gruppen: Lower.
export type GameProtection = {
  taboo_regions: Array<'lower_strength' | 'upper_strength'>
  /** Fenster in Tagen VOR dem Spiel (forward): heavy verboten bei gameFwd < window_days. */
  window_days: number
}
export const DEFAULT_GAME_PROTECTION: GameProtection = { taboo_regions: ['lower_strength'], window_days: 3 }
export const GAME_PROTECTION_BY_SPORT_GROUP: Record<string, Partial<GameProtection>> = {
  // Kampfsport: Schlag-/Wurfbelastung — auch Upper darf im Kampf-Fenster nicht heavy sein.
  combat_sports: { taboo_regions: ['lower_strength', 'upper_strength'] },
}
export function gameProtectionFor(sportGroup?: string | null): GameProtection {
  return { ...DEFAULT_GAME_PROTECTION, ...(sportGroup ? GAME_PROTECTION_BY_SPORT_GROUP[sportGroup] : undefined) }
}

const circFwd = (from: number, to: number) => ((to - from) % 7 + 7) % 7
const calDist = (a: number, b: number) => { const f = circFwd(a, b); return Math.min(f, 7 - f) }

type LeadAssignment = { leads: string[]; demoted: Set<number> }

/** Bisherige Lead-Zuweisung (Rotation + heavy_lower-Swap + 48h-Flip/Demote) —
 *  unverändert der Pfad für Wochen OHNE Spieltage (Regressions-Garantie). */
function legacyLeadAssignment(days: PlacedDay[], heavyIdx: number): LeadAssignment {
  const leads: string[] = days.map((_, i) => STRENGTH_LEAD_ROTATION[i % 2])
  if (heavyIdx !== -1 && leads[heavyIdx] !== 'lower_strength') {
    // Review 10.10.: der KALENDARISCH NÄCHSTE Lower-Slot tauscht — der erste
    // in Index-Reihenfolge ließ zwei schwere Beintage auf Nachbartagen zurück
    // (Do/Sa/So, Beintag Sa → Upper,Lower,Lower).
    const lowerIdx = leads
      .map((l, i) => (l === 'lower_strength' ? i : -1)).filter((i) => i !== -1)
      .sort((a, b) => calDist(days[a].day_of_week, days[heavyIdx].day_of_week) - calDist(days[b].day_of_week, days[heavyIdx].day_of_week))[0]
    if (lowerIdx !== undefined) { leads[lowerIdx] = leads[heavyIdx]; leads[heavyIdx] = 'lower_strength' }
  }

  // Expliziter 48h-Check (Review 10.10.): nie dieselbe Region an kalendarisch
  // benachbarten Tagen heavy — zirkulär, weil das Wochen-Template sich
  // wiederholt (So→Mo zählt). Auflösung: benachbarten Nicht-Beintag-Lead zur
  // anderen Region flippen; erzeugt jeder Flip eine neue Verletzung, wird der
  // Lead stattdessen auf 'normal' demotiert (Erhaltungsdosis schlägt 48h-Bruch).
  const demoted = new Set<number>()
  const findAdjacentSame = (ls: string[]): [number, number] | null => {
    for (let i = 0; i < days.length; i++) {
      for (let j = i + 1; j < days.length; j++) {
        if (demoted.has(i) || demoted.has(j)) continue
        if (ls[i] === ls[j] && calDist(days[i].day_of_week, days[j].day_of_week) <= 1) return [i, j]
      }
    }
    return null
  }
  for (let guard = 0; guard < days.length; guard++) {
    const pair = findAdjacentSame(leads)
    if (!pair) break
    const offender = pair[1] === heavyIdx ? pair[0] : pair[1]
    const flipped = [...leads]
    flipped[offender] = leads[offender] === 'lower_strength' ? 'upper_strength' : 'lower_strength'
    if (findAdjacentSame(flipped) === null) leads[offender] = flipped[offender]
    else demoted.add(offender)
  }
  return { leads, demoted }
}

/** Game-aware Lead-Zuweisung (Spec 31.10.): probiert alle 2^n Zuweisungen durch.
 *  Harte Regeln: 48h (gleiche Region nie heavy an Nachbartagen) und Tabu-Region
 *  nie heavy im Spielfenster. Keine legale Variante → beste nehmen, betroffene
 *  Leads auf Erhaltungsdosis demoten. Bewertung: (a) schwere Reize maximieren,
 *  dann Regional-Balance wie Baseline, heavy_lower-Alignment, (b) Abstand des
 *  spielnächsten schweren Tabu-Tags maximieren, (c) nah am bisherigen Wechsel. */
function gameAwareLeadAssignment(
  days: PlacedDay[], heavyIdx: number, gameDays: number[],
  protection: GameProtection, baseline: string[], notes: string[],
  /** v3 (18.12.): MD-1 trägt keinen schweren Lead, egal welche Region (match-day.ts). */
  restBeforeGame = false,
): LeadAssignment {
  const n = days.length
  const fwd = (d: number) => Math.min(...gameDays.map((g) => circFwd(d, g)))
  const isTaboo = (lead: string) => (protection.taboo_regions as string[]).includes(lead)
  const inWindow = (d: number) => fwd(d) < protection.window_days
  const baselineLower = baseline.filter((l) => l === 'lower_strength').length

  const less = (a: number[], b: number[]) => {
    for (let i = 0; i < a.length; i++) { if (a[i] !== b[i]) return a[i] < b[i] }
    return false
  }
  let best: { leads: string[]; demoted: Set<number>; score: number[] } | null = null
  for (let mask = 0; mask < (1 << n); mask++) {
    const leads = days.map((_, i) => (((mask >> i) & 1) ? 'upper_strength' : 'lower_strength'))
    // Zwingende Demotes: schwere Tabu-Leads im Spielfenster.
    const demoted = new Set<number>()
    leads.forEach((l, i) => {
      if ((isTaboo(l) && inWindow(days[i].day_of_week)) || (restBeforeGame && fwd(days[i].day_of_week) === 1)) demoted.add(i)
    })
    // v3 (18.12.): in Spielwochen höchstens ein schwerer Unterkörper-Tag — der spielfernste.
    if (restBeforeGame) {
      const lowerHeavy = leads.map((l, i) => i).filter((i) => leads[i] === 'lower_strength' && !demoted.has(i))
        .sort((a, b) => fwd(days[b].day_of_week) - fwd(days[a].day_of_week) || a - b)
      for (const i of lowerHeavy.slice(1)) demoted.add(i)
    }
    // 48h-Verstöße unter den verbleibenden heavies: den spielnäheren Tag
    // demoten (nie den heavy_lower-Tag, wenn vermeidbar).
    for (let guard = 0; guard < n; guard++) {
      let pair: [number, number] | null = null
      outer: for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        if (demoted.has(i) || demoted.has(j)) continue
        if (leads[i] === leads[j] && calDist(days[i].day_of_week, days[j].day_of_week) <= 1) { pair = [i, j]; break outer }
      }
      if (!pair) break
      const [i, j] = pair
      const pick = i === heavyIdx ? j : j === heavyIdx ? i
        : fwd(days[i].day_of_week) < fwd(days[j].day_of_week) ? i : j
      demoted.add(pick)
    }

    const heavyTotal = n - demoted.size
    const heavyLower = leads.filter((l, i) => l === 'lower_strength' && !demoted.has(i)).length
    const tabooDists = leads.flatMap((l, i) => (isTaboo(l) && !demoted.has(i)) ? [fwd(days[i].day_of_week)] : [])
    const minTabooDist = tabooDists.length ? Math.min(...tabooDists) : 7
    const score = [
      -heavyTotal,                            // (a) schwere Reize max (= Demotes min)
      Math.abs(heavyLower - baselineLower),   // Regional-Balance: zwei Beintage bleiben zwei
      heavyIdx !== -1 && leads[heavyIdx] !== 'lower_strength' ? 1 : 0, // heavy_lower-Alignment
      -minTabooDist,                          // (b) spielnächster schwerer Tabu-Tag so fern wie möglich
      leads.reduce((s, l, i) => s + (l === baseline[i] ? 0 : 1), 0),   // (c) Stabilität zur Baseline
      mask,                                   // Determinismus
    ]
    if (!best || less(score, best.score)) best = { leads, demoted, score }
  }

  const { leads, demoted } = best!
  for (const i of [...demoted].sort((a, b) => a - b)) {
    const region = leads[i] === 'lower_strength' ? 'Lower' : 'Upper'
    notes.push(`Spielfenster: ${region}-Lead Tag ${days[i].day_of_week} auf Erhaltungsdosis — keine legale Lead-Anordnung (Spielfenster/48h)`)
  }
  // Punkt 4 (trainerseitige Entscheidung, kein Eingriff): zwei schwere Tabu-
  // Tage im 48h-Abstand vor einem Spiel nur flaggen.
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (demoted.has(i) || demoted.has(j) || leads[i] !== leads[j] || !isTaboo(leads[i])) continue
    if (calDist(days[i].day_of_week, days[j].day_of_week) === 2) {
      const region = leads[i] === 'lower_strength' ? 'Lower' : 'Upper'
      notes.push(`Hinweis: schwere ${region}-Tage ${days[i].day_of_week} + ${days[j].day_of_week} liegen im 48h-Abstand vor dem Spiel — Inhalt unverändert (trainerseitige Entscheidung)`)
    }
  }
  return { leads, demoted }
}

/** §1.1–1.7: komponiert pro Trainingstag die Blockliste (inkl. warmup/cooldown). */
export function composeWeek(input: {
  trainingDays: PlacedDay[]
  pillarLevels: PillarLevels
  hasSpeedSession: boolean
  /** Für den Erholungs-Guard des Doppel-heavy-Tags (§3.3) — high dämpft ihn weg. */
  loadProfile?: 'low' | 'medium' | 'high'
  /** Spiel-/Turniertage (day_of_week) für den Spielfenster-Schutz; leer/fehlt = alter Pfad. */
  gameDays?: number[]
  /** Tabu-Regionen + Fenster; Default: Lower, 3 Tage. Auflösung pro Sportgruppe via gameProtectionFor. */
  gameProtection?: GameProtection
  /** Collector für Hinweise (Demotes, 48h-Flag) — landet in den Layout-Notes. */
  notes?: string[]
  /** Kraftmuster-Balance je Woche (nur v3, s. strength-balance.ts); fehlt = v2 unverändert. */
  strengthBalance?: { pullRatio: PullRatio }
  /** Spieltags-Regeln MD-1/MD-2 (nur v3, match-day.ts) vor der Muster-Balance. */
  matchDayRules?: boolean
}): Map<number, PlannedWorkoutBlock[]> {
  const days = [...input.trainingDays].sort((a, b) => a.day_of_week - b.day_of_week)
  const n = days.length
  if (n === 0) return new Map()
  const gameDays = input.gameDays ?? []
  const protection = input.gameProtection ?? DEFAULT_GAME_PROTECTION
  const notes = input.notes ?? []
  const gameFwd = (d: number) => gameDays.length === 0 ? Infinity : Math.min(...gameDays.map((g) => circFwd(d, g)))
  const tabooInWindow = (region: string, dow: number) =>
    gameDays.length > 0 && (protection.taboo_regions as string[]).includes(region) && gameFwd(dow) < protection.window_days

  // ── 1. Lead-Zuweisung (Spec 2026-10-10 §2.1 + Spielfenster 31.10.): ohne
  // Spieltage die bisherige Rotation (eine Wahrheit für den schweren Beintag,
  // E2E-Befund Task 12 bleibt gültig); mit Spieltagen Durchprobieren aller
  // Zuweisungen — Platzierung vor Abschwächung, Demote nur als Fallback.
  const heavyIdx = days.findIndex((d) => d.heavy_lower)
  const { leads, demoted: demotedLeads } = gameDays.length === 0
    ? legacyLeadAssignment(days, heavyIdx)
    : gameAwareLeadAssignment(days, heavyIdx, gameDays, protection, legacyLeadAssignment(days, heavyIdx).leads, notes, !!input.matchDayRules)

  // Alternierungs-Zähler PRO ROLLE (Review 10.10.): Lead und Begleit zählen
  // getrennt — sonst frisst der Begleitblock den Lead-Slot und ein Muster ist
  // 4 Wochen lang nie heavy. Biases bei nur einem Lead pro Region/Woche:
  // hinge-heavy (hintere Kette) und pull-heavy (Schulterbalance) zuerst (§1.2).
  const strengthLevel = input.pillarLevels.strength ?? 0
  let lowerLeadCount = 0
  const nextLowerLeadPattern = () => (lowerLeadCount++ % 2 === 0 ? 'hinge' : 'knee_dominant')
  let lowerCompanionCount = 0
  const nextLowerCompanionPattern = () => (lowerCompanionCount++ % 2 === 0 ? 'knee_dominant' : 'hinge')
  let upperLeadCount = 0

  const leadBlocks: PlannedWorkoutBlock[] = []
  const companionBlocks: PlannedWorkoutBlock[] = []
  days.forEach((day, i) => {
    const axes = upperAxes(i)
    const compact = day.minutes <= COMPACT_SESSION_THRESHOLD_MINUTES
    // 48h-Demote (letzte Instanz des Checks oben): Lead bleibt, aber als
    // Erhaltungsdosis — kein zweiter schwerer Reiz derselben Region <48h.
    const leadEmphasis: 'heavy' | 'normal' = demotedLeads.has(i) ? 'normal' : 'heavy'
    if (leads[i] === 'lower_strength') {
      // Zweites Unterkörper-Muster als normal (03.12.): nach schwerem Hinge
      // eine Knie-Übung und umgekehrt — vorher bestand der Block aus der
      // Hauptübung allein. Kompakt nur ab Kraft-Level 2 (wie der Begleit-Upper);
      // bei zwei oder mehr Spielen pro Woche bleibt es bei der Hauptübung.
      const leadPattern = nextLowerLeadPattern()
      const withSecond = gameDays.length < 2 && (!compact || strengthLevel >= 2)
      leadBlocks.push({
        block_type: 'lower_strength', variant: null, emphasis: leadEmphasis, role: 'lead',
        patterns: [
          { pattern: leadPattern, emphasis: leadEmphasis },
          ...(withSecond ? [{ pattern: leadPattern === 'hinge' ? 'knee_dominant' : 'hinge', emphasis: 'normal' as const }] : []),
        ],
      } as PlannedWorkoutBlock)
      companionBlocks.push({
        block_type: 'upper_strength', variant: null, emphasis: 'normal', role: 'companion',
        // Begleit-Upper: Push+Pull als Antagonisten-Paar; Kompakt: nur Pull (§2.2).
        // Kraft-Level ≥2 (§3.3): Kraft weicht nie — auch kompakt bleibt das Paar.
        patterns: compact && strengthLevel < 2 ? [{ pattern: axes.pull, emphasis: 'normal' }]
          : [{ pattern: axes.push, emphasis: 'normal' }, { pattern: axes.pull, emphasis: 'normal' }],
      } as PlannedWorkoutBlock)
    } else {
      const pullHeavy = upperLeadCount++ % 2 === 0 // §1.2: beginnt Pull-heavy
      leadBlocks.push({
        block_type: 'upper_strength', variant: null, emphasis: leadEmphasis, role: 'lead',
        patterns: [
          { pattern: axes.push, emphasis: leadEmphasis === 'normal' ? 'normal' : (pullHeavy ? 'normal' : 'heavy') },
          { pattern: axes.pull, emphasis: leadEmphasis === 'normal' ? 'normal' : (pullHeavy ? 'heavy' : 'normal') },
        ],
      } as PlannedWorkoutBlock)
      companionBlocks.push({ block_type: 'lower_strength', variant: null, emphasis: 'normal', role: 'companion', patterns: [{ pattern: nextLowerCompanionPattern(), emphasis: 'normal' }] } as PlannedWorkoutBlock)
    }
  })

  // ── 3. Core-Tage: 2–3× pro Woche, Ebene rotiert (§1.5/§1.7) ──────────────
  // transverse zuerst (die am meisten vernachlässigte, sportrelevanteste Ebene),
  // dann sagittal, dritter Tag generisch (LLM wählt — fängt frontal mit ab).
  // Sport-spezifischer Mix bleibt Post-v1 (Spec §4); dünne Varianten-Pools
  // fallen in buildBlockPools auf den ungefilterten Core-Pool zurück.
  const CORE_VARIANT_ROTATION: (string | null)[] = ['transverse', 'sagittal', null]
  // Slot-Hierarchie (QA 18.10.): Kraft → Fokus-Min-1 (Level ≥ 2) → Core → Rest.
  // Vorher reservierte Core seine Slots VOR dem Fokus-Budget — bei 3×30-min-
  // Wochen verdrängte das Fokus-Plyo komplett, und die Core-Blöcke fielen
  // anschließend selbst dem Minuten-Clamp zum Opfer. Bei ≥45-min-Wochen ändert
  // sich nichts (genug Slots für beides).
  const totalContentSlots = days.reduce((s, d) => s + contentBlockCount(d.minutes), 0)
  const slotsAfterStrength = Math.max(0, totalContentSlots - 2 * n /* primaries + komplemente */)
  const focusMinWanted = CONTENT_FOCUS_PILLARS.filter((p) => (input.pillarLevels[p] ?? 0) >= 2).length
  const coreCount = Math.min(n, 3, Math.max(0, slotsAfterStrength - focusMinWanted))
  const coreVariantByDay = new Map<number, string | null>()
  days.slice(0, coreCount).forEach((d, i) => coreVariantByDay.set(d.day_of_week, CORE_VARIANT_ROTATION[i % 3]))
  const coreDays = new Set(coreVariantByDay.keys())

  // ── 4. Fokus-Budget (§1.4) + Verteilung auf Tage ──────────────────────────
  const freeSlots = Math.max(0, slotsAfterStrength - coreCount)
  const budget = focusBlockBudget(input.pillarLevels, freeSlots, input.hasSpeedSession)

  // Fokus-Block-Instanzen verteilen (max 1 je Typ pro Tag), nach Tages-Präferenz
  // (§1.6.1): lower-Plyo bevorzugt auf Lower-Primary-Tage (Potenzierung),
  // upper-Plyo bevorzugt WEG von Push-Primary-Tagen (ZNS-Schutz Oberkörper).
  const plyoLowerAssigned = new Set<number>()
  const plyoUpperAssigned = new Set<number>()
  const isLowerPrimary = (i: number) => leads[i] === 'lower_strength'
  // "Push-Primary" heißt jetzt: Upper-Lead mit heavy Push-Pattern (§2.3).
  const isPushPrimary = (i: number) => leads[i] === 'upper_strength'
    && (leadBlocks[i].patterns ?? []).some((p) => p.pattern.startsWith('push') && p.emphasis === 'heavy')
  const idxByPreference = (prefer: (i: number) => boolean) =>
    days.map((_, i) => i).sort((a, b) => (prefer(a) ? 0 : 1) - (prefer(b) ? 0 : 1))
  const distribute = (count: number, target: Set<number>, order: number[]) => {
    let placed = 0
    for (const i of order) {
      if (placed >= count) break
      const dow = days[i].day_of_week
      if (!target.has(dow)) { target.add(dow); placed++ }
    }
  }
  // Slack-Check (QA 18.10. Follow-up): bevorzugt Tage, auf denen der Plyo-Block
  // ins Minutenbudget passt — die fachliche Präferenz bleibt Tiebreak. Passt er
  // nirgends, greift die bisherige Reihenfolge (transparenter Drop im Minuten-
  // Clamp statt stiller Fehlplatzierung auf dem vollsten Tag).
  const plyoFitsOnDay = (i: number): boolean => {
    const day = days[i]
    const committed: PlannedWorkoutBlock[] = [
      { block_type: 'warmup' } as PlannedWorkoutBlock,
      leadBlocks[i], companionBlocks[i],
      { block_type: 'cooldown' } as PlannedWorkoutBlock,
      { block_type: 'plyo' } as PlannedWorkoutBlock,
    ]
    if (coreDays.has(day.day_of_week)) committed.push({ block_type: 'core' } as PlannedWorkoutBlock)
    const compact = day.minutes <= COMPACT_SESSION_THRESHOLD_MINUTES
    return estimateMinutes(committed, day.dose ?? 'normal', !!day.carries_sprint_block, !!day.carries_conditioning_finisher, compact) <= day.minutes
  }
  const preferFitting = (order: number[]) =>
    [...order].sort((a, b) => (plyoFitsOnDay(a) ? 0 : 1) - (plyoFitsOnDay(b) ? 0 : 1))

  distribute(budget.lower_body_plyometrics ?? 0, plyoLowerAssigned, preferFitting(idxByPreference(isLowerPrimary)))
  // upper-Plyo: Tage ohne lower-Plyo (max 1 Plyo-Block/Session, E2E-Befund) und
  // ohne Push-Primary zuerst; Push-Tage als Fallback. Reicht es nicht, wird ein
  // lower-Tag zu upper umgewidmet — die geclampte upper-Säule geht nie verloren.
  const upperOrder = days.map((_, i) => i)
    .filter((i) => !plyoLowerAssigned.has(days[i].day_of_week))
    .sort((a, b) => (isPushPrimary(a) ? 1 : 0) - (isPushPrimary(b) ? 1 : 0))
  distribute(budget.upper_body_plyometrics ?? 0, plyoUpperAssigned, preferFitting(upperOrder))
  // Min-1-Garantie, nicht Voll-Budget (Fix 10.10.): vorher räumte Upper bei
  // Level 3 ALLE Lower-Tage leer — gewollt war nur "Säule geht nie verloren".
  if ((budget.upper_body_plyometrics ?? 0) > 0 && plyoUpperAssigned.size === 0) {
    const dow = [...plyoLowerAssigned].reverse()[0]
    if (dow !== undefined) { plyoLowerAssigned.delete(dow); plyoUpperAssigned.add(dow) }
  }

  // ── 4b. Säulen-Lead (Spec §3.1, Review 10.10.): Plyo Level 3 führt max. 1
  // Session — auf dem Lead-Tag der EIGENEN Region (Contrast: die Region tauscht
  // heavy Kraft gegen heavy Explosiv), nie bei n=1. lower vor upper.
  // Verschiebt höchstens EINE Zuweisung, reduziert nie die Plyo-Menge.
  let plyoLeadDow: number | null = null
  if (n >= 2) {
    const leadPillar = (['lower_body_plyometrics', 'upper_body_plyometrics'] as PillarSlug[])
      .find((p) => (input.pillarLevels[p] ?? 0) === 3)
    if (leadPillar) {
      const ownLead = leadPillar === 'lower_body_plyometrics' ? 'lower_strength' : 'upper_strength'
      const assigned = leadPillar === 'lower_body_plyometrics' ? plyoLowerAssigned : plyoUpperAssigned
      const other = leadPillar === 'lower_body_plyometrics' ? plyoUpperAssigned : plyoLowerAssigned
      const candidates = days
        .map((d, i) => ({ d, i }))
        .filter(({ i }) => leads[i] === ownLead)
        // Spielfenster (31.10.): heavy Plyo einer Tabu-Region nie spielnah —
        // ohne legalen Tag entfällt der Säulen-Lead diese Woche (Blöcke bleiben light).
        .filter(({ d }) => !tabooInWindow(ownLead, d.day_of_week))
        // v3-Spielwoche (18.12.): nie den einzigen schweren Beintag — Kraft geht vor,
        // ohne anderen Tag entfällt der Säulen-Lead diese Woche.
        .filter(({ i }) => !(input.matchDayRules && gameDays.length > 0 && ownLead === 'lower_strength' && !demotedLeads.has(i)
          && leads.filter((l, j) => l === 'lower_strength' && !demotedLeads.has(j)).length === 1))
        // v3-Spielwoche (18.12.): zuerst ein Lead-Tag, der ohnehin nicht schwer ist —
        // sonst nimmt der Plyo-Lead den einzigen schweren Beintag der Woche.
        // Dann Tage, die den Plyo-Block der Säule ohnehin tragen.
        .sort((a, b) => (input.matchDayRules && gameDays.length > 0 ? (demotedLeads.has(a.i) ? 0 : 1) - (demotedLeads.has(b.i) ? 0 : 1) : 0)
          || (assigned.has(a.d.day_of_week) ? 0 : 1) - (assigned.has(b.d.day_of_week) ? 0 : 1) || a.d.day_of_week - b.d.day_of_week)
      const chosen = candidates[0]
      if (chosen && assigned.size > 0) {
        plyoLeadDow = chosen.d.day_of_week
        if (!assigned.has(plyoLeadDow)) {
          // Genau EINE Zuweisung umziehen (höchster dow zuerst — deterministisch),
          // Rest bleibt unangetastet (Review: kein Wipe).
          const moved = [...assigned].sort((a, b) => b - a)[0]
          assigned.delete(moved)
          assigned.add(plyoLeadDow)
          // max 1 Plyo-Block pro Session: belegt die ANDERE Säule den Lead-Tag,
          // zieht sie auf den freigewordenen Tag um.
          if (other.has(plyoLeadDow)) { other.delete(plyoLeadDow); other.add(moved) }
        }
        leadBlocks[chosen.i].emphasis = 'normal' // Kraft-Lead → Erhaltungsdosis
        leadBlocks[chosen.i].patterns = leadBlocks[chosen.i].patterns!.map((p) => ({ ...p, emphasis: 'normal' as const }))
      }
    }
  }

  // ── 4c. Doppel-heavy-Tag (§3.3): Kraft Level 3 macht an EINEM Tag auch den
  // Begleit-Kraftblock heavy. Erholungs-Guard: entfällt bei high Load komplett
  // (wie die Conditioning-Dämpfung §2.2). Nie auf dem Plyo-Säulen-Lead-Tag,
  // und nie neben einem Tag, dessen Lead dieselbe Region heavy trainiert —
  // der 48h-Check gilt für ALLE heavy Kraftblöcke.
  if (strengthLevel === 3 && input.loadProfile !== 'high') {
    const candidates = days.map((_, i) => i).filter((i) => {
      if (days[i].day_of_week === plyoLeadDow || demotedLeads.has(i)) return false
      const companionRegion = companionBlocks[i].block_type
      // Spielfenster (31.10.): auch der heavy Begleitblock darf keine Tabu-Region spielnah laden.
      if (tabooInWindow(companionRegion, days[i].day_of_week)) return false
      // v3-Spielwoche (18.12.): kein zweiter schwerer Unterkörper über den Begleitblock.
      if (input.matchDayRules && gameDays.length > 0 && companionRegion === 'lower_strength'
        && leads.some((l, j) => l === 'lower_strength' && !demotedLeads.has(j))) return false
      return !days.some((d2, j) => j !== i && !demotedLeads.has(j)
        && leads[j] === companionRegion && calDist(d2.day_of_week, days[i].day_of_week) <= 1)
    })
    // Bevorzugt der Beintag (der klassische volle Krafttag), sonst erster legaler.
    const doubleIdx = candidates.sort((a, b) =>
      ((a === heavyIdx) ? 0 : 1) - ((b === heavyIdx) ? 0 : 1) || days[a].day_of_week - days[b].day_of_week)[0]
    if (doubleIdx !== undefined) {
      const companion = companionBlocks[doubleIdx]
      companion.emphasis = 'heavy'
      // Begleit-Upper: Pull-Seite heavy, Push solide (nicht drei Maximal-Lifts);
      // Begleit-Lower: sein eines Pattern heavy.
      companion.patterns = companion.patterns!.map((p) => ({
        ...p, emphasis: (companion.block_type === 'upper_strength' && p.pattern.startsWith('push')) ? 'normal' as const : 'heavy' as const,
      }))
    }
  }

  // §1.6.1 Deckel (übersetzt, §2.3): Tag mit Upper-Plyo UND Push-heavy im
  // Upper-Lead → Push-Pattern auf 'normal' dämpfen; bleibt kein heavy Pattern,
  // sinkt auch die Block-Emphasis (die Session hat dann keinen Kraft-Lead-Peak).
  days.forEach((d, i) => {
    if (!plyoUpperAssigned.has(d.day_of_week) || !isPushPrimary(i)) return
    leadBlocks[i].patterns = leadBlocks[i].patterns!.map((p) =>
      p.pattern.startsWith('push') ? { ...p, emphasis: 'normal' as const } : p)
    if (!leadBlocks[i].patterns!.some((p) => p.emphasis === 'heavy')) leadBlocks[i].emphasis = 'normal'
  })

  // ── 5. Pro Tag: Slots nach Priorität füllen, in Workout-Reihenfolge ordnen ─
  const result = new Map<number, PlannedWorkoutBlock[]>()
  days.forEach((day, i) => {
    const slots = contentBlockCount(day.minutes)
    const dow = day.day_of_week
    // Kandidaten in Auswahl-Priorität (wichtigstes zuerst).
    const ordered: PlannedWorkoutBlock[] = []
    // Säulen-Lead-Tag: Plyo heavy (4–5 Sätze, volle Pausen), sonst light-Akzent.
    const plyoEmphasis: 'heavy' | 'light' = dow === plyoLeadDow ? 'heavy' : 'light'
    const plyo = plyoLowerAssigned.has(dow)
      ? { block_type: 'plyo', variant: 'lower', emphasis: plyoEmphasis }
      : plyoUpperAssigned.has(dow)
        ? { block_type: 'plyo', variant: 'upper', emphasis: plyoEmphasis }
        : null
    const core = coreDays.has(dow)
      ? { block_type: 'core', variant: coreVariantByDay.get(dow) ?? null, emphasis: 'normal' as const }
      : null

    // Slot-Priorität (§2.2): Lead > Fokus (Plyo) > Begleit-Kraft > Core > Füller.
    // Der Begleitblock weicht den Fokus-Blöcken ZUERST — der Lead fällt nie.
    // Kraft-Level ≥2 (§3.3): Kraft weicht nie — Begleitblock rückt VOR den Fokus.
    const picks: PlannedWorkoutBlock[] = [leadBlocks[i]]
    if (strengthLevel >= 2) {
      picks.push(companionBlocks[i])
      if (plyo) picks.push(plyo as PlannedWorkoutBlock)
    } else {
      if (plyo) picks.push(plyo as PlannedWorkoutBlock)
      picks.push(companionBlocks[i])
    }
    if (core) picks.push(core as PlannedWorkoutBlock)
    picks.push({ block_type: 'accessory', variant: null, emphasis: 'light' } as PlannedWorkoutBlock)
    picks.push({ block_type: 'optional', variant: null, emphasis: 'light' } as PlannedWorkoutBlock)
    const selected = picks.slice(0, slots)

    // Workout-Reihenfolge: plyo (PAP vor dem Heben), Lead, Begleit, core, Füller.
    const inSelected = (bt: string) => selected.filter((b) => b.block_type === bt)
    ordered.push(...inSelected('plyo'))
    ordered.push(...selected.filter((b) => b === leadBlocks[i]))
    ordered.push(...selected.filter((b) => b === companionBlocks[i]))
    ordered.push(...inSelected('core'))
    ordered.push(...inSelected('accessory'))
    ordered.push(...inSelected('optional'))

    result.set(dow, [
      { block_type: 'warmup', variant: null, emphasis: 'normal' } as PlannedWorkoutBlock,
      ...ordered,
      { block_type: 'cooldown', variant: null, emphasis: 'normal' } as PlannedWorkoutBlock,
    ])
  })
  const ruled = input.matchDayRules ? applyMatchDayRules(result, gameDays, notes) : result
  return input.strengthBalance ? balanceStrengthWeek(days, ruled, input.strengthBalance.pullRatio) : ruled
}
