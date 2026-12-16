# Generator v3 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ein neuer, deterministischer Plan-Generator (v3) neben v2: Rollen statt Tags, Sportgruppen-Prioritäten, Auswahl per Punktwert ohne KI, vier echte Wochen mit Deload. Hinter dem Schalter `user_profiles.generator_version`.

**Architecture:** Neue pure Module unter `externals/jemp-temporal-worker/src/plan-generation/v3/`. Sie nutzen Wochenaufbau, Dosierung, Last und Verletzungsfilter aus v2 weiter. `prepare-v3.ts` erzeugt alle Sessions aller 4 Wochen und gibt sie als `prebuiltSessions` zurück, mit `sessionBuildInputs: []`. Damit läuft die Session-Schleife des Workflows nicht, und der Workflow braucht nur ein zusätzliches Datenfeld an `savePlan`. `savePlan` schreibt eine Vorlage je Woche (`week_index`). App, Swap und Dosierungs-Route lernen `week_index`, Deload und Rollen.

**Tech Stack:** TypeScript, Supabase/Postgres, Temporal-Worker (vitest), jemp-api (node --test + ts-node), Expo-App (jest).

**Spec:** `docs/superpowers/specs/2026-12-15-generator-v3-design.md`

## Global Constraints

- **Start erst nach dem Prod-Push am 16.12. um 5 Uhr.** Neue Migrationen bekommen Zeitstempel ab `20261216120000`. Sie dürfen nicht im Ordner liegen, solange `db push --include-all` für 100300–101200 noch aussteht.
- Keine Commits, kein Prod-Deploy, kein OTA ohne ausdrückliche Freigabe (User-Regel). Staging nur nach Rückfrage.
- Prod-DB nur lesend (`node scripts/support-query.mjs "<sql>" prod`).
- Generator-Logik nur lokal testen (Debug-Skripte), nicht über Staging-Regenerierung.
- v2 bleibt Standard und verhält sich unverändert. Jede Änderung an geteiltem Code (`dosing.ts`, `apply-dosing.ts`, `load.ts`, v2-Buildern) ist nur additiv: neue optionale Parameter, neuer Modus.
- Dateien unter `v3/`, die jemp-api bündelt (`candidates.ts`, `load-class.ts`, `types.ts`), importieren nie openai, zod oder temporal.
- Rollen-Enum exakt: `kraft, accessory, kuer, aktivierung, warmup_mobility, mini_dosis, cooldown, plyo, core, sprint, cod, kondition, mobility_main`.
- Fokus-Enum exakt: `hamstring, leiste, huefte, knie, wade, fuss, nacken, griff, schulter`.
- Prioritäts-Dimensionen exakt: `plyo_direction | accessory_focus | strength_plane | core_plane | conditioning_format | sprint_type`, Gewicht 0–3.
- **Reihenfolge der Tasks:** 1–3, 7, 4, 5–15, 19. Dann **harter Halt**: Die Vergleichsseite geht an Leonardo. Erst nach seiner Abnahme folgen 16, 17, 18 und 20.
- Punktwert-Konstanten (Spec 5.2):
  - Lastklasse 2 und 3 `+30`. Klasse 1 `−15`, wenn für den Slot eine Klasse-2/3-Übung verfügbar ist, sonst `+30`.
  - im A-Block benutzt `−25`
  - letzter Plan an gleicher Stelle `−10`, schnelles Neu-Generieren `−40`
  - Sport-Präferenz `+10`, Ebenen-Ziel `+15`, Level-Nähe `+5`
  - schwerer Slot `+intensity_score × 3`
- Deload (Spec 5.5):
  - Sätze: ab 4 `ceil(sets × 0,65)`, bei 2–3 `sets − 1`, 1 bleibt 1
  - Gewicht (kg) 10 % unter dem Woche-3-Wert, gerundet auf 2,5 kg
  - Wdh., Sekunden und Pausen bleiben
- Wochen A, A, B, B(deload) sind bewusst so (Spec §3.5). Nicht ändern.
- Lastklassen: 3 = barbell, trap_bar, machines, cable_machine, sled, squat_rack · 2 = dumbbell, kettlebell, landmine, plate, medicine_ball, weight_belt · 1 = alles andere / ohne Gerät.
- Verifikation je Task: Worker `cd externals/jemp-temporal-worker && npx vitest run src/plan-generation` grün; bei API-Änderungen `cd externals/jemp-api && node --require ts-node/register --test src/swap-route/*.test.ts src/dosing-route/*.test.ts` grün; bei App-Änderungen `npx jest` grün.
- Lokale DB: `postgresql://postgres:postgres@127.0.0.1:54322/postgres`. Migration lokal anwenden: `psql -f <datei>` und danach den Eintrag in `supabase_migrations.schema_migrations`. In zsh `q(){ psql … -c "$1"; }` statt einer Variablen.

## Review Focus

1. **Altplan in der App:** Ein v2-Plan hat nur Vorlagen mit `week_index = 1`. Die Plan-Ansicht für Woche 3 muss trotzdem die Vorlage zeigen und darf nicht leer sein (Test in Task 17: Fallback auf Woche 1).
2. **Kein Kandidat für einen Kontingent-Schlüssel:** Ein Fußballer zu Hause ohne laterale Plyo-Übung bekommt einen anderen Schlüssel und einen Hinweis. Kein leerer Slot, kein Absturz (Test in Task 11).
3. **Schnelles Neu-Generieren mit nur einer schweren Option:** Der schwere Slot bleibt dann gleich, die normalen Slots wechseln (Test in Task 11).
4. **Laufende Workflows beim Deploy:** Ein Workflow, der mit altem Code gestartet wurde, liefert `savePlan` kein `generatorVersion` und keine `week_index`. `savePlan` muss dann exakt wie heute speichern (Test in Task 16).
5. **Deload und Last-Neuberechnung beim Öffnen:** Eine Woche-4-Session wird nach einem Log in Woche 3 geöffnet. Die Dosierungs-Route muss 10 % unter dem neuen Wert setzen, nicht den vollen Wert (Test in Task 5).

---

### Task 1: Schema-Migration

**Files:**
- Create: `supabase/migrations/20261216120000_generator_v3_schema.sql`

**Interfaces:**
- Produces: Spalten `exercises.roles exercise_role[] not null default '{}'`, `exercises.heavy_ok boolean not null default false`, `exercises.focus accessory_focus`, `exercises.role_max_level jsonb`. Tabelle `sport_priorities` exakt wie Spec 4.3, mit RLS und Select-Policy für authenticated wie `sport_plane_weights` (Migration 20261011110000). `user_profiles.generator_version text not null default 'v2' check (generator_version in ('v2','v3'))`. `workout_plans.generator_version text` (null = Altplan). `workout_plan_sessions.week_index smallint not null default 1 check (week_index between 1 and 4)`. `selection_reason text` und `slot_key text` an `workout_plan_session_block_exercises` und `workout_session_block_exercises`.

Ruling: `workout_plan_sessions` hat heute keinen Unique-Index (geprüft 15.12.). Deshalb kommt nur die Spalte dazu und kein neuer Unique-Index. `slot_key` ist neu gegenüber der Spec. Ohne ihn lässt sich „im letzten Plan an derselben Stelle“ (5.2) nicht feststellen.

- [ ] **Step 1:** Migration schreiben: zwei Enums, Spalten, Tabelle, Index `sport_priorities(dimension)`, Kommentare je Spalte (deutsch, ein Satz).
- [ ] **Step 2:** Lokal anwenden. Prüfen: `q "select column_name from information_schema.columns where table_name='exercises' and column_name in ('roles','heavy_ok','focus','role_max_level')"` liefert 4 Zeilen.
- [ ] **Step 3:** Prüfen, dass der Check greift: `q "insert into sport_priorities(athletic_group, sport_id, dimension, key, weight) values ('general', null, 'plyo_direction', 'vertical', 4)"` muss mit einem Check-Fehler scheitern.
- [ ] **Step 4:** Worker-Tests laufen grün. Das Schema ändert kein Verhalten.

### Task 2: Prioritäten-Seed

**Files:**
- Create: `supabase/migrations/20261216120100_seed_sport_priorities.sql`

**Interfaces:**
- Consumes: `sport_priorities` (Task 1), `sports.athletic_group`, `sports.slug`.
- Produces: Zeilen für alle 7 Gruppen und 6 Dimensionen, dazu 4 Sport-Ausnahmen.

Werte (Gruppen-Schlüssel: combat_striking = Kampfsport Stand, combat_hybrid, combat_grappling, sprint_field, jump_court, racket_throw, general):

| plyo_direction | vertical | horizontal | lateral | rotational |
|---|---|---|---|---|
| combat_striking | 1 | 2 | 3 | 3 |
| combat_hybrid | 2 | 3 | 2 | 3 |
| combat_grappling | 1 | 3 | 1 | 2 |
| sprint_field | 2 | 3 | 3 | 1 |
| jump_court | 3 | 2 | 2 | 1 |
| racket_throw | 1 | 2 | 3 | 3 |
| general | 2 | 2 | 2 | 2 |

| accessory_focus | hamstring | leiste | huefte | knie | wade | fuss | nacken | griff | schulter |
|---|---|---|---|---|---|---|---|---|---|
| combat_striking | 1 | 2 | 2 | 1 | 2 | 1 | 3 | 1 | 2 |
| combat_hybrid | 2 | 2 | 2 | 1 | 1 | 1 | 3 | 2 | 1 |
| combat_grappling | 1 | 2 | 2 | 1 | 1 | 0 | 3 | 3 | 2 |
| sprint_field | 3 | 3 | 2 | 2 | 3 | 2 | 0 | 1 | 1 |
| jump_court | 2 | 2 | 3 | 3 | 3 | 2 | 0 | 1 | 2 |
| racket_throw | 2 | 2 | 2 | 2 | 2 | 2 | 0 | 2 | 3 |
| general | 1 | 1 | 2 | 1 | 2 | 1 | 0 | 1 | 1 |

Sport-Ausnahmen (`sport_id` über den Slug): `football` nacken 3, `rugby` nacken 3, `ice_hockey` nacken 2, `swimming` schulter 3. (`football` = American Football; Fußball ist `soccer`.)

`strength_plane` und `conditioning_format` werden per `insert … select` aus `sport_plane_weights` bzw. `sport_conditioning_weights` umgelegt:
- Herkunft je Gruppe: combat_* ← combat_sports, sprint_field ← team_sports, jump_court ← team_sports, racket_throw ← racket_sports, general ← other.
- Prozent → Gewicht: 0 → 0, 1–19 → 1, 20–49 → 2, ≥50 → 3.
- Schlüssel `strength_plane` = `<pattern>:<plane>` mit den Pattern-Werten der Alt-Tabelle (`knee_dominant|hinge|push|pull`).

Vorschlag (Ruling, kommt auf die Abnahmeliste, die Spec nennt nur die Richtung):

| core_plane | sagittal | frontal | transverse |
|---|---|---|---|
| combat_* | 2 | 1 | 3 |
| racket_throw | 2 | 1 | 3 |
| jump_court | 3 | 2 | 1 |
| sprint_field | 2 | 2 | 2 |
| general | 2 | 1 | 1 |

| sprint_type | acceleration | max_velocity | resisted |
|---|---|---|---|
| combat_* | 3 | 0 | 3 |
| sprint_field | 3 | 2 | 2 |
| jump_court | 3 | 1 | 1 |
| racket_throw | 3 | 0 | 1 |
| general | 2 | 1 | 1 |

- [ ] **Step 1:** Migration schreiben, idempotent (`on conflict do nothing` auf dem Unique-Index).
- [ ] **Step 2:** Lokal anwenden. Prüfen: `q "select athletic_group, dimension, count(*) from sport_priorities where athletic_group is not null group by 1,2 order by 1,2"`. Erwartet je Gruppe: plyo_direction 4, accessory_focus 9, core_plane 3, sprint_type 3, conditioning_format 3, strength_plane 12.
- [ ] **Step 3:** `q "select s.slug, p.key, p.weight from sport_priorities p join sports s on s.id=p.sport_id order by 1"` liefert genau die 4 Ausnahmen.

### Task 3: Rollen-Vorbelegung und Prüfliste

**Files:**
- Create: `supabase/migrations/20261216120200_prefill_exercise_roles.sql`
- Create: `supabase/checks/v3-role-review.sql` (ein SELECT, read-only, läuft lokal und über support-query)

**Interfaces:**
- Consumes: Task 1. Heutige Felder plus `exercise_blocks`/`block_types.slug` (Tags).
- Produces: `roles`, `heavy_ok`, `focus` und `role_max_level` für alle Übungen. `max_level` bleibt unverändert, weil v2 es weiter liest. Es geht erst in der Aufräum-Migration nach dem Umstieg auf 100.

Regeln (Spec §8, präzisiert; „Tag X“ = `exercise_blocks` mit `block_types.slug = X`; „ungetaggt“ = keine Zeile):

| Rolle | Bedingung |
|---|---|
| kraft | Kategorie strength, `strength_pattern` gesetzt, `mobility_type` ≠ loaded, Tag primary/secondary oder ungetaggt |
| accessory | Kategorie strength, kein Muster, kein `core_type`, Tag accessory oder ungetaggt, Region in hamstring/groin/hip/calf/ankle/neck/forearm/shoulder; dazu `wall_sit` |
| kuer | Kategorie strength, kein Muster, kein `core_type`, Region bicep/tricep/forearm/shoulder |
| aktivierung | Kategorie strength mit Tag warmup; dazu `band_pull_apart`, `banded_face_pull` |
| warmup_mobility | Kategorie mobility, `mobility_type` ≠ loaded, Tag warmup oder ungetaggt; dazu leichte Plyo (Kategorie jumps/lower_body_plyometrics, ohne `sprint_type`, Intensität ≤ 3, nicht explosiv) |
| mini_dosis | SQL-Gegenstück zu `isCnsMicroDoseExercise` (pool.ts:378), Slug-Listen aus `SPEED_FRAMING_SLUGS` und `RUNNING_LANE_DRILL_SLUGS` |
| cooldown | Kategorie mobility, `mobility_type` ≠ loaded, Tag cooldown oder ungetaggt |
| plyo | `plyo_slot` gesetzt, ohne `sprint_type`, Intensität ≥ 3, Kategorie jumps/lower_body_plyometrics/upper_body_plyometrics |
| core | `core_type` gesetzt |
| sprint / cod | `sprint_type` gesetzt / Kategorie cod |
| kondition | SQL-Gegenstück zu `isConditioningExercise` (build-simple-sessions.ts:21), Grenzen aus `CONDITIONING_MIN/MAX_INTENSITY` |
| mobility_main | Kategorie mobility und (`mobility_type` = loaded oder dynamisch mit Intensität ≥ 3) |

- `heavy_ok`: kraft, sagittal, Intensität ≥ 5, Tag primary, nicht `isometric_type = 'overcoming'`.
- `focus`: aus `body_region`: hamstring→hamstring, groin→leiste, hip→huefte, calf→wade, ankle→fuss, neck→nacken, forearm→griff, shoulder→schulter; `wall_sit`→knie.
- `role_max_level`: nur wenn `max_level < 100`, dann `{rolle: max_level}` für jede Rolle außer warmup_mobility, aktivierung, mini_dosis, cooldown. Diese Rahmen-Rollen sind wie heute ohne Höchstlevel.
- `updated_at` aller geänderten Zeilen hochsetzen, damit `push-exercises` sie mitnimmt.

Prüfliste: Übungen mit `is_live` und keiner Rolle, mehr als 3 Rollen, accessory ohne `focus`, oder `focus` aus `body_region`, ohne dass `exercise_regions` diese Region als primary führt. Spalten: slug, name, roles, focus, Grund.

- [ ] **Step 1:** Migration schreiben und lokal anwenden.
- [ ] **Step 2:** Stichproben. Die Zeilen müssen genau so lauten:
  - `back_squat` → `{kraft}`, heavy_ok true
  - `banded_monster_walk` → `{aktivierung}`
  - `copenhagen_plank` → `{accessory}`, focus leiste
  - `bodyweight_squat` → enthält aktivierung, und `role_max_level->>'kraft' = '30'`, falls kraft gesetzt ist
  - `wall_sit` → enthält accessory, focus knie
- [ ] **Step 3:** Prüfliste ausführen (`psql -f supabase/checks/v3-role-review.sql`), als HTML-Seite ins Scratchpad legen und Leonardo zur Durchsicht geben. Korrekturen kommen als eigene Migration `20261216120300_role_review_fixes.sql` und nicht in die Vorbelegung.

### Task 4: Datencheck

Wird nach Task 7 ausgeführt, weil es `V3Exercise` und `ROLE_BLOCK` braucht.

**Files:**
- Create: `externals/jemp-temporal-worker/src/plan-generation/v3/data-check.ts`
- Create: `externals/jemp-temporal-worker/src/plan-generation/v3/__tests__/data-check.test.ts`
- Create: `supabase/test-scripts/check-v3-data.ts` (lokal, nach `db reset`, Exit-Code 1 bei Fehlern)
- Create: `supabase/checks/v3-data-check.sql` (Strukturprüfungen als ein SELECT, für Prod über support-query)

**Interfaces:**
- Consumes: `dosableInBlock` (apply-dosing.ts), `strengthHalf` (pool.ts), `ROLE_BLOCK` (Task 7).
- Produces: `checkExerciseData(exercises: V3Exercise[], rules: DosingRule[], goal: DosingGoal): { errors: string[]; warnings: string[] }`. Außerdem `thinPriorityKeys(exercises: V3Exercise[], priorities: PriorityRow[], min = 3): string[]` für die Warnung „weniger als 3 Übungen je Schlüssel mit Gewicht > 0“.

Ruling: Die Dosierungs-Vollständigkeit prüft nur das lokale TS-Skript. Die Regeln kommen über Migrationen, lokal und Prod sind also identisch. Das SQL für Prod prüft die Struktur.

- [ ] **Step 1: Tests schreiben**, je Regel ein Fall:
  - `'kraft ohne Muster ist ein Fehler'`: Fehlertext enthält Slug und `kraft ⇒ strength_pattern`.
  - `'accessory ohne focus'`
  - `'plyo ohne plyo_direction'`
  - `'heavy_ok ohne kraft'`
  - `'keine Rolle'`
  - `'Halte-Übung mit Rolle accessory ohne isometric-Regel'`: Regeln ohne `isometric_yielding`/accessory → Fehler. Mit Regel → kein Fehler.
  - `'kraft unten prüft lower_strength, oben upper_strength'`
  - `'is_live=false wird nicht geprüft'`
  - `thinPriorityKeys` mit 2 lateralen Plyo-Übungen und Gewicht 3 → `['plyo_direction:lateral']`
- [ ] **Step 2:** `npx vitest run src/plan-generation/v3/__tests__/data-check.test.ts` → FAIL.
- [ ] **Step 3:** Implementieren. Das Skript liest den Katalog wie `prepare-v3` (Task 15, zuerst ein Inline-Loader), gibt Fehler und Warnungen aus und endet mit Exit 1 bei Fehlern.
- [ ] **Step 4:** Tests PASS. Dann `npx tsx supabase/test-scripts/check-v3-data.ts` lokal. Fehler aus der Vorbelegung gehen in die Review-Fix-Migration (Task 3 Step 3), bis der Exit-Code 0 ist. Die Warnungen landen in `project_reshoot_list` (Memory).

### Task 5: Dosierungs-Modus `deload`

**Files:**
- Modify: `externals/jemp-temporal-worker/src/plan-generation/v2/dosing.ts`
- Modify: `externals/jemp-temporal-worker/src/plan-generation/v2/load.ts` (`deloadLoad`, `SessionLoadRow`, `planSessionLoadUpdates`)
- Modify: `externals/jemp-api/src/dosing-route/index.ts` (setzt `deload` an der Last-Zeile)
- Test: `v2/__tests__/dosing.test.ts`, `v2/__tests__/load.test.ts`, `v2/__tests__/apply-dosing.test.ts`

**Interfaces:**
- Produces:
  - `DosingMode = 'normal' | 'reduced' | 'deload'`
  - `deloadSets(sets: number): number` (Export aus dosing.ts): `sets >= 4 ? Math.ceil(sets * 0.65) : sets >= 2 ? sets - 1 : sets`
  - `DELOAD_LOAD_FACTOR = 0.9` und `deloadLoad(snap: LoadSnapshot): LoadSnapshot` (Export aus load.ts): bei `type 'kg'` `roundToStep(value × 0.9)` mit dem vorhandenen `STEP_KG` 2,5. Ergibt das 0 oder weniger, bleibt der Wert. `rpe` bleibt unverändert.
  - `SessionLoadRow.deload?: boolean`: Ist es true, wendet `planSessionLoadUpdates` `deloadLoad` auf das neu aufgelöste Ergebnis an, bevor es mit dem Schnappschuss verglichen wird.

- [ ] **Step 1: Tests schreiben:**
  - `deloadSets`: 7→5, 5→4, 4→3, 3→2, 2→1, 1→1
  - `stufeFor(5, 'deload') === 3` (die Stufe sinkt nicht)
  - `resolveDosing` im Modus deload: Regel `sets 3` → `sets 2`; Wdh., Sekunden und Pause gleich wie bei normal
  - Snapshot `mode: 'deload'` bleibt bei `planSessionDosingUpdates` erhalten
  - `deloadLoad({type:'kg', value:60})` → 55 (54 auf 2,5 gerundet); `deloadLoad({type:'kg', value:100})` → 90; rpe unverändert
  - `planSessionLoadUpdates` mit `deload: true`, Schnappschuss kg 55, neuer Log 70 → Update auf 62,5; gleicher Stand → kein Update (idempotent); mit `deload: false` → 70 (Review Focus 5)
- [ ] **Step 2:** Tests FAIL.
- [ ] **Step 3:** Implementieren. In `resolveDosing` gilt `sets = deloadSets(rule.sets)` im Modus deload, vor dem `dosing_override`-Deckel. In der Route `deload: e.resolved_dosing?.mode === 'deload'` beim Bau der `SessionLoadRow`. Bei der Generierung wendet Task 14 `deloadLoad` auf die Woche-4-Lasten an.
- [ ] **Step 4:** Worker- und API-Tests PASS. Deploy-Kopplung: Worker und API gehen zusammen raus, weil die API `dosing.ts` bündelt.

### Task 6: Hooks in den v2-Buildern

**Files:**
- Modify: `v2/build-speed-session.ts`, `v2/build-simple-sessions.ts`
- Test: `v2/__tests__/build-speed-session.test.ts`, `v2/__tests__/build-simple-sessions.test.ts`

**Interfaces:**
- Produces:
  - `buildSpeedSession` nimmt optional `order?: (pool: V2Exercise[]) => V2Exercise[]` und `mainSprintType?: 'acceleration' | 'max_velocity' | 'resisted'`.
  - `buildConditioningSession` nimmt optional `order?`.
  - `order` ersetzt nur die Sortierung `byIntensityThenSlug` der Pools. `mainSprintType` filtert den Pool für den Hauptsprint; ist er leer, gilt der volle Pool.
  - Hauptsprint-Distanz mit `mainSprintType`: acceleration 20 m, max_velocity 30 m, resisted 20 m. Ohne Parameter bleibt alles wie heute (20 m).
  - Export `SPRINT_DISTANCE_M` aus build-speed-session.ts.

- [ ] **Step 1: Tests schreiben:**
  - ohne Hooks identisch zum Snapshot des heutigen Verhaltens (vorhandene Tests unverändert grün)
  - `order` umgekehrt → anderer Hauptsprint bzw. andere Conditioning-Übung
  - `mainSprintType: 'max_velocity'` mit `allowMaxVelocity` → Übung mit diesem Typ, 30 m
  - Typ ohne Kandidat → Fallback auf den Gesamtpool
- [ ] **Step 2–4:** FAIL → implementieren → PASS.

### Task 7: v3-Typen, Rollen-Zuordnung, Prioritäten-Auflösung

**Files:**
- Create: `v3/types.ts`, `v3/priorities.ts`
- Test: `v3/__tests__/priorities.test.ts`

**Interfaces:**
- Produces (`types.ts`, ohne Laufzeit-Importe außer Typen aus `v2/pool`):
  - `ExerciseRole`, `AccessoryFocus`, `PriorityDimension`, `WeekBlock = 'A' | 'B'`
  - `V3Exercise = V2Exercise & { roles: ExerciseRole[]; heavy_ok: boolean; focus: AccessoryFocus | null; role_max_level: Partial<Record<ExerciseRole, number>> | null; load_class: 1 | 2 | 3; user_level: number | null }`
  - `ROLE_BLOCK: Record<string, ExerciseRole>`: lower_strength/upper_strength → kraft, accessory → accessory, optional → kuer, core → core, plyo → plyo, sprint → sprint, cod → cod, conditioning → kondition
  - `SlotSpec = { role: ExerciseRole; pattern?: string; emphasis?: 'heavy' | 'normal' | 'light'; dimension?: PriorityDimension; quotaKey?: string; plyoVariant?: 'lower' | 'upper' | null }`
  - `Slot = SlotSpec & { key: string; weekBlock: WeekBlock; dayOfWeek: number; blockType: string; index: number }`. `key` = `${weekBlock}:${dayOfWeek}:${blockType}:${index}`
  - `Selection = { slot: Slot; exercise: V3Exercise | null; reason: string; candidateCount: number }`
  - `PriorityRow = { athletic_group: string | null; sport_id: string | null; dimension: PriorityDimension; key: string; weight: number }`
- Produces (`priorities.ts`):
  - `DIMENSION_KEYS: Record<PriorityDimension, string[]>`. strength_plane = 4 Muster × 3 Ebenen als `pattern:plane`.
  - `resolvePriorities(rows: PriorityRow[], athleticGroup: string | null, sportId: string | null): (dimension: PriorityDimension, key: string) => 0 | 1 | 2 | 3`
  - `weightsFor(lookup, dimension): Record<string, number>`

- [ ] **Step 1: Tests schreiben:**
  - Sport-Eintrag schlägt Gruppe (`football` nacken 3 gegen sprint_field 0)
  - Gruppe ohne Eintrag → general
  - general ohne Eintrag → 1
  - `athleticGroup` null → general
  - Gewicht 0 bleibt 0 und fällt nicht auf general zurück
- [ ] **Step 2–4:** FAIL → implementieren → PASS.

### Task 8: Kontingente

**Files:**
- Create: `v3/quota.ts`
- Test: `v3/__tests__/quota.test.ts`

**Interfaces:**
- Produces:
  - `allocateQuota(weights: Record<string, number>, slotCount: number): Record<string, number>`
  - `spreadQuota(slots: Slot[], counts: Record<string, number>, weights: Record<string, number>): Map<string, string>` (slot.key → Schlüssel)

Algorithmus `allocateQuota` (Spec 5.1):
1. Schlüssel mit Gewicht ≥ 1, sortiert nach Gewicht absteigend, dann Schlüssel alphabetisch.
2. Je 1 Slot, solange Slots da sind.
3. Den Rest nach Hare-Niemeyer auf die Gewichte verteilen: Ganzzahlanteil, dann größte Reste. Gleichstand zuerst nach Gewicht, dann alphabetisch.

Algorithmus `spreadQuota`: Die Slots in der Reihenfolge (weekBlock, dayOfWeek, index) durchgehen. Jeder Slot bekommt den Schlüssel mit dem größten Restbedarf, der die folgenden Bedingungen erfüllt, und zwar in dieser Rangfolge:
- (a) nicht schon am selben Tag desselben Wochen-Blocks
- (b) nicht am Nachbartag (`circularDayDistance` = 1) desselben Wochen-Blocks
- (c) Anzahl im aktuellen Wochen-Block < `ceil(Gesamt/2)`

Erfüllt kein Schlüssel alle drei, wird die zuletzt genannte Bedingung zuerst fallengelassen. Gleichstand: Gewicht, dann alphabetisch.

- [ ] **Step 1: Tests schreiben:**
  - `'Basketball 12 Plyo-Slots'`: `{vertical:3,horizontal:2,lateral:2,rotational:1}` → Summe 12, vertical 5, horizontal 3, lateral 3, rotational 1
  - `'min-1 bei wenigen Slots'`: 3 Slots, 4 Schlüssel mit Gewicht ≥ 1 → die 3 schwersten je 1
  - `'Gewicht 0 bekommt nie einen Slot'`
  - `'0 Slots → leeres Ergebnis'`
  - `'spreadQuota: Schlüssel mit 2 Slots → je 1 in A und B'`
  - `'spreadQuota: nie zweimal derselbe Schlüssel am selben Tag, wenn vermeidbar'`
  - `'deterministisch'`: zweimal derselbe Aufruf → gleiche Map
- [ ] **Step 2–4:** FAIL → implementieren → PASS.

### Task 9: Slots aus dem Wochenaufbau

**Files:**
- Create: `v3/slots.ts`
- Test: `v3/__tests__/slots.test.ts`

**Interfaces:**
- Consumes: `WeekLayout` (`week-layout.ts`), `LIGHT_ADDITION_MIN_MINUTES`, `toPatternFamily` (plane-emphasis.ts), Task 7.
- Produces:
  - `BLOCK_SLOTS = { plyo: 2, core: 1, accessory: 1, optional: 1 }`
  - `buildSlots(layout: WeekLayout): Slot[]`: Slots für A und B (gleiche Struktur, `weekBlock` unterschiedlich), ohne Warm-up/Cool-down (das macht Task 12).

Regeln:
- Kraftblock: ein Slot je Muster (`emphasis` aus dem Muster). Dazu 1 leichter Slot (`emphasis: 'light'`, `pattern` = Muster des schweren Slots), wenn der Tag `minutes ≥ LIGHT_ADDITION_MIN_MINUTES` hat und der Block ein schweres Muster trägt.
- Plyo: `BLOCK_SLOTS.plyo`, +1 bei Block-`emphasis` heavy. `plyoVariant` aus `block.variant` (lower/upper, sonst null). Dimension `plyo_direction`.
- Core: `BLOCK_SLOTS.core`, +1 ab 75 Minuten. Dimension `core_plane`.
- Accessory: `BLOCK_SLOTS.accessory`, +1 ab 75 Minuten. Dimension `accessory_focus`.
- Optional: `BLOCK_SLOTS.optional`, ohne Dimension.
- Normaler Kraft-Slot: Dimension `strength_plane`, Kontingent je Musterfamilie.
- `carries_sprint_block`: 1 Slot `sprint`, Dimension `sprint_type`.

Ruling: Die Spec lässt die Anzahl je Block offen („wie v2“, und v2 ließ das die KI zwischen 1 und 2 wählen). Die Konstanten sind Startwerte und werden auf der Vergleichsseite (Task 19) justiert.

- [ ] **Step 1: Tests schreiben** (Layout-Fixtures aus `v2/__tests__/fixtures.ts`):
  - 3-Tage-Woche → A und B haben identische Slot-Strukturen
  - 60-Minuten-Tag ohne leichten Slot, 90-Minuten-Tag mit
  - Upper-Plyo-Block → `plyoVariant: 'upper'`
  - Sprint-Block nur bei `carries_sprint_block`
  - Schlüssel sind eindeutig
- [ ] **Step 2–4:** FAIL → implementieren → PASS.

### Task 10: Lastklasse, Kandidaten, Punktwert

**Files:**
- Create: `v3/load-class.ts`, `v3/candidates.ts`, `v3/score.ts`
- Modify: `v2/exercise-filter.ts` (Export `usableEquipmentIds(maps: ExerciseFilterMaps, dayEnvId: string | null): Set<string>`, gleiche Logik wie das innere `equipUsable`)
- Test: `v3/__tests__/load-class.test.ts`, `v3/__tests__/candidates.test.ts`, `v3/__tests__/score.test.ts`

**Interfaces:**
- Produces (`load-class.ts`):
  - `LOAD_CLASS_BY_EQUIPMENT: Record<string, 2 | 3>`, Werte aus den Global Constraints
  - `loadClassOf(usableEquipmentSlugs: string[]): 1 | 2 | 3` (Maximum, ohne Gerät 1)
- Produces (`candidates.ts`, von jemp-api gebündelt):
  - `withinRoleLevel(ex: V3Exercise, role: ExerciseRole, level: number | null): boolean`. Level `null` → true. Grenze `ex.role_max_level?.[role]`; bei gesetztem `role_max_level` ohne die Rolle gilt 100; bei `role_max_level` null gilt `ex.max_level`. `min_level` gilt immer.
  - `fillsSlot(ex: V3Exercise, spec: SlotSpec): boolean`:
    - Rolle
    - kraft: `strength_pattern === spec.pattern`. Bei heavy zusätzlich `heavy_ok` und nicht `light_only`. Überwindende Isometrie nur bei `emphasis: 'light'`.
    - plyo: Kategorie passend zu `plyoVariant` (wie pool.ts:426), `plyo_direction === quotaKey`
    - accessory: `focus === quotaKey`
    - core: `movement_type === quotaKey`
    - sprint: `sprint_type === quotaKey`
    - ohne `quotaKey` entfällt die Schlüssel-Bedingung
    - kraft filtert nie nach `quotaKey`: die Ebene (`strength_plane`) ist nur der `+15`-Bonus über `planeTarget`
  - `swapSlotSpec(blockType: string, current: V3Exercise, assignedPattern: string | null, patternEmphasis: 'heavy' | 'normal' | null): SlotSpec | null`: Schlüssel aus der aktuellen Übung (Richtung/Fokus/Ebene)
- Produces (`score.ts`):
  - `SCORE`: die Konstanten aus den Global Constraints
  - `ScoreContext = { topLoadClass: 1 | 2 | 3; heavy: boolean; usedInA: Set<string>; lastPlanSlug: string | null; quickRegen: boolean; planeTarget: string | null }`
  - `scoreCandidate(ex: V3Exercise, ctx: ScoreContext): { score: number; parts: string[] }`
  - `seedRank(userId: string, planCount: number, slotKey: string, slug: string): number` (FNV-1a 32 Bit über `${userId}|${planCount}|${slotKey}|${slug}`)
  - `pickBest(cands: V3Exercise[], ctx: ScoreContext, seed: { userId: string; planCount: number; slotKey: string }): { exercise: V3Exercise; reason: string } | null`. Höchster Punktwert, Gleichstand über den kleinsten `seedRank`.
  - Level-Nähe: `user_level != null && min_level <= user_level && min_level >= user_level * 2 / 3`
  - `usedInA` enthält `exerciseFamily(slug)` (week-variation.ts)
  - Begründung: Teile mit `·` verbunden, z. B. `hinge · Klasse 2 · neu im Block B`

- [ ] **Step 1: Tests schreiben:**
  - `loadClassOf(['dumbbell','resistance_band']) === 2`, `loadClassOf([]) === 1`
  - `fillsSlot`: Monster Walk (nur aktivierung) füllt keinen Kraft-Slot; Back Squat ohne `heavy_ok` füllt keinen schweren Slot; Plyo mit falscher Richtung → false
  - `withinRoleLevel`: Bodyweight Squat `{kraft:30}`, Level 60 → kraft false, aktivierung true
  - Punktwert: Kurzhantel-Row (Klasse 2) schlägt Band-Row (Klasse 1) bei `topLoadClass` 2 mit `+30` zu `−15`
  - `'Klasse 2 und 3 gleich'`: Beinpresse (Klasse 3) und Bulgarian Split Squat mit Kurzhantel (Klasse 2), sonst gleiche Daten → gleicher Lastklassen-Anteil (`+30`). Der Gewinner hängt nur an den übrigen Teilen bzw. am Seed.
  - nur Klasse 1 verfügbar (`topLoadClass` 1) → Band-Row bekommt `+30`
  - schneller Neustart: `lastPlanSlug` −40, sonst −10
  - Gleichstand: gleicher Seed → gleicher Gewinner; anderer `planCount` → bei ≥ 3 Gleichständen in mindestens einem von 10 Seeds ein anderer Gewinner
  - Begründung enthält Muster und Klasse
- [ ] **Step 2–4:** FAIL → implementieren → PASS. Prüfen, dass `candidates.ts`, `load-class.ts` und `types.ts` keine Imports von openai/zod/temporal haben (`grep`).

### Task 11: Auswahl für alle Slots

**Files:**
- Create: `v3/select.ts`
- Test: `v3/__tests__/select.test.ts`

**Interfaces:**
- Consumes: Tasks 7–10.
- Produces:
  - `PreviousPlan = { quick: boolean; slugBySlotKey: Record<string, string>; heavySlugByPattern: Record<string, string> }`
  - `SelectInput = { slots: Slot[]; quotaBySlot: Map<string, string>; fallbackOrder: (dimension: PriorityDimension) => string[]; poolForDay: (dow: number) => V3Exercise[]; planeTargetBySlot: Map<string, string | null>; userId: string; planCount: number; previous: PreviousPlan | null }`
  - `selectPlan(input: SelectInput): { selections: Selection[]; notes: string[] }`

Ablauf:
1. **Schwere Slots zuerst**, einmal je Muster für den ganzen Plan. Die Wahl gilt in A und B für alle schweren Slots dieses Musters. Bei `previous.quick` und ≥ 2 Kandidaten wird `previous.heavySlugByPattern[pattern]` ausgeschlossen.
2. **Block A**, Slots in (Tag, Block-Reihenfolge, Index). Kandidaten = `fillsSlot` ∩ Tages-Pool, ohne die schweren Übungen des Plans in Nicht-schwer-Slots (sofern Alternativen da sind) und ohne Familien, die in dieser Wochenvorlage schon vorkommen (sofern Alternativen da sind).
3. **Block B** genauso, mit `usedInA` = Familien aus A.
4. Ein Slot ohne Kandidaten mit seinem Schlüssel: `fallbackOrder(dimension)` durchgehen (Gewicht absteigend, ≥ 1), dann ohne Schlüssel. Note `Tag X: <dimension> <key> ohne Kandidaten → <neuer key>`.
5. Ohne jeden Kandidaten: `exercise: null`, Note. Der Block wird in Task 14 gedroppt (reason coverage).

- [ ] **Step 1: Tests schreiben:**
  - `'schwerer Slot in A und B gleich'`
  - `'keine Familie doppelt in einer Wochenvorlage'`
  - `'B vermeidet A, wenn Alternativen da sind'`
  - `'Schlüssel ohne Kandidat fällt auf den nächsten Schlüssel'` (Review Focus 2), mit Note
  - `'schneller Neustart: normale Slots wechseln, wenn es Alternativen gibt'`
  - `'schneller Neustart mit nur einem heavy_ok-Kandidaten: schwerer Slot bleibt'` (Review Focus 3)
  - `'zwei schnelle Generierungen unterscheiden sich in jedem Slot mit ≥ 2 Kandidaten'` (Spec 5.2a)
  - `'bestimmt: gleiche Eingabe → gleiche Auswahl'`
- [ ] **Step 2–4:** FAIL → implementieren → PASS.

### Task 12: Rahmen (Warm-up, Cool-down)

**Files:**
- Modify: `v2/pool.ts` (nur `matchesPrepRegions` exportieren)
- Create: `v3/frame.ts`
- Test: `v3/__tests__/frame.test.ts`

**Interfaces:**
- Consumes: `sessionPrepRegions`, `matchesPrepRegions`, `needsCnsMicroDose` (pool.ts), `codMicroCnsPool` (prepare-v2.ts), `COMPACT_SESSION_THRESHOLD_MINUTES`, `scoreCandidate`/`pickBest` (ohne Lastklasse: `topLoadClass` = Klasse des Kandidaten).
- Produces: `buildFrame(input: { workout: FinalWorkout; day: PlacedDay; weekBlock: WeekBlock; pool: V3Exercise[]; usedInA: Set<string>; seed: { userId: string; planCount: number }; codNarrow: boolean }): { warmup: Selection[]; cooldown: Selection[] }`

Regeln (Spec 5.3):
- Warm-up: `warmup_mobility` passend zu den Prep-Regionen. 2 Übungen in einer Kompakt-Session, sonst 3. Unter 2 Treffern gilt der volle Pool.
- Dann 1 `aktivierung`: an Tagen mit Unterkörper-Kraft Region hip/glute, sonst (Oberkörper-Kraft) Region shoulder/upper_back, über `regions`.
- Dann 1 `mini_dosis`, nur wenn `needsCnsMicroDose(blocks) && !day.suppress_micro_dose`. Bei `codNarrow` nur aus Kategorie cod, falls vorhanden.
- Cool-down: `cooldown`-Rolle, 2 Übungen kompakt, sonst 3. Höchstens eine mit `mobility_type` dynamic, und die steht vorn.
- Slot-Schlüssel `A:<dow>:warmup:<i>` bzw. `cooldown`. Rotation je A/B über den Punktwert.

- [ ] **Step 1: Tests schreiben:**
  - Reihenfolge Mobility → Aktivierung → Mini-Dosis
  - Oberkörper-Tag ohne Mini-Dosis, aber mit Schulter-Aktivierung
  - Unterkörper-Tag mit Hüft-Aktivierung
  - Cool-down: höchstens 1 dynamische Übung, und sie steht vorn
  - A und B unterscheiden sich, wenn der Pool groß genug ist
  - Kompakt: 2 + 1 (+1) bzw. 2
- [ ] **Step 2–4:** FAIL → implementieren → PASS.

### Task 13: Speed, Kondition, Mobility

**Files:**
- Create: `v3/prebuilt.ts`
- Test: `v3/__tests__/prebuilt.test.ts`

**Interfaces:**
- Consumes: Builder-Hooks aus Task 6, `pickFinisherFormat` (conditioning-format.ts), Task 8, Task 10.
- Produces:
  - `scoreOrder(seed: { userId: string; planCount: number; slotKey: string }): (pool: V2Exercise[]) => V2Exercise[]` (Gleichstand über `seedRank`, ohne Lastklasse)
  - `buildPrebuiltForBlock(input: { layout: WeekLayout; weekBlock: WeekBlock; …v2-Builder-Eingaben…; sprintTypeByDay: Map<number, string>; formatByDay: Map<number, ConditioningFormat>; seed }): { sessions: PlannedSessionLike[]; notes: string[] }`
  - `conditioningWeightsFromPriorities(w: Record<string, number>): ConditioningWeights` (Gewicht × 10, für `pickFinisherFormat`)
  - `deloadPrebuilt(session: PlannedSessionLike): PlannedSessionLike`: `deloadSets` (Task 5) auf alle Blöcke außer warmup/cooldown

Ruling (Spec 5.4 „gleiche Struktur, Auswahl über Punktwert und Rotation“): Speed und Kondition bekommen `order = scoreOrder(…)`. Mobility behält ihre Fensterrotation, mit `planCount = planCount * 2 + (weekBlock === 'B' ? 1 : 0)`, damit A und B sich unterscheiden. Sprint- und Konditionsschlüssel kommen über `allocateQuota` und `spreadQuota` aus den Prioritäten. Die Slots dafür sind die Speed- bzw. Conditioning-Tage aus A und B.

- [ ] **Step 1: Tests schreiben:**
  - Kampfsport-Gruppe, `sprint_type resisted 3` → der Hauptsprint ist resisted
  - A und B wählen bei großem Pool unterschiedliche Konditions-Übungen
  - `deloadPrebuilt`: Sätze 7 → 5, 3 → 2, 1 → 1, Warm-up unverändert
- [ ] **Step 2–4:** FAIL → implementieren → PASS.

### Task 14: Wochen zusammensetzen

**Files:**
- Create: `v3/assemble.ts`
- Test: `v3/__tests__/assemble.test.ts`

**Interfaces:**
- Consumes: Selections (Task 11), Frame (Task 12), Prebuilt (Task 13). Aus `run-session-v2.ts`: `zeroWarmupCooldownRest`, `enforceMeasurementTypes`, `enforceBodyweightLoads`, `flagAmrapExercises`, `capLightOnlyIntensity`, `dosingModeFor`. Dazu `applyDosingRules`, `applyLoads`, `capWarmupHolds`, `buildConditioningFinisherBlock`, `trainingSessionTitle`, `trainingSessionDescription`, `SPRINT_DISTANCE_M`.
- Produces:
  - `dosingModeForWeek(day: PlacedDay, weekIndex: 1 | 2 | 3 | 4): DosingMode`: Woche 4 → deload, sonst `dosingModeFor(day)`.
  - `assemblePlan(input: { layout: WeekLayout; selections: Selection[]; frames: Map<string, { warmup: Selection[]; cooldown: Selection[] }>; prebuilt: Record<WeekBlock, PlannedSessionLike[]>; ctx: AssembleContext }): { sessions: Array<PlannedSessionLike & { week_index: 1 | 2 | 3 | 4 }>; notes: string[] }`
  - `AssembleContext = { dosing: DosingContext; loads: LoadContext; measurementBySlug: Record<string, string>; bodyweightOnlySlugs: Set<string>; lightOnlySlugs: Set<string>; mobilityMeta: MobilityMeta; finisherPool: string[]; finisherFormat: 'intensive' | 'rounds'; planCount: number }`

Regeln:
- Woche 1 und 2 aus A, Woche 3 aus B, Woche 4 = Woche 3 mit Modus deload. Prebuilt in Woche 4 über `deloadPrebuilt`. Die Woche-4-Lasten: `applyLoads` wie in Woche 3, danach `deloadLoad` auf jeden `resolved_load` mit kg, und die Zielwerte der Zeile entsprechend setzen.
- Jede Übung trägt `selection_reason`, `slot_key`, `assigned_pattern` und `pattern_emphasis` aus dem Slot. Der leichte Slot hat `assigned_pattern` null, damit `applyDosingRules` ihn als light dosiert.
- Reihenfolge der Nachbearbeitung wie runSessionV2 (Zeilen 726–743). Finisher vor dem Cool-down bei `carries_conditioning_finisher`. Sprint-Block nach dem Warm-up: 4 Sätze (bei maintenance 3), Distanz nach Typ, 150 s Pause.
- Block, der leer bleibt → `dropped_blocks` mit reason coverage. Warm-up und Cool-down werden nie gedroppt.
- `mode_slug`, Name und Beschreibung wie runSessionV2 (Zeilen 774–785).

- [ ] **Step 1: Tests schreiben:**
  - 3 Trainingstage → 12 Trainings-Sessions mit `week_index` 1..4
  - Woche 1 und 2 haben gleiche Übungen, Woche 3 ≠ Woche 1 bei großem Pool
  - Woche 4 hat dieselben Slugs wie Woche 3. Jede regel-dosierte Zeile hat `resolved_dosing.mode === 'deload'` und `sets === deloadSets(<Woche-3-Sätze>)`. Jede kg-Last ist `deloadLoad(<Woche-3-Last>)`.
  - schwerer Slot in allen 4 Wochen gleich
  - `selection_reason` an jeder Übung außerhalb des Prebuilt nicht leer
  - leerer Block → `dropped_blocks`
- [ ] **Step 2–4:** FAIL → implementieren → PASS.

### Task 15: prepare-v3 und Weiche

**Files:**
- Create: `v3/prepare-v3.ts`
- Modify: `src/plan-generation/generate-plan.ts` (`pathVersion?: 'legacy' | 'v2' | 'v3'`)
- Modify: `src/activities/prepare-plan-generation.ts` (Sport mit `id, athletic_group`, Weiche; ohne Flag `v3` wirkungslos)
- Test: `v3/__tests__/prepare-v3.test.ts` (nur die puren Hilfsfunktionen)

**Interfaces:**
- Produces:
  - `PlanGenerationInputV3 = PlanGenerationInputV2 & { athletic_group: string | null; sport_id: string | null }`
  - `prepareGenerationV3(input: PlanGenerationInputV3, supabase: SupabaseClient): Promise<PrepareResult>` mit `sessionBuildInputs: []`, `prebuiltSessions` = alle Sessions aller 4 Wochen, `pathVersion: 'v3'`, sonst dieselben Felder wie v2 (injuryAdjusted, injuryConflicts, hypertrophyFocus, weekPlan, Notes im Log)
  - `isQuickRegen(prev: { created_at: string; hasCompletedSession: boolean } | null, now: Date): boolean`: jünger als 7 Tage oder ohne abgeschlossene Session
  - Weiche: `shouldUseV2(...) && profile.generator_version === 'v3'` → `prepareGenerationV3`, sonst wie heute. (Die Workflow-Änderung kommt erst in Task 16.)

IO wie in prepare-v2 Abschnitt 1 (Übungen + `roles, heavy_ok, focus, role_max_level`, Umgebungen, Equipment, Regionen, Sportgruppen, Verletzungen, Dosierung, Lasten). Dazu kommen `sport_priorities` und der vorige Plan (letzte `workout_plans`-Zeile des Users: `created_at`, ob es eine `workout_sessions`-Zeile mit Status completed gibt, `slot_key` → Slug aus `workout_plan_session_block_exercises`).

Ablauf in `prepareGenerationV3`:
1. Laden
2. `buildWeekLayout` (wie v2)
3. `buildSlots`
4. Je Dimension `allocateQuota` über die Slots dieser Dimension (A+B zusammen) und `spreadQuota`. Bei `strength_plane` getrennt je Musterfamilie (`toPatternFamily`) über die normalen Kraft-Slots, Schlüssel = Ebene → `planeTargetBySlot`.
5. `selectPlan`
6. `buildFrame` je Trainingstag × A/B
7. Prebuilt für A und B
8. `assemblePlan`

`fallbackOrder(d)` = Schlüssel der Dimension mit Gewicht ≥ 1, absteigend.

Ruling: Das Laden wird kopiert und nicht aus prepare-v2 herausgelöst. v2 wird nach dem Umstieg gelöscht (Spec §10.7), ein Umbau von v2 jetzt wäre Risiko ohne Nutzen. Katalog mit `makeExerciseFilter(…, { ignoreMaxLevel: true })`, weil das Level-Gate `withinRoleLevel` übernimmt. `load_class` und `user_level` werden je Tag beim Bau der V3Exercise gesetzt.

- [ ] **Step 1: Tests schreiben** für `isQuickRegen`: 3 Tage alt mit abgeschlossener Session → true; 10 Tage ohne Session → true; 10 Tage mit Session → false; null → false.
- [ ] **Step 2–4:** FAIL → implementieren → PASS.
- [ ] **Step 5:** `npx tsc --noEmit` im Worker: keine neuen Fehler.
- [ ] **Step 6:** Smoke über Task 19 (`debug-plan-generation-v3.ts` mit `debug-input-v2-leo-60.json`): läuft ohne Fehler und liefert 4 Wochen.

> **HARTER HALT.** Task 16 startet erst, wenn Leonardo die Vergleichsseite aus Task 19 abgenommen hat. Ausführungsreihenfolge: … 15 → 19 → Halt → 16 → 17 → 18 → 20.

### Task 16: savePlan mit Wochen-Vorlagen

**Files:**
- Modify: `src/activities/save-plan.ts`
- Modify: `src/workflows/generate-plan-workflow.ts`: `savePlan({ …, generatorVersion: prepareResult.pathVersion === 'v3' ? 'v3' : 'v2' })`. Reine Datenänderung, die Befehlsfolge bleibt gleich und ist damit replay-sicher.
- Create: `src/activities/__tests__/save-plan-dates.test.ts` (falls der Ordner fehlt: neben die vorhandenen Worker-Tests, gleicher vitest-Glob)

**Interfaces:**
- Produces:
  - `getScheduledDatesForWeek(sessionDow: number, weekIndex: 1 | 2 | 3 | 4, todayDow: number, currentMonday: Date, nextMonday: Date): Date[]`. Woche 1: Restwoche (wenn `sessionDow ≥ todayDow`) und nextMonday + 0. Woche w: nextMonday + (w−1)·7.
  - `savePlan` nimmt optional `generatorVersion?: 'v2' | 'v3'`. Er schreibt `workout_plans.generator_version`, `workout_plan_sessions.week_index` (`(s as any).week_index ?? 1`) und kopiert `selection_reason` und `slot_key` in beide Übungs-Tabellen.
  - Datierte Sessions: Hat der Plan Vorlagen mit `week_index > 1`, gilt `getScheduledDatesForWeek`, sonst `getScheduledDates` wie heute.

- [ ] **Step 1: Tests schreiben:**
  - Mittwoch (todayDow 3), Vorlage Mo Woche 1 → nur nextMonday
  - Vorlage Fr Woche 1 → Freitag dieser Woche und Freitag nach nextMonday
  - Vorlage Fr Woche 4 → nextMonday + 21 + 4 Tage
  - Altpfad ohne `week_index`: `getScheduledDates` unverändert, 5 Termine (Review Focus 4)
  - Summe über die Wochen 1–4 = Anzahl der Termine des Altpfads
- [ ] **Step 2–4:** FAIL → implementieren → PASS.

### Task 17: App: Vorlage der aktuellen Woche

**Files:**
- Create: `lib/plan-week-index.ts`, `lib/__tests__/plan-week-index.test.ts`
- Modify: `queries/use-plan-query.ts` (Select um `week_index` erweitern, `start_date` liegt schon am Plan)
- Modify: `app/(tabs)/plan.tsx` (`planSessionByDow` je angezeigter Woche)
- Modify: `app/session-reschedule.tsx` (Beintag über alle Vorlagen mit `has_heavy_lower`)

**Interfaces:**
- Produces:
  - `weekIndexFor(date: Date, planStartDate: string): 1 | 2 | 3 | 4`. Vor dem Montag nach dem Planstart → 1, danach `floor(Tage/7) + 1`, begrenzt auf 1–4.
  - `templatesForWeek<T extends { week_index?: number | null }>(templates: T[], weekIndex: number): T[]`: die mit passendem `week_index`. Gibt es keine, die mit `week_index` 1 bzw. null (Altpläne).

- [ ] **Step 1: Tests schreiben:**
  - Planstart Mi 16.12. → 16.12. = 1, 21.12. = 1, 28.12. = 2, 11.01. = 4, 20.01. = 4
  - `templatesForWeek` mit nur `week_index` 1 und Woche 3 → die Woche-1-Vorlagen (Review Focus 1)
  - gemischt 1–4, Woche 2 → nur die Woche-2-Vorlagen
- [ ] **Step 2–4:** FAIL → implementieren → PASS. `npx jest` komplett grün, `npx tsc --noEmit` ohne neue Fehler.
- [ ] **Step 5:** In `plan.tsx` filtert `planSessionByDow` über `templatesForWeek(planSessions, weekIndexFor(<Montag der angezeigten Woche>, plan.start_date))`. In `session-reschedule.tsx` wird `heavyLowerPlan` zu einem Set aller Vorlagen-IDs mit `has_heavy_lower`, und die Instanz wird über dieses Set gesucht.
- [ ] **Step 6:** OTA ist Teil des Umstiegs (Task 20) und wird nur nach Freigabe über `scripts/ota-publish-prod.sh` veröffentlicht.

### Task 18: Swap für v3-Pläne

**Files:**
- Modify: `externals/jemp-api/src/swap-route/swap-pool.ts` (optionales Feld `v3?: { spec: SlotSpec; byId: Map<string, V3Exercise> }` in `SwapPoolInput`)
- Modify: `externals/jemp-api/src/swap-route/index.ts` (lädt `workout_plans.generator_version` über die Session und die v3-Felder der Übungen sowie Equipment-Slugs)
- Test: `externals/jemp-api/src/swap-route/swap-pool.test.ts`

**Interfaces:**
- Consumes: `fillsSlot`, `swapSlotSpec`, `withinRoleLevel` (candidates.ts), `loadClassOf` (load-class.ts), `usableEquipmentIds`.
- Produces: Ist `v3` gesetzt, ersetzt `fillsSlot(byId.get(e.id), spec)` die Muster-, Region- und Tag-Prüfung. Sortierung: Lastklasse absteigend, dann wie heute. Ohne `v3` bleibt alles wie heute.

- [ ] **Step 1: Tests schreiben:**
  - v3-Accessory mit Fokus leiste → nur leiste-Alternativen
  - v3 schwerer Slot → nur `heavy_ok`
  - Band-Row erscheint hinter der Kurzhantel-Row
  - ohne `v3`: vorhandene Tests unverändert grün
- [ ] **Step 2–4:** FAIL → implementieren → PASS. API-tsc: nicht mehr als die 8 bekannten Fehler (store-info-route).

### Task 19: Debug-Skript, Vergleichsseite, Eigenschafts-Checks

**Files:**
- Create: `v3/plan-checks.ts`, `v3/__tests__/plan-checks.test.ts`
- Create: `supabase/test-scripts/debug-plan-generation-v3.ts`
- Create: `supabase/test-scripts/compare-generators.ts`

**Interfaces:**
- Produces:
  - `checkPlanProperties(sessions: Array<PlannedSessionLike & { week_index: number }>, ctx: { quotaKeysWithCandidates: string[] }): string[]` (Verstöße). Geprüft (Spec §9):
    - kein leerer Pflicht-Slot
    - jeder Schlüssel mit Gewicht ≥ 1 und Kandidaten kommt vor
    - keine Übung doppelt in einer Wochenvorlage
    - schwerer Slot in allen Wochen gleich
    - Woche 4 = Woche 3 bei den Slugs
  - `debug-plan-generation-v3.ts <input.json> [--json out.json]`: gleiches Input-Format wie das v2-Skript. `athletic_group` und `sport_id` werden über `sport_slug` aus der lokalen DB geholt. Ausgabe je Woche und Session: Blöcke, Übungen, Begründung, Notes, und die Verstöße aus `checkPlanProperties`. Exit 1 bei Verstößen.
  - `compare-generators.ts [--v2-cache <dir>]`: alle `debug-input-*.json`. Je Profil v2 (über den vorhandenen v2-Pfad; Ergebnis im Cache-Ordner, damit OpenAI nicht jedes Mal läuft) und v3 nebeneinander, mit Begründungen, als eine HTML-Datei im Scratchpad. Oben eine Zusammenfassung: Verstöße je Profil und Laufzeit v2/v3.

- [ ] **Step 1:** Tests für `checkPlanProperties`, ein Fall je Eigenschaft, plus ein sauberer Plan → `[]`.
- [ ] **Step 2–4:** FAIL → implementieren → PASS.
- [ ] **Step 5:** `npx tsx supabase/test-scripts/debug-plan-generation-v3.ts supabase/test-scripts/debug-input-v2-leo-60.json` zweimal laufen lassen. `diff` der beiden `--json`-Ausgaben ist leer (Bestimmtheit).
- [ ] **Step 6:** `compare-generators.ts` über alle Profile. 0 Verstöße. Die Seite als Artifact veröffentlichen und Leonardo zur Abnahme geben. Konstanten-Feintuning (`BLOCK_SLOTS`, `SCORE`) nur mit seinem Feedback.
- [ ] **Step 7: HALT.** Ausführung stoppen und auf Leonardos Abnahme warten. Erst danach Task 16.

### Task 21: Power-Typ (plyometric/ballistic), läuft VOR Task 16

Spec §5.6 (Änderung 16.12., von Leonardo freigegeben). Verifikation wie in den Global Constraints. Lokale Migrationen wie gewohnt per `psql -f` plus Eintrag in `schema_migrations`.

**Files:**
- Create: `supabase/migrations/20261216120400_power_type.sql` (Migration A, wirkt nur auf v3)
- Create: `supabase/migrations/20261216120500_power_category_fixes.sql` (Migration B, ändert v2, eigene Datei für eine getrennte Freigabe)
- Modify: `v3/types.ts`, `v3/priorities.ts`, `v3/slots.ts`, `v3/candidates.ts`, `v3/score.ts`, `v3/select.ts` (Rückfall/Weich-Ziel), `v3/data-check.ts`, `v3/plan-checks.ts`, `v3/prepare-v3.ts` (Spalte laden, Kontingente), `supabase/checks/v3-data-check.sql`, plus Tests
- Lokal (gitignored): `supabase/test-scripts/v3-debug-lib.ts` (`keysBySlug` um `power_type`), danach `compare-generators.ts` neu laufen lassen

**Migration A:**
- Enum `power_type ('plyometric','ballistic')` anlegen. Spalte `exercises.power_type power_type null` mit Kommentar. Den „weiches ballistic“-Hinweis aus Spec §5.6 als SQL-Kommentar an die Updates der Kabel- und Landmine-Gruppe.
- `sport_priorities_dimension_check` um `'power_type'` erweitern, Spalten-Kommentar anpassen.
- Labels setzen:
  - **plyometric:** alle Übungen mit Rolle `plyo` aus `lower_body_plyometrics`, außer `double_dumbbell_clean`, `double_dumbbell_clean_and_press`, `dumbbell_clean`, `dumbbell_snatch`, `kettlebell_clean`, `landmine_clean_and_press`, `single_arm_dumbbell_clean_and_press` und `smith_machine_jump_squat`. Dazu `burpee_broad_jump` und aus `upper_body_plyometrics` `clap_push_up`, `crossover_plyo_push_up`, `depth_push_up`, `incline_plyo_push_up`, `kneeling_plyo_push_up`, `wall_plyo_push_up`, `plyo_push_up_taps`, `plyo_push_up_to_single_arm_plank` und `plate_in_and_outs`.
  - **ballistic:**
    - die 8 Ausnahmen oben;
    - alle übrigen Rolle-`plyo`-Übungen aus `upper_body_plyometrics`: Würfe, Slams, `landmine_*`, `explosive_*cable*`;
    - `power_clean`, `power_snatch`, `push_jerk`, `barbell_clean_and_press`, `kettlebell_swing`, `dumbbell_swing`, `double_dumbbell_swing`, `plate_swing`, `plate_swing_on_plate`.
  - Am Ende per Check sicherstellen: Jede Übung mit Rolle `plyo` hat `power_type`.
- Rolle `plyo` ergänzen (zusätzlich zu `kraft`) für `power_clean`, `power_snatch`, `push_jerk`, `barbell_clean_and_press` und die 5 Swings.
- `plyo_direction` setzen, wo sie fehlt: Cleans, Snatch und Jerk `vertical`, Swings `horizontal`. `plyo_slot` setzen, falls der Datencheck es für `plyo` verlangt: `explosive`.
- Seed `sport_priorities` dimension `power_type`, 7 Gruppen × 2 Schlüssel, Werte aus Spec §5.6.

**Migration B (Fehlkategorien):**
- `leg_swing_front_to_back` und `leg_swing_side_to_side` → Kategorie `mobility`.
- `band_pull_apart`, `scapular_pull_up` und `reverse_lunge_knee_drive` → Kategorie `strength`. Die Rollen bleiben, wie sie sind.
- `burpee_broad_jump` → `lower_body_plyometrics`.
- Vorher prüfen und im Bericht auflisten, was sich dadurch an v2 ändert: v2-Pools über Kategorie und Tags, z. B. ob `band_pull_apart` in den v2-Kür-Pool rutscht. Ändert sich v2 ungewollt, z. B. wenn eine Aktivierung im v2-Kraft-, Accessory- oder Kür-Pool landet, die Wirkung über die bestehenden Tags (`exercise_blocks`) neutralisieren und das berichten.

**Code:**
- **Typen und Prioritäten:**
  - `PriorityDimension` um `'power_type'` erweitern, `DIMENSION_KEYS.power_type = ['plyometric','ballistic']`.
  - `V3Exercise.power_type`.
  - `SlotSpec` um ein weiches Ziel erweitern: z. B. `softDimension?: PriorityDimension` und `softKey?: string`. Das bestehende `strength_plane`/`planeTarget` darf auf denselben Mechanismus umgestellt werden, muss aber nicht.
- **Slots:** Ein Plyo-Slot hat `dimension: 'power_type'` (fest) und `softDimension: 'plyo_direction'`.
- **Kontingente:** Beide Dimensionen werden unabhängig über die Plyo-Slots verteilt. Die Regeln aus Spec §5.1 gelten für beide.
- **Kandidaten** (`fillsSlot` plyo):
  - Filter über `ex.power_type === quotaKey`, nicht mehr über die Richtung.
  - `plyoCategoryFits`: Kategorie `strength` zählt als Säule `lower`.
  - `swapSlotSpec` plyo: `quotaKey = current.power_type`, Richtung als weiches Ziel.
- **Punktwert:**
  - `+15` (neue Konstante `directionTarget`, Begründungs-Teil `Richtung <key>`), wenn `ex.plyo_direction` dem weichen Ziel entspricht.
  - Im Slot mit Schlüssel `plyometric` keine Lastklassen-Wirkung: kein `+30`/`−15`, alle Kandidaten gleich. Der Begründungs-Teil `Klasse N` darf trotzdem stehen.
  - Die Begründung nennt den Power-Typ.
- **Rückfall:** `power_type` ohne Kandidaten → anderer Schlüssel, mit Note. Gleiche Reihenfolge wie bei den anderen Dimensionen (b62a4ab).
- **Datencheck** (TS und SQL): `plyo` ⇒ `power_type`.
- **Plan-Checks:** `power_type` → Block plyo im Schlüssel-Check. `plyo_direction` fällt dort weg, wie `strength_plane` nur weich.
- **prepare-v3:** Spalte laden und Gewichte für `power_type` auflösen.

**Steps:**
- [ ] **1:** Migration A und B schreiben, lokal anwenden, `check-v3-data.ts` → 0 Fehler.
- [ ] **2:** Tests (RED), mindestens diese Fälle:
  - Plyo-Slot filtert nach `power_type`.
  - Richtung gibt nur Bonus: Eine Kandidatin mit passender Richtung schlägt eine sonst gleiche ohne.
  - Im `plyometric`-Slot gewinnt keine Klasse-2-Übung nur wegen der Lastklasse.
  - Power Clean (Kategorie strength) füllt einen Unterkörper-Plyo-Slot, keinen Oberkörper-Plyo-Slot.
  - `ballistic` ohne Kandidaten (kein Equipment) → Rückfall auf `plyometric` mit Note.
  - Kontingent jump_court 2:1 über 4 Plyo-Slots ergibt mehr plyometric als ballistic.
  - Datencheck meldet `plyo` ohne `power_type`.
- [ ] **3:** Implementieren → GREEN, Worker-Suite und `tsc` grün. Die jemp-api-Swap-Tests laufen lassen (`candidates.ts` wird gebündelt).
- [ ] **4:** `compare-generators.ts` neu laufen lassen (v2 aus dem Cache). 0 Verstöße. Im Bericht festhalten:
  - Verhältnis plyometric:ballistic je Profil;
  - Kategorie-Zählung der Notes vorher und nachher;
  - Fälle, in denen Power Clean oder Swings im Power-Block landen;
  - ob Dosierung und Last für eine Kraft-Übung im Power-Block plausibel sind (kg-Feld, Wiederholungen).

### Task 22: Last im Power-Block (vor Task 16)

Spec §5.6, Abschnitt „Last im Power-Block“. Deploy-Kopplung: `v2/load.ts` wird von jemp-api gebündelt (dosing-route).

**Files:**
- Modify: `v2/load.ts`. Nur additiv: neuer optionaler Modus, der v2-Aufruf ändert sich nicht.
- Modify: die v3-Aufrufer (`v3/assemble.ts` bzw. `prepare-v3.ts`) und den Lade-Pfad für den letzten Satz. Der letzte Satz muss wissen, aus welchem Blocktyp er stammt. Dafür die Abfrage für `topSets` erweitern, ohne das v2-Verhalten zu ändern.
- Modify: jemp-api dosing-route (Neu-Auflösung beim Öffnen). Bei v3-Plänen muss eine Power-Zeile beim Öffnen auf dieselbe Weise aufgelöst werden. Kennzeichen ist z. B. ein `power: true` im Snapshot oder der Blocktyp `plyo` zusammen mit `generator_version` des Plans.
- Tests in `v2/__tests__/load.test.ts`, v3-Tests und, falls vorhanden, API-Tests.

**Regeln:**
- kg-fähig im Power-Block sind Übungen, deren Equipment `barbell`, `dumbbell`, `kettlebell` oder `landmine` enthält. Alle anderen behalten `bodyweight`, ohne Last-Zeile.
- `POWER_LOAD_FACTOR = 0.6` als exportierte Konstante in `load.ts`.
- **Auflösung:**
  1. Letzter Satz aus einem Power-Block: Gewicht übernehmen (Quelle `log`).
  2. Sonst letzter Satz aus einem anderen Block: 1RM per Brzycki schätzen (≤ 12 Wdh.), × 0,6, auf 2,5 kg runden.
  3. Sonst Assessment-1RM × 0,6.
  4. Sonst Hinweis (`rpe` 6, Quelle `hint`).
- Deload wie bisher über `deloadLoad`.
- Kein Wert ≤ 0. Für `addsBodyweight` gilt die Logik wie im bestehenden Code.

**Steps:**
- [ ] **1:** Tests (RED):
  - Power-Zeile mit Kraft-Log 100 kg × 5 → 1RM ≈ 112,5 → 67,5 kg.
  - Power-Log 40 kg × 4 → 40 kg.
  - Nur 1RM 80 → 47,5 kg (80 × 0,6 = 48 → 47,5).
  - Medball-Übung → keine kg.
  - v2-Aufruf mit Blocktyp plyo → unverändert keine Last.
  - Deload-Zeile → 10 % darunter.
- [ ] **2:** Implementieren → GREEN. Worker-Suite, `tsc` und jemp-api-Tests grün.
- [ ] **3:** compare-generators neu laufen lassen und im Bericht 3 Beispiele mit kg im Power-Block zeigen, z. B. aus den leo-Profilen, falls dort ein Log existiert. 0 Verstöße.

### Task 23: Kurzhantel-RDL als Kraft-Übung

Von Leonardo freigegeben am 16.12. Das ändert auch v2: Die drei RDLs können in v2 in den Kraftblock kommen und fallen aus dem v2-Accessory-Pool.

- Migration `20261216120600_rdl_strength.sql`:
  - `strength_pattern = 'hinge'` und zusätzlich die Rolle `kraft` für `dumbbell_rdl`, `sl_romanian_deadlift` und `banded_romanian_deadlift`. Die Rolle `accessory` und `focus = hamstring` bleiben.
  - `heavy_ok = true` nur für `dumbbell_rdl`.
  - `movement_type` prüfen und, falls leer, auf `sagittal` setzen.
- Die v2-Wirkung per `exerciseMatchesBlock` vorher und nachher als Tabelle in den Bericht schreiben.
- `check-v3-data.ts` → 0 Fehler. compare-generators neu laufen lassen → 0 Verstöße.

### Task 25: Curl to Press nach Kür, Abzug für zu leichte Kraft-Übungen (Leonardo 16.12.)

- **Migration `20261216121100_curl_to_press_kuer.sql`:**
  - `dumbbell_curl_to_press` verliert die Rolle `kraft` und bekommt `kuer` (Block Optional, nicht Accessory).
  - `strength_pattern` wird `null`, damit auch v2 die Übung nicht mehr als Kraft-Drücken nimmt.
  - Die v2-Wirkung per `exerciseMatchesBlock` vorher/nachher als Tabelle in den Bericht schreiben.
  - Prüfen, dass die Übung im v2-Kür-Pool landet (Kategorie strength, Region shoulder). Sonst über Tags korrigieren und berichten.
- **`landmine_squat_to_press`:** nur prüfen, nichts ändern. Kurze Einschätzung im Bericht, ob `kraft`/`knee_dominant` fachlich trägt.
- **`v3/score.ts`:**
  - Neue Konstante `levelTooLow: -20`, Begründungs-Teil `zu leicht für Level`.
  - Gilt nur in Kraft-Slots (Rolle `kraft`, alle Gewichtungen), wenn `ex.min_level < user_level / 3` und `ctx.hasLevelFitAlternative` (eine Kandidatin des Slots mit `min_level ≥ user_level / 3`). Den Kontext füllt der Aufrufer in `select.ts`, so wie `topLoadClass`.
  - Bei `user_level` null gibt es keinen Abzug.
- **Tests:**
  - Level 90, Kandidaten mit min 1 und min 40 → min 40 gewinnt trotz Ebenen-Bonus der leichten.
  - Level 90, nur Kandidaten mit min 1 → kein Abzug.
  - Level 20 → kein Abzug, weil 1 ≥ 20/3 nicht gilt (der Abzug greift erst, wenn min_level < Level/3; prüfe die Grenze mit min 6 vs. 7).
  - Accessory-Slot → kein Abzug.
- **Danach:** `check-v3-data.ts` → 0 Fehler, compare-generators → 0 Verstöße. Im Bericht festhalten, wie oft der Abzug über alle Profile greift, mit Beispielen.

### Task 26: Ballistische Übungen im Kraftblock bereinigen (Leonardo 16.12.)

**Migration `20261216121200_ballistic_strength_cleanup.sql`** (idempotent, per Slug; `array_remove` vor dem Anhängen, damit keine doppelten Rollen entstehen):
- `push_jerk` und `barbell_clean_and_press`: Rolle `kraft` raus, `strength_pattern = null`, `heavy_ok = false`. Die Rolle `plyo` und `power_type = ballistic` bleiben.
- `kettlebell_swing`, `dumbbell_swing`, `double_dumbbell_swing`, `plate_swing`, `plate_swing_on_plate` und `dumbbell_thruster`: `heavy_ok = false`. Die Rollen bleiben.
- `power_clean`, `power_snatch` und `push_press` bleiben unverändert.

**Prüfungen** (Ergebnisse in den Bericht):
- v2-Wirkung per `exerciseMatchesBlock` vorher und nachher als Tabelle. Erwartet: Push Jerk und Clean and Press fallen aus den v2-Kraft-Pools, Swings und Thruster bleiben gleich.
- Haben Push Jerk und Clean and Press im Power-Block weiter eine Dosierungsregel?
- Bleibt die Säule `lower`? Die Kategorie `strength` mit Rolle `plyo` zählt als `lower`.
- `check-v3-data.ts` → 0 Fehler. compare-generators → 0 Verstöße.
- Wie oft landen Swings und Thruster vorher und nachher im schweren Slot?

### Task 27: Push Press nur Power, Einarm-Curl-to-Press nach Kür (Leonardo 16.12.)

**Migration `20261216121400_push_press_power.sql`** (idempotent, per Slug, Rollen ohne Doppelte):
- **`push_press`:**
  - Rolle `kraft` raus, Rolle `plyo` dazu.
  - `strength_pattern = null`, `heavy_ok = false`.
  - `power_type = 'ballistic'`, `plyo_direction = 'vertical'`, `plyo_slot = 'explosive'`.
  - Tags (`exercise_blocks`) auf `{plyo}`, wie bei `barbell_clean_and_press` in 121300.
- **`single_arm_dumbbell_curl_to_press`:** wie `dumbbell_curl_to_press` in 121100: `kraft` raus, `kuer` dazu, `strength_pattern = null`.
- **`overhead_press`:** bleibt unverändert.

**Prüfungen** (Ergebnisse in den Bericht):
- v2-Wirkung per `exerciseMatchesBlock` vorher und nachher.
- Dosierungsregel für Push Press im Block plyo vorhanden?
- Im schweren Slot `push_vertical` bleiben genug `heavy_ok`-Kandidaten?
- `check-v3-data.ts` → 0 Fehler. compare-generators → 0 Verstöße.

### Task 20: Umstieg (nur mit Freigabe, Schritt für Schritt)

Kein Code. Jeder Schritt braucht Leonardos ausdrückliches Okay.

- [ ] **Step 1:** Staging: Migrationen 20261216120000+ per `npx supabase db push --remote=thagwhvfqybuoghpriyb --include-all --yes`, dann `node scripts/push-exercises.mjs staging`, dann Worker und API `npm run deploy:staging`.
- [ ] **Step 2:** Auf Staging nur Leonardos Profil `generator_version = 'v3'`. Er erzeugt einen Plan und prüft Plan-Ansicht, Wochen 1–4, Swap und das Öffnen einer Woche-4-Session (Deload).
- [ ] **Step 3:** Prod: `supabase/checks/v3-data-check.sql` über support-query → 0 Zeilen. Dann Migrationen (zuerst `--dry-run`), push-exercises, Worker und API, OTA über `scripts/ota-publish-prod.sh`. Code nie vor der Migration.
- [ ] **Step 4:** Schalter für neue Pläne (Default auf `'v3'` oder gezielt per Update). Wie genau entscheidet Leonardo.
- [ ] **Step 5:** Nach stabiler Laufzeit: eigene Spec bzw. eigener Plan für das Entfernen von v1, v2 und den Altfeldern (inkl. `max_level` → 100).
