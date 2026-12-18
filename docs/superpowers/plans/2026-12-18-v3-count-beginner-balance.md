# v3: Übungsanzahl, Einsteiger, Balance — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Generator v3 hält die Übungsanzahl je Dauer, dosiert Einsteiger 3 × 8–10 und balanciert Ober-/Unterkörper je Woche — als allgemeine Regeln oder Daten.

**Architecture:** Wochenaufbau (`v2/strength-balance.ts`) verteilt Muster und Push/Pull-Ebenen per Wochen-Zähler; `v3/balance.ts` setzt Seitigkeits-Ziele je Woche; `v3/fill.ts` füllt mit Obergrenze an Übungen, bevorzugt Sätze und kürzt in fester Reihenfolge; Einsteiger bekommen eine eigene Dosierungsrolle `beginner` über `dosing_rules`. Neue Warn-Prüfungen in `v3/plan-checks.ts`.

**Tech Stack:** TypeScript, Vitest, Supabase (Postgres-Migration), Temporal-Worker, jemp-api (bündelt Worker-Code).

**Spec:** Nutzer-Auftrag vom 18.12. (Chat, „Letzter fachlicher Block vor dem Launch“); kein eigenes Spec-Dokument. Regeln darin verbindlich.

## Global Constraints

- Keine Commits, kein Prod-Deploy, kein OTA ohne Freigabe; Prod-DB nur lesend. Migration nur lokal einspielen.
- Allgemeine Regeln oder Daten, keine Sonderfälle pro Sportart im Code (`PULL_RATIO_BY_SPORT` kommt raus).
- Zielspannen Hauptteil (ohne Warm-up/Cooldown): 45 min = 6–8, 60 min = 8–10, 90 min = 10–12; Einsteiger (Kraft-Level < 30) 6–8.
- Über 105 %: zuerst Kür/Optional, dann zweites Accessory, dann zweiter Core streichen; nie Hauptübungen.
- Einsteiger: Hauptübungen (schwer und normal) 3 × 8–10, Pause 90 s.
- Drücken : Ziehen mind. 1 : 1, Ziel 1 : 1,2; Klettern/Schwimmen 1 : 1,5–2 über `sport_priorities`.
- Ab 60 min je Woche alle vier Oberkörper- und alle vier Unterkörper-Muster (Knie/Hinge × bi/uni); Knie : Hinge 0,8–1,25; Swings zählen nicht.
- Neue Prüfungen nur als Warnung (nicht in `violations`).

## Review Focus

- 30-min-Tag: Spanne wie 45 min (6–8) — Warnung, kein Abbruch.
- Woche mit nur einem Unterkörper-Muster-Slot: vier Kombinationen unmöglich → Auffüllen holt das schwächste, Rest ist Warnung.
- Einsteiger mit Zusatzsätzen: Hauptübungen bleiben bei 3 Sätzen (keine Zusatzsätze auf Rolle `beginner`).
- Neu-Auflösung beim Öffnen (jemp-api dosing-route) mit Rolle `beginner` findet die Regel.
- Kürzen trifft nie Kraft-, Plyo-, Sprint-Hauptplätze.

---

### Task 1: Daten (Migration)

**Files:** Create `supabase/migrations/20261218180000_beginner_dosing_pull_ratio.sql`

- [ ] `sport_priorities_dimension_check` um `strength_balance` erweitern; Zeilen `general/strength_balance/pull = 1`, Sport `climbing` und `swimming` `= 2`.
- [ ] `dosing_rules`: `lower_strength` und `upper_strength`, goal null, slot `beginner`, Stufe 1–3, `reps 8–10`, 3 Sätze, Pause 90.
- [ ] Lokal einspielen, in `supabase_migrations.schema_migrations` eintragen.

### Task 2: Push/Pull-Verhältnis aus Daten

**Files:** `v2/strength-balance.ts`, `week-layout.ts`, `v3/types.ts`, `v3/priorities.ts`, `v3/data-check.ts`, `v3/prepare-v3.ts`; Tests `v2/__tests__/…strength-balance*`, `v3/__tests__/priorities.test.ts`

**Interfaces:** Produces `pullRatioForWeight(weight: number): PullRatio` (1 → `{min 1, target 1.2, max ∞}`, ≥2 → `{min 1.5, target 2, max 2}`); `balanceStrengthWeek(days, plan, ratio: PullRatio)`; WeekLayoutInput `strength_balance?: { pull_ratio: PullRatio }`; `PriorityDimension` + `'strength_balance'`, `DIMENSION_KEYS.strength_balance = ['pull']`.

- [ ] Test: `pullRatioForWeight(2).min === 1.5`, `pullRatioForWeight(1).target === 1.2`.
- [ ] `PULL_RATIO_BY_SPORT`/`pullRatioFor` entfernen; prepare-v3 nimmt `pullRatioForWeight(lookup('strength_balance','pull'))` für Layout und FillEnv.

### Task 3: Einsteiger-Dosierung

**Files:** `v2/dosing.ts`, `v2/apply-dosing.ts`, `v3/assemble.ts`, `v3/prepare-v3.ts`; Tests `v2/__tests__/apply-dosing.test.ts`, `v3/__tests__/assemble.test.ts`

**Interfaces:** `StrengthRole` + `'beginner'`; `applyDosingRules(blocks, ctx, mode, opts: { reducedBase?: boolean; beginner?: boolean })` — heavy/normal → `beginner`; `AssembleContext.beginner?: boolean`.

- [ ] Test: Einsteiger, schwerer Slot → `3x8-10 r90`, Schnappschuss-Rolle `beginner`; Neu-Auflösung bleibt gleich; Zusatzsätze ändern Einsteiger-Hauptübungen nicht.

### Task 4: Unterkörper-Seitigkeit je Woche

**Files:** `v3/balance.ts`; Test `v3/__tests__/balance.test.ts`

- [ ] Test: zwei Beintage ≥ 60 min ohne schweren Slot (Mo hinge+knee, Do knee) → Woche hat Hinge bi, Knie uni (Gegenmuster), Knie bi.
- [ ] Ab 60 min: schwer bi; Gegenmuster uni; dann je fehlender Kombination (zuerst bi je Muster, dann uni) ein freier normaler Slot; restliche freie Slots → seltenere Seitigkeit ihres Musters.

### Task 5: Auffüllen (Anzahl, Sätze, Kürzen, schwächstes Muster)

**Files:** `v3/fill.ts`, `v3/assemble.ts`, `v3/prepare-v3.ts`; Test `v3/__tests__/fill.test.ts`

**Interfaces:** `exerciseCountRange(minutes: number, beginner: boolean): { min: number; max: number }`; `fillDay` `estimate` liefert `{ minutes: number; exercises: number }`; `DayFill.removedSlots?: string[]`; `setBonus` bis 2, gilt auch für core/accessory (Deckel 4), nicht für Rolle `beginner`.

- [ ] Tests: Schritt über `max` Übungen wird verworfen; ab `min` Übungen zuerst Satz-Schritt; Kürzen über 105 %: optional → accessory index ≥ 1 → core index ≥ 1; leichter Kraftplatz nimmt bei Gleichstand nicht das schwere Muster, Unterkörper die schwächste Kombination Muster × Seitigkeit.

### Task 6: Warn-Prüfungen

**Files:** `v3/plan-checks.ts`, `supabase/test-scripts/v3-debug-lib.ts`, `supabase/test-scripts/review-v3-sports.ts`; Test `v3/__tests__/plan-checks.test.ts`

**Interfaces:** `checkPlanWarnings(sessions: CheckedSession[], ctx: { targetMinutesByDay: Record<number, number>; beginner: boolean; pullRatioMin: number; metaBySlug: Record<string, { strength_pattern: string | null; laterality: string | null; power_type: string | null }> }): string[]`

- [ ] Tests je Warnung: Anzahl außerhalb der Spanne, Push:Pull unter Minimum, fehlendes Oberkörper-Muster ab 60 min, Knie:Hinge außerhalb 0,8–1,25, fehlende Unterkörper-Kombination ab 60 min, Einsteiger mit 3–5 Wdh.

### Task 7: Durchlauf und Bericht

- [ ] Fixture neu exportieren, Snapshots `-u`, alle Tests (Worker, jemp-api), `tsc`, Review-Lauf; Tabelle je Profil und Warnungen.
