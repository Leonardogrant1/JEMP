# Plan-Chat Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** „Neuen Plan erstellen“ läuft als Chat (`/plan-chat`): Einstellungen behalten → sofort generieren; anpassen → Themen wählen → nur diese Fragen → speichern + generieren.

**Architecture:** Die bestehende Chat-Engine (`components/chat-onboarding/chat-onboarding.tsx`) wird zu einer `ChatEngine` mit Ablauf, Variante und Abschluss als Props; das Chat-Onboarding nutzt sie unverändert weiter. Der Plan-Chat verwendet den (nicht persistierten) Onboarding-Store als Arbeitsspeicher: beim Öffnen aus Profil + DB befüllt, am Ende in dieselben Tabellen geschrieben wie `usePlanWizardStore.generate`, dann `startPlanGeneration()`. Die vorhandenen Antwort-Komponenten der Onboarding-Knoten werden wiederverwendet, die Themenwahl steuert ihr `skip`.

**Tech Stack:** Expo Router, React Native, zustand, Supabase, posthog-react-native, react-i18next, jest.

**Spec:** `docs/superpowers/specs/2026-12-14-chat-plan-wizard-design.md`

## Global Constraints

- Keine Commits, keine Deploys, keine Subagents aus Implementern heraus (User-Regel). Arbeitsstand bleibt uncommitted auf `feat/ai-chat-onboarding`.
- Das Chat-Onboarding verhält sich unverändert; seine Events tragen weiter `onboarding_variant: 'chat'`.
- Plan-Chat-Events: gleiche Event-Namen, `onboarding_variant: 'plan_chat'`.
- Themen (IDs verbindlich, Reihenfolge verbindlich): `sport_week`, `locations`, `focus`, `schedule`, `body`, `injuries`.
- Knoten je Thema: `sport_week` → phase, game_days, sport_days, sport_intensity · `locations` → environment, equipment_gym, equipment_home, equipment_outdoor · `focus` → pillars, pillars_edit, sprint_club, sprint_distance · `schedule` → workout_days, week_plan · `body` → height, weight · `injuries` → injuries, injuries_confirm.
- Kein Sportwechsel, keine Level-/Alters-/Gender-/Attribution-/Rating-/Notification-Fragen im Plan-Chat.
- PostHog-Flag `chat-plan-wizard`; aus → bisheriger Weg (`/new-plan`, `/generate-plan`) unverändert. `__DEV__` → immer Chat, außer `EXPO_PUBLIC_FORCE_CHAT_PLAN=0`.
- Paywall `openWithPlacement('generate_plan', …)` und `ensureInjuryGate` laufen vor dem Öffnen des Chats bzw. vor dem Direktstart, wie heute.
- i18n de + en, Keys unter `plan_chat.*`; en-Strings in einfachen Anführungszeichen nutzen ’ statt '. Dunkles JEMP-Design, kein Gelb.
- DB-Schreibreihenfolge sequenziell mit Fehlerprüfung je Schritt (Deadlock-Lehre 14.12.: `user_equipment_environments` vor `user_equipments` löschen).
- Verifikation je Task: fokussierte Tests, `npx jest` komplett grün, `npx tsc --noEmit` nicht über 91 Fehler, `npm run lint` nicht über 90 Probleme.

## Review Focus

- Ausgewählt wird nur „Sport-Woche“ und die neue Sport-Woche senkt das Athletik-Tage-Limit → die Trainingstage-Fragen müssen automatisch kommen, sonst wird eine ungültige Woche gespeichert (Test in Task 2).
- Nutzer mit leerem/teilweisem Profil (kein Equipment-Mapping, keine Pillar-Rows, `weekly_schedule` null) → Hydrieren darf nicht crashen und liefert gültige Defaults (Test in Task 3).
- Verletzungen geändert und inline bestätigt → Speichern darf `injury_extraction_status` nicht wieder auf `pending` setzen; geändert ohne Bestätigung (Extraktion fehlgeschlagen) → `pending` (Test in Task 3).
- Schließen-X mitten im Chat → nichts wird gespeichert, Onboarding-Store ist danach zurückgesetzt (Task 4, manueller Check im Report).
- Doppel-Tipp auf „Ja, so lassen“ → genau eine Generierung (Task 4 nutzt `ctx.commit`; Abschluss-Callback ist idempotent per Ref, Test für den Guard in Task 4).

---

### Task 1: Chat-Engine für mehrere Abläufe öffnen

**Files:**
- Modify: `components/chat-onboarding/chat-onboarding.tsx`, `components/chat-onboarding/flow-types.ts`, `components/chat-onboarding/nodes/shared.ts`, alle `components/chat-onboarding/nodes/*.tsx` mit `trackChat(` bzw. `onboardingEvents.*('chat'…)`, `lib/onboarding-events.ts`, `app/onboarding.tsx` (nur falls der Import-Name sich ändert)
- Test: `lib/__tests__/onboarding-events-origin.test.ts` (neu)

**Interfaces:**
- Produces:
  - `export type ChatVariant = 'chat' | 'plan_chat'` in `flow-types.ts`; `AskCtx.variant: ChatVariant`.
  - `export type OnboardingVariant = 'chat' | 'classic' | 'plan_chat'` in `lib/onboarding-events.ts`.
  - `export function injuryOriginFor(variant: OnboardingVariant): 'onboarding' | 'manual'` in `lib/onboarding-events.ts` (`plan_chat` → `'manual'`, sonst `'onboarding'`); `confirmInjuries` nutzt es statt des festen `'onboarding'`.
  - `trackChat(variant: ChatVariant, event: string, props?: Record<string, unknown>)` in `nodes/shared.ts` (setzt `onboarding_variant: variant`). Alle Aufrufer übergeben `ctx.variant`; Hilfsfunktionen außerhalb von Komponenten (z. B. `trackSportMapped`, `trackPhase`) bekommen die Variante als Parameter.
  - `export function ChatEngine(props: ChatEngineProps)` mit
    ```ts
    type ChatEngineProps = {
        flow: ChatNode[];
        variant: ChatVariant;
        onFinish: () => Promise<void> | void;
        /** Kopf-Titel je Knoten; Default = bisherige Kapitel-Titel des Onboardings. */
        title?: (node: ChatNode, t: TFunction) => string;
        /** Zeigt ein Schließen-X oben rechts im Kapitel-Kopf. */
        onClose?: () => void;
        initialLocal?: Partial<ChatLocal>;
    };
    ```
  - `export function ChatOnboarding()` bleibt als dünner Wrapper: `<ChatEngine flow={CHAT_FLOW} variant="chat" onFinish={finishOnboarding aus useFinishOnboarding} />` — screen-Knoten und `OnboardingControlContext.finishOnboarding` funktionieren wie bisher.
  - `ChapterProgress` bekommt optional `onClose` (X-Icon rechts, gleiche Größe/Farbe wie der Zurück-Pfeil).
  - Engine-Events `chat_onboarding_node_viewed` / `chat_onboarding_answer` tragen `onboarding_variant: variant`.

- [ ] **Step 1: Failing test** `lib/__tests__/onboarding-events-origin.test.ts`:
  ```ts
  expect(injuryOriginFor('plan_chat')).toBe('manual');
  expect(injuryOriginFor('chat')).toBe('onboarding');
  expect(injuryOriginFor('classic')).toBe('onboarding');
  ```
  (Module wie in `chat-onboarding-tracking.test.ts` mocken: `@/i18n`, `@/services/supabase/client`; zusätzlich was `onboarding-events.ts` beim Import braucht.)
- [ ] **Step 2:** `npx jest lib/__tests__/onboarding-events-origin.test.ts` → FAIL (nicht definiert).
- [ ] **Step 3:** Engine wie oben umbauen: `CHAT_FLOW` durch `props.flow` ersetzen, `finishOnboarding()` ruft `props.onFinish`, `CHAPTER_KEYS`-Titel wird Default von `props.title`. `ctx.variant` setzen. `trackChat`-Signatur + alle Aufrufer, `onboardingEvents.environmentsSelected(ctx.variant)` usw. statt `'chat'`. `injuryOriginFor` einbauen.
- [ ] **Step 4:** `npx jest` komplett grün (insb. die bestehenden `chat-onboarding-*`-Tests unverändert), `npx tsc --noEmit` ≤ 91, `npm run lint` ≤ 90.

---

### Task 2: Themen- und Einstiegslogik (rein)

**Files:**
- Create: `lib/plan-chat/topics.ts`, `lib/plan-chat/entry.ts`
- Test: `lib/__tests__/plan-chat-topics.test.ts`

**Interfaces:**
- Consumes: `validateWorkoutDays` (`lib/chat-onboarding/schedule.ts`), `OnboardingState`.
- Produces:
  - `export const PLAN_TOPICS = ['sport_week', 'locations', 'focus', 'schedule', 'body', 'injuries'] as const; export type PlanTopic = typeof PLAN_TOPICS[number];`
  - `export const TOPIC_NODES: Record<PlanTopic, readonly string[]>` (Knoten-IDs aus Global Constraints).
  - `export function topicOf(nodeId: string): PlanTopic | null`
  - `export function scheduleInvalid(s: OnboardingState): boolean` — `validateWorkoutDays(s.preferred_workout_days ?? [], s.weekly_schedule, s.pillarLevels, s.sprints_covered_by_club ?? false).ok === false`.
  - `export function weekPlanNeedsLocations(s: OnboardingState): boolean` — mehr als ein Ort gewählt und mindestens ein Athletik-Tag ohne `dayEnvironments`-Eintrag in einem der aktuellen `environmentIds`.
  - `export function planNodeHidden(nodeId: string, topics: readonly PlanTopic[] | null, s: OnboardingState): boolean` — `topics === null` → nichts aus Themen versteckt (Keep-Ja-Pfad löst das über `keep` selbst, s. Task 4). Knoten ohne Thema → false. Sonst versteckt, wenn das Thema nicht gewählt ist — Ausnahmen: `workout_days` und `week_plan` erscheinen zusätzlich bei `scheduleInvalid(s)`; `week_plan` erscheint zusätzlich, wenn `topics` `locations` enthält und `weekPlanNeedsLocations(s)`.
  - `export type PlanEntry = 'start' | 'returning' | 'incomplete'; export function decidePlanEntry(a: { complete: boolean; hasPlan: boolean }): PlanEntry` — incomplete schlägt alles, sonst hasPlan → returning, sonst start.

- [ ] **Step 1: Failing tests** in `plan-chat-topics.test.ts` (State via `useOnboardingStore.getState().reset()` + Patch wie in `chat-onboarding-tracking.test.ts`):
  - `decidePlanEntry({complete:false,hasPlan:true})` → `'incomplete'`; `{true,true}` → `'returning'`; `{true,false}` → `'start'`.
  - `topicOf('sport_intensity')` → `'sport_week'`; `topicOf('keep')` → `null`.
  - `planNodeHidden('environment', ['body'], s)` → true; `planNodeHidden('environment', ['locations'], s)` → false.
  - Fußballer mit 4 Athletik-Tagen, Themen `['sport_week']`, nach neuer Woche mit hoher Belastung (Di/Mi/Do Training Intensität 9 + Sa Spiel) → `scheduleInvalid` true → `planNodeHidden('workout_days', ['sport_week'], s)` false.
  - Gleiche Person mit 2 Athletik-Tagen (gültig) → `planNodeHidden('workout_days', ['sport_week'], s)` true.
  - Zwei Orte, Athletik-Tag 1 ohne Ort, Themen `['locations']` → `planNodeHidden('week_plan', …)` false; mit nur einem Ort → true.
- [ ] **Step 2:** Test laufen lassen → FAIL.
- [ ] **Step 3:** Implementieren.
- [ ] **Step 4:** Fokussierter Test grün, dann `npx jest`, tsc ≤ 91, lint ≤ 90.

---

### Task 3: Hydrieren und Speichern

**Files:**
- Create: `lib/plan-chat/hydrate.ts`, `lib/plan-chat/save.ts`
- Test: `lib/__tests__/plan-chat-hydrate-save.test.ts`

**Interfaces:**
- Consumes: `UserProfile` (`providers/current-user-provider`), `OnboardingState`, `computeLoadProfile`, `athleticGroupOf`/Sport-Daten wie im Onboarding (`sport_slug`, `athletic_group` aus `profile.sport`).
- Produces:
  - `export type PlanChatRows = { environments: { id: string; slug: string }[]; userEnvironmentIds: string[]; userEquipmentIds: string[]; equipmentEnvironments: { equipment_id: string; environment_id: string }[]; pillarLevels: PillarLevel[] }`
  - `export function buildPlanChatState(profile: UserProfile, rows: PlanChatRows): Partial<OnboardingState>` — rein. Befüllt mindestens: `first_name`, `sport_id`, `sport_slug`, `athletic_group`, `season_phase`, `competition_date`, `weekly_schedule` (null → `{ sessions: [], notes: null }`), `environmentIds`/`environmentSlugs`, `equipmentIds`, `deselectedEquipmentIds: []`, `equipmentEnvironments`, `dayEnvironments`, `pillarLevels`, `sprintClubAnswered`, `sprints_covered_by_club`, `sprint_distance`, `preferred_workout_days`, `preferred_session_duration`, `preferred_day_durations`, `schedule_notes`, `height_in_cm`, `weight_in_kg`, `unit_system`. Feldnamen exakt wie in `stores/onboarding-store.ts`.
  - `export async function loadPlanChatState(profile: UserProfile): Promise<Partial<OnboardingState>>` — lädt die Rows (gleiche Abfragen wie `usePlanWizardStore.initialize`, Pillar-Rows inkl. `categories(id, slug)`), ruft `buildPlanChatState`. Wirft bei DB-Fehler.
  - `export function buildProfileUpdate(s: OnboardingState, a: { previousNotes: string | null; injuriesConfirmed: boolean }): Record<string, unknown>` — rein. Felder wie Wizard-`generate` Schritt 6 plus `season_phase`, `competition_date`, `height_in_cm`/`weight_in_kg` (nur > 0); `preferred_session_duration ?? '60min'`; `day_environments` aus `dayEnvironments`; `load_score`/`load_profile` aus `computeLoadProfile`. `injury_extraction_status: 'pending'` genau dann, wenn Notizen (getrimmt, null ≡ '') geändert UND `!injuriesConfirmed`.
  - `export async function savePlanChatSettings(s: OnboardingState, a: { profileId: string; previousNotes: string | null; injuriesConfirmed: boolean }): Promise<void>` — sequenziell, jeder Schritt `if (error) throw error`: `user_environments` delete+insert → `user_equipment_environments` delete → `user_equipments` delete+insert → `user_equipment_environments` insert (nur Geräte in `equipmentIds`) → `user_pillar_levels` delete+insert mit `set_by_wizard: true` (nur wenn `pillarLevels.length > 0`) → `user_profiles` update mit `buildProfileUpdate`.

- [ ] **Step 1: Failing tests**:
  - `buildPlanChatState` mit leerem Profil (`weekly_schedule: null`, keine Rows) → `weekly_schedule` `{ sessions: [], notes: null }`, `environmentIds` `[]`, `pillarLevels` `[]`, kein Throw.
  - Volles Profil (Fußball, 2 Orte, Equipment-Mapping, 3 Pillar-Rows, `season_phase: 'in_season'`) → Felder 1:1 übernommen, `environmentSlugs` aus `rows.environments` aufgelöst, `sport_slug: 'soccer'`.
  - `buildProfileUpdate`: Notizen `'Knie'` → `'Knie, Schulter'`, `injuriesConfirmed: true` → kein `injury_extraction_status`; gleiche Änderung mit `false` → `'pending'`; `null` vs `'  '` → keine Änderung, kein Status.
  - `buildProfileUpdate` setzt `season_phase`, `competition_date`, `weekly_schedule`, `load_profile` passend zur Woche, `preferred_session_duration: '60min'` wenn null.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementieren (Supabase-Aufrufe nur in `load…`/`save…`; Tests decken die reinen Builder ab).
- [ ] **Step 4:** Grün, `npx jest`, tsc ≤ 91, lint ≤ 90.

---

### Task 4: Plan-Chat-Ablauf und Screen

**Files:**
- Create: `components/plan-chat/flow.tsx`, `components/plan-chat/nodes.tsx` (KeepAnswer, TopicsAnswer, BuildAnswer), `app/plan-chat.tsx`
- Modify: `components/chat-onboarding/flow-types.ts` (ChatLocal), `app/_layout.tsx` (Route registrieren, Header aus, wie `generate-plan`), `i18n/locales/de.ts`, `i18n/locales/en.ts`
- Test: `lib/__tests__/plan-chat-flow.test.ts`

**Interfaces:**
- Consumes: `ChatEngine`, `ChatVariant` (Task 1); `PLAN_TOPICS`, `PlanTopic`, `planNodeHidden`, `PlanEntry` (Task 2); `loadPlanChatState`, `savePlanChatSettings` (Task 3); bestehende Antwort-Komponenten und `skip`-Bedingungen der Onboarding-Knoten (`phaseQuestionFor`, `asksGameDays`, `asksSportIntensity`, `envIdOf`, `hasSprintPillar`-Logik, `injuries_confirm`-Skip).
- Produces:
  - `ChatLocal` ergänzt um `planTopics: PlanTopic[] | null` (Default null), `keepSettings: boolean | null` (Default null), `injuriesConfirmed: boolean` (Default false). `InjuriesConfirmAnswer` setzt `injuriesConfirmed: true` nach erfolgreicher Bestätigung.
  - `export function buildPlanFlow(mode: 'returning' | 'incomplete'): ChatNode[]` in `components/plan-chat/flow.tsx`. Reihenfolge: `keep`, `topics`, dann die Themen-Knoten in Global-Constraints-Reihenfolge, dann `build`. Alle `chapter: 1`.
    - `keep`: nur bei `returning`; Coach `plan_chat.keep_question` (mit Vorname, falls vorhanden); ChoiceCards [`plan_chat.keep_yes`, `plan_chat.keep_no`]; Ja → `setLocal({ keepSettings: true, planTopics: [] })`, Nein → `setLocal({ keepSettings: false })`.
    - `topics`: skip bei `keepSettings === true` oder `mode === 'incomplete'`; Coach `plan_chat.topics_question`; MultiChips mit den 6 Themen (`plan_chat.topic_<id>`), Bestätigen erst ab 1 Auswahl → `setLocal({ planTopics })`.
    - Bei `mode === 'incomplete'` startet die Engine mit `initialLocal: { planTopics: [...PLAN_TOPICS] }`.
    - Themen-Knoten: `skip = (s, rt) => rt.local.keepSettings === true || planNodeHidden(id, rt.local.planTopics, s) || <bisheriger Onboarding-Skip>`; `coach`/`render`/`dock` exakt wie im Onboarding-`CHAT_FLOW` (aus `CHAT_FLOW` per ID übernehmen statt kopieren, z. B. `CHAT_FLOW.find(n => n.id === id)`, Skip kombinieren).
    - `build`: Coach `plan_chat.build_message`; Widget beantwortet sich selbst einmal (`ctx.commit(() => ctx.answer(null))` im Effect), danach endet der Ablauf → `onFinish`.
  - `app/plan-chat.tsx`: Param `mode` (`returning` | `incomplete`). Beim Mount: `useOnboardingStore.getState().reset()`, `loadPlanChatState(profile)` → `set(...)`; Ladeanzeige (ActivityIndicator auf `Colors.dark.background`); Ladefehler → Text `plan_chat.load_error` + Retry. Dann `<ChatEngine flow={buildPlanFlow(mode)} variant="plan_chat" onClose={…} onFinish={finish} title={() => t('plan_chat.title')} />`.
    - `finish`: per Ref nur einmal; `savePlanChatSettings(store, { profileId, previousNotes: <schedule_notes beim Laden>, injuriesConfirmed: local.injuriesConfirmed })` → `startPlanGeneration()` → `useOnboardingStore.getState().reset()` → `router.back()` → `router.navigate('/(tabs)/plan')`. Bei Fehler: Ref zurücksetzen, Toast `ui.plan_generate_start_error`, Chat bleibt offen. Profil-Cache danach auffrischen, wie es andere Speicher-Pfade tun (z. B. `refreshProfile` aus `useCurrentUser`, falls vorhanden).
    - `onClose`: `reset()` + `router.back()`, nichts speichern.
  - Tracking (`trackChat('plan_chat', …)`): `plan_chat_started` {mode}, `plan_chat_keep_settings` {keep}, `plan_chat_topics_selected` {topics, count}, `plan_chat_completed` {topics, auto_added_schedule: boolean — schedule nicht gewählt, aber `scheduleInvalid` beim Abschluss-Pfad gezeigt}.
  - Copy (de; en analog, Coach-Ton wie `chat_onboarding.*`):
    - `plan_chat.title`: „Neuer Plan“
    - `plan_chat.keep_question`: „Hey {{name}}! Neuer Plan, neuer Fortschritt. Willst du deine bisherigen Einstellungen behalten?“ / ohne Namen `plan_chat.keep_question_plain`
    - `plan_chat.keep_yes`: „Ja, so lassen“ · `plan_chat.keep_no`: „Nein, anpassen“
    - `plan_chat.topics_question`: „Was hat sich geändert? Du kannst mehrere Sachen auswählen.“
    - `plan_chat.topic_sport_week`: „Sport-Woche & Saison“ · `topic_locations`: „Trainingsorte & Equipment“ · `topic_focus`: „Schwerpunkte“ · `topic_schedule`: „Trainingstage & Dauer“ · `topic_body`: „Körperdaten“ · `topic_injuries`: „Verletzungen & Einschränkungen“
    - `plan_chat.incomplete_intro`: „Für deinen neuen Plan fehlen mir noch ein paar Infos. Lass uns das kurz durchgehen.“ (Coach-Blase vor der ersten Frage im Modus `incomplete`; als eigener Knoten `incomplete_intro` ohne Widget oder als zusätzliche Blase der ersten Frage — Implementer wählt, Ergebnis: einmal sichtbar.)
    - `plan_chat.build_message`: „Alles klar – ich baue jetzt deinen neuen Plan. 💪“
    - `plan_chat.load_error`: „Deine Einstellungen konnten nicht geladen werden.“ · `plan_chat.retry`: „Nochmal versuchen“

- [ ] **Step 1: Failing tests** `plan-chat-flow.test.ts` (mit den nötigen Modul-Mocks; nur `buildPlanFlow` + Skip-Logik, kein Rendering):
  - `buildPlanFlow('returning').map(n => n.id)` beginnt mit `['keep', 'topics', 'phase', 'game_days', 'sport_days', 'sport_intensity', 'environment']` und endet mit `'build'`.
  - Mit `rt.local = { …INITIAL_CHAT_LOCAL, keepSettings: true, planTopics: [] }` ist jeder Knoten außer `keep` und `build` übersprungen.
  - Mit `planTopics: ['body']` sind nur `height`, `weight` (plus `keep`, `topics`, `build`) sichtbar, sofern die Athletik-Woche gültig ist.
  - `buildPlanFlow('incomplete')` enthält keinen `keep`-Knoten bzw. er ist übersprungen.
  - Abschluss-Guard: Hilfsfunktion `createFinishGuard()` (in `app/plan-chat.tsx` oder `lib/plan-chat/finish-guard.ts`) — zweiter Aufruf während der erste läuft → `false`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementieren.
- [ ] **Step 4:** Grün, `npx jest`, tsc ≤ 91, lint ≤ 90. Im Report: Ablauf eines Fußballers „Nein → Sport-Woche + Körperdaten“ als Knotenliste beschreiben (aus dem Test abgeleitet).

---

### Task 5: Einstiege und Flag

**Files:**
- Create: `hooks/use-chat-plan-enabled.ts`, `hooks/use-open-new-plan.ts`
- Modify: `hooks/use-chat-onboarding-enabled.ts` (gemeinsame Logik extrahieren, Verhalten gleich), `app/(tabs)/plan.tsx`, `app/new-plan.tsx`, `app/injury-settings.tsx`, `app/injury-plan-info.tsx`
- Test: `lib/__tests__/plan-chat-entry-route.test.ts`

**Interfaces:**
- Consumes: `decidePlanEntry` (Task 2), Route `/plan-chat?mode=…` (Task 4), `hasCompletePlanSettings`, `ensureInjuryGate`, `useSuperwallFunctions().openWithPlacement`, `startPlanGeneration`.
- Produces:
  - `useChatPlanEnabled(): FlagState` — Flag `chat-plan-wizard`, gleiche Einfrier-/Timeout-Logik wie `useChatOnboardingEnabled` (gemeinsamer Helfer `useFrozenFlag(key: string, forced: boolean): FlagState`), `forced = __DEV__ && process.env.EXPO_PUBLIC_FORCE_CHAT_PLAN !== '0'`.
  - `export function planChatRoute(entry: Exclude<PlanEntry, 'start'>): { pathname: '/plan-chat'; params: { mode: string } }` (rein, testbar).
  - `useOpenNewPlan(): (opts: { hasPlan: boolean }) => Promise<void>` — Flag `true`: `decidePlanEntry({ complete: await hasCompletePlanSettings(profile), hasPlan })` → `start`: Rest-Gate + Paywall + `startPlanGeneration()` (Fehler-Toast wie heute); sonst Rest-Gate + Paywall → `router.push(planChatRoute(entry))`. Flag `false`/`loading`: exakt das bisherige Verhalten aus `plan.tsx` (`handleGeneratePress`). Doppel-Tipp-Schutz wie `decidingRef`.
  - `plan.tsx`: `handleGeneratePress` → `openNewPlan({ hasPlan: !!plan })`; `openPlanWizard` entfällt bzw. lebt im Hook für den Flag-aus-Pfad.
  - `injury-settings.tsx` und `injury-plan-info.tsx`: Flag an → `openNewPlan({ hasPlan: true })` statt `/new-plan` bzw. `/generate-plan`; Flag aus → unverändert.
  - `new-plan.tsx`: unverändert (nur noch Flag-aus-Pfad).

- [ ] **Step 1: Failing test**: `planChatRoute('returning')` → `{ pathname: '/plan-chat', params: { mode: 'returning' } }`; `planChatRoute('incomplete')` analog.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementieren.
- [ ] **Step 4:** Grün, `npx jest`, tsc ≤ 91, lint ≤ 90. Im Report die Einstiegs-Matrix (Flag an/aus × start/returning/incomplete) je Callsite auflisten.
