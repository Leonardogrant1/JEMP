# Spieltag-Sperre und Tag-Vorschau Implementation Plan (Rev. 2)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Der Generator streicht keinen gewählten Tag mehr still. Eine geteilte Vorschau-Funktion entscheidet über die Tage, und Worker, Picker und Coach nutzen sie.

**Architecture:** Die importfreie Datei `day-plan.ts` im Worker enthält die Tag-Entscheidung: Spieltage zuerst heraus, Sprint und Kondition platzieren oder umwandeln, nach Lage streichen. `placeWeek` übernimmt deren Ergebnis, der Rest des Workers bleibt unverändert. Die App importiert dieselbe Datei für die Prüfung, die Sperren, die Obergrenze und die Coach-Texte.

**Tech Stack:** TypeScript; Worker mit Vitest (`cd externals/jemp-temporal-worker && npx vitest run`), App mit Jest (`npx jest`), Expo/RN.

**Spec:** `docs/superpowers/specs/2026-12-24-spieltag-sperre-design.md`

## Global Constraints
- Keine Commits, kein Prod-Deploy und kein OTA ohne Freigabe. Die Prod-DB wird nur gelesen. Die Commit-Schritte unten werden erst nach Leonardos Freigabe ausgeführt.
- `day-plan.ts` hat **null** `import`-Anweisungen.
- `WORKOUT_DAY_CAP = { low: 5, medium: 3, high: 2 }`, `MIN_WORKOUT_DAYS = 2`. Diese Werte stehen nur noch in `day-plan.ts`.
- **Minimum nach Belastung (Leonardo, 24.12.):** `minWorkoutDays(load) = load === 'high' ? 1 : 2`. Bei hoher Vereinsbelastung reicht eine Athletik-Einheit. Das gilt für Picker, Prüfung und Coach. Der Level-3-Tausch in `allocateDays` (`workouts - 1 >= MIN_WORKOUT_DAYS`) bleibt bei der festen 2 (Ruling: sonst gäbe der Generator bei hoher Belastung eine Kraft-Session für Sprint ab, was eine andere Regel wäre).
- **Kein freier Tag (`maxUsableDays = 0`):** `min = max = 0`. Es entsteht kein Plan und es gibt keine Sackgasse. Der Coach erklärt, dass kein freier Tag übrig ist, und führt zurück zur Sport-Woche.
- Spiel- und Turniertage sind `type === 'game' || type === 'tournament'`.
- Speed ist nur erlaubt, wenn `gameFwd(d) >= 3` gilt und `d` kein Spieltag ist. Kondition ist nie am Tag vor einem Spiel erlaubt (`circularDayDistance(d, g) === 1`). Diese Regeln bleiben gleich.
- Rangfolge beim Streichen (Leonardo, 24.12.): `md1` (gameFwd = 1), dann `adjacent` (symmetrischer Abstand 1 zu einem anderen behaltenen **Athletik**-Tag), dann `md2` (gameFwd = 2), dann `spread`. Vereinstraining zählt nicht als Nachbar (Ruling: nur so ergibt sich Leonardos Erwartung für den 15-Jährigen, siehe Task 1). Bei Gleichstand fällt zuerst der Tag mit mehr Nachbar-Sessions, dann der mit weniger Minuten, dann der höhere Wochentag. Nach jedem Strich wird neu bewertet. Gestrichen werden nur Kraft-Kandidaten.
- Die Texte erscheinen auf Deutsch und Englisch (`i18n/locales/de.ts`, `en.ts`). Der Key `chat_onboarding.workout_marks_short` wird in beiden Dateien entfernt.
- Der Bericht zum Vorher/Nachher enthält keine personenbezogenen Daten (keine IDs, Namen oder E-Mails). Der Export liegt nur im Scratchpad und wird nach dem Bericht gelöscht.

## Review Focus
1. **Bestandsnutzer mit einem Spieltag in `preferred_workout_days`:** Der Picker wählt den Tag nicht vor, und der Plan-Chat fragt die Tage neu ab (Task 4, Task 5).
2. **Sport-Woche ohne freien Tag** (Spiele an 6 bis 7 Tagen): `maxUsableDays` liefert 0 oder 1, und der Coach darf nicht „Wähl 2–0“ sagen. Dann gilt `min = Math.min(minWorkoutDays(load), max)`. Bei 0 kommt der Rückweg zur Sport-Woche (Task 4, Task 5).
3. **Leere oder fehlende `weekly_schedule`:** Keine Sperren, die Obergrenze bleibt wie bisher Cap plus Zusatztage (Task 1, Task 4).
4. **Tagesdauern aus `week_plan`, die erst nach dem Picker gesetzt werden:** Die Prüfung läuft nach `week_plan` erneut mit `day_minutes`. Der Plan-Chat prüft über `scheduleInvalid` mit Dauern (Task 4).
5. **Turnier statt Spiel:** `tournament` sperrt genauso wie `game` (Task 1).

---

### Task 1: Geteilte Vorschau `day-plan.ts`

**Files:**
- Create: `externals/jemp-temporal-worker/src/plan-generation/day-plan.ts`
- Test: `externals/jemp-temporal-worker/src/plan-generation/__tests__/day-plan.test.ts`

**Interfaces:**
- Produces:
```ts
export const WORKOUT_DAY_CAP: { readonly low: 5; readonly medium: 3; readonly high: 2 }
export const MIN_WORKOUT_DAYS = 2
export function minWorkoutDays(load: LoadProfile): 1 | 2   // high → 1, sonst 2
export type LoadProfile = 'low' | 'medium' | 'high'
export type PillarSlug = 'strength' | 'lower_body_plyometrics' | 'upper_body_plyometrics' | 'sprints' | 'cod' | 'conditioning' | 'mobility'
export type PillarLevels = Partial<Record<PillarSlug, 1 | 2 | 3>>
export type DayPlanSession = { day_of_week: number; type: 'team_training' | 'game' | 'individual_training' | 'tournament'; intensity: number }
export type DayPlanInput = {
  available_days: number[]
  weekly_schedule: { sessions: DayPlanSession[] }
  load_profile: LoadProfile
  pillar_levels: PillarLevels
  sprints_covered_by_club: boolean
  session_minutes: number
  day_minutes?: Array<{ day_of_week: number; minutes: number }>
}
export type SpeedCarrier = 'standalone' | 'integrated' | 'micro' | 'none'
export type DayAllocation = { workouts: number; speed_days: number; conditioning_day: boolean; mobility_day: boolean; carrier: SpeedCarrier }
export type DayKind = 'strength' | 'speed' | 'conditioning'
export type DropPosition = 'md1' | 'md2' | 'adjacent' | 'spread'
export type DroppedDay = { day_of_week: number; reason: 'game_day' } | { day_of_week: number; reason: 'load_limit'; position: DropPosition }
export type DayAssignment = { speedDays: number[]; conditioningDay: number | null; trainingDays: number[]; carrier: SpeedCarrier; dropped: DroppedDay[]; notes: string[] }
export type DayPlan = { used: { day_of_week: number; kind: DayKind }[]; dropped: DroppedDay[]; carrier: SpeedCarrier; allocation: DayAllocation; notes: string[] }

export function circularDayDistance(from: number, to: number): number
export function gameDaysOf(schedule: { sessions: DayPlanSession[] }): number[]
export function effectiveSpeedLevel(pillars: PillarLevels, sprintsCoveredByClub: boolean): 0 | 1 | 2 | 3
export function allocateDays(input: DayPlanInput): DayAllocation
export function assignDays(input: DayPlanInput, allocation: DayAllocation): DayAssignment
export function planDays(input: DayPlanInput): DayPlan          // used sortiert nach Tag, dropped sortiert nach Tag
export function maxUsableDays(input: Omit<DayPlanInput, 'available_days'>): number
```

- [ ] **Step 1: Tests schreiben** in `day-plan.test.ts`. Hilfsfunktion `sched(sessions)` → `{ sessions }`. Gemeinsame Werte `session_minutes: 60`, `sprints_covered_by_club: false`.
  - `'hat keine Imports'`: `readFileSync` der Datei, `expect(src).not.toMatch(/^\s*import\s/m)` und `not.toMatch(/require\(/)`.
  - **Beispiel 15-Jähriger** (`load_profile: 'high'`, `pillar_levels: { strength: 2 }`, Woche: `team_training` an 1, 2, 3, 5, `game` an 6 und 7):
    - `planDays({available_days:[1,6]})` → `used = [{1,'strength'}]`, `dropped = [{6,'game_day'}]`, `allocation.workouts = 1`
    - `planDays({available_days:[1,4]})` → `used = [{1,'strength'},{4,'strength'}]`, `dropped = []`
    - `planDays({available_days:[1,2,4]})` → `used` mit den Tagen `[1,4]`, `dropped = [{2,'load_limit','adjacent'}]` (Mo und Di sind Nachbarn, Gleichstand → späterer Tag fällt; Do ist nur MD-2)
    - `maxUsableDays(...) === 2`
  - **Beispiel Sprint-Fokus** (`load_profile: 'medium'`, `pillar_levels: { sprints: 2 }`, Woche: `team_training` an 2 und 4, `game` an 6 und 7):
    - `[1,3,4,5]` → `used = [{1,'strength'},{3,'speed'},{4,'strength'},{5,'strength'}]`, `dropped = []`
    - `[1,4,5,7]` → `used` mit den Tagen `[1,4,5]`, alle `strength`, `dropped = [{7,'game_day'}]`, `carrier = 'micro'`
    - `[1,2,3,4,5]` → `used` enthält `{2,'speed'}`, `dropped = [{5,'load_limit','md1'}]`
    - `maxUsableDays(...) === 4`
  - **Punkt 2, Umwandlung passt ins Limit:** `low`, `{ sprints: 3 }`, `game` an 3 und 6, `[1,2,4,5]` → alle vier `strength`, `dropped = []`, `carrier = 'micro'`
  - **Punkt 2, Umwandlung über dem Limit:** `high`, `{ sprints: 3 }`, `game` an 3 und 7, `[1,2,4,6]` → `used = [{1,'strength'},{4,'speed'},{6,'strength'}]`, `dropped = [{2,'load_limit','md1'}]` (Gleichstand mit Tag 6 als MD-1, Tag 2 hat mehr Nachbar-Sessions)
  - **Kondition ohne erlaubten Tag:** `high`, `{ conditioning: 3 }`, `game` an 2, 4 und 6, `[1,3,5]` → `used` mit den Tagen `[1,3]` als `strength`, `dropped = [{5,'load_limit','md1'}]`
  - **Turnier = Spiel:** `low`, `{}`, `tournament` an 6, `[1,6]` → `dropped = [{6,'game_day'}]`
  - **Spiele an allen 7 Tagen:** `low`, `{}`, `game` an 1–7 → `maxUsableDays === 0`; `planDays({available_days:[1,3]})` → `used = []`, beide `game_day`
  - **`minWorkoutDays`:** `high` → 1, `medium`/`low` → 2
  - **Ohne Woche:** `low`, `{ sprints: 2 }`, `sched([])`, `maxUsableDays === 6` (Cap 5 plus 1 Sprint-Tag)
  - **Invariante** über alle 127 Teilmengen von 1 bis 7, 3 Wochen (leer, 15-J., Sprint-Fokus), Belastung `low|medium|high` und Säulen `{}`, `{sprints:2}`, `{sprints:3}`, `{conditioning:3}`: Die Tage aus `used` und `dropped` ergeben zusammen genau `available_days`, ohne Duplikate, und `used.length >= 1`, sobald mindestens ein gewählter Tag kein Spieltag ist.
  - **Invariante `maxUsableDays`:** Für dieselben Kombinationen gilt: Es gibt eine Teilmenge der Größe `max` mit `dropped` ohne `game_day`-Einträge, die leer ist, und keine größere.

- [ ] **Step 2: Tests laufen lassen, sie müssen scheitern**
  Run: `cd externals/jemp-temporal-worker && npx vitest run src/plan-generation/__tests__/day-plan.test.ts`
  Expected: FAIL (Modul fehlt)

- [ ] **Step 3: `day-plan.ts` implementieren**
  - `allocateDays`: wie bisher in `week-layout.ts:58-118`, aber `days = available_days.filter(d => !gameDays.includes(d)).length`.
  - `assignDays`:
    - Pool = gewählte Nicht-Spieltage. Jeder gewählte Spieltag wird `{reason:'game_day'}`.
    - Speed- und Konditionstage platzieren wie bisher `week-layout.ts:162-196`.
    - Danach `limit = min(WORKOUT_DAY_CAP[load], allocation.workouts + nichtPlatzierteSpeedTage + (Kondition zugeteilt, aber nicht platziert ? 1 : 0))`.
    - Ist kein Speed-Tag platziert, dann `carrier = 'micro'`.
    - Solange der Pool größer ist als `limit`, wird nach der Rangfolge aus den Global Constraints gestrichen (`{reason:'load_limit', position}`), mit einer Note je Strich.
  - `planDays` = `assignDays(input, allocateDays(input))`, übersetzt in `used`.
  - `maxUsableDays`: Brute Force über alle Teilmengen der Nicht-Spieltage, das Maximum von `used.length` bei leerem `dropped`, sonst 0.

- [ ] **Step 4: Tests laufen lassen, sie müssen bestehen**
  Run: wie Step 2. Expected: PASS

- [ ] **Step 5: Commit (erst nach Freigabe)**
  `git add externals/jemp-temporal-worker/src/plan-generation/day-plan.ts externals/jemp-temporal-worker/src/plan-generation/__tests__/day-plan.test.ts && git commit -m "feat(worker): geteilte Tag-Vorschau day-plan (Spieltage zuerst, Streichen nach Lage)"`

### Task 2: Worker nutzt `day-plan`

**Files:**
- Modify: `externals/jemp-temporal-worker/src/plan-generation/week-layout.ts:1-118` (Typen, `effectiveSpeedLevel` und `allocateDays` werden re-exportiert), `:134-196` (`placeWeek` nimmt `assignDays`, `pool.pop()` entfällt)
- Modify: `externals/jemp-temporal-worker/src/plan-generation/week-layout-constants.ts:4-5` (re-exportiert `WORKOUT_DAY_CAP` und `MIN_WORKOUT_DAYS` aus `./day-plan`)
- Test: `externals/jemp-temporal-worker/src/plan-generation/__tests__/week-layout.test.ts`

**Interfaces:**
- Consumes: `assignDays`, `allocateDays`, `circularDayDistance`, `effectiveSpeedLevel`, Typen aus Task 1.
- Produces: unveränderte Signaturen `placeWeek(input, allocation)` und `buildWeekLayout(input)`. `WeekLayoutInput` ist `DayPlanInput & {…bisherige Zusatzfelder}`. `WeekPlacement.notes` enthält die Notes aus `assignDays`.

- [ ] **Step 1: Paritätstest schreiben** `'placeWeek plant genau die Tage aus planDays'`: gleiches Raster wie die Invariante in Task 1. Für jede Kombination gilt: Die Menge der `placeWeek(...).days` mit `session_type` aus `training|speed|conditioning` als `(Tag, Art)` ist gleich `planDays(...).used`. Dabei gilt `training ↔ strength`.
- [ ] **Step 2: Bestehende Tests anpassen**
  - `C1` erwartet jetzt `/Tag 2 .*Belastungs-Limit|md1/` statt `/bleibt frei|Cap/`.
  - Die übrigen Tests bleiben unverändert und müssen grün bleiben.
- [ ] **Step 3: Tests laufen lassen**
  Run: `cd externals/jemp-temporal-worker && npx vitest run src/plan-generation/__tests__/week-layout.test.ts`
  Expected: FAIL beim Paritätstest
- [ ] **Step 4: Verdrahten**
  - `placeWeek` übernimmt `speedDays`, `conditioningDay`, `trainingDays`, `carrier` und `notes` aus `assignDays`.
  - Ab „3. Remaining pool“ (Heavy-Lower, Finisher, Mobility, `PlacedDay`-Aufbau) bleibt der Code unverändert.
  - Der „SYNC MIRROR“-Kommentar in Zeile 3 bis 4 wird entfernt.
- [ ] **Step 5: Ganze Worker-Suite und Typecheck**
  Run: `cd externals/jemp-temporal-worker && npx vitest run && npx tsc --noEmit`
  Expected: alle Tests PASS, tsc ohne Fehler
- [ ] **Step 6: Commit (erst nach Freigabe)** mit der Nachricht `feat(worker): placeWeek übernimmt die Tage aus day-plan, kein stilles Streichen mehr`

### Task 3: Vorher/Nachher auf Prod-Profilen (nur lesend)

**Files:** nur im Scratchpad (`$SP` = Scratchpad-Pfad der Session), nichts im Repo.

**Nach Task 3 STOPP:** Bericht an Leonardo schicken und auf Freigabe für Task 4 warten.

- [ ] **Step 0: Prod-Stand prüfen** (erledigt 24.12.): `flyctl releases -a jemp-temporal-worker-prod` → v28 ist aktuell (23.12., aus fcbc034). `git diff --stat fcbc034 bfbb3bf -- externals/jemp-temporal-worker` ist leer, `git status` im Worker ist sauber. bfbb3bf entspricht also dem Prod-Stand.

**Interfaces:**
- Consumes: `planDays` aus Task 1 und `placeWeek`/`allocateDays` im Stand vor dem Umbau.

- [ ] **Step 1: Alten Stand sichern:** `mkdir -p $SP/legacy && git archive bfbb3bf externals/jemp-temporal-worker/src/plan-generation | tar -x -C $SP/legacy`
- [ ] **Step 2: Export (nur SELECT):** `node scripts/support-query.mjs "<SQL>" prod > $SP/day-plan-profiles.json`. Das SQL liefert pro Profil:
  - `preferred_workout_days`, `weekly_schedule`, `load_profile`, `sprints_covered_by_club`, `preferred_session_duration`, `preferred_day_durations`
  - die Säulen-Stufen über `user_pillar_levels` mit `categories.slug` als JSON
  - **keine** ID, keinen Namen und keine E-Mail
  - Filter: mindestens ein `user_pillar_levels`-Eintrag mit `set_by_wizard = true`
- [ ] **Step 3: Vergleichsskript** `$SP/before-after.ts`, ausgeführt mit `npx tsx` aus `externals/jemp-temporal-worker`. Pro Profil:
  - **Alt:** Tage aus dem alten `placeWeek(allocateDays)` mit Art; still gestrichen = gewählte Tage, die alt nicht genutzt werden, aufgeteilt nach Ursache (Spieltag, Sprint/Kondition ohne Tag, Cap).
  - **Neu:** `planDays(...).used` und `dropped` nach Grund und Lage.
  - **Ungültig gespeichert:** Ein Spieltag ist gewählt, `dropped` ist nicht leer oder es sind weniger als 2 nutzbare Tage. Diese Nutzer fragt der Plan-Chat neu.
  - Die Ausgabe enthält nur Summen.
- [ ] **Step 4: Bericht** an Leonardo, als Tabelle ohne personenbezogene Daten:
  - Profile gesamt
  - Profile mit stillem Strich (alt), nach Ursache
  - Profile mit mehr oder weniger Sessions (neu gegenüber alt)
  - Verteilung von `dropped` nach Lage
  - Anzahl ungültig gespeicherter Profile
- [ ] **Step 5: Aufräumen:** `rm -rf $SP/legacy $SP/day-plan-profiles.json $SP/before-after.ts` und mit `ls $SP` prüfen. Expected: keine dieser Dateien ist mehr vorhanden.

### Task 4: App-Prüfung nutzt `day-plan`

**Files:**
- Modify: `lib/week-allocation.ts` wird eine Hülle. `computeWeekComposition`, `extraSessionAllowance`, `speedFocusWithoutSpeedDay`, `WORKOUT_DAY_CAP` und `MIN_WORKOUT_DAYS` behalten ihre Signaturen, rechnen aber über `allocateDays`/`effectiveSpeedLevel` aus `@/externals/jemp-temporal-worker/src/plan-generation/day-plan`.
- Modify: `lib/load-profile.ts`: `maxWorkoutDays` wird zu `WORKOUT_DAY_CAP[profile]`, `MIN_WORKOUT_DAYS` wird re-exportiert.
- Modify: `lib/chat-onboarding/schedule.ts:38-56` (`validateWorkoutDays`)
- Modify: `lib/plan-chat/topics.ts:21-28` (`scheduleInvalid` gibt `day_minutes` mit)
- Modify: `lib/plan-settings-complete.ts` (Säulen-Stufen laden wie `lib/plan-chat/hydrate.ts:63`, Tage mit `validateWorkoutDays` prüfen)
- Test: `lib/__tests__/chat-onboarding-logic.test.ts`, `lib/__tests__/week-allocation.test.ts`

**Interfaces:**
- Consumes: `planDays`, `maxUsableDays`, `gameDaysOf`, `WORKOUT_DAY_CAP`, `MIN_WORKOUT_DAYS` aus Task 1.
- Produces:
```ts
export function workoutDayLimits(weekly: WeeklySchedule, pillarLevels: PillarLevel[], sprintsCovered: boolean): { min: number; max: number; locked: number[] }
// min = Math.min(minWorkoutDays(load), max); locked = gameDaysOf(weekly); load = computeLoadProfile(weekly.sessions)
export function validateWorkoutDays(
  days: number[], weekly: WeeklySchedule, pillarLevels: PillarLevel[], sprintsCovered: boolean,
  dayMinutes?: Array<{ day_of_week: number; minutes: number }>,
): { ok: true }
 | { ok: false; reason: 'locked_day'; day: number; min: number; max: number }
 | { ok: false; reason: 'too_few' | 'too_many'; min: number; max: number }
 | { ok: false; reason: 'no_free_day'; min: 0; max: 0 }
 | { ok: false; reason: 'dropped'; day: number; position: DropPosition; min: number; max: number }
// Reihenfolge: no_free_day → locked_day → too_few → too_many → dropped (erster gestrichener Tag)
```

- [ ] **Step 1: Tests schreiben**
  - Woche des 15-Jährigen: `[1,6]` → `locked_day` mit Tag 6; `[1]` → `ok`; `[]` → `too_few`; `[1,4]` → `ok`; `[1,2,4]` → `too_many` mit `max 2`; `workoutDayLimits` → `{min:1, max:2, locked:[6,7]}`.
  - Woche mit Spielen an allen 7 Tagen → `workoutDayLimits` → `{min:0, max:0}`, `validateWorkoutDays([])` → `{ ok: false, reason: 'no_free_day' }`; `hasCompletePlanSettings` → `false`.
  - Sprint-Fokus-Woche: `[1,3,4,5]` → `ok`; `workoutDayLimits.max === 4`.
  - Fall Umwandlung über dem Limit (Task 1) mit 4 Tagen → `too_many` oder `dropped` mit `position 'md1'`. Je nachdem, was `maxUsableDays` für diese Woche liefert, wird der genaue Wert im Test festgeschrieben.
  - Review Focus 2: Woche mit `game` an 1 bis 6 → `workoutDayLimits` → `{min:1, max:1}`.
  - Review Focus 3: leere Woche, `low`, `{sprints:2}` → `max 6`, `locked []`.
  - Review Focus 4: `validateWorkoutDays` mit `dayMinutes` liefert dasselbe Ergebnis wie `planDays` mit `day_minutes`.
  - `week-allocation.test.ts`: Die bestehenden Vektoren bleiben gleich. Ausnahme ist der Test „2-Tage-Edge … integriert“: Er erwartet heute `carrier: 'integrated'`, `allocateDays` liefert dafür aber `'micro'`. Der Test wird auf `'micro'` korrigiert (Ruling: die App-Kopie war hier schon abgewichen).
- [ ] **Step 2: Tests laufen lassen, sie müssen scheitern**
  Run: `npx jest lib/__tests__/chat-onboarding-logic.test.ts lib/__tests__/week-allocation.test.ts`
  Expected: FAIL
- [ ] **Step 3: Implementieren** nach den Signaturen oben. `hasCompletePlanSettings` gibt `false` zurück, wenn `validateWorkoutDays(profile.preferred_workout_days, profile.weekly_schedule, levels, profile.sprints_covered_by_club, profile.preferred_day_durations)` nicht ok ist. Dann landet der Nutzer im Plan-Chat statt im Direktstart.
- [ ] **Step 4: Tests und Typecheck**
  Run: `npx jest lib && npx tsc --noEmit`
  Expected: PASS, keine Typfehler. Danach baut `npx expo export --platform android --output-dir $SP/export-check`, und das Bundle löst den `externals`-Import auf. Store-Build: `npx eas-cli build:inspect --platform android --profile production --stage archive --output $SP/eas-archive` (lokal, kein Upload). Expected: `$SP/eas-archive/externals/jemp-temporal-worker/src/plan-generation/day-plan.ts` existiert. Es gibt keine `.easignore`, EAS folgt `.gitignore` (geprüft 24.12.). Beide Ordner anschließend löschen.
- [ ] **Step 5: Commit (erst nach Freigabe)** mit der Nachricht `feat(app): Tage-Prüfung über day-plan (Spieltag gesperrt, Limit, Streich-Vorschau)`

### Task 5: Picker und Coach

**Files:**
- Modify: `components/chat-onboarding/widgets/day-picker.tsx` (Props `max?: number` und `onLimit?(): void`; gesperrte Tage zeigen `Ionicons name="lock-closed"` 12 px statt nur halber Deckkraft)
- Modify: `components/chat-onboarding/nodes/training-nodes.tsx:426-489` (`workoutDayBounds` → `workoutDayLimits`, `sportMarksHint`, `WorkoutDaysAnswer`)
- Modify: `components/chat-onboarding/flow.tsx:216-224` (Coach-Zeilen über `workoutDaysCoachLines`)
- Modify: `i18n/locales/de.ts`, `i18n/locales/en.ts`
- Test: `lib/__tests__/chat-onboarding-logic.test.ts` (Coach-Zeilen), plus ein Komponententest für die DayPicker-Obergrenze, falls `components/**/__tests__` existiert. Sonst ein reiner Logiktest einer exportierten Funktion `nextSelection(value, day, locked, max)`.

**Interfaces:**
- Consumes: `workoutDayLimits` und `validateWorkoutDays` aus Task 4.
- Produces: `export function workoutDaysCoachLines(s: OnboardingState, t: TFunction): string[]` und `export function nextSelection(value: number[], day: number, locked: number[], max?: number): { next: number[]; limitHit: boolean }`

- [ ] **Step 1: Tests schreiben**
  - `nextSelection`: gesperrter Tag → unverändert; bei `max` ist ein weiterer Tag → `limitHit: true`, unverändert; Abwählen geht immer.
  - `workoutDaysCoachLines`: State des 15-Jährigen → Frage `workout_question` mit `{min:1,max:2}`, `workout_games_locked`, `workout_load_limit`. Leere Woche mit `low` → nur die Frage. Spiele an allen 7 Tagen → nur `workout_no_free_day`. Kein Ergebnis enthält `workout_marks_short`.
  - `WorkoutDaysAnswer` bei `max = 0`: kein DayPicker, stattdessen ein Button `workout_back_to_week`, der zum Sport-Wochen-Knoten zurückführt (wie die bestehende Zurück-Navigation im Chat, `lib/chat-onboarding/flow-nav.ts`). Test: die Navigationsfunktion liefert den Sport-Wochen-Knoten.
- [ ] **Step 2: Tests laufen lassen, sie müssen scheitern.** Run: `npx jest lib/__tests__/chat-onboarding-logic.test.ts`. Expected: FAIL
- [ ] **Step 3: Implementieren**
  - `WorkoutDaysAnswer`:
    - Startwert = gespeicherte Tage ohne `locked`
    - `locked`, `max` und `onLimit` gehen an den DayPicker; `onLimit` zeigt `workout_limit_reached`
    - Beim Bestätigen gilt die Reihenfolge `locked_day`, `too_few`, `too_many`, `dropped`, mit Texten nach Grund und Lage (`md1`/`md2` → `workout_dropped_near_game`, `adjacent`/`spread` → `workout_dropped_load`; der Tag wird als Kurzname eingesetzt)
  - `WeekPlanAnswer`: beim Bestätigen `validateWorkoutDays` mit den neuen `dayMinutes`. Ist das Ergebnis nicht ok, kommt dieselbe Fehlerzeile, und der Nutzer muss zurück zu den Tagen.
  - `sportMarksHint`: `workout_marks_competition` und `workout_marks_short` entfallen.
  - Texte (DE; EN sinngemäß):
    - `workout_games_locked`: „An Spieltagen trainieren wir nicht. Das Spiel ist deine Belastung des Tages, deshalb sind diese Tage gesperrt.“
    - `workout_load_limit`: „Neben deiner Sport-Woche sind höchstens {{max}} Athletik-Tage drin. Mehr frisst deine Erholung.“ (nur bei `medium`/`high`)
    - `workout_limit_reached`: „Mehr als {{max}} Tage gehen bei deiner Sport-Woche nicht. Nimm erst einen Tag raus.“
    - `workout_locked_day`: „{{day}} ist ein Spieltag. An Spieltagen trainieren wir nicht.“
    - `workout_dropped_near_game`: „{{day}} liegt kurz vor deinem Spiel, und bei deiner Belastung ist dafür kein Platz mehr. Nimm ihn raus oder tausch ihn gegen einen anderen Tag.“
    - `workout_no_free_day`: „In deiner Sport-Woche ist kein Tag ohne Spiel übrig. Prüf bitte noch mal deine Sport-Woche, dann plane ich dir die Athletik dazu.“
    - `workout_back_to_week`: „Sport-Woche ändern“
    - `workout_question` bleibt; bei `min = 1` lautet sie „Wähl 1–2.“ über die bestehenden Platzhalter.
    - `workout_dropped_load`: „{{day}} passt bei deiner Belastung nicht mehr rein. Nimm ihn raus oder tausch ihn.“
- [ ] **Step 4: App-Tests und Typecheck.** Run: `npx jest && npx tsc --noEmit`. Expected: PASS
- [ ] **Step 5: Klicktest durch Leonardo, lokal.** Kein Chrome. Ablauf: Chat-Onboarding mit Basketball, Spiele Sa und So, Belastung hoch. Sa und So zeigen ein Schloss, ein dritter Tag lässt sich nicht antippen, und die Coach-Zeilen stimmen.
- [ ] **Step 6: Commit (erst nach Freigabe)** mit der Nachricht `feat(chat): Spieltage gesperrt, harte Obergrenze und Coach-Texte im Tag-Picker`

## Auslieferung (jeweils eigene Freigabe)
1. Worker auf Staging und danach Prod (Task 1 und 2). Der Worker funktioniert auch mit der alten App, weil der Generator für sich korrekt ist.
2. OTA mit Runtime 3.5.2 (Task 4 und 5), nur JavaScript.
