# Active Session als Workout-Logger — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Neben die serielle Active Session einen Logger-Screen stellen, per PostHog-Feature-Flag umschaltbar: ganze Einheit als Liste in Blöcken, Sätze in der aufgeklappten Übung abhaken, Fortschritt nur aus den geloggten Sätzen.

**Architecture:** Alle Ableitungen (Status pro Übung, Zähler, Vorbelegung, Hinweistext, Ziffernfeld-Eingabe) sind reine Funktionen in `lib/` mit Jest-Tests. Der persistierte Store hält nur noch `sessionId`, `startedAt`, `pendingSets`; der UI-Store hält aufgeklappte Übung, Entwürfe und Zusatzsätze. Die neuen Komponenten liegen in `components/session-logger/` und lesen ausschließlich über diese Funktionen. **Der alte Screen und seine Komponenten bleiben unverändert lauffähig** (Experiment alt gegen neu); die Route `app/active-session/[id].tsx` wählt per Flag `new-active-session`, welcher Screen rendert.

**Tech Stack:** Expo Router, React Native, Reanimated, zustand (+ persist/AsyncStorage), TanStack Query, Supabase, Jest (`jest-expo`), i18n in `i18n/locales/{de,en}.ts`.

**Spec:** `docs/superpowers/specs/2026-12-01-active-session-logger-design.md` — vor jeder Task den genannten Abschnitt lesen.

## Global Constraints

- **Keine Git-Commits.** Der Auftraggeber committet selbst. Wo sonst »Commit« stünde, steht hier »Checkpoint«: Tests + `npx tsc --noEmit` + `npx expo lint` grün.
- Kein Deploy, keine DB-Migration, keine Änderung an `app/session/[id].tsx`.
- **Nichts Altes löschen oder im Verhalten ändern.** Dateien unter `components/active-session/`, `providers/active-session-transition-provider.tsx`, `stores/active-session-ui-store.ts` werden nicht angefasst; `stores/active-session-store.ts` und `mutations/use-update-session-status.ts` nur additiv erweitert. Nach jeder Task gilt: `npx tsc --noEmit` ohne Fehler, alter Screen funktioniert.
- Umschaltung vorerst über die Konstante `SESSION_LOGGER_ENABLED` in `hooks/use-session-logger-enabled.ts` (Standard `true`). Die PostHog-Anbindung (Flag `new-active-session`) folgt erst mit Task 11 — **vor einem Release muss sie drin sein oder die Konstante auf `false` stehen**.
- Nie die System-Tastatur im Active-Session-Screen: kein `TextInput`.
- Nur kg. Gewichtsschritt 0,5; Wiederholungsschritt 1.
- Bestätigungen über `components/ui/confirm-dialog.tsx`, nie `Alert.alert` (Ausnahme: bestehende Fehlermeldung in `completeSession`).
- Sheets nach dem Geschwister-Muster von `LogSetSheet` (Root-View → Backdrop-Ebene → `sheetWrap` mit `pointerEvents="box-none"`), Eintritts-Animation über `onLayout` mit Ref-Guard, nicht im `useEffect` (Lint-Regel `react-hooks/immutability`).
- Zahlen mit `fontVariant: ['tabular-nums']`; Farben aus `constants/theme` (`Colors`, `GradientMid`, `Neutral`).
- Alle sichtbaren Texte über `t()`, Schlüssel in `de.ts` **und** `en.ts`.
- Kommentare und Namensgebung wie im Bestand (deutsche Kommentare, englische Bezeichner).
- Tests: `npx jest <pfad>`; Testdateien unter `lib/__tests__/` bzw. `stores/__tests__/`.

## Review Focus

1. **Alter persistierter Store nach App-Update** (Schlüssel `active-session` enthält noch `exerciseIdx`/`currentSet` und `pendingSets` einer laufenden Session): Sätze bleiben erhalten, `startedAt` ist `null` und fällt auf `session.started_at` zurück. → Test in Task 3.
2. **Verwaiste Sätze** (Übung wurde getauscht, `pendingSets` zeigt auf eine Block-Übung, die es in der Session nicht mehr gibt): zählen nirgends mit und werden beim Beenden nicht hochgeladen. → Tests in Task 1 und Task 6.
3. **Halb geloggter einseitiger Satz** (nur links): Satz gilt als offen, keine Pause, Zurücknehmen einer Seite lässt die andere stehen. → Test in Task 1.
4. **Ziffernfeld-Randfälle** (`.` als erste Taste, zweiter Punkt, mehr als eine Nachkommastelle, leeres Feld, Minus unter 0, mehr als 4 Vorkommastellen): Eingabe wird ignoriert bzw. geklemmt, leer ergibt `null`. → Tests in Task 4.
5. **Laufender Übungs-Timer beim Zuklappen, Wechsel der Übung oder Verlassen des Screens**: Timer stoppt, es wird nichts geloggt. → Schritt in Task 8, Punkt in der Geräte-QA (Task 10).

---

## Dateien

| Datei | Zweck |
|---|---|
| `lib/session-progress.ts` (neu) | Zeilenart, Status, Zähler, Kennzahlen, nächste offene Übung |
| `lib/set-defaults.ts` (neu) | Vorbelegung, Satz-Objekte bauen, Haken-Sätze |
| `lib/numpad.ts` (neu) | Eingabelogik des Ziffernfelds |
| `lib/exercise-hint.ts` (neu) | Hinweis-Fall + Standard-Klappzustand |
| `stores/active-session-store.ts` (additiv) | neu: `startedAt`, `bindSession`, `removeSets`; Altes bleibt |
| `stores/session-logger-ui-store.ts` (neu) | aufgeklappte Übung, Entwürfe, Zusatzsätze, Ziffernfeld-Ziel |
| `hooks/use-session-logger-enabled.ts` (neu) | Flag + Dev-Override |
| `stores/hint-prefs-store.ts` (neu, persistiert) | manuelle Wahl »Hinweis offen/zu« |
| `mutations/use-update-session-status.ts` (ändern) | optionales `startedAt` |
| `queries/use-completed-session-count-query.ts` (neu) | Zahl abgeschlossener Sessions |
| `components/session-logger/use-session-lifecycle.ts` (neu) | starten, loggen, beenden |
| `components/session-logger/{SessionLoggerScreen,LoggerHeader,BlockSection,ExerciseRow,SetRows,HintBox,RestBar,NumpadSheet}.tsx` (neu) | UI |
| `components/active-session/LegacyActiveSessionScreen.tsx` (neu, reiner Umzug) | bisheriger Inhalt der Route |
| `app/active-session/[id].tsx` (ändern) | wählt per Flag alt oder neu |
| `components/today-session/TodaysSessionCard.tsx` (ändern) | mit Flag: öffnet nur noch; ohne: wie heute |

---

### Task 1: Fortschritts-Ableitungen

Spec: 4.1, 4.3, 4.4, 4.5, 4.8, 5.

**Files:**
- Create: `lib/session-progress.ts`, `lib/__tests__/session-progress.test.ts`

**Interfaces:**
- Consumes: `FlatExercise` (`stores/active-session-ui-store`), `PendingSet` (`stores/active-session-store`), `plannedSetCount`, `isDurationMode`, `distancePrescription` (`lib/prescription`), `performedLoadUnit` (`helpers/format`).
- Produces:
  ```ts
  export type RowKind = 'load' | 'reps' | 'duration' | 'distance';
  export const TICK_BLOCKS: Set<string>;               // warmup, cooldown, mobility
  export function isTickExercise(ex: FlatExercise): boolean;
  export function isExpandable(ex: FlatExercise): boolean;   // !tick || duration
  export function isUnilateral(ex: FlatExercise): boolean;   // laterality === 'unilateral'
  export function rowKind(ex: FlatExercise): RowKind;
  export function setsOf(ex: FlatExercise, pending: PendingSet[]): PendingSet[];
  export function isSetLogged(ex: FlatExercise, setNumber: number, pending: PendingSet[]): boolean;
  export function loggedSetCount(ex: FlatExercise, pending: PendingSet[]): number; // nur geplante Sätze, max plannedSetCount
  export type ExerciseStatus = 'open' | 'partial' | 'done';
  export function exerciseStatus(ex: FlatExercise, pending: PendingSet[]): ExerciseStatus;
  export function blockCounter(exs: FlatExercise[], pending: PendingSet[]): { done: number; total: number };
  export function sessionStats(exs: FlatExercise[], pending: PendingSet[]): { loggedSets: number; plannedSets: number; volumeKg: number };
  export function openSetCount(exs: FlatExercise[], pending: PendingSet[]): number;
  export function nextOpenExerciseId(exs: FlatExercise[], pending: PendingSet[], afterId?: string): string | null;
  ```

Regeln, die die Signaturen nicht festlegen:
- `rowKind`: `duration` wenn `isDurationMode`, sonst `distance` wenn `distancePrescription`, sonst `load` wenn `performedLoadUnit(target_load_type) !== ''`, sonst `reps`.
- Ein Satz ist geloggt, wenn es einen Eintrag `side: 'bilateral'` gibt oder — bei `isUnilateral` — je einen für `left` und `right`.
- `sessionStats`, `openSetCount` ignorieren `isTickExercise`. `volumeKg` = Σ `performed_load_value × performed_reps` über Einträge von Übungen mit Einheit `kg`; einseitige Einträge zählen einzeln.
- `nextOpenExerciseId`: erste Übung **nach** `afterId` in Listenreihenfolge mit Status ≠ `done` und `isExpandable`; findet sich keine, von vorn suchen; `null`, wenn alles fertig ist.
- Einträge, deren `workout_session_block_exercise_id` zu keiner Übung in `exs` gehört, zählen nirgends.

- [ ] **Step 1: Failing tests schreiben.** Eine Fabrik `ex(overrides)` und `set(overrides)` im Test; Fälle:
  - `rowKind`: je ein Fall pro Art (Last `kg`, ohne Last, `measurement_type: 'duration'`, `target_distance_meters: 20`, `target_rounds: 6` + `target_duration_seconds: 30` → `duration`).
  - `isTickExercise`: Block `warmup`/`cooldown`/`mobility` → true, `lower_strength` → false. `isExpandable`: Warm-up + Dauer → true, Warm-up + Wdh. → false.
  - `exerciseStatus`: 0 von 3 → `open`, 2 von 3 → `partial`, 3 von 3 → `done`, 4 von 3 (Zusatzsatz) → `done`.
  - Einseitig, Satz 1 nur `left` → `isSetLogged` false, `loggedSetCount` 0; mit `right` → true, 1. *(Review Focus 3)*
  - `sessionStats`: Warm-up-Haken zählen nicht; 2 Sätze 80 kg × 5 → `volumeKg` 800; `% 1RM`-Übung trägt 0 bei.
  - Verwaister Eintrag (fremde Block-Übungs-ID) ändert kein Ergebnis. *(Review Focus 2)*
  - `nextOpenExerciseId`: überspringt fertige und nicht aufklappbare; läuft um; `null`, wenn alles `done`.
- [ ] **Step 2:** `npx jest lib/__tests__/session-progress.test.ts` → FAIL (Modul fehlt).
- [ ] **Step 3:** `lib/session-progress.ts` implementieren.
- [ ] **Step 4:** Test erneut → PASS.
- [ ] **Step 5: Checkpoint** (`npx tsc --noEmit`).

---

### Task 2: Vorbelegung und Satz-Objekte

Spec: 4.4, 4.5 (Verhalten).

**Files:**
- Create: `lib/set-defaults.ts`, `lib/__tests__/set-defaults.test.ts`

**Interfaces:**
- Consumes: Task 1 (`isUnilateral`, `rowKind`, `setsOf`), `PerformedSet` (`helpers/progression-suggestion`), `plannedSetCount`.
- Produces:
  ```ts
  export type SetValues = { load: number | null; reps: number | null; durationSeconds: number | null };
  export type Side = 'bilateral' | 'left' | 'right';
  /** Vorbelegung eines noch nicht geloggten Satzes. */
  export function defaultSetValues(ex: FlatExercise, setNumber: number, sessionSets: PendingSet[], previousSets: PerformedSet[]): SetValues;
  /** true, wenn der Satz ohne Eingabe nicht geloggt werden darf (AMRAP ohne Wert). */
  export function needsRepsInput(ex: FlatExercise, values: SetValues): boolean;
  export function buildSet(args: { sessionId: string; ex: FlatExercise; setNumber: number; side: Side; values: SetValues }): PendingSet;
  /** Alle geplanten Sätze einer Haken-Zeile mit Zielwerten. */
  export function tickSets(sessionId: string, ex: FlatExercise): PendingSet[];
  ```

Regeln:
- Gewicht: letzter geloggter Satz dieser Übung in `sessionSets` (höchste `set_number`) → `previousSets` (gleiche Satznummer, sonst letzter) → `target_load_value`. Bei `target_load_type === 'rpe'` entfällt die dritte Stufe (→ `null`). Übungen ohne Einheit: immer `null`.
- Wdh.: letzter geloggter Satz dieser Session → `previousSets` → `target_reps_min ?? target_reps_max`. `is_amrap` ohne Session-/Vorwert → `null`.
- Dauer: `target_duration_seconds`.
- `buildSet` schreibt dieselben Felder wie heute `use-log-set.ts` (`performed_rpe: null`, `performed_distance_meters: null`; Distanz-Zeilen: `performed_reps: 1`).
- `tickSets`: `plannedSetCount` Sätze; Wdh. = `target_reps_min ?? target_reps_max ?? 1`, bei Dauer `performed_duration_seconds = target_duration_seconds`; einseitig je `left` und `right`.

- [ ] **Step 1: Failing tests.** Fälle: Spanne 6–8 ohne Historie → `reps` 6; mit `previousSets` (7 Wdh., 80 kg) → 7 / 80; mit Session-Satz 82,5 kg → `load` 82.5; `rpe` mit `target_load_value: 8` ohne Historie → `load` null; AMRAP ohne Historie → `reps` null und `needsRepsInput` true; AMRAP mit Vorwert 12 → false; `tickSets` 2×6 beidseitig → 2 Einträge, einseitig → 4; `tickSets` Dauer 45 s → `performed_duration_seconds` 45, `performed_reps` null; `buildSet` Distanz → `performed_reps` 1.
- [ ] **Step 2:** `npx jest lib/__tests__/set-defaults.test.ts` → FAIL.
- [ ] **Step 3:** Implementieren.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Checkpoint.**

---

### Task 3: Stores

Spec: 5, 6.

**Files:**
- Modify: `stores/active-session-store.ts` (nur additiv)
- Create: `stores/session-logger-ui-store.ts`, `stores/__tests__/active-session-store.test.ts`

**Interfaces:**
- Produces (`useActiveSessionStore`, persist `name: 'active-session'`, neu `version: 1`). Bestehende Felder und Aktionen (`exerciseIdx`, `currentSet`, `initSession`, `setProgress`, `logSets`, `clear`) bleiben unverändert; dazu:
  ```ts
  startedAt: string | null;
  /** Bindet den Store an eine Session. Gleiche ID: setzt nur ein fehlendes startedAt. Andere ID: verwirft alte Sätze, exerciseIdx 0, currentSet 1. */
  bindSession: (sessionId: string, startedAt: string) => void;
  removeSets: (blockExerciseId: string, setNumber?: number, side?: string) => void;
  export function migrateActiveSession(persisted: unknown, version: number): ActiveSessionState; // exportiert für den Test
  ```
  `clear` setzt auch `startedAt` zurück. `initSession` (alter Screen) lässt `startedAt` unberührt bzw. setzt es bei neuer ID auf `null`.
- Produces (`useSessionLoggerUIStore`, neue Datei, nicht persistiert):
  ```ts
  type DraftKey = string; // `${blockExerciseId}|${setNumber}|${side}`
  export function draftKey(blockExerciseId: string, setNumber: number, side: Side): DraftKey;
  type State = {
    session: SessionDetail | null; allExercises: FlatExercise[];
    expandedExerciseId: string | null;
    drafts: Record<DraftKey, Partial<SetValues>>;
    extraSets: Record<string, number>;            // blockExerciseId → Anzahl Zusatzsätze
    numpad: { key: DraftKey; field: 'load' | 'reps' } | null;
    activeTimerKey: DraftKey | null;
    isCompleting: boolean; showCongrats: boolean;
  };
  // Aktionen: setSession, setExpanded, setDraft(key, patch), addExtraSet(id), openNumpad, closeNumpad,
  // setActiveTimerKey, setIsCompleting, setShowCongrats, reset
  ```
  Die Pausen-Felder (`restSeconds`, `totalRestSeconds`, `isResting`) bleiben im alten `useActiveSessionUIStore`, weil `RestTimerProvider` dorthin schreibt; die neue `RestBar` liest sie von dort. `FlatExercise` wird weiter aus `stores/active-session-ui-store` importiert.

- [ ] **Step 1: Failing tests** für den persistierten Store:
  - `bindSession('a', t)` setzt beides; erneut mit `'a'` ändert `startedAt` nicht und behält Sätze; mit `'b'` leert `pendingSets`.
  - `removeSets(id, 2, 'left')` entfernt genau diesen Eintrag; `removeSets(id, 2)` beide Seiten; `removeSets(id)` alle Sätze der Übung.
  - `migrateActiveSession({ sessionId: 'a', exerciseIdx: 3, currentSet: 2, pendingSets: [s] }, 0)` → gleiche Werte plus `startedAt: null`. *(Review Focus 1)*
  - `migrateActiveSession(undefined, 0)` → Initialzustand.
  - `initSession` und `setProgress` verhalten sich wie vorher (je ein Fall).
- [ ] **Step 2:** `npx jest stores/__tests__/active-session-store.test.ts` → FAIL.
- [ ] **Step 3:** Store erweitern, neuen UI-Store anlegen.
- [ ] **Step 4:** → PASS; `npx tsc --noEmit` → 0 Fehler.

---

### Task 4: Ziffernfeld

Spec: 4.6.

**Files:**
- Create: `lib/numpad.ts`, `lib/__tests__/numpad.test.ts`, `components/session-logger/NumpadSheet.tsx`

**Interfaces:**
- Produces:
  ```ts
  export type NumpadMode = 'load' | 'reps';
  export type NumpadState = { text: string; fresh: boolean };   // fresh: erste Ziffer ersetzt den Wert
  export type NumpadKey = '0'|'1'|'2'|'3'|'4'|'5'|'6'|'7'|'8'|'9'|'.'|'back'|'plus'|'minus';
  export function numpadInit(value: number | null): NumpadState;
  export function numpadPress(state: NumpadState, key: NumpadKey, mode: NumpadMode): NumpadState;
  export function numpadValue(state: NumpadState): number | null;
  ```
  `NumpadSheet` hat keine Props; es liest `numpad` aus dem Logger-UI-Store, schreibt beim Schließen per `setDraft` und ruft danach `onCommit` aus Task 6 (`useSessionLifecycle().commitDraft(key)`), damit ein bereits geloggter Satz überschrieben und ein geändertes Gewicht in die offenen Folgesätze übernommen wird.

Regeln: Schritt `load` 0,5, `reps` 1; nie unter 0; `load` höchstens 4 Vor- und 1 Nachkommastelle (Wert ≤ 9999,5); `reps` höchstens 3 Stellen; `.` in `reps` wird ignoriert; `.` auf leerem/frischem Feld ergibt `0.`; zweiter Punkt wird ignoriert; `back` auf einstelligem Text ergibt leer; leer → `null`; `plus`/`minus` auf leerem Feld rechnen ab 0; Anzeige ohne überflüssige `.0`.

- [ ] **Step 1: Failing tests**, u. a.: `numpadInit(80)` + `'5'` → Wert 5 (ersetzt); danach `'2'` → 52; `numpadInit(80)` + `plus` → 80.5; + `minus` ×2 → 79.5; `numpadInit(0)` + `minus` → 0; `'.'` frisch → Text `0.`; `1`,`.`,`.`,`5`,`5` → 1.5; `reps`: `'.'` ignoriert, `9999` → 999; leer → `null`; `load`: `12345` → 1234. *(Review Focus 4)*
- [ ] **Step 2:** `npx jest lib/__tests__/numpad.test.ts` → FAIL.
- [ ] **Step 3:** `lib/numpad.ts` implementieren → PASS.
- [ ] **Step 4:** `NumpadSheet.tsx` bauen: großer Wert mit Einheit (`kg` bzw. `t('ui.reps')`), links −, rechts +, 3×4-Tastenfeld (`.` nur im Modus `load`, sonst leerer Platz), Griff oben; Schließen per Wisch nach unten oder Backdrop-Tipp übernimmt den Wert; Haptik `Haptics.selectionAsync()` pro Taste.
- [ ] **Step 5: Checkpoint.**

---

### Task 5: Hinweis zur Ausführung

Spec: 4.5a.

**Files:**
- Create: `lib/exercise-hint.ts`, `lib/__tests__/exercise-hint.test.ts`, `stores/hint-prefs-store.ts`, `queries/use-completed-session-count-query.ts`, `components/session-logger/HintBox.tsx`
- Modify: `i18n/locales/de.ts`, `i18n/locales/en.ts`, `queries/query-keys.ts`

**Interfaces:**
- Produces:
  ```ts
  export type HintCase = 'strength_range' | 'plyo';
  export type ExerciseHint = { case: HintCase; params: { min?: number; max?: number; reps?: number } };
  export function exerciseHint(ex: FlatExercise): ExerciseHint | null;
  export const HINT_OPEN_UNTIL_SESSIONS = 6;
  export function hintOpenByDefault(completedSessions: number | undefined, manual: boolean | null): boolean;
  ```
  `useHintPrefsStore` (persist `name: 'hint-prefs'`): `{ manualOpen: boolean | null; setManualOpen(v: boolean): void }`.
  `useCompletedSessionCountQuery()`: `count` der eigenen `workout_sessions` mit `status = 'completed'` (`head: true`).
  `HintBox` Props: `{ exercise: FlatExercise }`.

Regeln:
- `plyo`: Block `plyo`, nicht `isDurationMode`; `reps = target_reps_min ?? target_reps_max` (ohne Wert → `null`).
- `strength_range`: `isContentBlock(slug)`, Block weder `plyo`, `conditioning`, `mobility`, `sprint` noch `cod`; `rowKind` `load` oder `reps`; `target_reps_min` und `target_reps_max` gesetzt und verschieden.
- Sonst `null`. Die Fälle stehen in einer Liste von Prädikaten, damit ein dritter (Isometrie) als weiterer Eintrag dazukommt.
- `hintOpenByDefault`: `manual` gewinnt, wenn nicht `null`; sonst offen, solange `completedSessions` unbekannt oder `< 6`.

i18n (deutsch wörtlich aus der Spec, Zahlen als Parameter):
```
'hint.strength_range.line1': '{{min}}–{{max}} Wiederholungen · Lass 1–2 im Tank.',
'hint.strength_range.line2': 'Schaffst du in allen Sätzen {{max}}? Dann nimm nächstes Mal mehr Gewicht.',
'hint.plyo.line1': '{{reps}} Wiederholungen · Jede so explosiv wie möglich.',
'hint.plyo.line2': 'Wirst du langsamer? Beende den Satz.',
'hint.collapsed': 'So ist der Satz gemeint',
```
Englisch:
```
'hint.strength_range.line1': '{{min}}–{{max}} reps · Leave 1–2 in the tank.',
'hint.strength_range.line2': 'Hitting {{max}} on every set? Go heavier next time.',
'hint.plyo.line1': '{{reps}} reps · Make each one as explosive as you can.',
'hint.plyo.line2': 'Slowing down? End the set.',
'hint.collapsed': 'How to do this set',
```

- [ ] **Step 1: Failing tests:** `lower_strength` 6–8 → `strength_range` `{min:6,max:8}`; `lower_strength` 5–5 → `null`; `plyo` 5 → `plyo` `{reps:5}`; `plyo` auf Zeit → `null`; `conditioning`, `warmup`, `sprint` → `null`; `hintOpenByDefault(undefined, null)` true, `(5, null)` true, `(6, null)` false, `(20, true)` true, `(0, false)` false.
- [ ] **Step 2:** `npx jest lib/__tests__/exercise-hint.test.ts` → FAIL.
- [ ] **Step 3:** Lib, Store, Query, i18n → PASS.
- [ ] **Step 4:** `HintBox.tsx`: offen zwei Zeilen (Zeile 1 `theme.text`, Zeile 2 `theme.textMuted`), zu eine Zeile `hint.collapsed` mit Chevron; Tipp schaltet um und setzt `manualOpen`. Rendert `null`, wenn `exerciseHint` `null` ist.
- [ ] **Step 5: Checkpoint.**

---

### Task 6: Lebenszyklus — starten, loggen, beenden

Spec: 4.5 (Verhalten), 4.7, 4.8.

**Files:**
- Create: `components/session-logger/use-session-lifecycle.ts`, `lib/finish-sets.ts`, `lib/__tests__/finish-sets.test.ts`
- Create (zusätzlich): `hooks/use-session-logger-enabled.ts`
- Modify: `mutations/use-update-session-status.ts` (additiv), `components/today-session/TodaysSessionCard.tsx`

**Interfaces:**
- Consumes: Tasks 1–3, `restDurationSeconds` (`helpers/rest-duration`), `useRestTimer` (`providers/rest-timer-provider`), `useUpsertPerformedSet` (wie heute in `use-log-set.ts`), `trackerManager`.
- Produces:
  ```ts
  // lib/finish-sets.ts
  /** Dedupliziert per (Übung, Satz, Seite) und verwirft Sätze fremder Block-Übungen. */
  export function setsToUpload(pending: PendingSet[], exs: FlatExercise[]): PendingSet[];

  // mutations/use-update-session-status.ts
  type UpdateSessionStatusParams = { sessionId: string; status: SessionStatus; startedAt?: string };
  // 'in_progress': started_at = startedAt ?? now.  'completed' + startedAt: setzt started_at zusätzlich,
  // falls die Session in der DB noch keinen hat (zweites Update mit .is('started_at', null)).

  // components/session-logger/use-session-lifecycle.ts
  export function useSessionLifecycle(): {
    isStarted: boolean;                       // Store an diese Session gebunden
    startedAt: string | null;                 // Store, sonst session.started_at
    start: () => void;                        // bindet Store, setzt Status (Fehler: still, später erneut), trackt session_started einmal
    toggleSet: (ex: FlatExercise, setNumber: number, side: Side, values: SetValues) => void;
    toggleTick: (ex: FlatExercise) => void;
    commitDraft: (key: DraftKey) => void;     // nach Ziffernfeld: geloggten Satz überschreiben, Gewicht in offene Folgesätze
    finish: () => Promise<void>;              // eigene Fassung von completeSession (alte bleibt unberührt), mit setsToUpload + startedAt
    blockedByOtherSession: boolean;           // Store hält Sätze einer anderen sessionId
  };
  ```

Verhalten:
- `toggleSet`: nicht geloggt → `start()` falls nötig, `logSets([buildSet(...)])`, Haptik Medium; ist damit der Satz vollständig (bei einseitig beide Seiten), Pause starten mit `restDurationSeconds({...})`, sofern > 0. Wird damit die Übung `done`: Success-Haptik, `setExpanded(nextOpenExerciseId(...))`. Bereits geloggt → `removeSets(id, setNumber, side)`, keine Pause.
- `needsRepsInput` true → nicht loggen, stattdessen `openNumpad({ key, field: 'reps' })`.
- `toggleTick`: nichts geloggt → `start()` + `logSets(tickSets(...))`; sonst `removeSets(id)`. Keine Pause.
- Statuswechsel auf `in_progress`: Schlägt die Mutation fehl, bleibt ein Flag `statusPending` (Ref); jeder weitere `toggleSet`/`toggleTick` versucht es erneut. `finish` schickt `startedAt` immer mit.
- `session_started` genau einmal pro Session (beim ersten erfolgreichen `start()`); `session_continued` beim Öffnen, wenn `session.status === 'in_progress'` (in Task 9 im Screen). Alle drei Events des neuen Screens (`session_started`, `session_continued`, `session_completed`) tragen die Property `screen_variant: 'logger'`. Neu in beiden Screens nicht nötig: PostHog ordnet die Varianten über das Flag zu.
- Zusätzlich im neuen Screen: Event `first_set_logged` (`{ session_id, screen_variant: 'logger' }`) beim ersten geloggten Satz oder Haken einer Session.
- `useSessionLoggerEnabled(): boolean` — **vorerst ohne PostHog** (Entscheidung des Auftraggebers 01.12.): gibt die Konstante `SESSION_LOGGER_ENABLED = true` aus derselben Datei zurück, damit der neue Screen lokal sofort erscheint. Die Flag-Abfrage (`new-active-session`) kommt mit Task 11 an genau dieser einen Stelle dazu; `false` setzen zeigt den alten Screen.
- `TodaysSessionCard.handleStartSession`: mit Flag nur noch `router.push('/active-session/' + id)` innerhalb von `openWithPlacement`, keine Mutation, kein Tracking; ohne Flag exakt der heutige Code. `blockedByActiveSession` zusätzlich wahr, wenn `useActiveSessionStore` `pendingSets.length > 0` für eine andere `sessionId` hält (gilt für beide Varianten).

- [ ] **Step 1: Failing test** `lib/__tests__/finish-sets.test.ts`: doppelte Schlüssel → letzter gewinnt; Eintrag mit fremder Block-Übungs-ID fällt weg *(Review Focus 2)*; leere Liste → leer.
- [ ] **Step 2:** `npx jest lib/__tests__/finish-sets.test.ts` → FAIL, implementieren → PASS.
- [ ] **Step 3:** Mutation erweitern (bestehende Aufrufer ohne `startedAt` verhalten sich unverändert).
- [ ] **Step 4:** `use-session-logger-enabled.ts` und `use-session-lifecycle.ts` schreiben; `finish` nach dem Vorbild von `completeSession` in `use-log-set.ts` (Haptik-Folge, Fehler-Alert, `store.clear()`, `setShowCongrats(true)` im Logger-UI-Store). `use-log-set.ts` nicht ändern.
- [ ] **Step 5:** `TodaysSessionCard.tsx` anpassen.
- [ ] **Step 6: Checkpoint.**

---

### Task 7: Kopf, Blöcke, Übungszeile

Spec: 4.1–4.4.

**Files:**
- Create: `components/session-logger/LoggerHeader.tsx`, `BlockSection.tsx`, `ExerciseRow.tsx`
- Modify: `i18n/locales/de.ts`, `en.ts`

**Interfaces:**
- Consumes: Tasks 1, 3, 6; `blockTypeLabelKey`, `isContentBlock`, `CATEGORY_SVG_ICONS`, `exerciseThumbnailUrl`, `intervalPrescription`, `distancePrescription`, `formatReps`, `isSwappableBlock`, `swapExerciseUrl`.
- Produces:
  ```ts
  LoggerHeader: { name: string; onClose: () => void; onFinishPress: () => void }
  BlockSection: { block: SessionDetail['blocks'][number]; index: number; children: ReactNode }
  ExerciseRow:  { exercise: FlatExercise; onMenu: (swapUrl: string) => void; children?: ReactNode } // children = aufgeklappter Inhalt
  ```

Vorgaben:
- `LoggerHeader`: Chevron-down, Name einzeilig (`numberOfLines={1}`), Knopf `ui.start_session_short` (»Start«) bzw. `ui.finish` nach dem Start; sind alle geplanten Sätze geloggt (`openSetCount === 0` und `loggedSets > 0`), Knopf mit Gradient hervorgehoben. Kennzahlen: Dauer (`formatTimer` aus Sekunden seit `startedAt`, 1-s-Intervall, `00:00` vor Start), Volumen (`{{n}} kg`, ganzzahlig gerundet), Sätze (`{{logged}}/{{planned}}`).
- `BlockSection`: Überschrift wie in `app/session/[id].tsx` Zeilen 236–253 (gleiche Label-Logik), rechts `blockCounter` als `done/total`; Inhalts-Blöcke: Überschrift in `GradientMid`, 3 px breite Leiste in `GradientMid` links über die ganze Blockhöhe; Warm-up/Cooldown: Überschrift `theme.textMuted`, Leiste `Neutral[7]`. Abstand zwischen Blöcken 28.
- `ExerciseRow`: links Status (Kreis leer / halb / Haken; bei `isTickExercise` ein Kästchen, das `toggleTick` auslöst), Thumbnail 44 px (Tipp → `/exercise/${exercise.exercise.id}`), Name + Kurzverschreibung (Intervall → `prescription.rounds`, Distanz → `prescription.distance`, sonst `{{sets}} × {{reps}}`; bei Status `partial` stattdessen `{{logged}}/{{planned}} Sätze`), `⋮` nur unter denselben Bedingungen wie auf der Detailseite (Zeile 345), Chevron nur bei `isExpandable`. Tipp auf die Zeile: `setExpanded(id)` bzw. `null`, wenn schon offen.

Neue Schlüssel: `ui.start_session_short` (»Start« / »Start«), `ui.volume` (»Volumen« / »Volume«), `ui.sets_progress` (»{{logged}}/{{planned}} Sätze« / »{{logged}}/{{planned}} sets«).

- [ ] **Step 1:** Komponenten bauen.
- [ ] **Step 2:** `npx tsc --noEmit` — keine Fehler in den drei neuen Dateien.
- [ ] **Step 3: Checkpoint.**

---

### Task 8: Satz-Zeilen und Pausenleiste

Spec: 4.5, 4.7.

**Files:**
- Create: `components/session-logger/SetRows.tsx`, `RestBar.tsx`
- Modify: `i18n/locales/de.ts`, `en.ts`

**Interfaces:**
- Consumes: Tasks 1–6; `usePreviousExerciseSetsQuery(exerciseId, sessionId)`, `calculateProgression`, `useExerciseTimer`, `useRestTimer`.
- Produces:
  ```ts
  SetRows: { exercise: FlatExercise }   // rendert HintBox, »Letztes Mal«-Zeile, Satzzeilen, Fußzeile
  RestBar: {}                           // liest isResting/restSeconds/totalRestSeconds aus dem ALTEN useActiveSessionUIStore
  ```

Vorgaben:
- Satzanzahl = `plannedSetCount(ex) + (extraSets[ex.id] ?? 0)`. Anzeigewert je Feld: geloggter Eintrag → Entwurf (`drafts[key]`) → `defaultSetValues`.
- Zeilen nach `rowKind`: `load` = Kreis · Gewichtsfeld · Wdh.-Feld; `reps` = Kreis · Wdh.-Feld; `distance` = Kreis · »{{meters}} m«; `duration` = Kreis · Zielzeit (läuft der Timer: Restzeit) · Play/Stop. Einseitig: zwei Halbzeilen »L« / »R« mit je eigenem Kreis.
- Felder sind `Pressable`-Pillen, Tipp → `openNumpad({ key, field })`.
- Kreis → `toggleSet(ex, n, side, angezeigteWerte)`.
- Dauer-Zeile: Play setzt `activeTimerKey`, `setExerciseTargetSeconds(target)`, `setExerciseDuration(0)`, `startExerciseTimer()`. Stoppt der Provider von selbst (Ziel erreicht) oder tippt der Nutzer Stop, wird mit `durationSeconds = exerciseDuration` geloggt (bei 0 nichts). Es wird für beide Seiten der bilaterale Timer benutzt, weil immer nur einer läuft.
- `TimerAutoStopper` hängt an `exerciseIdx` und gehört nur zum alten Screen: Im neuen Baum wird er nicht gemountet, das Ziel-Setzen übernimmt die Dauer-Zeile. Datei bleibt.
- **Timer stoppt ohne Loggen**, wenn: die Übung zugeklappt wird, eine andere Zeile Play drückt, der Screen unmountet (`useEffect`-Cleanup auf `activeTimerKey`). *(Review Focus 5)*
- Fußzeile: links »Pause {{rest}}« (`formatRest(restDurationSeconds(...))`, entfällt bei 0), rechts `+ Satz` → `addExtraSet(ex.id)`.
- »Letztes Mal«: `{{load}} kg × {{reps}}` aus dem ersten Vorsatz; dahinter »· Vorschlag: {{value}}«, wenn `calculateProgression(...)` `suggestedLoad` bzw. `suggestedReps` liefert. Ohne Historie entfällt die Zeile.
- `RestBar`: fixiert über der unteren Safe-Area, Fortschrittsbalken (`restSeconds / totalRestSeconds`), Restzeit, `+15 s` (`addTime(15)`), `ui.skip` (`stop()`). Rendert `null`, wenn `!isResting`.

Neue Schlüssel: `ui.last_time` (»Letztes Mal: {{value}}« / »Last time: {{value}}«), `ui.suggestion` (»Vorschlag: {{value}}« / »Suggested: {{value}}«), `ui.add_set` (»+ Satz« / »+ Set«), `ui.rest_label` (»Pause {{value}}« / »Rest {{value}}«), `ui.plus_15s` (»+15 s«), `ui.skip` (»Überspringen« / »Skip«) — vorhandene gleichbedeutende Schlüssel wiederverwenden statt neu anlegen.

- [ ] **Step 1:** `SetRows.tsx` bauen.
- [ ] **Step 2:** `RestBar.tsx` bauen.
- [ ] **Step 3: Checkpoint** (`npx tsc --noEmit` → 0 Fehler).

---

### Task 9: Screen zusammensetzen, per Flag einhängen

Spec: 4, 4.8, 6.

**Files:**
- Create: `components/session-logger/SessionLoggerScreen.tsx`, `components/active-session/LegacyActiveSessionScreen.tsx`
- Modify: `app/active-session/[id].tsx`

**Interfaces:**
- Consumes: alles aus Tasks 1–8, `ExerciseActionsMenu`, `ConfirmDialog`, `useSessionLoggerEnabled`.
- Produces: `SessionLoggerScreen` und `LegacyActiveSessionScreen`, beide ohne Props (lesen `id` selbst über `useLocalSearchParams`).

Route:
```tsx
export default function ActiveSessionRoute() {
    const loggerEnabled = useSessionLoggerEnabled();
    return loggerEnabled ? <SessionLoggerScreen /> : <LegacyActiveSessionScreen />;
}
```
`LegacyActiveSessionScreen.tsx` ist der heutige Inhalt von `app/active-session/[id].tsx`, unverändert verschoben (nur der Komponentenname ändert sich). Die Variante wird beim Mount einmal gelesen und für die Lebensdauer des Screens festgehalten (`useState(() => …)` reicht nicht, weil der Hook-Wert nachlädt: `useRef` beim ersten definierten Wert setzen), damit ein nachladendes Flag den Screen nicht mitten im Training wechselt.

Aufbau `SessionLoggerScreen`:
```
ExerciseTimerProvider > RestTimerProvider > Content
  SafeAreaView
    LoggerHeader
    ScrollView                       (paddingBottom so, dass RestBar nichts verdeckt)
      BlockSection × n
        ExerciseRow × m  → children: expandedExerciseId === id ? <SetRows/> : null
    RestBar
    NumpadSheet
    ExerciseActionsMenu
    ConfirmDialog (Beenden)
```
- `useKeepAwake()`. `allExercises` wie im alten Screen per `flatMap` über `session.blocks`.
- Beim Mount: `setSession(session, allExercises)`; `setExpanded(nextOpenExerciseId(allExercises, pendingSets))`; bei `session.status === 'in_progress'` `session_continued` tracken. Beim Unmount: `reset()` des Logger-UI-Stores und `stop()` des Rest-Timers.
- Hält der Store Sätze einer **anderen** Session (`blockedByOtherSession`): Screen zeigt statt der Liste eine Meldung mit Knopf zurück (Schlüssel `ui.other_session_running`: »Du hast noch eine andere Einheit offen. Beende sie zuerst.« / »You still have another session open. Finish it first.«).
- Beenden: `openSetCount > 0` → `ConfirmDialog` mit `ui.finish_session_title` und Text `ui.open_sets_warning` (»{{count}} Sätze sind noch offen. Trotzdem beenden?« / »{{count}} sets are still open. Finish anyway?«); sonst direkt `finish()`. `showCongrats` → `SessionCongrats` → `router.replace('/session-summary/' + id)` wie im alten Screen.
- Menü: `onMenu(swapUrl)` öffnet `ExerciseActionsMenu`; `hasLoggedSets` aus `pendingSets`.
- Variantenwechsel zwischen zwei Öffnungen derselben Session (Flag kippt): beide Screens lesen dieselben `pendingSets`. Neu → alt: der alte Screen startet bei seinem gespeicherten Index; bereits geloggte Sätze erscheinen in seiner Satz-Tabelle. Kein weiterer Aufwand — PostHog hält die Variante pro Nutzer stabil.

- [ ] **Step 1:** Bisherigen Routen-Inhalt nach `LegacyActiveSessionScreen.tsx` verschieben, Route auf die Weiche umstellen. Mit `SESSION_LOGGER_ENABLED = false` starten → alter Screen funktioniert wie vorher.
- [ ] **Step 2:** `SessionLoggerScreen.tsx` schreiben. Mit `SESSION_LOGGER_ENABLED = true` starten → neuer Screen.
- [ ] **Step 3:** `git status --short components/active-session providers stores/active-session-ui-store.ts` → außer der neuen `LegacyActiveSessionScreen.tsx` keine Änderung.
- [ ] **Step 4:** `npx tsc --noEmit` → 0 Fehler. `npx expo lint` → keine neuen Fehler. `npx jest` → alles grün.
- [ ] **Step 5: Checkpoint.**

---

### Task 10: Geräte-QA (mit dem Auftraggeber)

Spec: 8. Kein Code; Ergebnis ist eine abgehakte Liste im Chat. Gegen die lokale bzw. Staging-Umgebung, nicht Prod.

- [ ] Kraft mit Last: Vorbelegung, Ziffernfeld (+/−, Punkt), Gewicht wandert in offene Folgesätze, Satz zurücknehmen, `+ Satz`.
- [ ] Einseitige Übung: Pause erst nach beiden Seiten.
- [ ] Dauer-Übung im Trainingsblock und im Warm-up: Kreis ohne Timer, Play bis Ziel (hakt selbst ab), Stop vorher, Zuklappen bei laufendem Timer loggt nichts.
- [ ] Conditioning-Intervall und Sprint-Distanz.
- [ ] Warm-up-Haken an/aus; zählt nicht in »Sätze«.
- [ ] Hinweis: Kraft- und Plyo-Text mit richtigen Zahlen; ein-/ausklappen bleibt gemerkt.
- [ ] Blöcke beim schnellen Scrollen unterscheidbar (hell und dunkel).
- [ ] App mitten in der Session beenden und wieder öffnen: Stand da, erste offene Übung aufgeklappt, Uhr läuft weiter.
- [ ] Übung mit geloggten Sätzen: Tausch gesperrt; nach Zurücknehmen möglich.
- [ ] Beenden mit offenen Sätzen (Rückfrage mit Zahl), Beenden mit allem geloggt.
- [ ] Flugmodus: starten, loggen, beenden schlägt mit Meldung fehl, Sätze bleiben; mit Netz erneut → Zusammenfassung zeigt plausible Dauer.
- [ ] Home mit Flag: Knopf öffnet nur; `session_started` (mit `screen_variant: 'logger'`) erscheint in PostHog erst nach Start bzw. erstem Satz.
- [ ] **Ohne Flag: alter Screen komplett durchspielen** (starten, Satz loggen, Pause, beenden) — unverändert.
- [ ] Session im neuen Screen beginnen, Flag aus, wieder öffnen: alter Screen zeigt die geloggten Sätze, nichts geht verloren.
- [ ] iOS und Android.

---

### Task 11: Experiment in PostHog (nur auf ausdrückliches Go des Auftraggebers)

Kein Code. Flag `new-active-session` und Experiment legt der Auftraggeber an oder gibt sie frei.

- [ ] Flag `new-active-session` (boolean), zunächst nur für interne Nutzer.
- [ ] Experiment auf diesem Flag. Messgrößen, die in beiden Varianten dasselbe bedeuten: `session_completed` (erste Einheit abgeschlossen), Kauf nach Trial. **Nicht** `session_started` — das Event feuert im alten Screen beim Tipp auf Home, im neuen erst beim echten Start.
- [ ] Das Flag wirkt erst in einer App-Version, die diesen Code enthält; ältere Versionen bleiben beim alten Screen.
