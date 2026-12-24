// Generator v3: Eigenschafts-Checks über einen fertigen 4-Wochen-Plan (Spec §9). Pure.
// Läuft in den Debug-Skripten über alle Profile; jede Meldung ist ein Verstoß.
import type { PlannedSessionLike } from '../v2/build-speed-session'
import { VARIATION_BLOCK_TYPES } from '../v2/week-variation'
import { FAMILY_EXEMPT_SLUGS } from './family'
import { exerciseCountRange } from './fill'

export type CheckedSession = PlannedSessionLike & { week_index: number }

export type PlanChecksContext = {
  /** `${dimension}:${key}` — Schlüssel mit Gewicht ≥ 1, die ein Kontingent bekommen
   *  haben und an mindestens einem ihrer Slots Kandidaten hatten (liefert der Aufrufer). */
  quotaKeysWithCandidates: string[]
  /** Slug → seine Schlüssel (`power_type:ballistic`, `core_plane:frontal` …),
   *  damit eine Zeile ihrem Schlüssel zugeordnet werden kann. */
  keysBySlug: Record<string, string[]>
  /** Slot-Schlüssel aus buildSlots (`A:2:plyo:1`); fehlt die Liste, prüft der
   *  Pflicht-Slot-Check nur gedroppte und leere Blöcke. */
  requiredSlotKeys?: string[]
  /** Slots, deren Muster am Tag gar keine Kandidaten hat (Note „… ohne
   *  Kandidaten → gestrichen“, wie v2). Ihr Fehlen ist kein Verstoß, auch nicht
   *  der gedroppte/leere Block, wenn alle seine Slots gestrichen sind. */
  strickenSlotKeys?: string[]
  /** Erlaubte Wiederholungen (Note „Tag X: … Pool erschöpft → <slug> wiederholt“):
   *  dieselbe Übung an einem weiteren Tag der Wochenvorlage. Zweimal am selben
   *  Tag bleibt immer ein Verstoß. */
  allowedRepeats?: Array<{ slug: string; dayOfWeek: number }>
  /** Slug → Kraftmuster der Übung (exercises.strength_pattern). Für leichte
   *  Ergänzungen, die ohne assigned_pattern gespeichert werden (23.12.). */
  strengthPatternBySlug?: Record<string, string | null>
  /** Slug → Familie (dayFamily). Fehlt die Map, entfällt der Familien-Check. */
  familyBySlug?: Record<string, string>
}

/** Dimension → Blocktypen, in denen ihr Schlüssel zählt. strength_plane und
 *  plyo_direction (nur Bonus, Spec 5.6) sowie conditioning_format (Format der
 *  Session, keine Zeilen-Eigenschaft) sind an den Zeilen nicht prüfbar. */
const KEY_BLOCKS: Record<string, string[]> = {
  power_type: ['plyo'],
  accessory_focus: ['accessory'],
  core_plane: ['core'],
  sprint_type: ['sprint'],
}

const FRAME_BLOCKS = new Set(['warmup', 'cooldown'])

const DAY_NAMES: Record<number, string> = {
  1: 'Montag', 2: 'Dienstag', 3: 'Mittwoch', 4: 'Donnerstag', 5: 'Freitag', 6: 'Samstag', 7: 'Sonntag',
}

type RowExtras = { slot_key?: string | null; assigned_pattern?: string | null; pattern_emphasis?: string | null; selection_reason?: string | null }
const extras = (e: unknown): RowExtras => e as RowExtras

const weekBlockOf = (week: number): 'A' | 'B' => (week <= 2 ? 'A' : 'B')
const sessionLabel = (s: CheckedSession) => `${DAY_NAMES[s.day_of_week] ?? `Tag ${s.day_of_week}`} (${s.session_type})`

export function checkPlanProperties(sessions: CheckedSession[], ctx: PlanChecksContext): string[] {
  const violations: string[] = []
  const weeks = [...new Set(sessions.map((s) => s.week_index))].sort((a, b) => a - b)
  const training = sessions.filter((s) => s.session_type === 'training')

  // 1. Kein leerer Pflicht-Slot. Gestrichene Slots (Muster ohne Kandidaten) sind
  //    nicht pflichtig; ein Block, dessen Slots alle gestrichen sind, darf fehlen.
  const stricken = new Set(ctx.strickenSlotKeys ?? [])
  const blockStricken = (week: number, dow: number, blockType: string): boolean => {
    const prefix = `${weekBlockOf(week)}:${dow}:${blockType}:`
    const keys = [...new Set([...(ctx.requiredSlotKeys ?? []), ...stricken])].filter((k) => k.startsWith(prefix))
    return keys.length > 0 && keys.every((k) => stricken.has(k))
  }
  for (const s of training) {
    for (const d of s.dropped_blocks ?? []) {
      if (d.reason === 'coverage' && !blockStricken(s.week_index, s.day_of_week, d.block_type)) {
        violations.push(`Woche ${s.week_index} ${sessionLabel(s)}: Block ${d.block_type} ohne Übung gedroppt`)
      }
    }
    for (const b of s.blocks) {
      if (!FRAME_BLOCKS.has(b.block_type) && b.exercises.length === 0 && !blockStricken(s.week_index, s.day_of_week, b.block_type)) {
        violations.push(`Woche ${s.week_index} ${sessionLabel(s)}: Block ${b.block_type} ohne Übung`)
      }
    }
  }
  if (ctx.requiredSlotKeys) {
    for (const week of weeks) {
      const present = new Set(training.filter((s) => s.week_index === week)
        .flatMap((s) => s.blocks.flatMap((b) => b.exercises.map((e) => extras(e).slot_key)))
        .filter((k): k is string => !!k))
      const prefix = `${weekBlockOf(week)}:`
      for (const key of ctx.requiredSlotKeys) {
        if (key.startsWith(prefix) && !present.has(key) && !stricken.has(key)) violations.push(`Woche ${week}: Pflicht-Slot ${key} leer`)
      }
    }
  }

  // 2. Jeder Schlüssel mit Gewicht ≥ 1 und Kandidaten kommt vor (im passenden Block).
  for (const qk of ctx.quotaKeysWithCandidates) {
    const dimension = qk.slice(0, qk.indexOf(':'))
    const blockTypes = KEY_BLOCKS[dimension]
    if (!blockTypes) {
      violations.push(`Schlüssel ${qk}: Dimension nicht an den Zeilen prüfbar`)
      continue
    }
    const found = sessions.some((s) => s.blocks.some((b) => blockTypes.includes(b.block_type)
      && b.exercises.some((e) => (ctx.keysBySlug[e.exercise_slug] ?? []).includes(qk))))
    if (!found) violations.push(`Schlüssel ${qk} kommt im Plan nicht vor`)
  }

  // 3. Keine Übung doppelt in einer Wochenvorlage (Blöcke der Wochen-Variation).
  //    Ausnahmen: der schwere Slot desselben Musters an mehreren Tagen (eine Übung
  //    je Muster) und erschöpfte Pools laut Note (allowedRepeats) — aber nie
  //    zweimal am selben Tag.
  const allowed = new Set((ctx.allowedRepeats ?? []).map((r) => `${r.slug}|${r.dayOfWeek}`))
  for (const week of weeks) {
    const seen = new Map<string, { label: string; heavyPattern: string | null; day: number }[]>()
    for (const s of training.filter((x) => x.week_index === week)) {
      for (const b of s.blocks) {
        if (!VARIATION_BLOCK_TYPES.has(b.block_type)) continue
        for (const e of b.exercises) {
          const x = extras(e)
          const heavyPattern = x.pattern_emphasis === 'heavy' ? x.assigned_pattern ?? null : null
          const list = seen.get(e.exercise_slug) ?? []
          list.push({ label: `${sessionLabel(s)} ${b.block_type}`, heavyPattern, day: s.day_of_week })
          seen.set(e.exercise_slug, list)
        }
      }
    }
    for (const [slug, uses] of seen) {
      if (uses.length < 2) continue
      const list = uses.map((u) => u.label).join(', ')
      const days = uses.map((u) => u.day)
      if (new Set(days).size < days.length) {
        violations.push(`Woche ${week}: ${slug} doppelt am selben Tag (${list})`)
        continue
      }
      const sameHeavy = uses.every((u) => u.heavyPattern !== null && u.heavyPattern === uses[0].heavyPattern)
      // Die Auswahl läuft je Block nach Tag aufsteigend: jeder Einsatz nach dem
      // frühesten Tag braucht seine Pool-erschöpft-Note für genau diesen Tag.
      const first = Math.min(...days)
      const excused = days.every((d) => d === first || allowed.has(`${slug}|${d}`))
      if (!sameHeavy && !excused) violations.push(`Woche ${week}: ${slug} doppelt (${list})`)
    }
  }

  // 3b. Höchstens eine Übung je Familie und Tag, über alle Blöcke und Einheiten
  //     des Tages (18.12.). Einlaufen/Auslaufen der Sprint-Einheit ausgenommen.
  if (ctx.familyBySlug) {
    const byDay = new Map<string, Map<string, Set<string>>>()
    for (const s of sessions) {
      const dayKey = `${s.week_index}|${s.day_of_week}`
      const families = byDay.get(dayKey) ?? new Map<string, Set<string>>()
      byDay.set(dayKey, families)
      for (const b of s.blocks) {
        for (const e of b.exercises) {
          if (FAMILY_EXEMPT_SLUGS.has(e.exercise_slug)) continue
          const family = ctx.familyBySlug[e.exercise_slug]
          if (!family) continue
          families.set(family, (families.get(family) ?? new Set()).add(e.exercise_slug))
        }
      }
    }
    for (const [dayKey, families] of byDay) {
      const [week, dow] = dayKey.split('|').map(Number)
      for (const [family, slugs] of families) {
        if (slugs.size > 1) violations.push(`Woche ${week}, ${DAY_NAMES[dow] ?? `Tag ${dow}`}: Familie ${family} mehrfach (${[...slugs].sort().join(', ')})`)
      }
    }
  }

  // 4. Schwerer Slot in allen Wochen gleich (je Tag und Muster).
  const heavy = new Map<string, Map<number, string[]>>()
  for (const s of training) {
    for (const b of s.blocks) {
      for (const e of b.exercises) {
        const x = extras(e)
        if (x.pattern_emphasis !== 'heavy') continue
        const key = `${s.day_of_week}|${x.assigned_pattern ?? '?'}`
        const byWeek = heavy.get(key) ?? new Map<number, string[]>()
        byWeek.set(s.week_index, [...(byWeek.get(s.week_index) ?? []), e.exercise_slug])
        heavy.set(key, byWeek)
      }
    }
  }
  for (const [key, byWeek] of heavy) {
    const [dow, pattern] = key.split('|')
    const perWeek = weeks.map((w) => ({ w, slugs: (byWeek.get(w) ?? []).join('+') || '—' }))
    if (new Set(perWeek.map((p) => p.slugs)).size > 1) {
      violations.push(`Schwerer Slot ${DAY_NAMES[Number(dow)] ?? `Tag ${dow}`} ${pattern} nicht in allen Wochen gleich: ${perWeek.map((p) => `W${p.w} ${p.slugs}`).join(', ')}`)
    }
  }

  // 4b. Unterkörper-Kraft hat Hinge UND Knie im Plan (Task 28). Ein Muster ohne
  //     Kandidaten (gestrichener Slot) ist entschuldigt. Leichte Ergänzungen
  //     (ohne assigned_pattern) zählen mit dem Muster der Übung (23.12.).
  const lowerPatterns = new Set(training.flatMap((s) => s.blocks
    .filter((b) => b.block_type === 'lower_strength')
    .flatMap((b) => b.exercises.map((e) => extras(e).assigned_pattern ?? ctx.strengthPatternBySlug?.[e.exercise_slug] ?? null))))
  const lowerStricken = (ctx.strickenSlotKeys ?? []).some((k) => k.includes(':lower_strength:'))
  if (lowerPatterns.size > 0 && !lowerStricken) {
    for (const p of ['hinge', 'knee_dominant']) {
      if (!lowerPatterns.has(p)) violations.push(`Unterkörper-Kraft ohne ${p} im Plan`)
    }
  }

  // 5. Woche 4 = Woche 3 bei den Slugs (je Session, Block für Block): der Deload
  //    übernimmt Woche 3 vollständig, nur die Sätze sinken (18.12.).
  const slugsOf = (s: CheckedSession) => s.blocks.map((b) => `${b.block_type}[${b.exercises.map((e) => e.exercise_slug).join(',')}]`).join(' ')
  const byDay = (week: number) => new Map(sessions.filter((s) => s.week_index === week)
    .map((s) => [`${s.day_of_week}|${s.session_type}`, s] as const))
  const w3 = byDay(3)
  const w4 = byDay(4)
  for (const k of [...new Set([...w3.keys(), ...w4.keys()])].sort()) {
    const a = w3.get(k)
    const b = w4.get(k)
    const label = sessionLabel((a ?? b)!)
    if (!a || !b) {
      violations.push(`Woche 4 ≠ Woche 3: ${label} nur in Woche ${a ? 3 : 4}`)
      continue
    }
    if (slugsOf(b) !== slugsOf(a)) violations.push(`Woche 4 ≠ Woche 3 bei ${label}: ${slugsOf(b)} statt ${slugsOf(a)}`)
  }

  return violations
}

// ── Warnungen (18.12., erst als Warnung, nicht als Verstoß) ─────────────────

export type PlanWarningsContext = {
  /** Gewählte Minuten je Trainingstag. */
  targetMinutesByDay: Record<number, number>
  /** Kraft-Level < 30. */
  beginner: boolean
  /** Ziehen mind. so oft × Drücken (strength_balance/pull). */
  pullRatioMin: number
  metaBySlug: Record<string, { strength_pattern: string | null; laterality: string | null; power_type: string | null }>
  /** Tage vor einem Spiel (MD-1): ohne Anzahl-Prüfung (18.12.). */
  dayBeforeGameDays?: number[]
}

/** Ab dieser Tagesdauer gehören alle vier Ober- und Unterkörper-Muster in die Woche. */
const ALL_PATTERNS_MINUTES = 60
const KNEE_HINGE_RANGE = { min: 0.8, max: 1.25 }
const UPPER_PATTERNS = ['push_horizontal', 'push_vertical', 'pull_horizontal', 'pull_vertical']
const LOWER_COMBOS = [
  { pattern: 'knee_dominant', uni: false, label: 'Knie beidbeinig' }, { pattern: 'knee_dominant', uni: true, label: 'Knie einbeinig' },
  { pattern: 'hinge', uni: false, label: 'Hinge beidbeinig' }, { pattern: 'hinge', uni: true, label: 'Hinge einbeinig' },
]
const decimal = (x: number) => String(Math.round(x * 100) / 100).replace('.', ',')

/**
 * Übungszahl je Einheit, Push:Pull und Oberkörper-Muster, Knie:Hinge und
 * Unterkörper-Muster je Woche, Einsteiger ohne 3–5 Wdh. Geprüft werden die
 * Wochen 1 und 3 (Block A und B); Woche 2 und 4 wiederholen sie.
 */
export function checkPlanWarnings(sessions: CheckedSession[], ctx: PlanWarningsContext): string[] {
  const warnings: string[] = []
  const training = sessions.filter((s) => s.session_type === 'training' && (s.week_index === 1 || s.week_index === 3))
  const isUni = (l: string | null) => l === 'unilateral' || l === 'alternating'
  // Unterkörper-Muster (18.12.): nur melden, wenn es in Block A UND B fehlt —
  // mit wenigen Unterkörper-Plätzen (Spielwoche) wechselt die Lücke zwischen den Blöcken.
  const lowerMissing = new Map<string, number[]>()
  let lowerWeeks = 0
  for (const week of [...new Set(training.map((s) => s.week_index))].sort((a, b) => a - b)) {
    const ofWeek = training.filter((s) => s.week_index === week).sort((a, b) => a.day_of_week - b.day_of_week)
    const kraft: Array<{ pattern: string; uni: boolean }> = []
    for (const s of ofWeek) {
      const label = `Woche ${week}, ${DAY_NAMES[s.day_of_week] ?? `Tag ${s.day_of_week}`}`
      const range = exerciseCountRange(ctx.targetMinutesByDay[s.day_of_week] ?? 60, ctx.beginner)
      const count = s.blocks.filter((b) => !FRAME_BLOCKS.has(b.block_type)).reduce((n, b) => n + b.exercises.length, 0)
      const md1 = (ctx.dayBeforeGameDays ?? []).includes(s.day_of_week)
      if (!md1 && (count < range.min || count > range.max)) warnings.push(`${label}: ${count} Übungen im Hauptteil, Ziel ${range.min}–${range.max}`)
      for (const b of s.blocks) {
        if (b.block_type !== 'lower_strength' && b.block_type !== 'upper_strength') continue
        for (const e of b.exercises) {
          const m = ctx.metaBySlug[e.exercise_slug]
          if (!m?.strength_pattern || m.power_type === 'ballistic') continue
          kraft.push({ pattern: m.strength_pattern, uni: isUni(m.laterality) })
          const main = extras(e).pattern_emphasis === 'heavy' || extras(e).pattern_emphasis === 'normal'
          if (ctx.beginner && main && e.target_reps_max > 0 && e.target_reps_max <= 5) warnings.push(`${label}: Einsteiger mit 3–5 Wdh. (${e.exercise_slug})`)
        }
      }
    }
    const long = ofWeek.some((s) => (ctx.targetMinutesByDay[s.day_of_week] ?? 0) >= ALL_PATTERNS_MINUTES)
    const n = (p: (k: { pattern: string; uni: boolean }) => boolean) => kraft.filter(p).length
    const push = n((k) => k.pattern.startsWith('push'))
    const pull = n((k) => k.pattern.startsWith('pull'))
    if (push + pull > 0) {
      if (pull < ctx.pullRatioMin * push) warnings.push(`Woche ${week}: Drücken:Ziehen ${push}:${pull}, Ziehen unter ${decimal(ctx.pullRatioMin)}×`)
      if (long) for (const p of UPPER_PATTERNS) if (n((k) => k.pattern === p) === 0) warnings.push(`Woche ${week}: Oberkörper-Muster fehlt: ${p}`)
    }
    const knee = n((k) => k.pattern === 'knee_dominant')
    const hinge = n((k) => k.pattern === 'hinge')
    if (knee + hinge > 0) {
      const ratio = hinge === 0 ? Infinity : knee / hinge
      // Bei wenigen Plätzen ist eine Differenz von 1 so ausgeglichen wie möglich (3:2).
      if ((ratio < KNEE_HINGE_RANGE.min || ratio > KNEE_HINGE_RANGE.max) && Math.abs(knee - hinge) > 1) warnings.push(`Woche ${week}: Knie:Hinge ${knee}:${hinge} außerhalb 0,8–1,25`)
      if (long) {
        lowerWeeks += 1
        for (const c of LOWER_COMBOS) {
          if (n((k) => k.pattern === c.pattern && k.uni === c.uni) === 0) lowerMissing.set(c.label, [...(lowerMissing.get(c.label) ?? []), week])
        }
      }
    }
  }
  for (const [label, weeks] of lowerMissing) {
    if (weeks.length === lowerWeeks) warnings.push(`Unterkörper-Muster fehlt in Woche ${weeks.join(' und ')}: ${label}`)
  }
  return warnings
}
