# Chat-Onboarding V1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A guided coach chat (behind the PostHog flag `chat-onboarding`) replaces the onboarding input screens. It fills the same `onboarding-store` fields as before and also captures sport group, season phase and experience.

**Architecture:** A configured node list (`flow.ts`) is played back by a chat engine. `ask` nodes have their own widgets; `screen` nodes render existing step components inside the same `OnboardingControlContext`. Pure logic (score mapping, schedule, flow navigation, sport resolution) sits in `lib/chat-onboarding/` and is unit-tested. New DB columns and sports come in via migration. Free-text sport goes through a new jemp-api endpoint. The generator stays untouched.

**Tech Stack:** Expo Router / React Native, zustand, react-native-reanimated, Supabase (Postgres), posthog-react-native 4.85, jemp-api (Express, openai 6.9.1, `node --test`), jest-expo.

**Spec:** `docs/superpowers/specs/2026-12-13-ai-chat-onboarding-design.md` (approved 13.12.2026). Read it alongside this plan: §7 (flow) and §7.5 (anchor copy) are binding.

## Global Constraints

- **No git commits** without an explicit request from Leonardo. Where a task would commit, the step is "Bestand prüfen (`git status`)".
- Never touch `BACKLOG.md` or `err.txt`. No repo-wide `git stash`.
- Local only. Migrations only via the local DB (`npx supabase migration up --local`). No staging/prod push, no jemp-api deploy, no OTA.
- Design: dark JEMP theme from `constants/theme.ts`, `GRADIENT = [Cyan[500], Electric[500]]`, surfaces `#141414` / `#1f1f1f`, Satoshi via `JempText`. **No yellow.**
- Generator (`externals/jemp-temporal-worker`) untouched. `sports.group_name` untouched.
- All UI text via i18n in **both** `i18n/locales/de.ts` and `en.ts` (typed, `de: Record<TranslationKeys,string>`).
- Score scale: anchors 15/35/55/75/90. "Weiß ich nicht" and unasked categories: beginner 25, intermediate 45, experienced 60.
- Sport days: intensity **6** for every type.
- OpenAI model `gpt-5.4-mini`, `reasoning_effort: 'low'`.
- The classic onboarding must keep working exactly as before (same events, same persistence).
- No Chrome UI checks. Leonardo does the device click-test.

## Review Focus

1. **Back to the sport question with a different sport.** `pillarLevels`, `categoryLevels` and the sprint answers must be reset; otherwise the old sport's presets leak through. Test in Task 6 (`resetDownstreamOfSport`).
2. **Sport mapping offline or timeout (15 s).** The group pick must appear and onboarding must never block. Test in Task 4 (`resolveSportMapping` with `null` result → `{kind:'pick_group'}`).
3. **Training days outside 2…max.** The answer must not be accepted, and the coach explains why. Test in Task 6 (`validateWorkoutDays`).
4. **Competition date in the past or more than 12 months out.** Not selectable. Test in Task 6 (`isValidCompetitionDate`).
5. **Name input with only whitespace or one character.** Not accepted (classic rule: trimmed ≥ 2). Test in Task 6 (`isValidFirstName`).

---

## File Structure

| File | Role |
|---|---|
| `supabase/migrations/20261213120000_add_athletic_groups.sql` | sports columns, backfill, new sports, fallback rows, relevances |
| `supabase/migrations/20261213120100_add_onboarding_profile_fields.sql` | user_profiles: season_phase, competition_date, training_experience, sport_free_text |
| `constants/athletic-groups.ts` | group list, fallback slugs, phase type per group |
| `constants/sports.ts` | add new slugs to COMBAT/MATCH |
| `externals/jemp-api/src/sport-mapping/{index.ts,extract.ts,extract.test.ts}` | endpoint |
| `lib/sport-mapping.ts` | client call + pure resolution |
| `lib/chat-onboarding/scores.ts` | anchor → score, category levels |
| `lib/chat-onboarding/schedule.ts` | weekly schedule from days, validations |
| `lib/chat-onboarding/equipment-environments.ts` | default mapping (extracted) |
| `lib/chat-onboarding/flow-nav.ts` | next/prev node, chapter progress, downstream reset |
| `lib/onboarding-events.ts` | extracted preContinue events (both variants) |
| `hooks/use-finish-onboarding.ts` | extracted finishOnboarding |
| `hooks/use-chat-onboarding-enabled.ts` | flag, frozen at mount |
| `components/chat-onboarding/flow.ts` | node definitions |
| `components/chat-onboarding/chat-onboarding.tsx` | engine/screen |
| `components/chat-onboarding/{chat-bubble,typing-dots,chapter-progress}.tsx` | presentation |
| `components/chat-onboarding/widgets/{choice-cards,multi-chips,day-picker,text-answer,equipment-grid,competition-date-picker}.tsx` | answer widgets |
| `lib/__tests__/chat-onboarding-*.test.ts`, `lib/__tests__/sport-mapping.test.ts`, `lib/__tests__/athletic-groups.test.ts` | tests |

Run jest: `npx jest <path>`. Typecheck: `npx tsc --noEmit`. Lint: `npm run lint`. jemp-api: `cd externals/jemp-api && npm test`.

---

### Task 1: Migrations — athletic groups, new sports, profile fields

**Files:**
- Create: `supabase/migrations/20261213120000_add_athletic_groups.sql`
- Create: `supabase/migrations/20261213120100_add_onboarding_profile_fields.sql`
- Modify: `types/database.ts` (`UserProfile` + Sport type: new fields)

**Interfaces:**
- Produces: `sports.athletic_group text NOT NULL` with check `('combat_striking','combat_hybrid','combat_grappling','sprint_field','jump_court','racket_throw','general')`, `sports.is_group_fallback boolean NOT NULL DEFAULT false`; `user_profiles.season_phase text NULL` with check `('off_season','pre_season','in_season')`, `competition_date date NULL`, `training_experience text NULL` with check `('beginner','intermediate','experienced')`, `sport_free_text text NULL`.

- [ ] **Step 1: Write migration 1**
  - Add the columns (first nullable, backfill, then `SET NOT NULL`).
  - Backfill exactly per spec §6 table.
  - New sports, each with `name_i18n` (de/en), old `group_name` and relevance copy (`INSERT … SELECT` from the source sport's `sport_category_relevance`):

    | slug | de | en | group_name | relevance from | athletic_group |
    |---|---|---|---|---|---|
    | muay_thai | Muay Thai | Muay Thai | combat_sports | kickboxing | combat_striking |
    | combat_sambo | Combat Sambo | Combat Sambo | combat_sports | mma | combat_hybrid |
    | pankration | Pankration | Pankration | combat_sports | mma | combat_hybrid |
    | kudo | Kudo | Kudo | combat_sports | mma | combat_hybrid |
    | sambo | Sambo | Sambo | combat_sports | judo | combat_grappling |
    | ice_hockey | Eishockey | Ice Hockey | team_sports | hockey | sprint_field |
    | padel | Padel | Padel | racket_sports | tennis | racket_throw |
    | table_tennis | Tischtennis | Table Tennis | racket_sports | badminton | racket_throw |
    | baseball | Baseball | Baseball | other | throwing | racket_throw |
    | golf | Golf | Golf | other | throwing | racket_throw |

  - Six fallback rows with `is_group_fallback = true`, as in spec §6 (fallback table). Names: de "Kampfsport Stand" / en "Striking combat sports" and so on for all 6 groups.
  - Set `other` to `athletic_group = 'general'`, name stays.
  - Precede DDL with `SET lock_timeout = '5s';` (project convention).
- [ ] **Step 2: Write migration 2** with the 4 nullable `user_profiles` columns and their checks.
- [ ] **Step 3: Apply locally**
  - Run: `npx supabase migration up --local`
  - Expected: both migrations applied without error.
- [ ] **Step 4: Verify the data**
  - Run: `psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -Atc "select athletic_group, count(*) from sports group by 1 order by 1; select count(*) from sports where athletic_group is null; select s.slug, count(r.*) from sports s left join sport_category_relevance r on r.sport_id=s.id where s.slug in ('muay_thai','group_jump_court','golf') group by 1"`
  - Expected: 7 groups; 0 nulls; each of the 3 slugs has the same relevance count as its source (8 categories).
- [ ] **Step 5: Extend `types/database.ts`** with the new fields (`season_phase: 'off_season'|'pre_season'|'in_season'|null` etc.). `npx tsc --noEmit` stays green.
- [ ] **Step 6: Check working tree** (`git status`, no commit).

### Task 2: Group constants + sport kinds + filter fallback rows in lists

**Files:**
- Create: `constants/athletic-groups.ts`
- Modify: `constants/sports.ts` (`COMBAT_SPORT_SLUGS`, `MATCH_SPORT_SLUGS`)
- Modify: `components/onboarding/steps/sport-step.tsx`, `app/sport.tsx` (sports query `.eq('is_group_fallback', false)`)
- Test: `lib/__tests__/athletic-groups.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type AthleticGroup = 'combat_striking'|'combat_hybrid'|'combat_grappling'|'sprint_field'|'jump_court'|'racket_throw'|'general'
  export const ATHLETIC_GROUPS: AthleticGroup[]            // in table order
  export function fallbackSportSlug(g: AthleticGroup): string   // 'group_<g>' | 'other' for general
  export type PhaseQuestion = 'season' | 'competition' | 'none'
  export function phaseQuestionFor(g: AthleticGroup): PhaseQuestion
  ```

- [ ] **Step 1: Write the failing tests**
  ```ts
  expect(fallbackSportSlug('jump_court')).toBe('group_jump_court')
  expect(fallbackSportSlug('general')).toBe('other')
  expect(phaseQuestionFor('sprint_field')).toBe('season')   // also jump_court, racket_throw
  expect(phaseQuestionFor('combat_grappling')).toBe('competition') // all 3 combat
  expect(phaseQuestionFor('general')).toBe('none')
  expect(getSportKind('muay_thai')).toBe('combat')
  expect(getSportKind('group_combat_hybrid')).toBe('combat')
  expect(getSportKind('padel')).toBe('match')
  expect(getSportKind('group_sprint_field')).toBe('match')
  expect(getSportKind('golf')).toBe('individual')
  ```
- [ ] **Step 2:** `npx jest lib/__tests__/athletic-groups.test.ts` → FAIL (module missing).
- [ ] **Step 3:** Implement and extend slug lists:
  - combat: muay_thai, sambo, combat_sambo, pankration, kudo, the 3 `group_combat_*`
  - match: ice_hockey, padel, table_tennis, baseball, `group_sprint_field`, `group_jump_court`, `group_racket_throw`
  - Add the fallback filter in sport-step and app/sport.tsx. Add i18n `sport.<slug>` keys for all new slugs (de/en, names as in Task 1).
- [ ] **Step 4:** Test PASS. `npx tsc --noEmit` green.
- [ ] **Step 5:** `git status`, no commit.

### Task 3: jemp-api endpoint `POST /api/sport-mapping`

**Files:**
- Create: `externals/jemp-api/src/sport-mapping/extract.ts`, `index.ts`, `extract.test.ts`
- Modify: `externals/jemp-api/src/index.ts` (register route next to `/api/injury-extraction`)

**Interfaces:**
- Produces: request `{ text: string (1..80 chars trimmed), language: 'de'|'en' }`; response 200 `{ sport_slug: string|null, athletic_group: AthleticGroup|null }`; 400 invalid body; 401 auth; 502 OpenAI error/timeout.
- `extract.ts` exports `mapSport(openai, text, language, sports: {slug: string; athletic_group: string}[]): Promise<SportMappingResult>` plus `reconcile(raw, sports): SportMappingResult` (pure).

- [ ] **Step 1: Write failing tests for `reconcile`** (pure, no OpenAI):
  ```ts
  // valid slug → group taken from the slug, even if the LLM reported a different group
  reconcile({sport_slug:'muay_thai', athletic_group:'general'}, SPORTS) → {sport_slug:'muay_thai', athletic_group:'combat_striking'}
  // unknown slug → slug null, group kept if valid
  reconcile({sport_slug:'xyz', athletic_group:'jump_court'}, SPORTS) → {sport_slug:null, athletic_group:'jump_court'}
  // invalid group → null
  reconcile({sport_slug:null, athletic_group:'foo'}, SPORTS) → {sport_slug:null, athletic_group:null}
  // fallback rows and 'other' are never valid as sport_slug
  reconcile({sport_slug:'group_jump_court', athletic_group:'jump_court'}, SPORTS) → {sport_slug:null, athletic_group:'jump_court'}
  ```
- [ ] **Step 2:** `cd externals/jemp-api && npm test` → new tests FAIL.
- [ ] **Step 3: Implement**, mirroring `src/injury-extraction/` 1:1 (auth, `must()`, 25-s abort, strict json_schema).
  - Sports list: `select slug, athletic_group from sports where is_group_fallback = false and slug <> 'other'`.
  - Enum `sport_slug`: those slugs + null. Enum `athletic_group`: 7 values + null.
  - System prompt (EN): map a user's free-text sport (any language, typos, abbreviations like "BJJ", "MT") to one slug from the list. If the sport is not in the list but clearly a sport, return `sport_slug: null` plus the best-fitting group, using the group descriptions from spec §6 Schwerpunkt column. If not a sport at all, return both null.
- [ ] **Step 4:** `npm test` PASS. `npx tsc --noEmit -p externals/jemp-api` green.
- [ ] **Step 5:** `git status`, no commit. **Do not deploy.**

### Task 4: Client sport mapping + resolution

**Files:**
- Create: `lib/sport-mapping.ts`
- Test: `lib/__tests__/sport-mapping.test.ts`

**Interfaces:**
- Consumes: Task 2 `fallbackSportSlug`, `AthleticGroup`; Task 3 response.
- Produces:
  ```ts
  export type SportMappingResult = { sport_slug: string|null; athletic_group: AthleticGroup|null }
  export async function requestSportMapping(text: string): Promise<SportMappingResult|null> // null on network/timeout/non-200; 15 s; memo per lang+trimmed lower text
  export type SportResolution =
    | { kind: 'sport'; slug: string; group: AthleticGroup; matched: 'sport' }
    | { kind: 'sport'; slug: string; group: AthleticGroup; matched: 'group' }  // fallback row
    | { kind: 'pick_group' }
  export function resolveSportMapping(r: SportMappingResult|null): SportResolution
  ```

- [ ] **Step 1: Failing tests**
  ```ts
  resolveSportMapping({sport_slug:'soccer', athletic_group:'sprint_field'}) → {kind:'sport', slug:'soccer', group:'sprint_field', matched:'sport'}
  resolveSportMapping({sport_slug:null, athletic_group:'jump_court'}) → {kind:'sport', slug:'group_jump_court', group:'jump_court', matched:'group'}
  resolveSportMapping({sport_slug:null, athletic_group:'general'}) → {kind:'sport', slug:'other', group:'general', matched:'group'}
  resolveSportMapping({sport_slug:null, athletic_group:null}) → {kind:'pick_group'}
  resolveSportMapping(null) → {kind:'pick_group'}   // Review Focus 2
  ```
- [ ] **Step 2:** FAIL. **Step 3:** Implement; `requestSportMapping` follows `requestExtraction` in `lib/injury-constraints.ts:97-124` (`EXPO_PUBLIC_BACKEND_URL`, Bearer, `AbortController` 15 s, catch → null). **Step 4:** PASS. **Step 5:** `git status`.

### Task 5: Score, schedule and equipment logic

**Files:**
- Create: `lib/chat-onboarding/scores.ts`, `schedule.ts`, `equipment-environments.ts`
- Modify: `components/onboarding/steps/equipment-environment-step.tsx` (use the extracted function; behaviour identical)
- Test: `lib/__tests__/chat-onboarding-logic.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // scores.ts
  export type Experience = 'beginner'|'intermediate'|'experienced'
  export const ANCHOR_SCORES = [15, 35, 55, 75, 90] as const
  export function unknownScore(e: Experience|null): number            // 25/45/60, null → 45
  export function buildCategoryLevels(
    categories: {id: string; slug: string}[],
    answers: Record<string /*slug*/, number /*anchor index 0-4*/ | 'unknown'>,
    experience: Experience|null,
  ): CategoryLevel[]   // one entry per category, unasked → unknownScore
  // schedule.ts
  export function buildWeeklySchedule(days: number[] /*1-7*/, competitionDays: number[], kind: SportKind): WeeklySchedule
  export function validateWorkoutDays(days: number[], weekly: WeeklySchedule, pillarLevels: PillarLevel[], sprintsCovered: boolean): { ok: true } | { ok: false; reason: 'too_few'|'too_many'; min: number; max: number }
  export function isValidCompetitionDate(iso: string, today: Date): boolean   // today ≤ d ≤ today+12 months
  // equipment-environments.ts
  export function defaultEquipmentEnvironments(rows: {environment_id: string; equipment_id: string}[], equipmentIds: string[], environmentIds: string[]): EquipmentEnvironment[]
  ```
- `buildWeeklySchedule` maps:
  - match: competition days → `game`, others → `team_training`
  - combat/individual: competition days → `tournament`, others → `individual_training`
  - intensity 6 everywhere, `notes: null`, sorted by day.
- `validateWorkoutDays` uses `MIN_WORKOUT_DAYS`, `maxWorkoutDays(computeLoadProfile(...).profile)` + `extraSessionAllowance` exactly as `workout-prefs-step.tsx:75-90`. Read it and match it.
- `defaultEquipmentEnvironments` returns `[]` when `environmentIds.length <= 1` (same as classic, where the step is skipped). Otherwise every selected equipment item gets mapped to every selected environment it is compatible with.

- [ ] **Step 1: Failing tests**
  ```ts
  buildCategoryLevels([{id:'a',slug:'strength'},{id:'b',slug:'mobility'},{id:'c',slug:'sprints'}], {strength:3, mobility:'unknown'}, 'beginner')
    → [{categoryId:'a',slug:'strength',score:75},{categoryId:'b',slug:'mobility',score:25},{categoryId:'c',slug:'sprints',score:25}]
  unknownScore('experienced') === 60; unknownScore(null) === 45
  buildWeeklySchedule([2,4,6],[6],'match').sessions → [{day_of_week:2,type:'team_training',intensity:6},{4,'team_training',6},{6,'game',6}]
  buildWeeklySchedule([3],[3],'combat').sessions[0].type === 'tournament'
  validateWorkoutDays([1], …) → {ok:false, reason:'too_few'}             // Review Focus 3
  validateWorkoutDays(days over max, …) → {ok:false, reason:'too_many'}
  isValidCompetitionDate('2026-12-01', new Date('2026-12-13')) === false // Review Focus 4
  isValidCompetitionDate('2028-01-01', new Date('2026-12-13')) === false
  isValidCompetitionDate('2027-02-01', new Date('2026-12-13')) === true
  defaultEquipmentEnvironments(rows, ['dumbbell'], ['gym']) → []
  defaultEquipmentEnvironments(rows with dumbbell in gym+home, ['dumbbell'], ['gym','home']) → both mappings
  ```
- [ ] **Step 2:** FAIL. **Step 3:** Implement. In `equipment-environment-step.tsx`, replace only the auto/default mapping with the extracted function. **Step 4:** PASS + `npx tsc --noEmit`. **Step 5:** `git status`.

### Task 6: Store fields, flow navigation, input validation

**Files:**
- Modify: `stores/onboarding-store.ts`, `components/onboarding/steps/personalization-step.tsx` (destructure `athletic_group` out of the profile spread)
- Create: `lib/chat-onboarding/flow-nav.ts`
- Test: `lib/__tests__/chat-onboarding-flow-nav.test.ts`

**Interfaces:**
- Produces in store: `season_phase`, `competition_date`, `training_experience`, `sport_free_text` (in `ProfileData`, saved by the existing spread), and `athletic_group: AthleticGroup|null` (store-only).
- Produces in `flow-nav.ts`:
  ```ts
  export type Chapter = 1|2|3|4|null
  export type NodeMeta = { id: string; kind: 'ask'|'screen'; chapter: Chapter; skip?: (s: OnboardingState) => boolean }
  export function nextIndex(nodes: NodeMeta[], from: number, s: OnboardingState): number   // skips; returns nodes.length at end
  export function prevAskIndex(nodes: NodeMeta[], from: number, s: OnboardingState): number  // previous non-skipped node, -1 if none
  export function chapterProgress(nodes: NodeMeta[], index: number): { chapter: Chapter; fraction: number } // fraction within chapter 0..1
  export function resetDownstreamOfSport(): Partial<OnboardingState>  // pillarLevels:[], categoryLevels:[], sprintClubAnswered:false, sprints_covered_by_club:false, sprint_distance:null, season_phase:null, competition_date:null
  export function isValidFirstName(v: string): boolean   // trimmed length ≥ 2
  ```
  `OnboardingState` = the store state type (export it from the store).

- [ ] **Step 1: Failing tests**
  - `nextIndex` skips nodes whose `skip(s)` is true and returns `nodes.length` after the last.
  - `prevAskIndex` skips skipped nodes.
  - `chapterProgress` returns `chapter: null` for screen nodes without a chapter.
  - `resetDownstreamOfSport()` deep-equals the listed object (Review Focus 1).
  - `isValidFirstName(' ')`, `isValidFirstName('L')` → false; `isValidFirstName(' Leo ')` → true (Review Focus 5).
- [ ] **Step 2:** FAIL. **Step 3:** Implement store fields (initialState null) and personalization destructure. **Step 4:** PASS, `npx tsc --noEmit`. **Step 5:** `git status`.

### Task 7: Extract shared onboarding plumbing (no behaviour change)

**Files:**
- Create: `hooks/use-finish-onboarding.ts`, `lib/onboarding-events.ts`
- Modify: `components/onboarding/onboarding-progress-wrapper.tsx`, `app/onboarding.tsx`

**Interfaces:**
- Produces:
  ```ts
  export function useFinishOnboarding(): { finishOnboarding: () => Promise<void>; isFinishing: boolean }  // body moved verbatim from wrapper:71-120
  export type OnboardingVariant = 'chat'|'classic'
  export const onboardingEvents: {
    trackingPermission(): Promise<void>; ageSelected(v: OnboardingVariant): void; sportSelected(v): void;
    categoryLevelsSelected(v): void; environmentsSelected(v): void; confirmInjuries(v): Promise<void>;
  }  // bodies moved verbatim from app/onboarding.tsx preContinue blocks, + property onboarding_variant
  ```
  Events also get `onboarding_variant` on `onboarding_step` (classic).

- [ ] **Step 1:** Move code; the old `preContinue` entries call `onboardingEvents.*('classic')`.
- [ ] **Step 2:** `npx tsc --noEmit` and `npm run lint` green; `npx jest` (whole suite) green.
- [ ] **Step 3:** Diff review: wrapper and `app/onboarding.tsx` behave identically (same events, same order, plus the new property). `git status`.

### Task 8: Flag hook + entry switch

**Files:**
- Create: `hooks/use-chat-onboarding-enabled.ts`
- Modify: `app/onboarding.tsx`

**Interfaces:**
- Produces: `useChatOnboardingEnabled(): boolean | 'loading'`.
  - Reads `useFeatureFlag('chat-onboarding')`.
  - The first defined value is frozen in a ref.
  - Times out after 1500 ms → `false`.
  - `process.env.EXPO_PUBLIC_FORCE_CHAT_ONBOARDING === '1'` → `true`.
- `app/onboarding.tsx`:
  - `'loading'` → render a plain black `View`.
  - `true` → `<ChatOnboarding />` (Task 10; temporary placeholder component until then).
  - `false` → existing `OnboardingProgressWrapper`.

- [ ] **Step 1:** Implement. **Step 2:** `npx tsc --noEmit`, lint green. **Step 3:** `git status`.

### Task 9: Presentation components + widgets

**Files:**
- Create: `components/chat-onboarding/chat-bubble.tsx`, `typing-dots.tsx`, `chapter-progress.tsx`, `widgets/choice-cards.tsx`, `widgets/multi-chips.tsx`, `widgets/day-picker.tsx`, `widgets/text-answer.tsx`, `widgets/equipment-grid.tsx`, `widgets/competition-date-picker.tsx`

**Interfaces (props):**
```ts
ChatBubble({ from: 'coach'|'user', text: string, showAvatar?: boolean })
TypingDots()
ChapterProgress({ chapter: 1|2|3|4, fraction: number, title: string, onBack?: () => void })
ChoiceCards({ options: {id: string; title: string; subtitle?: string}[], value?: string, onSelect(id: string): void, secondary?: {label: string; onPress(): void} })   // secondary = "Weiß ich nicht"
MultiChips({ options: {id: string; label: string; icon?: ReactNode}[], value: string[], onChange(ids: string[]): void, confirmLabel: string, onConfirm(): void, minSelected?: number })
DayPicker({ value: number[], onChange(days: number[]): void, markedDays?: number[], onConfirm(): void, error?: string|null, extraOption?: {label: string; onPress(): void} })
TextAnswer({ placeholder: string, suggestions?: {id: string; label: string}[], onSubmit(text: string): void, onSuggestion(id: string): void, validate?(t: string): boolean, multiline?: boolean })
EquipmentGrid({ environmentIds: string[], onConfirm(): void })  // load + deselect logic from equipment-step.tsx, writes store exactly like it
CompetitionDatePicker({ onConfirm(iso: string): void })  // NumberWheel day/month/year, uses isValidCompetitionDate
```
- Styling per Global Constraints.
  - Coach bubble: `#141414` with logo avatar (`assets` JEMP logo).
  - User bubble: `GRADIENT`.
  - Cards: `#1f1f1f`; selected: 1.5 px Cyan border + check.
- `TypingDots` uses reanimated, no `repeat: -1` restriction issue (RN is fine).
- Reuse `JempText`, `JempInput`, `NumberWheel`, `NoCapture` (wrap `TextAnswer` for name and injury input).

- [ ] **Step 1:** Implement. **Step 2:** `npx tsc --noEmit`, lint green. **Step 3:** `git status`.

### Task 10: Flow definition + chat engine + copy

**Files:**
- Create: `components/chat-onboarding/flow.ts`, `chat-onboarding.tsx`
- Modify: `i18n/locales/de.ts`, `en.ts` (prefix `chat_onboarding.*`)
- Modify: `app/onboarding.tsx` (replace placeholder)

**Interfaces:**
- Consumes: Tasks 2, 4, 5, 6, 7, 9.
- Produces:
  ```ts
  type AskNode = NodeMeta & { kind:'ask'; coach: (s, t) => string[]; render: (ctx: AskCtx) => ReactNode }
  type ScreenNode = NodeMeta & { kind:'screen'; component: ComponentType; initialCanContinue?: boolean; showContinueButton?: boolean; continueButtonText?: string; preContinue?: () => Promise<void> }
  type AskCtx = { state: OnboardingState; set: (p: Partial<OnboardingState>) => void; answer: (userText: string, reaction?: string[]) => void; t: TFunction }
  export const CHAT_FLOW: (AskNode|ScreenNode)[]
  ```
- `answer()` appends the user bubble, then the reaction bubbles (with typing dots), then advances via `nextIndex`.
- The engine provides `OnboardingControlContext` for screen nodes and uses `useFinishOnboarding` after the last node.
- Back goes to `prevAskIndex`: the transcript is truncated to that node's start, and the stored answer stays.
- Events: `chat_onboarding_node_viewed {node, chapter, onboarding_variant:'chat'}`, `chat_onboarding_answer {node}`.

**Nodes, in order** (IDs fixed; copy per spec §7 / §7.5, German is the source text, English translated):

| # | id | kind | chapter | skip | writes / notes |
|---|---|---|---|---|---|
| 1 | `tracking` | screen | null | – | `TrackingStep`, `preContinue: onboardingEvents.trackingPermission` |
| 2 | `name` | ask | 1 | `name_source && first_name` (shows greeting bubble only) | TextAnswer, `isValidFirstName` → `first_name` |
| 3 | `sport` | ask | 1 | – | TextAnswer + chips (soccer, boxing, basketball, mma, tennis, muay_thai, bjj, handball) + "Ich will nur athletischer werden" (→ `other`/general). Text → `requestSportMapping` → `resolveSportMapping`. On sport change: `set(resetDownstreamOfSport())`. Writes `sport_id, sport_slug, athletic_group, sport_free_text`. `pick_group` → node 4. Fires `onboarding_sport_mapped {input_kind:'chip'|'text'|'group_pick'|'general', matched:'sport'|'group'|'none', sport, athletic_group, $set:{athletic_group}}` (no free text in the event) + `onboardingEvents.sportSelected('chat')` |
| 4 | `sport_group_pick` | ask | 1 | unless last resolution was `pick_group` | ChoiceCards of 7 groups (title + example sports) → fallback slug |
| 5 | `sport_confirm` | ask | 1 | – | group reaction text + [Passt] / [Andere Sportart] (back to `sport`) |
| 6 | `phase` | ask | 1 | `phaseQuestionFor(group)==='none'` | season: ChoiceCards → `season_phase`; competition: [Ja]/[Nein] then `CompetitionDatePicker` → `competition_date`. Event `onboarding_season_phase_selected {phase | has_competition, $set:{season_phase}}` |
| 7 | `sport_days` | ask | 1 | – | DayPicker + extraOption "Keine festen Tage"; general group uses the side-sport wording |
| 8 | `competition_days` | ask | 1 | no days chosen | MultiChips over chosen days + [Keine] → `buildWeeklySchedule` → `weekly_schedule`; load reaction |
| 9 | `experience` | ask | 2 | – | → `training_experience`, `onboarding_experience_selected {experience, $set:{training_experience}}` |
| 10 | `level_<slug>` ×N | ask | 2 | category hidden for sport (relevance 0 / inactive, query as `pillar-stepper-step`) | ChoiceCards with 5 anchors + "Weiß ich nicht" → accumulate; on the last one: `buildCategoryLevels` → `categoryLevels`, `onboardingEvents.categoryLevelsSelected('chat')`. Fixed order: strength, lower_body_plyometrics, sprints, cod, upper_body_plyometrics, conditioning, mobility |
| 11 | `pillars` | ask | 2 | – | load presets exactly as `pillar-stepper-step` (prefill order store > DB > preset, `normalizeToBudget`) → `pillarLevels`; summary + [Passt so] / [Selbst anpassen]. Answer disabled until loaded and non-empty |
| 12 | `pillars_edit` | screen | 2 | unless user chose "anpassen" | `PillarStepperStep` |
| 13 | `sprint_club` / `sprint_distance` | ask ×2 | 2 | no `sprints`/`cod` in `pillarLevels` | same values as `SprintContextForm` |
| 14 | `environment` | ask | 2 | – | MultiChips (`environments`, `ENV_ICONS`), min 1 → `environmentIds, environmentSlugs`, `onboardingEvents.environmentsSelected('chat')` |
| 15 | `equipment` | ask | 2 | – | [Nein, passt] → all equipment of the environments into `equipmentIds`, `deselectedEquipmentIds: []`; [Ja] → EquipmentGrid. Then `defaultEquipmentEnvironments` → `equipmentEnvironments` |
| 16 | `workout_days` | ask | 2 | – | DayPicker, `markedDays` = game days, `validateWorkoutDays` (error → coach explanation) → `preferred_workout_days` |
| 17 | `duration` | ask | 2 | – | 30/45/60/90 → `preferred_session_duration` (`'30min'`…) + `preferred_day_durations` for all days |
| 18 | `day_environment` ×day | ask | 2 | `environmentIds.length <= 1` | chips per training day → `dayEnvironments` |
| 19 | `injuries` | ask | 2 | – | TextAnswer multiline + [Nein, alles gut] → `schedule_notes` (null when "Nein") |
| 20 | `injuries_confirm` | ask | 2 | `!schedule_notes?.trim()` | `requestExtraction` (typing dots) → `ConstraintChoiceList` inline + [Bestätigen] → `onboardingEvents.confirmInjuries('chat')`; failure → `markExtractionFailed()`, "Ich hab's mir notiert", continue |
| 21 | `gender` | ask | 3 | – | → `gender` |
| 22 | `attribution` | ask | 3 | – | same options/event as `attribution-step` |
| 23 | `birthday` | screen | 4 | – | `BirthdayStep`, `preContinue: onboardingEvents.ageSelected('chat')` |
| 24 | `body` | screen | 4 | – | `BodyStep` |
| 25–31 | `notifications`, `rating`, `complete`, `personalization`, `referral`, `plan_ready`, `trial_offer` | screen | null | – | same flags as `app/onboarding.tsx:161-168` |

- [ ] **Step 1:** Write the copy (de + en) for every node, including 7 group reaction texts, 7 group pick subtitles and all anchors from spec §7.5.
- [ ] **Step 2:** Implement `flow.ts` and `chat-onboarding.tsx`.
- [ ] **Step 3:** `npx tsc --noEmit`, `npm run lint`, `npx jest` green.
- [ ] **Step 4:** `git status`.

### Task 11: Data-completeness test of a full chat run

**Files:**
- Test: `lib/__tests__/chat-onboarding-completeness.test.ts`
- (If needed) Modify: `components/chat-onboarding/flow.ts` to export the pure `write` functions per node, so the test can call them without rendering.

**Interfaces:**
- Consumes: `CHAT_FLOW` write functions, Tasks 4–6 helpers, `lib/plan-settings-complete.ts` logic.

- [ ] **Step 1: Write the test.** Apply the answer sets of two personas to a fresh store via the node write functions:
  - (a) soccer, in-season, games Sat, 3 workout days, gym, no injuries
  - (b) free text "Muay Thai" mocked to `{sport_slug:'muay_thai', …}`, competition date in 8 weeks, gym + home, injury text

  Assert:
  - `first_name`, `sport_id`, `athletic_group`, `weekly_schedule.sessions` (intensity 6), `categoryLevels` covering all active categories, `pillarLevels` non-empty, `environmentIds ≥1`, `equipmentIds` non-empty, `preferred_workout_days ≥ 2`, `preferred_session_duration`, `gender` are all set.
  - (b) has `equipmentEnvironments` non-empty and `dayEnvironments` per training day.
  - `season_phase` is set for (a) and `competition_date` for (b).

  Use a fixture for the Supabase-loaded lists (categories, environments, equipment) instead of the network.
- [ ] **Step 2:** Run → PASS (fix the flow where it fails).
- [ ] **Step 3:** `git status`.

### Task 12: Final verification

- [ ] **Step 1:** `npx tsc --noEmit` → 0 errors.
- [ ] **Step 2:** `npm run lint` → no new errors.
- [ ] **Step 3:** `npx jest` → all green (including the existing suite).
- [ ] **Step 4:** `cd externals/jemp-api && npm test && npx tsc --noEmit` → green.
- [ ] **Step 5:** `psql …` sanity: `select count(*) from sports where is_group_fallback` = 6.
- [ ] **Step 6:** Report to Leonardo what he needs for the device click-test:
  - `EXPO_PUBLIC_FORCE_CHAT_ONBOARDING=1` in the dev `.env`
  - local jemp-api for the sport mapping
  - re-onboarding via `utils/reset-onboarding.ts`
