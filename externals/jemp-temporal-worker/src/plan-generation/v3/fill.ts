// Generator v3: Einheiten nach Prioritäten auffüllen (18.12., Spec session-fill).
// Ziel 90–105 % der gewählten Zeit. Je Schritt bekommt der Bereich mit dem
// höchsten offenen Anteil (Gewicht ÷ (1 + schon ergänzt)) einen Schritt dazu,
// bis die Untergrenze erreicht ist oder nichts mehr passt. Reduzierte Tage
// (Spielwoche, Tag vor dem Spiel, kompakt) füllen nicht auf 90 % und bekommen
// keine Zusatzsätze — nur die Mindestzahl an Übungen gilt. Pure: die Schätzung
// (Auswahl + Dosierung + Dauer) kommt als Funktion von außen.
import { MD2_LOWER_MAX, md2LowerCount } from '../v2/match-day'
import type { WeekLayout } from '../week-layout'
import type { PullRatio } from '../v2/strength-balance'
import { DIMENSION_KEYS } from './priorities'
import { blocksForWeekBlock } from './slots'
import { SINGLE_LEG_MINUTES } from './balance'
import { MINI_PLYO_KINDS, type MiniPlyo, type PriorityDimension, type Slot, type WeekBlock } from './types'

export const FILL_RANGE = { min: 0.9, max: 1.05 }

/** Übungen im Hauptteil (ohne Warm-up/Cooldown) je Dauer (18.12.): 45 min (auch
 *  30) 6–8, 60 min 8–10, 90 min 10–12; Einsteiger immer 6–8. */
export function exerciseCountRange(minutes: number, beginner: boolean): { min: number; max: number } {
  if (beginner || minutes <= 45) return { min: 6, max: 8 }
  if (minutes <= 60) return { min: 8, max: 10 }
  return { min: 10, max: 12 }
}

/** Zusatzsätze je Einheit höchstens (Deckel je Übung in withExtraSets). */
const MAX_SET_BONUS = 2

/** Schätzung eines Standes: Minuten und Übungen im Hauptteil. Eine reine Zahl
 *  sind Minuten ohne Übungszahl (dann keine Anzahl-Regeln). */
export type DayEstimate = { minutes: number; exercises: number }

export type FillKind = 'technik' | 'plyo' | 'kraft' | 'accessory' | 'core' | 'mobility' | 'kondition' | 'kuer'

/** Gleichstand: diese Reihenfolge. */
const FILL_ORDER: FillKind[] = ['technik', 'plyo', 'kraft', 'accessory', 'core', 'mobility', 'kondition', 'kuer']

/** Obergrenzen je Einheit (Plyo und Kraft prüft applyStep selbst). */
const FILL_CAP = { accessory: 3, core: 3, mobility: 2, kondition: 1, kuer: 2 }

/** Einsteiger: diese Bereiche nur nachrangig (nach Technik → Mobility → Prophylaxe → Core). */
const BEGINNER_TAIL_WEIGHT = 0.5

/** Mini-Plyo am Oberkörper-Tag: höchstens so viele Übungen. */
const MINI_PLYO_MAX = 2

export type AddedBlock = { block_type: string; variant: string | null }

/** Was das Auffüllen an einem Tag (Wochen-Block + Tag) ergänzt hat. */
export type DayFill = {
  extraSlots: Slot[]
  /** Zusatzsätze (bis MAX_SET_BONUS) auf Kraft-Hauptübungen (schwer max. 5,
   *  normal max. 4), Core und Accessory (max. 4) — nie an reduzierten Tagen. */
  setBonus: number
  extraCooldown: number
  finisher: boolean
  addedBlocks: AddedBlock[]
  /** Leichte Kraft-Ergänzungen ohne Übung (`${blockType}:${pattern}`): nächstes Muster versuchen. */
  failedLight?: string[]
  /** Gestrichene Basis-Plätze (Einheit über 105 % bzw. über der Übungszahl, 18.12.). */
  removedSlots?: string[]
}

export const emptyDayFill = (): DayFill => ({ extraSlots: [], setBonus: 0, extraCooldown: 0, finisher: false, addedBlocks: [] })

export type DayFillContext = {
  beginner: boolean
  dayBeforeGame: boolean
  /** Reduzierte Tage (Spielwoche/Kompakt): keine Zusatzsätze, kein Auffüllen auf 90 %. */
  reduced: boolean
  /** Säulen-Level 0–3; plyo = die Säule des Plyo-Blocks am Tag (0 ohne Plyo-Block). */
  pillar: {
    plyo: number; strength: number; mobility: number; conditioning: number
    /** Plyo-Säule gesamt (max. Unter-/Oberkörper) für Mini-Plyo; ≥ strength → Mini-Plyo vor Zusatzsätzen (23.12.). */
    miniPlyo?: number
  }
  carriesFinisher: boolean
}

/** Gewichte der Bereiche an einem Tag (0/fehlend = nicht auffüllen). */
export function fillWeights(ctx: DayFillContext): Partial<Record<FillKind, number>> {
  // Tag vor dem Spiel: nur Mobility und Core.
  if (ctx.dayBeforeGame) return { mobility: 1, core: 1 }
  const kondition = ctx.pillar.conditioning >= 2 && !ctx.carriesFinisher ? ctx.pillar.conditioning : 0
  if (ctx.beginner) {
    // Keine Zusatzsätze; zuerst Technik, Mobility, Prophylaxe, Core.
    const tail = (w: number) => (w > 0 ? BEGINNER_TAIL_WEIGHT : 0)
    return { technik: 4, mobility: 3, accessory: 2, core: 1, plyo: tail(ctx.pillar.plyo), kondition: tail(kondition), kuer: BEGINNER_TAIL_WEIGHT }
  }
  return {
    plyo: ctx.pillar.plyo, kraft: ctx.pillar.strength, accessory: 1, core: 1,
    mobility: ctx.pillar.mobility, kondition, kuer: 1,
  }
}

/** Nächster Bereich: höchster offener Anteil, Gleichstand nach FILL_ORDER. */
export function nextFillKind(
  weights: Partial<Record<FillKind, number>>,
  added: Partial<Record<FillKind, number>>,
  blocked: Set<FillKind>,
): FillKind | null {
  let best: { kind: FillKind; share: number } | null = null
  for (const kind of FILL_ORDER) {
    const w = weights[kind] ?? 0
    if (w <= 0 || blocked.has(kind)) continue
    const share = w / (1 + (added[kind] ?? 0))
    if (best === null || share > best.share) best = { kind, share }
  }
  return best?.kind ?? null
}

/** Kontingent-Schlüssel eines Zusatz-Platzes: höchster offener Anteil über die
 *  Schlüssel mit Gewicht ≥ 1, Gleichstand nach Gewicht, dann alphabetisch. */
export function nextQuotaKey(
  weights: Record<string, number>,
  counts: Record<string, number>,
  exclude: Set<string> = new Set(),
): string | undefined {
  const keys = Object.keys(weights).filter((k) => weights[k] >= 1 && !exclude.has(k))
    .sort((a, b) => weights[b] - weights[a] || (a < b ? -1 : 1))
  let best: { key: string; share: number } | null = null
  for (const k of keys) {
    const share = weights[k] / (1 + (counts[k] ?? 0))
    if (best === null || share > best.share) best = { key: k, share }
  }
  return best?.key
}

/** Tag vor einem Spiel/Turnier (Sonntag → Montag). */
export const isDayBeforeGame = (dow: number, gameDays: number[]): boolean => gameDays.includes(dow === 7 ? 1 : dow + 1)

/** Leiter im Warm-up an Kraft-Tagen (18.12.): höchstens 2× je Woche, Tage mit
 *  Unterkörper-Plyo zuerst, nie an reinen Oberkörper-Tagen. */
export function ladderWarmupDays(
  days: Array<{ dow: number; lowerPlyo: boolean; lowerStrength: boolean }>,
  max = 2,
): Set<number> {
  return new Set(days
    .filter((d) => d.lowerPlyo || d.lowerStrength)
    .sort((a, b) => Number(b.lowerPlyo) - Number(a.lowerPlyo) || a.dow - b.dow)
    .slice(0, max)
    .map((d) => d.dow))
}

/** Mini-Plyo aus sport_priorities (mini_plyo): Arten mit Gewicht > 0, höheres
 *  Gewicht zuerst, Gleichstand in der Reihenfolge von MINI_PLYO_KINDS. */
export function miniPlyoKinds(lookup: (dimension: PriorityDimension, key: string) => number): MiniPlyo[] {
  return MINI_PLYO_KINDS
    .map((kind, i) => ({ kind, i, w: lookup('mini_plyo', kind) }))
    .filter((k) => k.w > 0)
    .sort((a, b) => b.w - a.w || a.i - b.i)
    .map((k) => k.kind)
}

type DayBlocks = ReturnType<typeof blocksForWeekBlock>

/** Oberkörper-Tag: Oberkörper-Kraft, kein Plyo-Block und kein schwerer
 *  Unterkörper-Block (v3-Tage sind Ganzkörper — ein reiner Oberkörper-Tag kommt
 *  im Wochenaufbau kaum vor). */
export const isUpperDay = (blocks: DayBlocks): boolean =>
  blocks.some((b) => b.block_type === 'upper_strength')
  && !blocks.some((b) => b.block_type === 'plyo' || (b.block_type === 'lower_strength' && b.emphasis === 'heavy'))

export type FillEnv = {
  layout: WeekLayout
  baseSlots: Slot[]
  quotaBySlot: Map<string, string>
  lookup: (dimension: PriorityDimension, key: string) => number
  plyoCap: (variant: 'lower' | 'upper' | null) => number
  /** Ziehen : Drücken der Woche (strength-balance.ts); fehlt = immer Ziehen. */
  pullRatio?: PullRatio
  /** Plyo-Richtung der Basis-Plätze (quotasForSlots softTargetBySlot). */
  directionBySlot?: Map<string, string>
}

const quotaKeyOf = (s: Slot, env: FillEnv) => env.quotaBySlot.get(s.key) ?? s.quotaKey

/**
 * Einen Schritt auf eine Kopie des Tages anwenden. null: der Bereich hat an
 * diesem Tag nichts mehr (Obergrenze, kein passender Block). `allExtras` sind
 * die Zusatz-Plätze aller Tage (für Kontingente und Schlüssel).
 */
export function applyStep(
  kind: FillKind | { mini: MiniPlyo } | { missingLower: string },
  fill: DayFill,
  at: { weekBlock: WeekBlock; dow: number },
  ctx: DayFillContext,
  env: FillEnv,
  allExtras: Slot[],
): DayFill | null {
  const blocks = blocksForWeekBlock(env.layout, at.dow, at.weekBlock)
  const onDay = (s: Slot) => s.weekBlock === at.weekBlock && s.dayOfWeek === at.dow
  // Was an diesem Tag in dieser Woche steht (Obergrenzen) vs. alle Schlüssel des Tages (Nummerierung).
  const daySlots = [...env.baseSlots.filter(onDay), ...fill.extraSlots]
  const all = [...new Map([...env.baseSlots, ...allExtras, ...fill.extraSlots].map((s) => [s.key, s])).values()]
  const taken = all.filter(onDay)
  const weekSlots = all.filter((s) => s.weekBlock === at.weekBlock)
  const hasBlock = (bt: string) => blocks.some((b) => b.block_type === bt) || fill.addedBlocks.some((b) => b.block_type === bt)
  // MD-2 (18.12.): höchstens MD2_LOWER_MAX Unterkörper-Übungen am Tag.
  const md2 = env.layout.placement.days.find((d) => d.day_of_week === at.dow)?.days_to_game === 2
  const md2LowerFull = md2 && md2LowerCount(daySlots) >= MD2_LOWER_MAX
  const next = (spec: Omit<Slot, 'key' | 'weekBlock' | 'dayOfWeek' | 'index'>, block?: AddedBlock): DayFill => {
    const index = taken.filter((s) => s.blockType === spec.blockType).length
    const slot: Slot = {
      ...spec, key: `${at.weekBlock}:${at.dow}:${spec.blockType}:${index}`, weekBlock: at.weekBlock, dayOfWeek: at.dow, index, extra: true,
    }
    const addedBlocks = block && !hasBlock(block.block_type) ? [...fill.addedBlocks, block] : fill.addedBlocks
    return { ...fill, extraSlots: [...fill.extraSlots, slot], addedBlocks }
  }
  const quotaCounts = (dimension: PriorityDimension) => {
    const counts: Record<string, number> = {}
    for (const s of weekSlots) {
      if (s.dimension !== dimension) continue
      const k = quotaKeyOf(s, env)
      if (k) counts[k] = (counts[k] ?? 0) + 1
    }
    return counts
  }
  const weightsOf = (dimension: PriorityDimension, keys: string[]) =>
    Object.fromEntries(keys.map((k) => [k, env.lookup(dimension, k)]))

  // Plyo-Richtung wie in quotasForSlots: Rotation überall außer auf Sprung-Plätzen im Unterkörper-Block.
  // Mini-Plyo zählt nicht gegen die Richtungen der Plyo-Blöcke (23.12.).
  const nextDirection = (rotationOk: boolean, withMini = false): string | undefined => {
    const counts: Record<string, number> = {}
    for (const s of weekSlots) {
      if (s.mini && !withMini) continue
      const d = s.softDimension === 'plyo_direction' ? (env.directionBySlot?.get(s.key) ?? s.softKey) : undefined
      if (d) counts[d] = (counts[d] ?? 0) + 1
    }
    return nextQuotaKey(weightsOf('plyo_direction', DIMENSION_KEYS.plyo_direction), counts, new Set(rotationOk ? [] : ['rotational']))
  }

  // Fehlendes Unterkörper-Muster des Plans (23.12.): leichte Ergänzung im Unterkörper-Block.
  if (typeof kind === 'object' && 'missingLower' in kind) {
    if (!blocks.some((x) => x.block_type === 'lower_strength') || md2LowerFull) return null
    if (daySlots.some((s) => s.blockType === 'lower_strength' && s.emphasis === 'light')) return null
    if ((fill.failedLight ?? []).includes(`lower_strength:${kind.missingLower}`)) return null
    const dayMinutes = env.layout.placement.days.find((d) => d.day_of_week === at.dow)?.minutes ?? 0
    const laterality = dayMinutes < SINGLE_LEG_MINUTES ? 'bilateral' as const : undefined
    return next({ role: 'kraft', blockType: 'lower_strength', pattern: kind.missingLower, emphasis: 'light', ...(laterality ? { laterality } : {}) })
  }

  if (typeof kind === 'object') {
    const variant = kind.mini === 'quick_feet_low' ? 'lower' as const : 'upper' as const
    if (daySlots.filter((s) => s.mini).length >= MINI_PLYO_MAX) return null
    const softKey = kind.mini === 'rotation' ? 'rotational' : nextDirection(variant === 'upper', true)
    return next({ role: 'plyo', blockType: 'plyo', plyoVariant: variant, mini: kind.mini, softDimension: 'plyo_direction', ...(softKey ? { softKey } : {}) }, { block_type: 'plyo', variant: 'upper' })
  }

  switch (kind) {
    case 'plyo': {
      const block = blocks.find((b) => b.block_type === 'plyo')
      if (!block) return null
      const variant = block.variant === 'lower' || block.variant === 'upper' ? block.variant : null
      const plyoSlots = daySlots.filter((s) => s.blockType === 'plyo')
      if (plyoSlots.length >= env.plyoCap(variant)) return null
      // Höchstens ein Schwung je Plyo-Tag (wie capSwingPerDay).
      // MD-2: ausgeschlossene Power-Arten (keine Max-Sprünge) auch beim Auffüllen.
      const excluded = block.exclude_power_kinds ?? []
      const exclude = new Set([...excluded, ...(plyoSlots.some((s) => quotaKeyOf(s, env) === 'swing') ? ['swing'] : [])])
      const quotaKey = nextQuotaKey(weightsOf('power_type', DIMENSION_KEYS.power_type), quotaCounts('power_type'), exclude)
      const softKey = nextDirection(quotaKey === 'swing' || variant !== 'lower')
      return next({
        role: 'plyo', blockType: 'plyo', dimension: 'power_type', softDimension: 'plyo_direction', plyoVariant: variant,
        ...(quotaKey ? { quotaKey } : {}), ...(softKey ? { softKey } : {}), ...(excluded.length > 0 ? { excludePowerKinds: excluded } : {}),
      })
    }
    case 'kraft':
    case 'technik': {
      // Zuerst +1 Satz (nicht für Einsteiger, nicht an reduzierten Tagen), dann
      // eine leichte Ergänzung je Kraftblock.
      if (kind === 'kraft' && !ctx.beginner && !reducedDay(ctx) && fill.setBonus === 0) return { ...fill, setBonus: 1 }
      for (const b of blocks) {
        if (b.block_type !== 'lower_strength' && b.block_type !== 'upper_strength') continue
        if (b.block_type === 'lower_strength' && md2LowerFull) continue
        if (daySlots.some((s) => s.blockType === b.block_type && s.emphasis === 'light')) continue
        const own = (b.patterns ?? []).find((p) => p.emphasis === 'heavy') ?? (b.patterns ?? [])[0]
        if (!own) continue
        // Muster der leichten Ergänzung (18.12.): das seltenere der Woche, bei
        // Gleichstand das des Blocks. Oberkörper zieht, solange Ziehen unter dem
        // Ziel der Woche liegt (Standard 1 : 1,2) und der Deckel hält.
        const kraftCount = (pattern: string) => weekSlots.filter((s) => s.role === 'kraft' && s.pattern === pattern).length
        // Gleichstand: nicht das schwere Muster des Blocks noch einmal (18.12.).
        const rarer = (options: string[]) => [...options].sort((x, y) =>
          (kraftCount(x) - kraftCount(y)) || ((x === own.pattern ? 1 : 0) - (y === own.pattern ? 1 : 0)))[0]
        const open = (patterns: string[]) => patterns.filter((p) => !(fill.failedLight ?? []).includes(`${b.block_type}:${p}`))
        let pattern: string | undefined
        let comboLaterality: 'bilateral' | 'unilateral' | undefined
        const dayMinutes = env.layout.placement.days.find((d) => d.day_of_week === at.dow)?.minutes ?? 0
        if (b.block_type === 'upper_strength') {
          const push = kraftCount('push_vertical') + kraftCount('push_horizontal')
          const pull = kraftCount('pull_horizontal') + kraftCount('pull_vertical')
          const ratio = env.pullRatio
          const wantPull = !ratio || push === 0 || (pull < ratio.target * push && pull + 1 <= ratio.max * push)
          const pulls = open(['pull_horizontal', 'pull_vertical'])
          const pushes = open(['push_vertical', 'push_horizontal'])
          const [first, second] = wantPull ? [pulls, pushes] : [pushes, pulls]
          pattern = first.length > 0 ? rarer(first) : second.length > 0 ? rarer(second) : undefined
        } else if (dayMinutes >= SINGLE_LEG_MINUTES) {
          // Ab 60 min: die schwächste Kombination Muster × Seitigkeit der Woche
          // (ohne Ziel zählt ein Platz als beidbeinig); Gleichstand: in Block B die
          // Kombination, die Block A seltener hat, dann das Muster mit weniger
          // Plätzen (Knie : Hinge), dann nicht das schwere, dann beidbeinig.
          const combos = open(['knee_dominant', 'hinge']).flatMap((p) => (['bilateral', 'unilateral'] as const).map((l) => ({ p, l })))
          const countIn = (slots: Slot[]) => (c: { p: string; l: string }) => slots.filter((s) => s.role === 'kraft' && s.pattern === c.p
            && (s.laterality ?? 'bilateral') === c.l).length
          const n = countIn(weekSlots)
          const nA = at.weekBlock === 'B' ? countIn(all.filter((s) => s.weekBlock === 'A')) : () => 0
          const best = [...combos].sort((x, y) => n(x) - n(y)
            || (nA(x) - nA(y))
            || (kraftCount(x.p) - kraftCount(y.p))
            || ((x.p === own.pattern ? 1 : 0) - (y.p === own.pattern ? 1 : 0))
            || ((x.l === 'bilateral' ? 0 : 1) - (y.l === 'bilateral' ? 0 : 1)))[0]
          pattern = best?.p
          comboLaterality = best?.l
        } else {
          const lower = open(['knee_dominant', 'hinge'])
          pattern = lower.length > 0 ? rarer(lower) : undefined
        }
        if (!pattern) continue
        // Leichter Hinge-Platz (18.12.): einbeinig, solange die Woche noch keinen
        // einbeinigen Hinge-Platz hat — bei jeder Dauer. Sonst 30/45 min: beidbeinig
        // hat Vorrang (v3/balance.ts).
        const singleLegHingeMissing = pattern === 'hinge'
          && !weekSlots.some((s) => s.role === 'kraft' && s.pattern === 'hinge' && s.laterality === 'unilateral')
        const short = b.block_type === 'lower_strength' && dayMinutes < SINGLE_LEG_MINUTES
        const laterality = comboLaterality ?? (singleLegHingeMissing ? 'unilateral' as const : short ? 'bilateral' as const : undefined)
        return next({ role: 'kraft', blockType: b.block_type, pattern, emphasis: 'light', ...(laterality ? { laterality } : {}) })
      }
      return null
    }
    case 'accessory':
    case 'core': {
      const dimension = kind === 'accessory' ? 'accessory_focus' as const : 'core_plane' as const
      if (daySlots.filter((s) => s.blockType === kind).length >= FILL_CAP[kind]) return null
      const quotaKey = nextQuotaKey(weightsOf(dimension, DIMENSION_KEYS[dimension]), quotaCounts(dimension))
      return next({ role: kind, blockType: kind, dimension, ...(quotaKey ? { quotaKey } : {}), ...(md2LowerFull ? { notLowerBody: true } : {}) }, { block_type: kind, variant: null })
    }
    case 'kuer':
      if (daySlots.filter((s) => s.blockType === 'optional').length >= FILL_CAP.kuer) return null
      return next({ role: 'kuer', blockType: 'optional', ...(md2LowerFull ? { notLowerBody: true } : {}) }, { block_type: 'optional', variant: null })
    case 'mobility':
      return fill.extraCooldown >= FILL_CAP.mobility ? null : { ...fill, extraCooldown: fill.extraCooldown + 1 }
    case 'kondition':
      return fill.finisher ? null : { ...fill, finisher: true }
  }
}

/** Streichbare Plätze eines Tages in Reihenfolge (18.12.): Kür, dann das zweite
 *  und weitere Accessory, dann der zweite und weitere Core — Zusatz-Plätze vor
 *  Basis-Plätzen, höchster Index zuerst. Hauptübungen nie. */
export function trimOrder(fill: DayFill, at: { weekBlock: WeekBlock; dow: number }, env: FillEnv): string[] {
  const removed = new Set(fill.removedSlots ?? [])
  const slots = [...env.baseSlots.filter((s) => s.weekBlock === at.weekBlock && s.dayOfWeek === at.dow), ...fill.extraSlots]
    .filter((s) => !removed.has(s.key))
  const of = (blockType: string, fromIndex: number) => slots
    .filter((s) => s.blockType === blockType && s.index >= fromIndex)
    .sort((a, b) => Number(!!b.extra) - Number(!!a.extra) || b.index - a.index)
    .map((s) => s.key)
  return [...of('optional', 0), ...of('accessory', 1), ...of('core', 1)]
}

/** Einen Platz streichen: Zusatz-Platz aus dem Auffüllen entfernen, Basis-Platz vermerken. */
function withoutSlot(fill: DayFill, key: string): DayFill {
  if (fill.extraSlots.some((s) => s.key === key)) return { ...fill, extraSlots: fill.extraSlots.filter((s) => s.key !== key) }
  return { ...fill, removedSlots: [...(fill.removedSlots ?? []), key] }
}

/** Reduzierter Tag (18.12.): Spielwoche/kompakt oder Tag vor dem Spiel — lieber kürzer, wie Deload. */
const reducedDay = (ctx: DayFillContext): boolean => ctx.reduced || ctx.dayBeforeGame

/**
 * Füllt einen Tag: Schritt für Schritt, solange die Einheit unter 90 % liegt —
 * ab der Mindestzahl an Übungen zuerst Zusatzsätze. Ein Schritt, der nichts
 * bringt (kein Kandidat, Pool erschöpft) oder über 105 % führt, wird
 * zurückgenommen und der Bereich für den Tag gesperrt. Unter der Mindestzahl an
 * Übungen weiter Plätze (bis 105 %), danach Mini-Plyo (nur mit Restzeit), zuletzt
 * Kürzen über 105 %. Reduzierte Tage: nur Mindestzahl und Kürzen. `estimate`
 * liefert Minuten und Übungen des Tages für einen Stand aller Zusatz-Plätze.
 */
export function fillDay(args: {
  at: { weekBlock: WeekBlock; dow: number }
  target: number
  ctx: DayFillContext
  env: FillEnv
  /** Zusatz-Plätze der schon gefüllten Tage. */
  otherExtras: Slot[]
  estimate: (fill: DayFill) => number | DayEstimate
  miniPlyo: MiniPlyo[]
  /** Übungen im Hauptteil (exerciseCountRange); fehlt = keine Anzahl-Regeln. */
  exerciseRange?: { min: number; max: number }
}): { fill: DayFill; minutes: number; exercises: number; steps: string[] } {
  const { at, target, ctx, env } = args
  const range = args.exerciseRange
  const estimate = (f: DayFill): DayEstimate => {
    const r = args.estimate(f)
    return typeof r === 'number' ? { minutes: r, exercises: 0 } : r
  }
  const min = target * FILL_RANGE.min
  const max = target * FILL_RANGE.max
  const weights = fillWeights(ctx)
  const added: Partial<Record<FillKind, number>> = {}
  const blocked = new Set<FillKind>()
  const steps: string[] = []
  let fill = emptyDayFill()
  let { minutes, exercises } = estimate(fill)

  const tryStep = (kind: FillKind | { mini: MiniPlyo } | { missingLower: string }): boolean => {
    const candidate = applyStep(kind, fill, at, ctx, env, args.otherExtras)
    if (candidate === null) return false
    const { minutes: m, exercises: n } = estimate(candidate)
    // Nie über die Obergrenze an Übungen im Hauptteil (18.12.).
    if (range && n > range.max && n > exercises) return false
    if (m <= minutes || m > max) {
      // Satz-Schritt ohne Wirkung (alle Hauptübungen am Deckel): Kraft geht zur leichten Ergänzung.
      if (candidate.setBonus !== fill.setBonus && m <= minutes) {
        fill = { ...fill, setBonus: candidate.setBonus }
        return tryStep(kind)
      }
      // Leichte Ergänzung ohne Übung: nur dieses Muster im Block sperren, das nächste versuchen.
      const light = candidate.extraSlots.length > fill.extraSlots.length ? candidate.extraSlots[candidate.extraSlots.length - 1] : null
      if (m <= minutes && light?.role === 'kraft' && light.emphasis === 'light' && light.pattern) {
        fill = { ...fill, failedLight: [...(fill.failedLight ?? []), `${light.blockType}:${light.pattern}`] }
        return tryStep(kind)
      }
      return false
    }
    fill = candidate
    minutes = m
    exercises = n
    steps.push(typeof kind === 'object' ? ('mini' in kind ? `mini:${kind.mini}` : `muster:${kind.missingLower}`) : kind)
    return true
  }

  // Ab der Untergrenze an Übungen: lieber Sätze auf vorhandene Übungen als neue
  // Übungen (18.12.) — Kraft, Core, Accessory; Einsteiger-Hauptübungen bleiben bei 3.
  let setsDone = false
  const trySets = (): boolean => {
    if (fill.setBonus >= MAX_SET_BONUS) return false
    const candidate = { ...fill, setBonus: fill.setBonus + 1 }
    const { minutes: m, exercises: n } = estimate(candidate)
    if (m <= minutes || m > max) return false
    fill = candidate
    minutes = m
    exercises = n
    steps.push('saetze')
    return true
  }

  // Reduzierte Tage: keine 90-%-Untergrenze, keine Zusatzsätze (18.12.).
  const timeFill = !reducedDay(ctx)
  // Mini-Plyo nur am Oberkörper-Tag, nie an reduzierten Tagen (MD-1/MD-2), nie für Einsteiger.
  const miniAllowed = timeFill && !ctx.beginner && isUpperDay(blocksForWeekBlock(env.layout, at.dow, at.weekBlock))
  // Plyo-Säule ≥ Kraft-Säule (23.12., wie das Zeit-Kürzen): Mini-Plyo vor Zusatzsätzen.
  const miniLevel = ctx.pillar.miniPlyo ?? 0
  let miniFirst = miniAllowed && miniLevel >= 1 && miniLevel >= ctx.pillar.strength
  // Fehlt dem ganzen Plan (A + B) ein Unterkörper-Muster — etwa bei nur einem
  // Unterkörper-Tag mit festem schweren Slot —, kommt es in Woche B als erster
  // Auffüllschritt dazu (23.12.): leicht, vor Plyo und Zubehör, nur mit Zeit.
  if (timeFill && at.weekBlock === 'B') {
    const planSlots = [...env.baseSlots, ...args.otherExtras]
    const lower = planSlots.filter((s) => s.role === 'kraft' && s.blockType === 'lower_strength')
    for (const p of ['knee_dominant', 'hinge']) {
      if (lower.length > 0 && !lower.some((s) => s.pattern === p)) tryStep({ missingLower: p })
    }
  }
  while (timeFill && minutes < min) {
    if (range && !setsDone && exercises >= range.min) {
      if (miniFirst) {
        miniFirst = false
        let added = false
        for (const mini of args.miniPlyo.slice(0, MINI_PLYO_MAX)) {
          if (minutes >= target) break
          if (tryStep({ mini })) added = true
        }
        if (added) continue
      }
      if (trySets()) continue
      setsDone = true
    }
    const kind = nextFillKind(weights, added, blocked)
    if (kind === null) break
    if (tryStep(kind)) added[kind] = (added[kind] ?? 0) + 1
    else blocked.add(kind)
  }

  // Zeit erreicht, aber unter der Mindestzahl an Übungen (18.12.): weiter nur
  // Schritte, die eine Übung bringen — ohne Zusatzsätze, bis höchstens 105 %.
  if (range && exercises < range.min) {
    // Kein Finisher, um die Übungszahl zu erreichen (MD-2 ohne Finisher, 18.12.).
    const countBlocked = new Set<FillKind>(['mobility', 'kondition'])
    const countCtx = { ...ctx, reduced: true }
    while (exercises < range.min) {
      const kind = nextFillKind(weights, added, countBlocked)
      if (kind === null) break
      const before = exercises
      const candidate = applyStep(kind, fill, at, countCtx, env, args.otherExtras)
      const e = candidate ? estimate(candidate) : null
      if (candidate && e && e.exercises > before && e.minutes <= max && e.exercises <= range.max) {
        fill = candidate
        ;({ minutes, exercises } = e)
        steps.push(kind)
        added[kind] = (added[kind] ?? 0) + 1
      } else countBlocked.add(kind)
    }
  }

  // Mini-Plyo am Oberkörper-Tag: nur mit Restzeit, nie an reduzierten Tagen, nie für Einsteiger.
  if (miniAllowed) {
    for (const mini of args.miniPlyo.slice(0, MINI_PLYO_MAX)) {
      if (minutes >= target) break
      tryStep({ mini })
    }
  }

  // Über 105 % oder über der Übungszahl: Kür, zweites Accessory, zweiter Core streichen.
  const over = () => minutes > max || (range !== undefined && exercises > range.max)
  for (const key of trimOrder(fill, at, env)) {
    if (!over()) break
    fill = withoutSlot(fill, key)
    ;({ minutes, exercises } = estimate(fill))
    steps.push(`streichen:${key}`)
  }
  return { fill, minutes, exercises, steps }
}
