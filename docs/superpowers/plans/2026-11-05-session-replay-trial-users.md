# Session Replay für Trial-User (3.1.2) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** PostHog Mobile Session Replay aufnehmen — aber nur für Trial-/Neu-User (Entitlement-gegated, 30-Tage-Deckel), mit hartem Masking sensibler Daten, als Teil des 3.1.2-Store-Builds.

**Architecture:** Reine Eligibility-Logik in `lib/` (getestet), MMKV-persistierte Inputs (`hasPaidEntitlement`, `userCreatedAt`) als dünner Glue in `services/posthog/`, Entscheidung zur Init-Zeit in `initPosthog()`. RevenueCatProvider und AuthProvider schreiben die Inputs; die Aufnahme-Entscheidung gilt ab dem jeweils nächsten App-Start.

**Tech Stack:** posthog-react-native ≥ 4.47, @posthog/react-native-plugin ≥ 2.0.1, react-native-mmkv (`lib/storage.ts`), Jest (jest-expo).

**Spec:** `docs/superpowers/specs/2026-11-05-trial-insights-replay-survey-design.md` (Teil 1; Teil 2/Survey ist bereits live und nicht Teil dieses Plans).

## Global Constraints

- SDK-Floor: `posthog-react-native` ≥ 4.47.0 und `@posthog/react-native-plugin` ≥ 2.0.1 (unter 4.47 hieße das Plugin anders).
- Masking-Defaults bleiben unangetastet: `maskAllTextInputs: true`, `maskAllImages: true`, `maskAllSandboxedViews: true`. Nichts global demaskieren (iOS-Schwarzbild-Falle).
- Replay ist ATT-unabhängig (User-Entscheid 05.11.) — kein ATT-Gating einbauen; die bestehende `trackingAllowed`-Semantik von `initPosthog` bleibt, Eligibility kommt als zusätzliche UND-Bedingung dazu.
- Aufnahme-Fenster: kein bezahltes Abo UND User-Alter ≤ 30 Tage (Referenz `user.created_at` aus der Supabase-Session; unbekannt ⇒ aufnehmen). `periodType === 'TRIAL'` zählt NICHT als bezahlt.
- Der Working Tree enthält uncommitted Änderungen (Provider-Härtung in `providers/auth-provider.tsx` / `current-user-provider.tsx`, Bandage-Icon, `scripts/ota-publish-prod.sh`, app.json 3.1.1) — auf diesem Stand aufsetzen, nichts davon verwerfen.
- Keine EAS-Builds, Submits oder sonstigen Prod-Aktionen ohne expliziten User-Zuruf; das PostHog-Projekt-Setting „Record user sessions" wird erst beim Rollout aktiviert.

## Review Focus

- Erstinstallation ohne persistierte Daten: muss aufnehmen (Zielgruppe!) — Test in Task 1.
- Trial-Entitlement (`periodType === 'TRIAL'`): darf nicht als bezahlt gelten, bleibt eligible — Test in Task 1.
- `customerInfo === null` (Logout/Init): darf eine zuvor persistierte Paid-Info nicht überschreiben, sonst nimmt die App zahlende User nach Logout wieder auf — Guard-Step in Task 3.
- Ungültiges/fehlendes `created_at`: fail-open (eligible), kein Crash beim Datums-Parsen — Test in Task 1.
- `trackingAllowed: false` muss Replay weiterhin verhindern, egal was die Eligibility sagt — UND-Verknüpfung in Task 2 Step 4, Sichtprüfung im Diff.

---

### Task 1: Reine Eligibility-Logik

**Files:**
- Create: `lib/replay-eligibility.ts`
- Test: `lib/__tests__/replay-eligibility.test.ts`

**Interfaces:**
- Consumes: nichts (pure, keine RN-Imports — Muster der übrigen `lib/__tests__`-Module)
- Produces:
  ```ts
  export type ReplayEligibilityInput = {
      hasPaidEntitlement: boolean | null; // null = noch nie CustomerInfo gesehen
      userCreatedAt: string | null;       // ISO-String, null = unbekannt
      now?: Date;                         // default: new Date()
  };
  export function computeReplayEligibility(input: ReplayEligibilityInput): boolean;
  export function isPaidEntitlement(hasActiveEntitlement: boolean, periodType: string | null | undefined): boolean;
  ```

- [ ] **Step 1: Failing Tests schreiben** in `lib/__tests__/replay-eligibility.test.ts`

```ts
import { computeReplayEligibility, isPaidEntitlement } from '../replay-eligibility';

const NOW = new Date('2026-11-05T12:00:00Z');

describe('computeReplayEligibility', () => {
    it('Erstinstallation ohne Daten ist eligible', () => {
        expect(computeReplayEligibility({ hasPaidEntitlement: null, userCreatedAt: null, now: NOW })).toBe(true);
    });
    it('bezahltes Abo ist nicht eligible', () => {
        expect(computeReplayEligibility({ hasPaidEntitlement: true, userCreatedAt: '2026-11-01T00:00:00Z', now: NOW })).toBe(false);
    });
    it('User juenger als 30 Tage ohne Abo ist eligible', () => {
        expect(computeReplayEligibility({ hasPaidEntitlement: false, userCreatedAt: '2026-10-07T12:00:00Z', now: NOW })).toBe(true);
    });
    it('User aelter als 30 Tage ist nicht eligible', () => {
        expect(computeReplayEligibility({ hasPaidEntitlement: false, userCreatedAt: '2026-10-05T11:00:00Z', now: NOW })).toBe(false);
    });
    it('ungueltiges created_at ist eligible (fail-open)', () => {
        expect(computeReplayEligibility({ hasPaidEntitlement: false, userCreatedAt: 'kaputt', now: NOW })).toBe(true);
    });
});

describe('isPaidEntitlement', () => {
    it('TRIAL zaehlt nicht als bezahlt', () => expect(isPaidEntitlement(true, 'TRIAL')).toBe(false));
    it('aktives NORMAL-Entitlement zaehlt als bezahlt', () => expect(isPaidEntitlement(true, 'NORMAL')).toBe(true));
    it('kein aktives Entitlement zaehlt nicht als bezahlt', () => expect(isPaidEntitlement(false, undefined)).toBe(false));
});
```

- [ ] **Step 2: Tests laufen lassen, Fehlschlag verifizieren**

Run: `npx jest lib/__tests__/replay-eligibility.test.ts`
Expected: FAIL (Modul existiert nicht)

- [ ] **Step 3: `lib/replay-eligibility.ts` implementieren**

Beide Funktionen gemäß Interfaces-Block. Regel: eligible ⇔ `hasPaidEntitlement !== true` UND (`userCreatedAt` null/unparsebar ODER Alter ≤ 30 Tage). Datums-Parsing mit `new Date(iso)`, `isNaN(getTime())` ⇒ unbekannt.

- [ ] **Step 4: Tests laufen lassen**

Run: `npx jest lib/__tests__/replay-eligibility.test.ts`
Expected: PASS (8 Tests)

- [ ] **Step 5: Commit**

```bash
git add lib/replay-eligibility.ts lib/__tests__/replay-eligibility.test.ts
git commit -m "feat(replay): Eligibility-Logik fuer Session Replay (Trial-Gating + 30-Tage-Deckel)"
```

---

### Task 2: SDK-Upgrade, Storage-Glue, Init-Gating

**Files:**
- Modify: `package.json` (via expo install), `lib/storage.ts`, `services/posthog/init.ts`
- Create: `services/posthog/replay-eligibility-store.ts`

**Interfaces:**
- Consumes: `computeReplayEligibility` aus Task 1; `storage` + `StorageKeys` aus `lib/storage.ts`
- Produces:
  ```ts
  // services/posthog/replay-eligibility-store.ts
  export function persistHasPaidEntitlement(hasPaid: boolean): void;
  export function persistUserCreatedAt(createdAtISO: string): void;
  export function isReplayEligible(): boolean; // liest MMKV, delegiert an computeReplayEligibility
  ```

- [ ] **Step 1: SDK + Plugin installieren**

Run: `npx expo install posthog-react-native@latest @posthog/react-native-plugin`
Danach in `package.json` verifizieren: `posthog-react-native` ≥ 4.47.0 und `@posthog/react-native-plugin` ≥ 2.0.1. (Liefert expo install eine ältere posthog-react-native-Version als 4.47, stattdessen Version explizit pinnen.)

- [ ] **Step 2: Storage-Keys ergänzen** in `lib/storage.ts`

`StorageKeys` um `REPLAY_HAS_PAID: 'replay.hasPaidEntitlement'` und `REPLAY_USER_CREATED_AT: 'replay.userCreatedAt'` erweitern.

- [ ] **Step 3: `services/posthog/replay-eligibility-store.ts` implementieren**

Drei Funktionen gemäß Interfaces-Block. `isReplayEligible()` liest beide Keys (`getBoolean`/`getString`, fehlend ⇒ `null`) und ruft `computeReplayEligibility`. Kein Caching — MMKV-Reads sind synchron und billig.

- [ ] **Step 4: `initPosthog` gaten** in `services/posthog/init.ts`

`enableSessionReplay: options?.trackingAllowed !== false && isReplayEligible()`. `sessionReplayConfig` unverändert lassen (Masking-Defaults, Global Constraints).

- [ ] **Step 5: Verifizieren**

Run: `npx tsc --noEmit 2>&1 | grep -E "replay|posthog/init|storage"` → leer (Repo hat vorbestehende tsc-Fehler in anderen Dateien), danach `npx jest lib/__tests__/replay-eligibility.test.ts` → PASS, `npx eslint services/posthog lib/replay-eligibility.ts` → clean.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json lib/storage.ts services/posthog/replay-eligibility-store.ts services/posthog/init.ts
git commit -m "feat(replay): PostHog-Replay-Plugin + MMKV-gegatetes enableSessionReplay"
```

---

### Task 3: Eligibility-Inputs aus den Providern schreiben

**Files:**
- Modify: `services/purchases/revenuecat/providers/RevenueCatProvider.tsx`, `providers/auth-provider.tsx`

**Interfaces:**
- Consumes: `persistHasPaidEntitlement`, `persistUserCreatedAt` (Task 2); `isPaidEntitlement` (Task 1); `PREMIUM_IDENTIFIER` aus `services/purchases/revenuecat/constants`.
- Produces: nichts Neues — Seiteneffekte in MMKV.

- [ ] **Step 1: RevenueCatProvider verdrahten**

Neuer `useEffect` auf `customerInfo`: **nur wenn `customerInfo != null`** (Review Focus: `null` nach Logout darf persistierte Paid-Info nicht überschreiben):
```ts
const entitlement = customerInfo.entitlements.active[PREMIUM_IDENTIFIER];
persistHasPaidEntitlement(isPaidEntitlement(entitlement !== undefined, entitlement?.periodType));
```

- [ ] **Step 2: AuthProvider verdrahten** in `providers/auth-provider.tsx`

An beiden Stellen, an denen eine Session ankommt (`getSession().then` und `onAuthStateChange`): wenn `session?.user?.created_at`, dann `persistUserCreatedAt(session.user.created_at)`. Achtung: Datei enthält die uncommitteten Freeze-Fixes (Timeout + try/catch) — darauf aufsetzen.

- [ ] **Step 3: Verifizieren**

Run: `npx eslint providers/auth-provider.tsx services/purchases/revenuecat/providers/RevenueCatProvider.tsx` → keine NEUEN Findings (zwei vorbestehende in current-user-provider sind bekannt), `npx tsc --noEmit 2>&1 | grep -E "auth-provider|RevenueCatProvider"` → leer.

- [ ] **Step 4: Commit**

```bash
git add services/purchases/revenuecat/providers/RevenueCatProvider.tsx providers/auth-provider.tsx
git commit -m "feat(replay): Entitlement- und Account-Alter-Inputs fuer Replay-Gating persistieren"
```
(Enthält damit bewusst auch die zuvor uncommitteten auth-provider-Freeze-Fixes, falls diese bis dahin nicht separat committed wurden — in dem Fall vorher mit dem User klären, ob sie einen eigenen Commit bekommen sollen.)

---

### Task 4: Masking-Härtung sensibler Screens

**Files:**
- Modify: `app/injury-settings.tsx`, `app/injury-gate.tsx`, `app/injury-plan-info.tsx`, `app/(tabs)/profile.tsx`, `app/edit-profile.tsx` (Pfad verifizieren — Sheet-Route `/edit-profile`)

**Interfaces:**
- Consumes: No-Capture-/Masking-API von posthog-react-native ≥ 4.47 — exakte API vor Umsetzung aus der PostHog-Doku ziehen (context7: `posthog-react-native` „session replay masking"), NICHT raten. Die Defaults maskieren nur Inputs/Bilder — angezeigte `<Text>`-Inhalte sind nicht garantiert maskiert.
- Produces: nichts — sensible Anzeigen (Verletzungs-Freitexte/-Zusammenfassungen, E-Mail-Adresse im Profil) sind als no-capture markiert.

- [ ] **Step 1: Masking-API recherchieren** (context7/PostHog-Doku) und die konkrete Wrapper-/Prop-Mechanik notieren.
- [ ] **Step 2: Verletzungs-Anzeigen markieren** in den drei Injury-Screens (alle Stellen, die extrahierte Constraint-/Freitext-Inhalte rendern).
- [ ] **Step 3: E-Mail im Profil + Edit-Profile markieren.**
- [ ] **Step 4: Verifizieren:** `npx eslint <geänderte Dateien>` clean, `npx tsc --noEmit`-Filter wie oben leer.
- [ ] **Step 5: Commit**

```bash
git commit -am "feat(replay): Injury- und Profil-Daten fuer Session Replay maskieren"
```

---

### Task 5: Release-Vorbereitung 3.1.2 (teils manuell)

**Files:**
- Modify: `app.json` (version 3.1.1 → 3.1.2)

- [ ] **Step 1: `app.json` auf `"version": "3.1.2"` bumpen** (Runtime-Policy `appVersion` ⇒ neues Binary = neue Runtime, sauber getrennt von den vergifteten 3.1.0-OTAs und dem 3.1.1-Build).
- [ ] **Step 2: `captureLog`-Check:** `utils/dev-log.ts` prüfen — loggt `devLog` in Production? Falls ja und PII möglich: `captureLog: false` in `sessionReplayConfig` setzen, sonst belassen. Entscheidung im Commit-Text dokumentieren.
- [ ] **Step 3: Commit** `chore(app): bump version to 3.1.2`
- [ ] **Step 4 (MANUELL, nur auf User-Zuruf):** Rollout-Checkliste aus dem Spec:
  1. „Record user sessions" in den PostHog-EU-Projekt-Settings aktivieren (https://eu.posthog.com/project/162157 → Settings → Session replay).
  2. EAS-Build 3.1.2 starten (User entscheidet wann).
  3. On-Device-QA iOS **und** Android: eigene Testaufnahme ansehen — kein Schwarzbild, Scroll/Sheets sichtbar, Injury-Screens unlesbar (inkl. **Recheck-Sheet und manuellem Fallback** im Injury-Gate), Profil-Name/E-Mail unlesbar.
  4. Gegentest: Account mit bezahltem Abo (oder persistiertem `replay.hasPaidEntitlement=true`) erzeugt nach App-Neustart keine Aufnahme.
  4b. Alters-Gegentest: Account älter als 30 Tage ohne Abo erzeugt keine Aufnahme — prüft nebenbei, dass Hermes das Supabase-`created_at` (Mikrosekunden-Fraktion) parst; schlüge das Parsing fehl, würde fail-open den Deckel lautlos aushebeln.
  5. Privacy Policy / App-Store-Datenangaben um Session-Aufzeichnung ergänzen (User-Aufgabe).
