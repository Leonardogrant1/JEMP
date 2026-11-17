# Trial-Insights-Paket: Session Replay für Trial-User + First-Session-Blocker-Prompt

**Datum:** 2026-11-05 · **Ziel-Release:** 3.1.2 (natives Plugin ⇒ Store-Build, kein OTA)

## Intent & Warum

Datenlage (PostHog, letzte 90 Tage): 875 Trial-Starter, ~80 % canceln, nur 21 % konvertieren. 58 % der Canceller kündigen an Tag 0–1. Die Canceller browsen die App (90 % öffnen Session-Details, 82 % sehen Übungen an, 53 % starten Übungsvideos), aber nur 31 % starten je eine Session und 13 % schließen eine ab. Die Cancellation-Survey erreicht nur ~20 % der Canceller (Rest kündigt über Store-Settings). Wochentag und Trainingsumgebung erklären die Nicht-Aktivierung nicht.

Das Paket schließt die Erkenntnislücke von zwei Seiten:
1. **Beobachten** — Mobile Session Replay für Trial-User: zuschauen, was Browse-ohne-Start-User tun.
2. **Fragen** — Ein-Frage-Prompt an User, die einen Plan haben, aber nach 48 h keine Session gestartet haben: der richtige Moment, vor dem Cancel, erreicht auch Settings-Canceller.

## Goals / Non-Goals / Anti-Goals

**Goals**
- Session-Recordings von Trial-/Neu-Usern in PostHog EU, mit Events/Person verknüpft und filterbar („Trial, 0 Sessions gestartet").
- Antworten auf „Was hält dich vom Start ab?" von genau der Nicht-Aktivierer-Gruppe, als PostHog-Event auswertbar.
- Keine sensiblen Inhalte (Verletzungs-Freitexte, E-Mail, Namen) in Recordings lesbar.

**Non-Goals**
- Kein Umbau des bestehenden Cancellation-Flows.
- Kein RevenueCat-Webhook-getriggerter Cancel-Prompt (separates Backlog-Item).
- Keine Intervention/Behandlung (kürzere Sessions anbieten etc.) — erst verstehen, dann behandeln.
- Kein Screen-Tracking-Rollout (`$screen`) — billig, aber separat entscheidbar.

**Anti-Goals**
- Recordings von zahlenden Bestandskunden in nennenswertem Volumen (Kosten + Datensparsamkeit).
- Ein Prompt, der nervt: mehr als einmal zeigen oder aktive User unterbrechen wäre ein Fehlschlag.
- Schwarze/kaputte Recordings auf einer Plattform unbemerkt shippen.

## Constraints

- `@posthog/react-native-plugin` ist ein natives Modul ⇒ nur per Store-Build (3.1.2), nicht per OTA. Der Prompt-Teil ist reines JS, fährt aber im selben Build mit.
- Bestand: `posthog-react-native` ^4.42.1; `services/posthog/init.ts` setzt `enableSessionReplay` + `sessionReplayConfig` bereits (heute wirkungslos, weil das Plugin fehlt). Bei SDK < 4.47 heißt das Plugin `posthog-react-native-session-replay`; ab 4.47 `@posthog/react-native-plugin` ≥ 2.0.1. **Builder-Entscheid:** SDK auf ≥ 4.47 heben und das neue Plugin nehmen, außer ein Upgrade-Blocker taucht auf.
- **ATT (User-Entscheid 05.11.):** Replay läuft ATT-unabhängig, als First-Party-Analytics — wie die PostHog-Events heute schon (`initPosthog()` läuft beim ersten Render ohne `trackingAllowed`-Argument, der ATT-Status aus dem Onboarding fließt nicht ein). ATT betrifft das Cross-App-Tracking (AppsFlyer/IDFA), nicht die maskierte Aufzeichnung der eigenen App. Damit wird auch die allererste App-Session (Onboarding) aufgezeichnet — die der Tag-0/1-Canceller. Gegenzug: Privacy Policy / App-Store-Datenangaben müssen Session-Aufzeichnung abdecken (Rollout-Checkliste Punkt 5).
- PostHog-Free-Tier: 5.000 Recordings/Monat. ~300 Trials/Monat ⇒ Gating muss das Volumen grob darunter halten.
- PostHog-Projekt: EU (Projekt 162157). „Record user sessions" muss in den Projekt-Settings aktiviert werden (manueller Schritt, Teil der Rollout-Checkliste).
- Bekannte RN-Masking-Macken: `maskAllTextInputs: false` kann auf iOS komplett schwarze Recordings erzeugen; Masking einzelner Elemente ist teils inkonsistent. Deshalb: Defaults (alles maskiert) beibehalten, nichts global demaskieren.

## Teil 1 — Session Replay für Trial-User

### Gating (entschieden)

Aufnahme nur, wenn der User „interessant" ist, entschieden **zur Init-Zeit** aus lokal persistiertem Zustand (die Init läuft vor dem ersten RevenueCat-Fetch):

- Ein kleiner persistenter Wert `replayEligible` (AsyncStorage/MMKV, wo die App schon persistiert), gepflegt vom Subscription-/CurrentUser-Layer bei jedem Entitlement-Update:
  - **true**: kein aktives Bezahl-Abo bekannt (Erstinstallation, Onboarding, Trial, abgelaufener Trial).
  - **false**: aktives Bezahl-Abo (konvertiert) — ab dem nächsten App-Start wird nicht mehr aufgenommen.
- Erststart ohne persistierten Wert ⇒ true (Neu-User sind genau die Zielgruppe).
- Zusätzlich Zeitdeckel: ab 30 Tage nach „User-Alter" wird nicht mehr aufgenommen, auch ohne Abo — hält das Volumen und den Fokus auf der Trial-Phase.
- **User-Alter (Design-Call nach Builder-Check):** Es gibt keinen persistierten First-Open-Timestamp im Bestand — ein beim Update gesetzter Timestamp würde alle Bestands-Karteileichen für 30 Tage aufnahme- und prompt-berechtigt machen. Deshalb: Referenzzeitpunkt ist `user.created_at` aus der (lokal persistierten) Supabase-Auth-Session; für nicht eingeloggte Erststarter gilt „jetzt". Derselbe Referenzzeitpunkt gilt für das 14-Tage-Fenster des Prompts.

`enableSessionReplay` wird damit `trackingAllowed && replayEligible`. Falls das SDK ein dokumentiertes Runtime-Start/Stop für Replay anbietet, darf der Builder das statt des Init-Time-Gatings verwenden; das Verhalten (wer wird aufgenommen) bleibt identisch.

### Masking (REVIDIERT 05.11. nach On-Device-Test, User-Entscheid)

- Ursprünglicher Plan (Defaults behalten) hat sich im Test als unbrauchbar erwiesen: `maskAllTextInputs` maskiert auf Mobile **alle Texte** (SDK-Doku: „all text and text input fields"), zusammen mit `maskAllImages` waren die Aufnahmen praktisch komplett schwarz — null Erkenntniswert.
- **Neu (Option B):** `maskAllTextInputs: false`, `maskAllImages: false`, `maskAllSandboxedViews: true` — dafür ist JEDE PII-Stelle explizit per `NoCapture`-Wrapper maskiert (accessibilityLabel `ph-no-capture` + `importantForAccessibility="no"` + `collapsable={false}`): Login/E-Mail/OTP (magic-link), Name- und Alters-Step im Onboarding, Injury-Freitext (injuries-step) und alle Injury-Anzeigen (gate/settings/plan-info), Edit-Profile-Formular, Support-Ticket-Felder, Schedule-Notes, Cancel-Survey-Freitext, Profil-Name/E-Mail, Welcome-Gruß. **Regel ab jetzt: Jedes neue Input-Feld und jede neue PII-Anzeige braucht einen `NoCapture`-Wrap** — der globale Schutz ist weg.
- QA-Pflicht pro Release: Testaufnahme auf beiden Plattformen, alle PII-Stellen gegenprüfen (iOS-Schwarzbild-Risiko bei `maskAllTextInputs: false` in Altversionen — in 4.85 im Test verifizieren).
- `captureNetworkTelemetry` bleibt an (nur Metadaten), `captureLog: false` (rohe console-Logs mit Error-Objekten in Prod).

### Rollout-Checkliste (Teil der Implementierung)

1. Plugin installieren, Build auf Gerät/Simulator beider Plattformen.
2. „Record user sessions" im PostHog-EU-Projekt aktivieren.
3. Eigene Testaufnahme iOS **und** Android ansehen: nichts Sensibles lesbar, kein Schwarzbild, Scroll/Sheets sichtbar.
4. Prüfen, dass ein User mit `replayEligible=false` keine Recordings erzeugt.
5. Datenschutz: Privacy-Policy/App-Store-Datenangaben prüfen, ob Session-Aufzeichnung abgedeckt ist (Hinweis an User, kein Code).

## Teil 2 — First-Session-Blocker-Survey (PostHog Surveys, kein App-Code)

**Entscheidung:** Als PostHog-Survey statt Custom-Sheet. Begründung: Survey-Infrastruktur läuft nachweislich in der App („Trainingseinheit – Zufriedenheit", Popover, live seit 20.07.); kein Release nötig (läuft sofort auf den bestehenden 3.1.1-Installationen); Fragen im PostHog-UI iterierbar; Auswertung inklusive. Damit ist Teil 2 vom 3.1.2-Build entkoppelt — nur Teil 1 (Replay) braucht den Store-Release.

### Zielgruppe / Targeting (umgesetzt 05.11., Survey als Draft angelegt)

**Umsetzungs-Realität:** Survey-Targeting-Flags können **keine behavioral Cohorts** auswerten. Deshalb zweistufig:

- **Jetzt:** Statische Cohort **311799** „Nicht-aktivierte Trial-User, Plan angeschaut (Snapshot)" — SQL-befüllt (Trial gestartet + `plan_generation_success` vor ≥ 48 h + **mind. 2× `session_details_opened`** [User-Input 05.11.: nur Leute fragen, die den Plan wirklich angeschaut haben — trifft 72 % der Zielgruppe], kein `session_started` in 90 Tagen, keine Konversion; 14-Tage-Fenster). Erste Cohort 311794 (ohne Plan-View-Kriterium) gelöscht. **Caveat: statisch** — muss periodisch neu befüllt werden (SQL steht in der Cohort-Beschreibung), sonst versiegt die Zielgruppe nach ~2 Wochen. Hinweis: „Trigger beim 2./3. Open" ist in PostHog nicht ausdrückbar (Event-Trigger zählen nicht) — das Kriterium sitzt deshalb in der Cohort, der Trigger bleibt breit.
- **Dauerhaft (3.1.2 oder OTA):** App setzt Person-Properties per `$set` — `has_started_session: true` bei `session_started`, `plan_generated_at` bei Plan-Erstellung. Dann Survey-Targeting auf Person-Properties umstellen, Cohort entfällt.

**Trigger-Moment (datengetrieben korrigiert 05.11.):** Ursprünglich nur `session_details_opened` — Datencheck ergab aber: Nur **17 %** der Zielgruppe (474 nicht-aktivierte Canceller, 90 Tage) öffnen Session-Details überhaupt noch nach der 48-h-Marke (das Browsen passiert fast komplett in den ersten 48 h, im Schnitt an nur 1,3 Tagen). **39 %** öffnen nach 48 h aber noch die App. Trigger daher: `Application Opened` ∪ `Application Became Active` ∪ `session_details_opened`. Zusätzlich `seenSurveyWaitPeriodInDays: 7`, Anzeige einmalig (`once`), Dismiss zählt als gezeigt. Bleibende Grenze: ~60 % der Zielgruppe kommen nach 48 h gar nicht mehr zurück — die erreicht nur Replay (Teil 1) bzw. ein künftiger Cancel-Moment-Prompt (Backlog).

### Fragen (umgesetzt)

Eine Single-Choice-Frage mit Open-Choice statt Branching (Basis-Sprache en, `de`-Übersetzung inline): „Du hast noch nicht trainiert – was hält dich auf?"
1. Meine erste Session steht erst noch an – ich warte auf den Tag *(User-Input 05.11.: Wartende auf einen späteren Plan-Tag sind kein False-Positive, sondern Messwert — quantifiziert Scheduling als Blocker)*
2. Bisher keine Zeit gehabt
3. Die Sessions wirken zu lang oder zu viel
4. Ich bin unsicher, ob ich die Übungen richtig ausführe
5. Der Plan passt nicht zu mir (Übungen oder Equipment)
6. Ich wollte erstmal nur reinschauen
7. Sonstiges → Freitext (hasOpenChoice)

**Status:** Survey „Erste Session – Blocker" (ID `01a1a9b9-fa30-0000-67c7-2dfdcea457af`, https://eu.posthog.com/project/162157/surveys/01a1a9b9-fa30-0000-67c7-2dfdcea457af) — **LIVE seit 05.11.** Thank-You-Message nur Deutsch (Appearance-Übersetzungen nicht unterstützt). Wartungsaufgabe solange Cohort statisch: alle paar Tage neu befüllen.

### Umbau 06.11. — Aufteilung in zwei Surveys (User-Entscheid)

Der User will Plan-Zufriedenheit von **allen** Usern (auch Bestandskunden/Zahlern) direkt beim Plan-Anschauen messen, nicht nur von nicht-aktivierten Trial-Usern nach 48 h. Daher:

1. **Neu: „Plan-Zufriedenheit"** (ID `01a1b09f-5ac2-0000-4536-92d558ec5903`, https://eu.posthog.com/project/162157/surveys/01a1b09f-5ac2-0000-4536-92d558ec5903) — **LIVE seit 06.11.** Rating 1–5 „Wie gefällt dir dein Trainingsplan?"; bei 1–3 Folgefrage „Was passt dir nicht?" (Single-Choice + Other), bei 4–5 nur Danke. Kein Targeting (alle User). Trigger `session_details_opened`. Frequenz: **Recurring alle 30 Tage** (36 Iterationen).
   - **Warum Recurring statt `always` + Wartezeit:** Die Live-App 3.1.1 hat `posthog-react-native` 4.42.1 — `seenSurveyWaitPeriodInDays` wird auf RN erst ab SDK 4.81.5 (App 3.1.2) enforced. `always` hätte auf Bestands-Installationen bei jedem Session-Öffnen gespammt. Recurring-Iterationen gaten server-seitig über iteration-scoped Person-Properties im internen Targeting-Flag und halten auf allen SDK-Versionen. Worst Case auf altem SDK: Anzeige nur einmal statt monatlich — heilt sich mit dem 3.1.2-Rollout.
   - **Warum Trigger nicht `plan_generation_success`:** Das Event wird server-seitig im Temporal-Worker getrackt — server-Events können kein In-App-Popover triggern. `session_details_opened` ist das client-seitige Äquivalent für „schaut sich den Plan an"; frisch Generierende öffnen ihren Plan ohnehin direkt.
2. **Umgebaut: „Erste Session – Blocker"** — Rating + „Was passt nicht?" entfernt (übernimmt Survey 1); übrig bleibt die eine Frage „Du hast noch nicht trainiert – was hält dich vom Start ab?" (Frage-ID `d07ea3f2` erhalten), ergänzt um die Option „Der Plan passt nicht zu mir (Übungen oder Equipment)" (vorher übers Branching abgedeckt). Targeting/Trigger unverändert (Cohort 311799, einmalig). Zum Umbauzeitpunkt 0 Anzeigen/Antworten — kein Datenverlust, aber auch: **Survey hat seit Launch noch keinem User angezeigt → QA mit Test-User weiterhin offen.**

Volumen-Hinweis: Survey 1 trifft alle aktiven User ~monatlich — das Free-Tier-Limit (250 Antworten/Monat) wird damit deutlich schneller erreicht als mit dem Blocker-Survey allein.

### Caveats (akzeptiert)

- Popover im PostHog-Look, nicht im JEMP-Design (Farben via Appearance anpassbar; Custom-Position braucht SDK ≥ 4.43.13 — optionaler SDK-Bump, der mit dem Replay-Upgrade in 3.1.2 ohnehin kommt).
- Dynamische Cohorts werden periodisch neu berechnet (kein Echtzeit-Trigger) — beim 48-h-Fenster unkritisch.
- Free-Tier 250 Antworten/Monat; bei ~300 Trials/Monat voraussichtlich ausreichend, sonst bewusst bezahlen.
- Fallback: Greift das Cohort-Targeting in der Praxis nicht sauber (QA mit Test-User!), wird auf das Custom-Sheet (Bottom-Sheet nach etablierter Bauweise + `trackerManager`-Events) zurückgefallen — dann gelten die Trigger-Regeln: Plan ≥ 48 h, nie `session_started` über alle Pläne (Exists-Query nach `use-has-had-plan-query`-Muster), einmalig, User ≤ 14 Tage (Referenz `user.created_at`).

## Erfolgskriterien

- Replay: Innerhalb der ersten Woche nach Release existieren ansehbare Recordings von Trial-Usern ohne Session-Start; Stichprobe von 10 Recordings ohne lesbare sensible Daten.
- Prompt: Antwortquote unter den Angezeigten messbar (Ziel-Gefühl: > 30 %); Antworten in PostHog nach `reason` auswertbar.

## Dem Builder überlassen

- Exakte SDK-/Plugin-Versionen und ob Runtime-Start/Stop statt Init-Gating (API-Lage prüfen, z. B. via context7/PostHog-Doku).
- Speicherort/Benennung der persistierten Flags (an bestehende Persistenz-Patterns der App anlehnen).
- Genaue Quelle für „nie eine Session gestartet" aus den vorhandenen Plan-/Session-Queries.
- Copy-Feinschliff beider Sprachen (Ton: direkt, kein Marketing-Sprech).
- Ob der Prompt-Teil zusätzlich als OTA auf Runtime 3.1.1 sinnvoll wäre (nur falls 3.1.2 sich verzögert; Publish dann ausschließlich über `scripts/ota-publish-prod.sh`).
