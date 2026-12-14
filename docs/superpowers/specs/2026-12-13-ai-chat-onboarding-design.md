# Chat-Onboarding (V1): Design

Stand: 13.12.2026 · Branch `feat/ai-chat-onboarding` · Referenz: AnatolyFit-Onboarding (Screen-Recording 13.12.)

## 1. Warum

Das Onboarding hat 26 einzelne Screens. Es fühlt sich wie ein Formular an, und der mühsamste Teil, die Selbsteinschätzung auf 1–10-Skalen, ist abstrakt. Gleichzeitig hängt die Planqualität direkt an diesen Daten: Sportart, Sport-Woche und das ehrliche Leistungsniveau bestimmen die Übungen. Churn-Kontext: 77 % der Trial-Kündiger machen keine einzige Session, der Plan-Ersteindruck ist ein Haupttreiber ([[project_trial_insights]]).

Ziel ist ein **geführter Chat**, in dem ein Coach fragt, auf Antworten reagiert und so zeigt, dass der Plan zum Sport des Nutzers passt. Er sammelt dieselben Daten (plus Saisonphase und Erfahrung) mit besserer UX und präziserer Selbsteinschätzung.

## 2. Ziele, Nicht-Ziele, Anti-Ziele

**Ziele**
- Ein Chat-Flow ersetzt die Eingabe-Screens. Er füllt dieselben Felder im `onboarding-store`, Persistenz und Generator bleiben unverändert.
- Die Sportart wird frei eingegeben und per KI einer Sportart oder einer der 7 Sportgruppen zugeordnet. Zusätzlich gibt es die Option „Ich will nur athletischer werden“.
- Neue Daten: **Saisonphase / Wettkampf** und **Trainingserfahrung**.
- Selbsteinschätzung pro Kategorie über **5 konkrete, vorstellbare Antwortkarten** statt 1–10-Skala.
- Ausrollen per **PostHog-Feature-Flag**. Das alte Onboarding bleibt vollständig erhalten.

**Nicht-Ziele (V1)**
- Keine Generator-Änderung. Gruppen-Mindestmengen (Entscheidung „b“) und Phasen-Dosierung sind **Projekt 2**. V1 erhebt und speichert die Daten nur.
- Kein LLM, das das Gespräch führt. KI kommt nur an zwei Stellen zum Einsatz: Sportart-Freitext und Beschwerden-Freitext (gibt es schon).
- Keine Ernährungsfragen, kein Coach-Video, keine Änderung am Startscreen mit Slider (`app/start.tsx`).
- Keine Profil-UI zum späteren Ändern der Saisonphase. Das kommt ins Backlog.

**Anti-Ziele** (wäre ein Fehlschlag, auch wenn es technisch läuft)
- Ein Feld, das der Generator braucht, bleibt leer oder hat ein anderes Format als heute.
- Der Nutzer wartet bei normalen Fragen auf die KI.
- Ein Fehler der Sport-Zuordnung blockiert das Onboarding.
- Gelb oder Anatoly-Optik. Das Design ist das aktuelle JEMP-Design.

## 3. Entscheidungen von Leonardo

| Thema | Entscheidung |
|---|---|
| Ansatz | **A**: fester, konfigurierter Chat-Ablauf als neue Oberfläche über den bestehenden Daten |
| Rollout | Feature-Flag, altes Onboarding bleibt |
| Persona | JEMP-Coach mit Logo-Avatar, **kein Video** am Anfang |
| Design | aktuelles JEMP-Design (dunkel, Cyan→Electric), **kein Gelb** |
| Name | ganz an den Anfang, der Coach spricht danach mit Namen |
| Sportart | Freitext + KI-Zuordnung. Kein Match → Gruppe als „Sportart“. Option „Ich will nur athletischer werden“ |
| Sportgruppen | die 7 Gruppen aus Leonardos Tabelle (§6) |
| Schwerpunkte im Plan | (b) feste Mindestmengen pro Gruppe, aber **erst in Projekt 2** |
| Phase | abhängig von der Gruppe: Saison bzw. Wettkampfvorbereitung (§7.3) |
| Erfahrung | Frage wie im Video („Wie viel Trainingserfahrung hast du?“) |
| Selbsteinschätzung | bleibt wichtig. Der Coach fragt jede Kategorie einzeln ab, mit konkreten Ankern (Beispiel Mobility: „Füße nicht berühren“ bis „Spagat“) |
| Körperdaten | klassische Picker-Screens wie im Video, **am Ende** |
| Wichtigste Blöcke | Sportart und Sport-Woche |

## 4. Ansätze

- **A: Gescripteter Chat über bestehenden Daten (gewählt).** Der Ablauf liegt als Knotenliste in einer Konfigurationsdatei, eine Chat-Engine spielt sie ab. KI nur für die beiden Freitexte. Deterministisch und testbar, keine Wartezeiten, Generator und Backend bleiben gleich.
- **B: LLM führt das Gespräch** und füllt die Felder per Tool-Call. Verworfen: Latenz pro Frage, Kosten pro Nutzer, unzuverlässige Pflichtfelder für den Plan.
- **C: Alte Steps nur im Chat-Look.** Verworfen: kein durchgehender Verlauf, keine Reaktionen auf frühere Antworten, wirkt wie ein Formular im Kostüm.

## 5. Architektur

### 5.1 Einstieg und Flag
- `app/onboarding.tsx` liest den Flag `chat-onboarding` über einen neuen Hook `hooks/use-chat-onboarding-enabled.ts`. Vorbild ist der Stub-Kommentar in `hooks/use-session-logger-enabled.ts`, abgefragt wird mit `useFeatureFlag` aus `posthog-react-native`.
- Flag an: `<ChatOnboarding />` wird gerendert. Flag aus oder unbekannt: die bisherige `OnboardingProgressWrapper`-Liste, unverändert.
- Der Flag-Wert wird **beim Mount einmal festgehalten**, damit kein Wechsel mitten im Flow passiert. Hat PostHog nach ca. 1,5 s keinen Wert, gilt das alte Onboarding.
- Im Dev-Build lässt sich der Flag per Env-Variable `EXPO_PUBLIC_FORCE_CHAT_ONBOARDING=1` erzwingen.
- Alle Onboarding-Events bekommen die Property `onboarding_variant: 'chat' | 'classic'`. PostHog liefert die Flag-Exposure zusätzlich automatisch.

### 5.2 Bausteine (neu, unter `components/chat-onboarding/`)
- **`flow.ts`**: geordnete Liste von Knoten. Ein Knoten ist entweder
  - **`ask`**: Coach-Blase(n), ein Antwort-Widget, `write(answer)` in den Store, optionale `reaction(answer, store)` mit Folgeblase(n) und `skip(store)`; oder
  - **`screen`**: Vollbild-Knoten, der eine **bestehende Step-Komponente** rendert (siehe 5.3).

  Jeder Knoten gehört zu einem der 4 Kapitel, die den Fortschrittsbalken bilden.
- **`chat-onboarding.tsx`**: Die Engine. Sie spielt die Knoten ab und hält den Verlauf (Liste der bisherigen Blasen):
  - Vor jeder Coach-Blase Tipp-Punkte, ca. 500–900 ms abhängig von der Textlänge.
  - Die Antwort erscheint als Nutzer-Blase.
  - Unten liegt ein Antwort-Dock mit dem aktuellen Widget.
  - Der Verlauf scrollt automatisch.
- **Antwort-Widgets**:

  | Widget | Einsatz |
  |---|---|
  | `ChoiceCards` | Einzelauswahl mit Titel und Unterzeile, Stil wie `SelectableRow` |
  | `MultiChips` | Mehrfachauswahl, mit „Weiter mit N“ |
  | `DayPicker` | 7 Tages-Kreise Mo–So und Zähler „N Tage pro Woche“ |
  | `TextAnswer` | Eingabefeld mit Senden-Button und Vorschlags-Chips darüber |
  | `EquipmentGrid` | Raster wie bisher im `equipment-step`, Abwählen per Tippen |
  | `DatePicker` | nur für das Wettkampfdatum |

- **`ChatBubble`, `TypingDots`, `ChapterProgress`**: Darstellungs-Bausteine.
- **Zurück**: Der Zurück-Pfeil im Header springt zum vorherigen `ask`-Knoten. Der Verlauf wird bis dorthin gekürzt, die Antwort ist vorausgewählt. Im `screen`-Knoten führt Zurück zum vorherigen Knoten.

### 5.3 Wiederverwendung bestehender Steps
- Die Engine stellt für `screen`-Knoten denselben `OnboardingControlContext` bereit wie der alte Wrapper (`setCanContinue`, `nextStep`, `finishOnboarding`, …). Die alten Step-Komponenten laufen dadurch **unverändert**, die Engine zeigt dazu einen eigenen Weiter-Button im JEMP-Stil.
- `finishOnboarding` wird aus `onboarding-progress-wrapper.tsx` in einen gemeinsamen Hook `useFinishOnboarding()` herausgezogen. Beide Varianten nutzen ihn, das Verhalten bleibt identisch: Superwall `onboarding_completed`, 8-s-Fallback, `/tutorial`.
- `preContinue`-Logik, die heute in `app/onboarding.tsx` steht (ATT-Tracking, Alters-Event, Sport-Event, Kategorie-Events, Environment-Events, Verletzungs-Bestätigung), wird in benannte Funktionen ausgelagert, z. B. `lib/onboarding-events.ts`. Beide Varianten rufen sie auf. Jedes bestehende Event feuert also auch im Chat, mit gleichem Namen und gleichen Properties.

### 5.4 Design
- Hintergrund `Colors.dark.background` (#000).
- Coach-Blasen in `Colors.dark.surface` (#141414), Text `#fff`, links mit rundem JEMP-Logo-Avatar.
- Nutzer-Blasen rechts mit Verlauf `GRADIENT` (Cyan→Electric) und weißer Schrift.
- Antwortkarten auf `cardElevated` (#1f1f1f). Ausgewählt: Rahmen im Verlauf bzw. Cyan, Haken.
- Fortschrittsbalken: 4 Segmente, gefüllt im Verlauf. Die Kapitelüberschrift steht im Header.
- Schrift Satoshi über `JempText`, Buttons wie der bestehende Gradient-Continue-Button.
- Kein Gelb, kein Weiß als Flächenfarbe.

## 6. Sportgruppen (Datenmodell)

Neue Spalte `sports.athletic_group` (Text mit Check-Constraint). Die bestehende `group_name` bleibt **unverändert**, weil der Generator sie für Ebenen-Gewichte, Conditioning, Spieltag-Schutz und Sprintwahl nutzt. Die Umstellung auf die neuen Gruppen kommt in Projekt 2.

| `athletic_group` | Name | Sportarten (bestehend / **neu**) | Schwerpunkt (für Coach-Reaktion, später Generator) |
|---|---|---|---|
| `combat_striking` | Kampfsport Stand | boxing, kickboxing, karate, taekwondo, **muay_thai** | rotational, lateral, reaktive Beinarbeit, Oberkörper-Stoß |
| `combat_hybrid` | Kampfsport Hybrid | mma, **combat_sambo, pankration, kudo** | rotational + horizontal, Druck & Zug, Explosivität im Stand und aus tiefen Positionen |
| `combat_grappling` | Kampfsport Griff | wrestling, judo, bjj, **sambo** | horizontal, Hüftstreckung, Zug, Explosivität aus tiefen Positionen, Isometrie |
| `sprint_field` | Sprint- & Feldsport | soccer, football (American Football), rugby, hockey, sprinting, **ice_hockey** | horizontal, Sprint, lateral |
| `jump_court` | Sprung- & Hallensport | basketball, volleyball, handball, gymnastics, jumping | vertikal, reaktiv |
| `racket_throw` | Rückschlag- & Wurfsport | tennis, badminton, squash, throwing, **padel, table_tennis, baseball, golf** | rotational, lateral, Oberkörper |
| `general` | Allgemein | running, cycling, swimming, triathlon, climbing, other, powerlifting, weightlifting, crossfit, bodybuilding | ausgewogen |

- **Neue Sportarten** (Migration): je eine Zeile mit `name_i18n` (de/en), `group_name` = nächste alte Gruppe (Kampfsport → `combat_sports`, ice_hockey → `team_sports`, Rückschlag → `racket_sports`, baseball/golf → `other`) und `sport_category_relevance`-Zeilen, kopiert von der nächstliegenden bestehenden Sportart (muay_thai ← kickboxing, combat_sambo/pankration/kudo ← mma, sambo ← judo, ice_hockey ← hockey, padel/table_tennis ← tennis bzw. badminton, baseball/golf ← throwing).
- **Gruppen-Fallback-Sportarten**: 6 neue Zeilen `group_combat_striking`, `group_combat_hybrid`, `group_combat_grappling`, `group_sprint_field`, `group_jump_court`, `group_racket_throw`. Dazu kommt die neue Spalte `sports.is_group_fallback boolean default false`. Diese Zeilen erscheinen nie in Sport-Listen. Wird eine Freitext-Sportart nicht erkannt, aber die Gruppe schon, wird `sport_id` auf die Fallback-Zeile gesetzt. Dadurch funktionieren Relevanz-Presets, Pillar-Stepper und Generator ohne Sonderfall. Ihre Relevanzen werden von der typischen Sportart der Gruppe kopiert. **Allgemein** nutzt die bestehende Zeile `other`, die auch auf „Ich will nur athletischer werden“ gesetzt wird.
- Fallback-Zeilen im Detail (Entscheidung Claude, Builder-Check):

  | Slug | `group_name` | Relevanzen kopiert von | `getSportKind` |
  |---|---|---|---|
  | group_combat_striking | combat_sports | kickboxing | combat |
  | group_combat_hybrid | combat_sports | mma | combat |
  | group_combat_grappling | combat_sports | judo | combat |
  | group_sprint_field | team_sports | soccer | match |
  | group_jump_court | team_sports | basketball | match |
  | group_racket_throw | racket_sports | tennis | match |

- `constants/sports.ts` (`COMBAT_SPORT_SLUGS`, `MATCH_SPORT_SLUGS`) wird ergänzt:
  - combat: muay_thai, sambo, combat_sambo, pankration, kudo und die 3 `group_combat_*`
  - match: ice_hockey, padel, table_tennis, baseball und die 3 übrigen `group_*`
  - golf bleibt individual (Turnier)
  - Ohne diese Ergänzung zählt alles Neue als individual.
- Die Sport-Listen im alten Onboarding und im Profil filtern `is_group_fallback = false`.
- Die Tabelle oben ist Leonardos Zuordnung. Abweichungen gibt es nur bei Sportarten, die nicht in seiner Tabelle stehen (climbing, Kraftsportarten → Allgemein). „Alle Torwarte“ ist eine Position und keine Sportart: V1 ignoriert das.

## 7. Der Ablauf

Kapitel im Fortschrittsbalken: **1 Dein Sport · 2 Dein Training · 3 Über dich · 4 Dein Körper.**

Vor dem Chat steht der `screen`-Knoten `TrackingStep` (ATT), weil die System-Abfrage eine Erklärung braucht. `WelcomeStep` (Bilder-Collage) fällt im Chat weg, die Begrüßung übernimmt der Coach.

### 7.1 Kapitel 1 · Dein Sport

1. **Name.** „Hey, ich bin dein JEMP-Coach. Ich bau dir in ein paar Minuten einen Plan, der zu deinem Sport passt. Wie heißt du?“
   - Widget: `TextAnswer`, nur Vorname.
   - Schreibt `first_name`. `last_name` bleibt null bzw. ist vom Login gesetzt. **Neu:** Der Nachname ist im Chat nicht Pflicht.
   - Kommt `name_source` von Apple/Google und es gibt einen Vornamen, wird die Frage übersprungen: „Hey {Name}!“
2. **Sportart.** „Welchen Sport machst du, {Name}?“
   - Widget: `TextAnswer` mit Vorschlags-Chips: Fußball, Boxen, Basketball, MMA, Tennis, Muay Thai, BJJ, Handball, dazu **„Ich will nur athletischer werden“**.
   - Ein getippter Chip setzt die Sportart direkt, ohne API.
   - Freitext ruft `POST /api/sport-mapping` auf (§8). Während des Wartens laufen Tipp-Punkte.
   - Schreibt `sport_id`, `sport_slug` und in den Store `sport_free_text` (roher Text) sowie `athletic_group`.
   - Fällt die API aus oder gibt es gar keine Zuordnung, zeigt der Coach: „Ich hab {Text} nicht sicher zugeordnet. Was passt am besten?“ Dazu `ChoiceCards` mit den 7 Gruppen und Untertitel-Beispielen. Die Wahl setzt die Fallback-Zeile.
3. **Bestätigung und Gruppen-Reaktion.** Beispiel: „Muay Thai, also Kampfsport im Stand. Dafür setze ich auf Rotation, seitliche und reaktive Beinarbeit und Schlagkraft aus dem Oberkörper. Passt das?“
   - Antworten: [Passt] [Andere Sportart]. „Andere Sportart“ springt zu 2.
   - Es gibt einen Reaktionstext pro Gruppe, bei „Allgemein“: „Dann bauen wir dich rundum athletischer: Kraft, Sprungkraft, Speed und Beweglichkeit.“
4. **Phase** (nicht bei `general`):
   - Gruppen `sprint_field`, `jump_court`, `racket_throw`: „Wo stehst du gerade in der Saison?“ mit `ChoiceCards`:
     - Off-Season: „Keine Spiele, Zeit zum Aufbauen“
     - Vorbereitung: „Saison startet bald“
     - In-Season: „Spiele laufen gerade“
     - Schreibt `season_phase` = `off_season` | `pre_season` | `in_season`.
   - Kampfsport-Gruppen: „Hast du einen Kampf oder Wettkampf geplant?“ mit [Ja] [Nein].
     - Bei Ja folgt `DatePicker` (Datum, frühestens heute, maximal 12 Monate): „Wann ungefähr?“ Schreibt `competition_date`.
     - Bei Nein wird `competition_date` null.
     - `season_phase` bleibt bei Kampfsport null.
5. **Sport-Woche.**
   - Mannschaftssport: „An welchen Tagen hast du Training oder Spiele?“ Kampf-/Individualsport: „An welchen Tagen trainierst du {Sport}?“
   - Widget: `DayPicker`, plus Antwort „Keine festen Tage“.
   - Danach **eine** Folgefrage, kein Knoten pro Tag (Entscheidung Claude, Builder-Check):
     - Mannschaftssport: „An welchen davon hast du Spiele?“
     - Kampf-/Individualsport: „An welchen davon sind Wettkämpfe?“
     - Widget: `MultiChips` nur mit den gewählten Tagen, plus [Keine].
     - Gewählte Tage werden `game` bzw. `tournament`, alle übrigen `team_training` bzw. `individual_training`.
     - Die Typen entsprechen `getSportKind` und `types/user-data.ts`.
   - Intensität: **6 für jeden Typ**, genau wie der Default im `sport-day-editor`. So bekommen Chat- und Klassik-Nutzer bei gleicher Woche dasselbe `load_profile` und dieselbe Tage-Obergrenze. Es gibt **keine** Intensitäts-Frage im Chat.
   - Schreibt `weekly_schedule.sessions`.
   - Reaktion je nach Belastung (`computeLoadProfile`): Bei hoher Belastung „Volle Woche. Ich halte dein Athletiktraining kurz und knackig und plane um deine Spiele herum.“
   - Bei `general` lautet die Frage: „Machst du nebenher feste Sporteinheiten, z. B. Laufen oder Verein?“ Bei Ja kommt derselbe Ablauf mit Typ „Training“.

### 7.2 Kapitel 2 · Dein Training

6. **Erfahrung.** „Wie viel Trainingserfahrung hast du?“
   - `ChoiceCards`:
     - Neu oder Wiedereinstieg: „Weniger als 6 Monate regelmäßig oder lange Pause“
     - Etwas Erfahrung: „6 Monate bis 2 Jahre“
     - Erfahren: „Mehr als 2 Jahre regelmäßig“
   - Schreibt `training_experience` = `beginner` | `intermediate` | `experienced`.
7. **Selbsteinschätzung**, ein Knoten pro Kategorie.
   - Gefragt werden nur aktive Kategorien, die für die Sportart sichtbar sind (Relevanz > 0, gleiche Abfrage wie `pillar-stepper-step`).
   - Reihenfolge: Kraft, Sprungkraft, Sprint, Richtungswechsel, Oberkörper-Explosivität, Kondition, Beweglichkeit.
   - Widget: `ChoiceCards` mit 5 Ankern (§7.5) plus Link-Antwort „Weiß ich nicht“.
   - Score-Mapping: 15 / 35 / 55 / 75 / 90.
   - „Weiß ich nicht“ setzt einen Wert nach Erfahrung: beginner 25, intermediate 45, experienced 60.
   - Nicht gefragte Kategorien bekommen ebenfalls den Erfahrungswert. Heute bekommt **jede** aktive Kategorie einen Eintrag, das bleibt so.
   - Schreibt `categoryLevels: [{categoryId, slug, score}]` im bestehenden Format.
   - **Wichtig:** `level_score` ist im Generator ein harter Filter (`exercise-filter.ts`):
     - `level < min_level` schließt eine Übung aus.
     - `level > max_level` schließt sie von den Hauptslots aus.
     - Der Swap-Endpoint nutzt denselben Filter.

     Die Einschätzung verändert also bewusst den Übungs-Pool. Das ist der Zweck (Leonardo: „wichtig wegen den Übungen“). Der klassische Step startet bei 10, viele lassen ihn dort. Chat-Nutzer bekommen deshalb meist einen anderen, passenderen Pool. Das gehört zu dem, was der A/B-Test misst.

     Der Builder prüft die 5 Score-Stufen gegen die tatsächliche `min_level`/`max_level`-Verteilung pro Kategorie (lokale DB) und meldet Ausreißer. Ein Beispiel wäre eine Stufe, die die Hälfte einer Kategorie ausschließt. Die Stufen ändert er aber nicht eigenmächtig.
8. **Schwerpunkte (Pillar-Levels).**
   - „Für {Sport} gewichte ich so:“ Darunter eine kompakte Zusammenfassung der Preset-Levels (z. B. „Kraft ●●○ · Sprungkraft ●●● · Sprint ●●○ …“), gleiche Lade- und Preset-Logik wie `pillar-stepper-step`.
   - Antworten: [Passt so] [Selbst anpassen]. „Anpassen“ öffnet einen `screen`-Knoten mit der bestehenden `PillarStepperStep`.
   - Schreibt `pillarLevels`.
   - **Pflicht:** `pillarLevels` muss geladen und nicht leer sein, bevor es weitergeht. Sonst würde Knoten 9 fälschlich übersprungen (bekannte Falle).
9. **Sprint-Kontext** (nur wenn `pillarLevels` `sprints` oder `cod` enthält).
   - Zwei `ChoiceCards`-Fragen mit derselben Bedeutung wie in `SprintContextForm`:
     - „Macht dein Verein schon Sprints mit dir?“
     - „Welche Sprintstrecken sind in deinem Sport wichtig?“ mit unter 20 m / 20–40 m / über 40 m.
   - Schreibt `sprints_covered_by_club`, `sprintClubAnswered`, `sprint_distance`.
10. **Ort.** „Wo trainierst du?“
    - `MultiChips` aus `environments` mit Icons. Schreibt `environmentIds`, `environmentSlugs`.
11. **Equipment.**
    - Reaktion je nach Ort, z. B. „Ein Gym hat die Basics, damit rechne ich schon.“ Dann: „Willst du dein Equipment genauer angeben?“ mit [Nein, passt] [Ja, auswählen].
    - Bei „Ja“ erscheint `EquipmentGrid` mit derselben Lade- und Abwahl-Logik wie `equipment-step`, inklusive `deselectedEquipmentIds`. Bei „Nein“ wird `equipmentIds` mit allem aus den gewählten Orten gefüllt, also genau das Verhalten des alten Steps ohne Abwahl.
    - Die Zuordnung Equipment ↔ Ort (`equipmentEnvironments`) wird im Chat **nicht abgefragt**. Es gilt das Default-Verhalten des alten Steps: eindeutige Geräte automatisch, mehrdeutige auf alle passenden Orte. Die Logik wird aus `equipment-environment-step` als Funktion extrahiert und wiederverwendet.
12. **Trainingstage.**
    - „An welchen Tagen willst du Athletik trainieren? Wähl {min}–{max}.“ Die Grenzen kommen aus `MIN_WORKOUT_DAYS` und `maxWorkoutDays(loadProfile)` + `extraSessionAllowance`, wie im `workout-prefs-step`.
    - Widget: `DayPicker`. Tage mit Spiel sind markiert (Icon).
    - Beim Versuch, über das Maximum zu gehen, antwortet der Coach mit der Begründung statt eines Dialogs.
    - Schreibt `preferred_workout_days`.
13. **Dauer.** „Wie viel Zeit hast du pro Einheit?“
    - `ChoiceCards` 30 / 45 / 60 / 90 min.
    - Schreibt `preferred_session_duration` und `preferred_day_durations` (gleiche Dauer für alle Tage).
    - Bei mehr als einem Ort folgt pro Trainingstag „Wo trainierst du am {Tag}?“ (Chips). Das schreibt `dayEnvironments`.
14. **Beschwerden.** „Hast du gerade Beschwerden oder Verletzungen, auf die ich achten soll?“
    - `TextAnswer` mit den Beispiel-Platzhaltern von heute, plus Chip [Nein, alles gut].
    - Schreibt `schedule_notes`.
    - Bei Text folgt `requestExtraction` (Tipp-Punkte). Danach: „Hab ich das richtig verstanden?“ mit der bestehenden `ConstraintChoiceList` inline im Dock und [Bestätigen].
    - Bestätigen ruft `confirmInjuryConstraints(…, 'onboarding')` auf, die Events sind dieselben wie heute.
    - Schlägt die Extraktion fehl: `markExtractionFailed()`, der Coach schreibt „Ich hab's mir notiert“, und es geht weiter (blockiert nie).

### 7.3 Kapitel 3 · Über dich

15. **Geschlecht**: `ChoiceCards` Männlich / Weiblich, schreibt `gender`.
16. **Wie hast du von JEMP erfahren?**: gleiche Optionen und gleiches Event wie `attribution-step`, schreibt `attribution_source`.

### 7.4 Kapitel 4 · Dein Körper

17. `screen` **BirthdayStep** und 18. `screen` **BodyStep**: die bestehenden Picker-Screens, im Chat-Header als „Schritt 1 von 2“ / „2 von 2“. Das Alters-Event bleibt.

Danach kommen `screen`-Knoten in der heutigen Reihenfolge und unverändert: **NotificationSetupStep → RatingStep → CompleteStep → PersonalizationStep** (speichert alles) **→ ReferralCodeStep → PlanReadyStep → TrialOfferStep**, dann `finishOnboarding`. Diese Screens laufen ohne Kapitel-Balken. Ein späterer Feinschliff (Prozent-Ladekreis wie bei Anatoly, Woche-1-Vorschau) ist ausdrücklich **nicht** Teil von V1.

### 7.5 Anker der Selbsteinschätzung (Entwurf, Leonardo liest gegen)

| Kategorie | 15 | 35 | 55 | 75 | 90 |
|---|---|---|---|---|---|
| Kraft (`strength`) | Ich trainiere noch nicht mit Gewichten | Ich trainiere mit Gewichten, aber ohne festen Plan | Kniebeuge mit ca. ¾ meines Körpergewichts, 5 saubere Wdh. | Kniebeuge mit meinem Körpergewicht, 5 saubere Wdh. | Kniebeuge mit 1,5× Körpergewicht oder mehr |
| Sprungkraft (`lower_body_plyometrics`) | Springen fühlt sich schwerfällig an | Normale Sprünge gehen, aber ohne Power | Ich komme sicher auf eine kniehohe Box | Ich springe auf eine hüfthohe Box | Deutlich über Hüfthöhe / ich kann dunken |
| Sprint (`sprints`) | Ich sprinte eigentlich nie | Kurze Sprints gehen, schnell bin ich nicht | Im Team bin ich im Mittelfeld | Ich gehöre zu den Schnelleren | Ich bin einer der Schnellsten |
| Richtungswechsel (`cod`) | Fühlt sich wackelig an | Geht, aber langsam | Solide, kein Problem | Schnell und kontrolliert | Haken und Ausweichen sind meine Stärke |
| Oberkörper-Explosivität (`upper_body_plyometrics`) | Noch keine saubere Liegestütze | Ein paar saubere Liegestütze | 20+ saubere Liegestütze | Klatsch-Liegestütze gehen | Mehrere Klatsch-Liegestütze am Stück |
| Kondition (`conditioning`) | Nach 1–2 Minuten Vollgas bin ich platt | Ich halte ein paar intensive Minuten durch | Ich halte ein ganzes Training gut durch | Ich bin bis zum Schluss stark, auch bei hoher Intensität | Ich erhole mich extrem schnell zwischen Belastungen |
| Beweglichkeit (`mobility`) | Mit gestreckten Beinen komme ich nicht an die Knie | Ich komme bis zu den Schienbeinen | Ich berühre meine Zehen | Handflächen flach auf den Boden | Ich kann (fast) Spagat |

Alle Texte gibt es auf Deutsch und Englisch (i18n). Die englischen Fassungen übersetzt der Builder sinngemäß.

## 8. Backend

### 8.1 Migrationen (lokal, Staging/Prod nur nach Freigabe)
- `sports`:
  - Spalten `athletic_group text` (Check auf die 7 Werte) und `is_group_fallback boolean not null default false`.
  - Backfill aller bestehenden Zeilen nach §6.
  - Die neuen Sportarten und die 6 Fallback-Zeilen, jeweils mit `sport_category_relevance`.
- `user_profiles`, neue nullable Spalten:
  - `season_phase text` (Check `off_season | pre_season | in_season`)
  - `competition_date date`
  - `training_experience text` (Check `beginner | intermediate | experienced`)
  - `sport_free_text text`
- Bestehende RLS-Policies decken die Spalten ab, der Builder prüft das.

### 8.2 Store und Persistenz
- `onboarding-store` erhält `season_phase`, `competition_date`, `training_experience`, `sport_free_text` als Profilfelder. Sie werden über den bestehenden Spread in `PersonalizationStep.save()` mitgespeichert.
- `athletic_group` kommt als **Nur-Store-Feld** dazu, nur für Reaktionstexte und Tracking. Es wird in `save()` wie die anderen Nicht-Spalten herausdestrukturiert.
- `finishOnboarding` schreibt seine Teilmenge unverändert.

### 8.3 Neuer Endpoint `POST /api/sport-mapping` (jemp-api)
- Aufbau 1:1 nach `externals/jemp-api/src/injury-extraction/`: Bearer-Auth über Supabase, Body-Validierung, `gpt-5.4-mini`, `reasoning_effort: 'low'`, strict `json_schema`, 25-s-Abort, 502 bei Fehler. Dazu `extract.test.ts`.
- Request `{ text: string, language: 'de' | 'en' }`.
- Response `{ sport_slug: string | null, athletic_group: <7 Werte> | null }`.
  - Das Enum für `sport_slug` wird live aus `sports.slug` geladen (inkl. Fallback-Zeilen, ohne `other`).
  - Regel im Prompt: Ist die Sportart nicht in der Liste, `sport_slug` = null und die passende Gruppe setzen. Ist es gar kein Sport bzw. Unsinn, beide null.
  - Serverseitig wird geprüft, dass ein zurückgegebener `sport_slug` existiert und seine `athletic_group` zur gemeldeten passt. Bei Widerspruch gewinnt die Gruppe des Slugs.
- Client: `lib/sport-mapping.ts` mit `requestSportMapping(text)`, nach dem Muster von `requestExtraction`, 15 s Timeout, Memo pro Text.
- Die Client-Seite löst auf: `sport_slug` → `sports.id`. Nur Gruppe → Fallback-Zeile `group_<group>` bzw. `other` bei `general`. Beides null → Gruppenauswahl (Knoten 2).
- Deploy von jemp-api ist ein eigener Schritt und **nur nach Freigabe**.

## 9. Tracking
- Bestehende Events feuern weiter (§5.3), dazu `onboarding_variant`.
- Neu:
  - `chat_onboarding_node_viewed {node, chapter}`, ersetzt `onboarding_step`.
  - `chat_onboarding_answer {node}`, ohne PII und ohne Freitext.
  - `onboarding_sport_mapped {input_kind: 'chip' | 'text' | 'group_pick' | 'general', matched: 'sport' | 'group' | 'none', sport, athletic_group}`.
  - `onboarding_season_phase_selected {phase | has_competition}`.
  - `onboarding_experience_selected`.
- `$set`: `athletic_group`, `season_phase`, `training_experience`.

## 10. Tests und Abnahme
- Unit-Tests (jest):
  - Flow-Logik: Knotenreihenfolge, `skip`-Regeln (Phase je Gruppe, Sprint-Kontext, Name-Prefill, mehrere Orte)
  - Score-Mapping inkl. „Weiß ich nicht“
  - Equipment-Environment-Default-Funktion
  - Fallback-Auflösung der Sport-Zuordnung
  - jemp-api `extract.test.ts`
- Datentest: Nach einem vollständigen Chat-Durchlauf müssen alle Store-Felder, die `PersonalizationStep.save()` und `lib/plan-settings-complete.ts` brauchen, gesetzt sein, im gleichen Format wie im alten Flow. Das läuft als Test gegen ein simuliertes Antwortset.
- Lint und Typecheck grün, alte Onboarding-Variante unverändert lauffähig.
- **Klicktest auf dem Gerät macht Leonardo** (kein Chrome).

## 11. Rollout
1. Lokal bauen, Klicktest im Dev-Build mit erzwungenem Flag.
2. Mit Freigabe: Migrationen auf Staging, jemp-api Staging-Deploy, Test.
3. Mit Freigabe: Prod-Migrationen, jemp-api Prod-Deploy, App-Release bzw. OTA (nur über `scripts/ota-publish-prod.sh`). PostHog-Flag `chat-onboarding` anlegen, zunächst 0 % bzw. nur intern, dann 50/50.
4. Auswertung: Onboarding-Abschluss, Trial-Start, erste Session innerhalb von 48 h, getrennt nach `onboarding_variant`.

## 12. Projekt 2 (nicht V1, nur notiert)
- Generator nutzt `athletic_group` für feste Mindestmengen pro Gruppe (Entscheidung b) und ersetzt `group_name`-Logik schrittweise.
- Phasen-Dosierung: Off-Season mehr Volumen und Kraftaufbau, Vorbereitung am meisten Athletik und Spezifik, In-Season weniger Volumen bei gleicher Intensität, Kampfvorbereitung Spezifik steigend mit Taper in den letzten 1–2 Wochen vor `competition_date`.
- Profil-UI zum Ändern von Phase und Wettkampfdatum.
- Schwerpunkte pro Gruppe als Daten, z. B. Tabelle `athletic_group_focus`:
  - Bewegungsschwerpunkte: rotational, lateral, reactive, vertical, horizontal, sprint, hip_extension, pull, isometric …
  - **Schwerpunkt-Muskeln** (Leonardo 13.12.): Kampfsport → Nacken, Ringen/Griff → Griffkraft usw.

  Der Generator setzt sie als Mindestmengen um.

## 13. Dem Builder überlassen
- Animationsdetails, Tipp-Dauern, Scroll-Verhalten, Komponentenschnitt innerhalb von `components/chat-onboarding/`.
- Exakte i18n-Schlüssel und englische Übersetzungen.
- Icons für Gruppen und Orte (bestehende `ENV_ICONS` und Kategorie-Icons wiederverwenden).
- Ob `TextAnswer` beim Namen die Tastatur automatisch öffnet.
