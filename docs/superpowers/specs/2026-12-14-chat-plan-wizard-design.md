# Plan-Chat: neuen Plan im Chat erstellen — Design

Freigegeben von Leonardo am 14.12.2026 (Chat).

## Warum

Das Chat-Onboarding kommt gut an. Wer später einen neuen Plan erstellt, landet aber im alten 9-Schritt-Wizard (`/generate-plan`) bzw. im Auswahl-Sheet (`/new-plan`). Der neue Plan soll sich genauso anfühlen wie das Onboarding: ein Chat mit dem Coach. Die Entscheidungslogik bleibt wie heute, nur als Chat.

## Ziele

- Neuer Plan läuft über einen Chat (`/plan-chat`) im Design des Chat-Onboardings.
- Wer schon einen Plan hatte, wird gefragt, ob er seine Einstellungen behalten will. „Ja“ → Generierung startet sofort.
- „Nein, anpassen“ → Themenauswahl mit Mehrfachauswahl, danach nur die gewählten Themen, jeweils mit den bisherigen Werten vorausgewählt, danach generieren.
- Saison-Phase / Wettkampfdatum werden beim neuen Plan mit abgefragt (Teil des Themas Sport-Woche) — vorher fehlten sie im Wizard.

## Nicht-Ziele

- Kein Sportwechsel im Plan-Chat (wie heute im Wizard; Wechsel übers Profil).
- Keine Level-Selbsteinschätzung (Assessments übernehmen das), kein Geschlecht/Alter/Attribution/Rating/Notifications.
- Generator, Paywall-Logik und Rest-Gate bleiben unverändert.

## Anti-Ziele

- Der Chat darf nicht den Bildschirm verlassen bis zur Generierung (Leonardos Onboarding-Feedback).
- Ein geänderter Wert darf keine ungültige Kombination hinterlassen (z. B. mehr Athletik-Tage als das Belastungs-Limit nach geänderter Sport-Woche).
- Das Chat-Onboarding darf sich durch den Umbau nicht verändern.

## Ablauf

Entscheidung beim Tipp auf „Plan erstellen“ (Plan-Tab: Funkeln-Icon, Leer-Karte, Abgelaufen-Karte; außerdem `injury-settings`, `injury-plan-info`, `new-plan`):

| Lage | Verhalten |
|---|---|
| Einstellungen vollständig, noch nie ein Plan | Generierung startet direkt (wie heute, kein Chat) |
| Einstellungen vollständig, Plan existiert(e) | `/plan-chat` im Modus `returning` |
| Einstellungen unvollständig | `/plan-chat` im Modus `incomplete` |

Paywall-Placement `generate_plan` und `ensureInjuryGate` laufen vor dem Öffnen des Chats, genau wie heute vor dem Wizard.

Im Chat:

1. **keep** (nur `returning`): „Willst du deine bisherigen Einstellungen behalten?“ → [Ja, so lassen] / [Nein, anpassen]. Ja → direkt Abschluss.
2. **topics** (nur nach „Nein“): „Was hat sich geändert?“ Mehrfachauswahl, mindestens eins:
   - `sport_week` — Sport-Woche & Saison: phase, game_days, sport_days, sport_intensity
   - `locations` — Trainingsorte & Equipment: environment, equipment_gym/home/outdoor
   - `focus` — Schwerpunkte: pillars, pillars_edit, sprint_club, sprint_distance
   - `schedule` — Trainingstage & Dauer: workout_days, week_plan
   - `body` — Körperdaten: height, weight
   - `injuries` — Verletzungen & Einschränkungen: injuries, injuries_confirm
   Im Modus `incomplete` gibt es keine Auswahl: alle Themen sind gewählt.
3. Die Fragen der gewählten Themen, in der Reihenfolge oben, mit bestehendem Wert vorausgewählt (die vorhandenen Chat-Knoten des Onboardings, unverändert in Verhalten und Optik).
4. **Abhängigkeit:** Die `schedule`-Fragen kommen zusätzlich, wenn die aktuellen Athletik-Tage nach den Änderungen ungültig sind (`validateWorkoutDays` schlägt fehl), damit nie eine ungültige Woche gespeichert wird. Hat sich bei `locations` die Ortsmenge geändert und es gibt mehrere Orte, kommt `week_plan` mit (Ort je Tag).
5. **Abschluss:** Coach „Alles klar — ich baue deinen neuen Plan.“ → Einstellungen speichern (wie Wizard-`generate`, plus `season_phase`, `competition_date`) → `startPlanGeneration()` → Plan-Tab.

Oben rechts gibt es ein Schließen-X (zurück ohne Speichern). Zurück-Pfeil im Kopf wie im Onboarding.

## Wie es gebaut wird (Leonardos Freigabe + meine Calls)

- **Engine generalisieren:** `ChatOnboarding` wird zu einer `ChatEngine`, die Ablauf (Knotenliste), Kapitel-Titel, Abschluss-Callback, Variante fürs Tracking und optionales Schließen bekommt. Das Chat-Onboarding nutzt sie mit seinem bisherigen Ablauf — Verhalten identisch.
- **Arbeits-Store:** Der Plan-Chat nutzt den Onboarding-Store als Arbeitsspeicher (nicht persistiert). Beim Öffnen wird er aus Profil + DB befüllt (`hydrate`), beim Abschluss in die DB geschrieben (`save`, gleiche Tabellen wie Wizard-`generate`). Danach `reset()`.
- **Knoten wiederverwenden:** Die bestehenden ask-Knoten (sport-, training-, about-, body-nodes) werden nicht kopiert; der Plan-Ablauf referenziert dieselben Antwort-Komponenten und setzt `skip` je Thema.
- **Verletzungen:** Bestätigung inline wie im Onboarding; Quelle für `confirmInjuryConstraints` ist der Wizard-Pfad (nicht `'onboarding'`), falls die Funktion das unterscheidet.
- **Flag:** Neues PostHog-Flag `chat-plan-wizard`; aus → alter Weg (`/new-plan`, `/generate-plan`) unverändert. Dev-Client: immer Chat (wie `use-chat-onboarding-enabled`).
- **Tracking:** Gleiche Event-Namen wie im Chat-Onboarding, `onboarding_variant: 'plan_chat'`. Neu: `plan_chat_started` (mode), `plan_chat_keep_settings` (keep: bool), `plan_chat_topics_selected` (topics, count), `plan_chat_completed` (topics, auto_added_schedule).
- **Copy:** de + en, Coach-Ton wie im Onboarding, en-Apostroph ’.

## Was dem Builder überlassen bleibt

- Exakte Coach-Formulierungen (Stil wie bestehende `chat_onboarding.*`), Kapitel-Titel im Kopf (Vorschlag: „Neuer Plan“ bzw. das aktuelle Thema).
- Wie die Engine die Variante an die Knoten reicht (Kontext-Feld vs. Modul-Zustand), solange Onboarding-Events unverändert `chat` tragen.
- Ladezustand beim Hydrieren (Spinner im JEMP-Design).
