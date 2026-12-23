# Zeit-Kürzen nach Säulen-Level — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bei Zeitmangel fällt die höher gewichtete Säule zuletzt weg; bei Gleichstand wird ein Begleit-Kraftblock auf ein Muster gekürzt, statt Plyo/Conditioning zu streichen.

**Architecture:** composeWeek (`v2/composition.ts`) markiert Kraftblöcke mit `role: 'lead' | 'companion'`. `applyScalingLevers` (`week-layout.ts`) bekommt eine neue Schleife: Level-0-Blöcke zuerst, dann Vergleich Säulen-Level des nächsten Nicht-Kraftblocks X gegen Kraft-Level, mit „Kürzen vor Streichen“. Ein Vorher/Nachher-Vergleich auf Prod-Profilen (read-only, lokal) beweist, dass sich nur die gewollten Gruppen ändern.

**Tech Stack:** TypeScript, vitest (`npm test` = `vitest run`), tsx-Debug-Skripte in `supabase/test-scripts/`, lokale Supabase (127.0.0.1:54321/54322), Prod read-only via `/private/tmp/claude-501/s/262225037029/scratchpad/q/q.mjs "<sql>"`.

**Spec:** `docs/superpowers/specs/2026-12-23-time-drop-priority-design.md` (Abschnitte „Regel“, „Klärungen“, „Qualitätssicherung“ sind bindend).

## Global Constraints

- **Keine git-Commits** (Nutzerregel). Die Commit-Schritte der Vorlage entfallen; stattdessen am Task-Ende `git diff --stat` ins Ledger.
- Kein Deploy (Worker Staging/Prod), kein OTA, kein `db push`. Prod-DB nur SELECT.
- Keine personenbezogenen Daten (E-Mail, Name) in Export-Dateien; nur user_id + Planeinstellungen. Exporte liegen nur im Scratchpad.
- composeWeek: nur das `role`-Feld setzen, sonst keine Verhaltensänderung (Anti-Ziel Spec).
- Kein neuer `reason`-Wert in `DroppedBlock`; Schrumpfen wird als Note protokolliert: `Tag <d>: <block_type> auf 1 Muster gekürzt (Zeit)`.
- Geschützt bleiben: warmup, cooldown, `emphasis === 'heavy'`, letzter Kraftblock (`STRENGTH_TYPES`).
- Worker-Verzeichnis: `externals/jemp-temporal-worker` (gleiches git-Repo wie die App, Branch `feat/generator-v3`).

## Review Focus

1. **Überkopf-Pflicht nach dem Schrumpfen:** Wird bei upper_strength das Push-Muster entfernt, findet `v3/balance.ts` (Z. ~86) keinen `push_vertical`-Slot mehr. Erwartet: kein Plan-Check-Verstoß bzw. Wochen-Überkopf kommt aus einem anderen Tag; Vergleich (Task 4) listet Verstöße aus `run.violations` je Gruppe.
2. **Legacy-Blocktypen** `push`/`pull`/`lower_body` (planWorkoutBlocks ohne role, ohne patterns): neue Regel darf sie nicht schrumpfen (keine ≥2 Muster) und muss ohne role über `heavy = lead` funktionieren. Bestehender Test „30-min-Session behält … Oberkörper-Block“ bleibt grün.
3. **Mehrere Nicht-Kraftblöcke mit Level ≥ 1** (z. B. Plyo 3 + Conditioning 1 + Kraft 2): Conditioning (1 < 2) fällt vor jedem Kraft-Schrumpfen. Test in Task 3.
4. **Plyo-Variante ohne upper/lower** (`maximal`/`submaximal`): Level = max(lower, upper) wie heute. Test in Task 3 nutzt `variant: 'maximal'`.
5. **Kraft-Level undefined** (nur Tests/Altprofile): Ls = 0 → jede Säule mit Level ≥ 1 gewinnt. Vergleich weist Profile ohne Kraft-Level gesondert aus (Prod erwartet 0).

---

### Task 1: Vorher-Baseline auf Prod-Profilen (nur Scratchpad, kein Repo-Code)

**Files:**
- Create: `/private/tmp/claude-501/s/262225037029/scratchpad/timedrop/export-profiles.mjs`
- Create: `/private/tmp/claude-501/s/262225037029/scratchpad/timedrop/run-layouts.ts`
- Output: `.../timedrop/profiles.json`, `.../timedrop/before.json`

**Interfaces:**
- Produces: `profiles.json` = Array von userData-Objekten im Format von `supabase/test-scripts/debug-input-*.json` (Felder wie `buildInput` in `v3-debug-lib.ts` sie liest) plus `user_id`. `run-layouts.ts <profiles.json> <out.json>` schreibt je user_id: `{ levels: {strength, maxOther}, group: 'other_higher'|'tie'|'strength_higher', days: [{ day_of_week, minutes, blocks: [{block_type, patterns}], dropped: [...] }], notes: string[], violations: string[] }`.

- [ ] **Step 1:** `export-profiles.mjs`: via q.mjs-Muster (Management API, read-only SELECT) alle Nutzer mit `user_pillar_levels.set_by_wizard` und einem Plan in den letzten 60 Tagen; Planeinstellungen aus `user_profiles` (preferred_workout_days, preferred_day_durations / preferred_session_duration, weekly_schedule, sprints_covered_by_club, training_focus, season_phase, Sport-Slug, Umgebung/Equipment-IDs, day_environments, injury_constraints) + pillar_levels. Keine E-Mail/Name.
- [ ] **Step 2:** `run-layouts.ts`: je Profil `buildInput` + `runV3` aus `supabase/test-scripts/v3-debug-lib.ts` gegen die lokale DB; Layout/Sessions auf obiges Format reduzieren. Gruppe aus Levels: maxOther = max(lower/upper plyo, conditioning).
- [ ] **Step 3:** Lauf: `npx tsx .../timedrop/run-layouts.ts .../profiles.json .../before.json`
  Expected: Datei mit ≥ 1 Eintrag je exportiertem Profil; Fehlerprofile werden gezählt und benannt, brechen den Lauf nicht ab. Zweiter Lauf ergibt identische Datei (Determinismus).

---

### Task 2: role-Markierung in composeWeek

**Files:**
- Modify: `externals/jemp-temporal-worker/src/plan-generation/week-layout.ts:308` (Typ)
- Modify: `externals/jemp-temporal-worker/src/plan-generation/v2/composition.ts:277-300`
- Test: `externals/jemp-temporal-worker/src/plan-generation/v2/__tests__/composition.test.ts`

**Interfaces:**
- Produces: `PlannedWorkoutBlock.role?: 'lead' | 'companion'` — gesetzt an den zwei `leadBlocks.push` (`'lead'`) und den zwei `companionBlocks.push` (`'companion'`). Kein anderer Code liest es außer Task 3.

- [ ] **Step 1: Failing test** `composeWeek markiert Kraftblöcke als lead/companion`: 1 Trainingstag 30 Min, `{ strength: 2, lower_body_plyometrics: 3 }` und 1 Tag 60 Min Upper-Lead-Fall; assert: genau ein Kraftblock je Tag `role === 'lead'`, jeder weitere `upper_strength`/`lower_strength` `role === 'companion'`.
- [ ] **Step 2:** `npx vitest run src/plan-generation/v2/__tests__/composition.test.ts` → FAIL (role undefined).
- [ ] **Step 3:** Feld + vier Zuweisungen ergänzen.
- [ ] **Step 4:** `npx vitest run src/plan-generation/v2` → PASS; `npm test` → alle grün, Snapshots unverändert. Ändert sich ein Snapshot nur durch das neue Feld: Ruling ins Ledger (Feld vor der Serialisierung strippen oder Snapshot aktualisieren, begründet).

---

### Task 3: Neue Kürz-Regel in applyScalingLevers

**Files:**
- Modify: `externals/jemp-temporal-worker/src/plan-generation/week-layout.ts:354-410`
- Test: `externals/jemp-temporal-worker/src/plan-generation/__tests__/week-layout.test.ts`

**Interfaces:**
- Consumes: `role` aus Task 2 (fehlend → `emphasis === 'heavy'` ⇒ lead, sonst companion).
- Produces: unveränderte Signatur `applyScalingLevers(placement, blockPlan, pillarLevels = {})`; Notes um Schrumpf-Zeilen erweitert.

Algorithmus (je Iteration genau eine Aktion, sonst break):
```
Ls = pillarLevels.strength ?? 0
X  = droppbare Nicht-Kraftblöcke, sortiert (pillarLevelFor, SANITY_DROP_ORDER)
if X[0] && level(X[0]) === 0           → X[0] streichen
else if X[0] && level(X[0]) < Ls       → X[0] streichen
else if X[0] && schrumpfbar (companion vor lead; nicht heavy; ≥2 Muster) → schrumpfen
     (upper_strength: Muster mit pattern.startsWith('pull') behalten, sonst erstes;
      lower_strength/andere: erstes Muster behalten)
else if X[0] && level(X[0]) > Ls && streichbarer Kraftblock (nicht heavy, nicht letzter;
     companion vor lead)                → Kraftblock streichen
else if X[0]                           → X[0] streichen   (Gleichstand + Fallback Klärung 3)
else if streichbarer Kraftblock        → streichen (heutiges Verhalten ohne Nicht-Kraft,
                                          bewusst OHNE Schrumpfen: Anti-Ziel Kraft > Rest)
else break
```

- [ ] **Step 1: Failing tests** (neuer `describe('Zeit-Kürzen nach Säulen-Level (23.12.)')`, Blöcke mit `patterns` wie composition sie baut, Tag 30 Min kompakt):
  - `Basketball: Plyo 3 / Kraft 2 → Plyo bleibt, Upper-Companion auf Pull gekürzt`: Blöcke warmup, lower_strength heavy lead 1 Muster, upper_strength companion [push, pull], plyo `variant: 'maximal'`, cooldown; levels `{ strength: 2, lower_body_plyometrics: 3 }` → kept enthält plyo + lower_strength + upper_strength mit genau einem Muster `pull*`; dropped leer; `estimated_minutes ≤ 30`; Note matcht `/auf 1 Muster gekürzt/`.
  - `Basketball mit heavy Lower-Lead 2 Muster` → Plyo bleibt, lower_strength unverändert 2 Muster.
  - `Gleichstand 2/2 → erst Upper auf Pull, Plyo bleibt wenn es passt`.
  - `Gleichstand 2/2, passt nach Schrumpfen nicht → Plyo fällt, Kraft bleibt` (Budget so, dass auch gekürzt über Budget).
  - `Kraft 3 / Plyo 2 → wie heute: Plyo fällt, Upper bleibt mit 2 Mustern`.
  - `Plyo 3 / Kraft 2, Schrumpfen reicht nicht → Companion fällt, Lead + Plyo bleiben`.
  - `Fallback: nur heavy-Lead + Plyo, Budget weiter drüber → Plyo fällt, Note „Budget … nicht erreichbar“, terminiert` (z. B. 20 Min + carries_sprint_block).
  - `Conditioning 1 fällt vor Kraft-Schrumpfen bei Plyo 3 / Kraft 2`.
  - `heavy-Block wird nie geschrumpft` (heavy upper_strength [push,pull] als Lead).
- [ ] **Step 2:** `npx vitest run src/plan-generation/__tests__/week-layout.test.ts` → die neuen Tests FAIL.
- [ ] **Step 3:** Schleife nach obigem Algorithmus umsetzen; Kommentarblock über `applyScalingLevers` auf die neue Regel aktualisieren (Spec-Verweis).
- [ ] **Step 4:** Alt-Test `auch Fokus-Plyo fällt VOR der Komplement-Kraft (Kraft ist Fundament)` widerspricht der Spec (Plyo 3 > Kraft undefined=0). Umschreiben auf: `Fokus-Plyo 3 schlägt Kraft ohne Level` (Plyo bleibt länger als upper_strength). Ruling ins Ledger. Alle anderen Alt-Tests unverändert lassen.
- [ ] **Step 5:** `npm test` → alles grün inkl. `v3/__tests__/plan-snapshots.test.ts`. Jede Snapshot-Änderung: Profil, Tag, alter/neuer Blocksatz und Gruppe (Lx>Ls / Gleichstand) ins Ledger; Änderung in Gruppe Lx<Ls oder ohne Kürzung = Bug → systematic-debugging, nicht Snapshot aktualisieren. `npx tsc --noEmit -p .` → 0 Fehler.

---

### Task 4: Nachher-Vergleich und Bericht

**Files:**
- Create: `/private/tmp/claude-501/s/262225037029/scratchpad/timedrop/diff.mjs`
- Output: `.../timedrop/after.json`, `.../timedrop/report.md`

**Interfaces:**
- Consumes: `before.json`, `run-layouts.ts`, `profiles.json` aus Task 1.

- [ ] **Step 1:** `npx tsx .../run-layouts.ts .../profiles.json .../after.json`.
- [ ] **Step 2:** `diff.mjs before.json after.json > report.md`: je Gruppe (`other_higher`, `tie`, `strength_higher`, `kein Kraft-Level`) Anzahl Profile/Sessions mit geänderten Blöcken; je Änderung user_id-Präfix (8 Zeichen), Tag, Minuten, vorher→nachher Blöcke/Muster/dropped; neue Plan-Check-Verstöße (`violations`) je Gruppe; Gleichstand-Fälle als eigener Abschnitt zum Anschauen.
- [ ] **Step 3:** Expected: `strength_higher` = 0 geänderte Sessions; Profile ohne Kürzung im before = 0 Änderungen; keine neuen Verstöße. Sonst: Befund ins Ledger, zurück zu Task 3 (systematic-debugging).
- [ ] **Step 4:** Basketball-Profil (user_id-Präfix aus Plan d6ef58ce) im Report: nachher Plyo enthalten, Upper auf Pull.

---

## Abschluss

Whole-branch Review (frischer Reviewer) über den Worker-Diff + report.md; danach Bericht an Leonardo mit Report-Pfad und Rulings. Kein Commit, kein Deploy — beides nur auf ausdrückliche Freigabe.
