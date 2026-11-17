# Loops-Lifecycle: Event-Pipeline + Aktivierungs- und Cancel-Moment-Flow

**Datum:** 2026-11-06 · **Art:** Konfigurationsprojekt (PostHog CDP + Loops), kein App-Release nötig

## Intent & Warum

Loops wird bisher nur für Einmal-Kampagnen genutzt. Die Churn-Analyse (05.11.) zeigt zwei große Löcher, die event-getriggerte E-Mails schließen können: (1) Nur 31 % der Trial-User starten je eine Session — Converter starten im Median nach 42 h, danach ist der User meist verloren; ~60 % der Nicht-Aktivierten kommen nach 48 h nie in die App zurück und sind nur noch per E-Mail erreichbar. (2) ~80 % der Kündigungen laufen über die Store-Settings an der In-App-Cancellation-Survey vorbei — niemand fragt sie je nach dem Grund.

Dieses Projekt baut die Event-Pipeline PostHog→Loops und darauf zwei Flows: **Aktivierung** (Willkommen + 48h-Nudge an Nicht-Starter) und **Cancel-Moment** (sofortige Warum-Frage an jeden Kündiger).

## Goals / Non-Goals / Anti-Goals

**Goals**
- JEMP-Events erreichen Loops in Echtzeit, Kontakte bleiben synchron (E-Mail, Vorname, Subscription-Status, `app: "jemp"`).
- Aktivierungs-Flow: 2 Mails (Tag 0 Willkommen, Tag 2 Nudge NUR an User ohne gestartete Session).
- Cancel-Moment-Flow: 1 Mail unmittelbar nach Trial-/Abo-Kündigung mit niedrigschwelliger Warum-Frage (Reply-to als Antwortkanal).

**Non-Goals**
- Trial-Endspurt-, Meilenstein- und Auto-Winback-Flows (Backlog — die Pipeline macht sie später zu Stunden-Projekten im Loops-UI).
- Keine App-Code-Änderungen, kein neues Backend.
- Keine Push-Notifications (separater Kanal).

**Anti-Goals**
- Spam-Gefühl: Jeder Flow feuert pro User höchstens einmal; nie mehr als ~1 Lifecycle-Mail in 48 h; Abmeldungen gelten workspace-weit und sofort.
- Fremde Apps im geteilten Loops-Workspace kontaminieren: ausnahmslos ALLES trägt `app: "jemp"` (Kontakte, Workflow-Audiences).
- Dev-/Test-Rauschen in Prod-Mails: Emulator-/Debug-Events werden in den Destinations gefiltert.

## Constraints & Fakten

- PostHog EU (Projekt 162157) hat zwei **stabile** CDP-Destination-Templates: `template-loops` („Update contacts in Loops.so") und `template-loops-event` („Send events to Loops.so"). Beide brauchen nur den `LOOPS_API_KEY` (liegt in `web/.env.local`).
- Alle Quell-Events existieren bereits in PostHog: `trial_started`, `trial_to_pay`, `subscription_started`, `trial_cancelled`, `subscription_cancelled`, `subscription_expired` (RevenueCat→PostHog) sowie `session_started` (App). Achtung: `trial_started` feuert mehrfach pro User (RevenueCat-Refires, bis zu Dutzende) — Flows müssen Mehrfacheintritte abfangen (Loops-Workflows: „einmal pro Kontakt" bzw. Property-Guard).
- E-Mail ist der Loops-Kontaktschlüssel; Events ohne Person-E-Mail sind nutzlos → Destination-Filter „person.email ist gesetzt".
- Loops-Konventionen: siehe Memory `reference_loops_email` (app-Property, kein `subscribed` beim Update, `{unsubscribe_link}`, MJML-Zip für gestylte Mails).
- **Workspace-Strategie (User-Entscheid 06.11.):** Dieser Loops-Workspace ist der JEMP-Workspace (Domain mail.jemp.app, am 06.11. verifiziert frei von Fremd-App-Spuren). Künftige Northbyte-Apps bekommen je einen EIGENEN Workspace — wegen workspace-weiter Unsubscribes, einer Sende-Domain pro Workspace und getrennter Deliverability-Reputation. `app: "jemp"` bleibt als dokumentierendes Metadatum.
- **Kosten:** Loops bepreist nach Kontaktzahl. Der Contact-Sync wird alle App-User mit E-Mail nach Loops spülen (Größenordnung einige Tausend; exakte Zahl prüft der Builder VOR Aktivierung per PostHog-Query und meldet sie, falls > 5.000).
- Apple-Private-Relay-Adressen (@privaterelay.appleid.com) sind normal zustellbar — keine Sonderbehandlung.

## Teil 1 — Event-Pipeline (PostHog CDP)

**Destination A, Contact-Sync** (`template-loops`): Trigger auf `$identify` und alle Subscription-Lifecycle-Events. Mappt `email`, `firstName` (sofern vorhanden), dazu Properties: `app: "jemp"` (statisch — Workspace am 06.11. per API verifiziert JEMP-only, keine Fremd-App-Properties/Listen), `rcSubscriptionStatus` (Person-Property `rc_subscription_status`), `userId` (distinct_id), **`language`**: `"de"` wenn `$geoip_country_code` ∈ {DE, AT, CH}, sonst `"en"` (User-Entscheid 06.11.: zweisprachig ab Launch — 855 US- vs. 710 DE-Trial-Starter; PostHog hat kein Locale-Person-Property, Geo ist der beste verfügbare Proxy). Filter: person.email gesetzt, `is_debug`/`$is_emulator` nicht true.

**Destination B, Session-Started-Marker** (`template-loops`): Trigger auf `session_started`, setzt Kontakt-Property `hasStartedSession: true`. (Eigene Destination statt Event, weil der 48h-Nudge auf eine filterbare Property braucht — „Event nicht empfangen" ist in Loops-Workflows nicht zuverlässig filterbar.)

**Destination C, Event-Forward** (`template-loops-event`): leitet `trial_started`, `trial_cancelled`, `subscription_cancelled` als Loops-Events weiter. **Umsetzungs-Abweichung 06.11.:** Eventnamen gehen 1:1 durch (Template hardcodet `eventName = event.event`, kein `jemp…`-Prefix) — im JEMP-only-Team unkritisch. (Weitere Events erst, wenn ein Flow sie braucht.) **Status 06.11.:** Alle drei Destinations per API angelegt, DISABLED (IDs 01a1af76-4b82…, 01a1af76-c9e2…, 01a1af76-edf5…); „Workspace" heißt in Loops **Team** — künftige Apps bekommen je ein eigenes Team.

## Dedupe-Strategie (PFLICHT für beide Flows)

RevenueCat refeuert Events massiv (`trial_started` bei einzelnen Usern > 40×; auch Cancel-Events können mehrfach/in Varianten kommen). Jede Mail hat deshalb **zwei unabhängige Verteidigungslinien**:

1. **Loops-Eintrittsregel „einmal pro Kontakt"** am Workflow — fängt Refires im Normalbetrieb.
2. **Property-Guard als Belt-and-Suspenders — UMSETZUNGS-ABWEICHUNG 06.11.:** Loops-Workflows haben KEINEN „Update contact property"-Node, die geplante selbstgesetzte Guard-Property ist nicht baubar. Primäre Linie ist `reEligible: false` am EventTrigger (API-verifiziert); die Dreifach-Feuer-Probe im Rollout validiert sie. Restrisiken dokumentiert: (a) Workflow neu anlegen/duplizieren resetet die Eintrittshistorie — deshalb NIE einen live gewesenen Flow durch Neuanlage ersetzen, sondern den bestehenden editieren; (b) Trial- und Abo-Cancel sind zwei getrennte Workflows — dieselbe Person kann Monate später nach Trial-Warum-Frage auch die Abo-Warum-Frage bekommen (unterschiedliche Episoden, akzeptiert).

Verifikation gehört in den Rollout: beim End-to-End-Test dasselbe Trigger-Event bewusst 3× feuern → exakt 1 Mail.

## Teil 2 — Flow „Aktivierung" (Loops-Workflow)

Trigger: **`plan_generation_success`** (User-Korrektur 06.11.: Der Plan entsteht NICHT beim Trial-Start, sondern beim Generate-Klick in der App — Daten: 171 von 184 Trial-Startern generieren erst nach Trial-Start, Median 4 Min., 6 % nie. `trial_started` als Trigger hätte „Dein Plan ist bereit" an Leute ohne Plan geschickt). Dedupe gemäß Strategie oben (Eintrittsregel). Audience-Guards: `app = jemp` UND `rcSubscriptionStatus ∈ {trial, grace_period_trial, leer}` — Letzteres hält zahlende Bestandsuser raus, die lediglich regenerieren (leer = frischer Kontakt, Sync-Race beim Onboarding). Nebeneffekt: Der 48h-Nudge zählt ab Plan-Erstellung — exakt das 48h-Fenster der Churn-Analyse.

Jede Mail existiert in DE und EN; nach dem Trigger verzweigt der Workflow auf `language` (= `de` → deutscher Ast, sonst englischer) — **pro Kontakt geht immer genau eine Variante raus.**

1. **Mail 1 sofort — „Dein Plan ist bereit":** Betreff DE „Dein Trainingsplan ist bereit — so startest du" / EN „Your training plan is ready — here's how to start". Kern: erste Session heute starten, 2–3 Sätze + CTA „Erste Session starten" (jemp.app). Gleiches MJML-Branding wie die Winback-Mail (Logo, Dark-Card).
2. **Wait 48 h.**
3. **Filter (BEIDE Bedingungen):** `hasStartedSession is not true` UND `rcSubscriptionStatus not in {cancelled, cancelled_trial, expired}` → sonst Exit. (User-Entscheid 06.11.: Wer schon gekündigt hat, bekommt keinen Marketing-Nudge mehr — der hat bereits die persönliche Cancel-Mail, deren Reply-Kanal den Save-Versuch macht. Verhindert 2 Mails in 48 h beim dominanten Tag-0/1-Kündiger-Fall.)
4. **Mail 2 — „15 Minuten reichen":** Betreff DE „Dein erster Schritt dauert 15 Minuten" / EN „Your first step takes 15 minutes". Kern: Einstiegshürde senken (Session ansehen ≠ starten; heute die erste Session, egal wie kurz). Spiegelt die Blocker-Survey-Erkenntnis, nennt sie aber nicht.

## Teil 2b — Flow „Plan-Erstellung" (ergänzt 06.11., User-Entscheid)

6 % der Trial-Starter generieren NIE einen Plan — die erste Trichterstufe vor der Aktivierung. **Destination D** (`template-loops`, live): setzt `hasGeneratedPlan: true` bei `plan_generation_success`. **Workflow „Plan-Erstellung (JEMP)"** (cmw4li378…, Draft): `trial_started` (einmal pro Kontakt) → app-Guard → **24h-Timer** → Filter `hasGeneratedPlan` nicht true → Filter Status ∈ {trial, grace_period_trial} (hält Gekündigte und Abgelaufene raus; bewusst OHNE „leer", 24 h nach Trial-Start ist der Status sicher gesynct) → Sprach-Branch → Mail „Dein Trainingsplan wartet auf dich" / „Your training plan is waiting for you". Kein Konflikt mit Teil 2: Wer nach dem Nudge generiert, bekommt regulär Mail 1 — gewollte Sequenz; wer vorher generiert hat, wird vom `hasGeneratedPlan`-Filter aussortiert.

## Teil 3 — Flow „Cancel-Moment" (Loops-Workflow)

Trigger: `jempTrialCancelled` ODER `jempSubscriptionCancelled` (zwei Trigger, ein Workflow — falls Loops nur einen Trigger pro Workflow erlaubt: zwei identische Workflows, die sich über den gemeinsamen `cancelMailSent`-Guard gegenseitig ausschließen). Dedupe gemäß Strategie oben. Audience-Guard: `app = jemp`.

Bewusste Konsequenz des Einmal-Guards: Wer kündigt, reaktiviert und Monate später erneut kündigt, bekommt die Warum-Frage nur beim ersten Mal — gewollt (keine wiederkehrende Befragung desselben Users).

1. **Mail sofort — die Warum-Frage** (DE/EN je nach `language`-Branch): Betreff DE „Kurze Frage" / EN „Quick question". Bewusst schmucklos (Plain-Format, wirkt persönlich statt Marketing): „Hey, ich habe gesehen, dass du dein JEMP-Abo beendet hast — alles gut. Mich interessiert nur ehrlich: Was hat gefehlt? Eine Antwort in einem Satz hilft uns enorm. — Leonardo" (EN sinngemäß). Absender „Leonardo von JEMP" / „Leonardo from JEMP", Reply-to `info@northbyte.studio`. Kein CTA-Button, keine Rabatt-Angebote.

Antworten laufen als normale Replies bei info@ auf — kein Tooling nötig.

## Erfolgskriterien

- Pipeline: Ein frischer Test-Trial-User erscheint binnen Minuten als Loops-Kontakt mit `app=jemp` + Status und löst den Aktivierungs-Flow aus; `session_started` setzt `hasStartedSession` nachweisbar.
- Aktivierung: Mail-2-Empfänger sind ausschließlich Kontakte ohne `hasStartedSession` (Stichprobe nach 1 Woche).
- Cancel-Moment: Kündiger erhalten die Mail binnen Minuten nach dem RevenueCat-Event; erste echte Antworten bei info@ innerhalb von 2 Wochen.

## Rollout (Reihenfolge ist Teil des Designs)

1. Destinations A–C anlegen, zunächst **mit zusätzlichem Filter auf die Test-User-ID** (Leonardos Account) → End-to-End-Probe (Trial-Event simulieren oder echten Testdurchlauf).
2. Flows in Loops bauen, mit Test-Kontakt durchspielen (Loops-Workflow-Testmodus).
3. Test-Filter entfernen → live. Cancel-Moment-Flow zuerst (kleines Volumen, hoher Wert), Aktivierung danach.
4. Nach 1 Woche: Kennzahlen (Mail-Opens, hasStartedSession-Quote der Mail-2-Gruppe vs. Vorwoche, Reply-Aufkommen) reporten.

## Dem Builder überlassen

- Exakte Feld-Mappings der Destination-Templates (Input-Schema von `template-loops`/`template-loops-event` beim Anlegen prüfen — nicht raten; `cdp-function-templates-retrieve` liefert die Schemas).
- Loops-Workflow-Mechanik im Detail (Eintritts-Deduplizierung, Trigger-Kombination, Exit-Verhalten) — beim Bauen im UI verifizieren.
- Mail-Copy-Feinschliff (DE zuerst, EN folgt wie bei der Winback-Mail; Ton: Value-Statements, keine rhetorischen Fragen — Ausnahme: die bewusst persönliche Cancel-Mail).
- Kontaktzahl-Check vor Sync-Aktivierung (Kosten-Gate, s. o.).
