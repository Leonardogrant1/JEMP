# Generator v3 — Design

Stand 15.12.2026. Konzept abgenommen (Review 15.12.), nichts gebaut.
Lesbare Fassung: https://claude.ai/artifact/5YgXaDb7kRCJuGuv1veY4Z ·
Beschreibung des heutigen v2: https://claude.ai/artifact/8Fm4roe6wmbiQtjcNrBgbf

## 1. Warum

Der v2-Generator ist über Monate mit Flicken gewachsen:

- Ob eine Übung in einen Block darf, entscheiden je nach Block sechs Felder
  (Kategorie, Muster, Region-Fallback, Block-Tags, `core_type`/`mobility_type`, Intensität). Sie widersprechen sich:
  - Monster Walk landete über „Region glute = Hinge“ im Kraftblock.
  - Short Foot Hold und Wall Sit verschwanden still, weil die Dosierungsregel fehlte.
  - Das Löschen der Tags hat Übungen nicht ausgemustert.
- Die KI wählt nur noch aus ~4 Optionen. Dafür braucht sie Prüfer, bis zu 3 Versuche und ~15 Reparaturschritte. Das ist langsam, kostet Geld und lässt sich nicht reproduzieren.
- Ein Plan ist viermal dieselbe Woche.
- Speed, Kondition und der Rahmen nehmen immer die leichtesten Übungen.
- Sportgruppen spielen fast keine Rolle. Fußball und Basketball sind beide `team_sports`.

## 2. Ziele / Nicht-Ziele

**Ziele**
- Für jede Übung im Plan lässt sich in einem Satz sagen, warum sie dort steht (gespeicherte Begründung).
- Prioritäten je Athletik-Gruppe (7 Gruppen) mit Ausnahmen je Sportart.
- Deterministisch: gleiche Eingaben ergeben denselben Plan. Keine KI in der Auswahl.
- Vier unterschiedliche Wochen mit Deload in Woche 4.
- Eine fehlende Rolle oder Dosierungsregel fällt vor dem Deploy auf, nicht im Plan.

**Nicht-Ziele (v3.0)**
- Saisonphase, Wettkampfdatum, Spielposition (Projekt 2). Das Datenmodell muss die Position als dritte Ebene aufnehmen können, gebaut wird sie nicht.
- KI-Coach-Text (später).
- Neuer Wochenaufbau: Tage, Caps, Spieltags-Schutz und Lead-Rotation bleiben wie in v2.

## 3. Entscheidungen (Review 15.12.)

1. Rollen statt Tags/Kategorie-Logik; Lastklasse; ein Feld pro Frage.
2. Prioritäten 0–3 je `sports.athletic_group`, Ausnahmen je Sportart, eine Tabelle für alle Bereiche.
3. Accessory-Themen: Hamstring, Leiste, Hüfte, Knie/Patella, Wade/Achilles, Fuß/Schienbein, Nacken, Griff, Schulter.
4. Ausnahmen:
   - Nacken: American Football 3, Rugby 3, Eishockey 2
   - Schulter: Schwimmen 3
5. Der schwere Slot bleibt 4 Wochen gleich. Normale Kraft, Plyo, Accessory, Core und Kür laufen A/A/B/B. Das ist **bewusst** so (bestätigt 15.12.), aus drei Gründen:
   - Sprünge und neue Kraftübungen brauchen 2 Wochen für Technik und eine erste Progression.
   - Der Deload in Woche 4 läuft auf den Übungen aus Woche 3. Dort ist die Last bekannt, und keine Übung ist neu, während das Volumen sinkt.
   - Ein wöchentlicher Wechsel (A/B/C/D) wäre zu viel Neues und würde die Progression abreißen lassen.
6. Woche 4 ist Deload: Übungen wie Woche 3, weniger Sätze (Regel in 5.5), Gewicht 10 % unter Woche 3.
7. Aktivierung im Warm-up: 1 Übung vor Unterkörper- **und** Oberkörper-Tagen.
8. Keine KI in der Auswahl; der Coach-Text kommt später.
9. Tag-Audit vom 15.12. wird nicht weiter ausgebaut. Die v3-Migration belegt Rollen aus diesen Daten vor.
10. Katalog-Lücken zuerst drehen: laterale Plyo, Schulter-Prophylaxe, Spanish Squat.

## 4. Datenmodell

### 4.1 `exercises` — neue Felder

| Feld | Typ | Bedeutung |
|---|---|---|
| `roles` | `exercise_role[]` not null default `{}` | In welche Blöcke die Übung darf |
| `heavy_ok` | bool not null default false | Darf den schweren Slot füllen |
| `focus` | `accessory_focus` null | Accessory-Thema; Pflicht bei Rolle `accessory` |
| `role_max_level` | jsonb null | Optionales Höchstlevel **je Rolle**, z. B. `{"kraft": 40}`. Ersetzt den heutigen Trick „max_level gilt nicht im Warm-up“. |

Enum `exercise_role`: `kraft`, `accessory`, `kuer`, `aktivierung`, `warmup_mobility`, `mini_dosis`, `cooldown`,
`plyo`, `core`, `sprint`, `cod`, `kondition`, `mobility_main`.

Enum `accessory_focus`: `hamstring`, `leiste`, `huefte`, `knie`, `wade`, `fuss`, `nacken`, `griff`, `schulter`.

Bleiben und bekommen eine eindeutige Bedeutung:
- `strength_pattern`: Pflicht bei Rolle `kraft`
- `plyo_direction` und `plyo_slot`: Pflicht bei Rolle `plyo`
- `movement_type` (Ebene)
- `body_region` + `exercise_regions`: für Rahmen-Bezug und Verletzungen, nie für die Block-Zugehörigkeit
- `intensity_score`, `min_level`, `max_level`, `measurement_type`, `laterality`, `is_live`, `is_sport_specific`

Werden von v3 nicht mehr gelesen und nach dem Umstieg entfernt:
- `exercise_blocks`
- `core_type`, `mobility_type`, `exercise_type`
- `dominant_region`, `movement_pattern`
- Kategorie als Logik (`category_id` bleibt für die Anzeige)

### 4.2 Lastklasse: abgeleitet, keine eigene Spalte

Die Lastklasse wird **zur Laufzeit** aus Equipment und Tag berechnet. Gilt für eine Übung „eines der Geräte reicht“, zählt die höchste Klasse unter den Geräten, die der Nutzer an dem Tag zur Verfügung hat.

| Klasse | Equipment |
|---|---|
| 3 | barbell, trap_bar, machines, cable_machine, sled, squat_rack |
| 2 | dumbbell, kettlebell, landmine, plate, medicine_ball, weight_belt |
| 1 | resistance_band, ohne Gerät, Hilfsgeräte (Bank, Box, Stange …) |

Die Zuordnung steht als Konstante im Code, neben `LOAD_EQUIPMENT_SLUGS`.

### 4.3 Prioritäten

```
sport_priorities (
  id uuid pk,
  athletic_group text null,      -- eine der 7 Gruppen
  sport_id uuid null references sports,
  dimension text not null,        -- plyo_direction | accessory_focus | strength_plane | core_plane | conditioning_format | sprint_type
  key text not null,
  weight smallint not null check (weight between 0 and 3),
  check ((athletic_group is null) <> (sport_id is null)),
  unique nulls not distinct (athletic_group, sport_id, dimension, key)
)
```
- Auflösung: Ein Sport-Eintrag gewinnt gegen den Gruppen-Eintrag desselben (dimension, key).
- Fehlt ein Gruppen-Eintrag, gilt `general`.
- Fehlt auch der, gilt Gewicht 1.
- Ersetzt `sport_plane_weights` und `sport_conditioning_weights`. Deren 4-Gruppen-Werte werden beim Seed auf die 7 Gruppen umgelegt.
- Seed-Werte: siehe Konzeptseite (Plyo-Richtungen aus Notion, Accessory-Tabelle aus Review).
- `sport_required_regions` liefert den Startwert für die Nacken-Ausnahmen.

### 4.4 Datencheck

Läuft als Test gegen die lokale DB nach `db reset` und als SQL-Check-Skript vor jedem Prod-Push. Geprüft wird pro aktiver Übung:
- mindestens eine Rolle
- `kraft` ⇒ `strength_pattern`
- `accessory` ⇒ `focus`
- `plyo` ⇒ `plyo_direction` und `plyo_slot`
- `heavy_ok` ⇒ `kraft`
- für jede (Rolle → Block, Messart) eine Dosierungsregel

Zusätzlich muss jeder Prioritäten-Schlüssel mit Gewicht > 0 in jeder Gruppe mindestens N=3 Übungen haben. Das ist eine Warnung, kein Fehler, und landet auf der Drehliste.

## 5. Ablauf

```
Profil laden → Katalog filtern (is_live, Verletzung, Sport-Gate)
→ Wochenaufbau (v2, unverändert)
→ Blockliste je Trainingstag (v2 composeWeek, unverändert)
→ Slots erzeugen: 4 Wochen × Tage × Blöcke × Muster/Richtung/Thema
→ Kontingente verteilen
→ Auswahl je Slot (A-Block = Woche 1+2, B-Block = Woche 3+4)
→ Dosierung + Last (v2, unverändert; Woche 4 im Modus reduced+)
→ Speed/Kondition/Mobility je Woche
→ Speichern (4 Wochen)
```

### 5.1 Slots und Kontingente

- Ein **Slot** ist zum Beispiel `{woche-block: A, tag: Mo, block: plyo, richtung: ?}` oder `{block: accessory, thema: ?}`.
- Kraft-Slots haben ihr Muster aus `composeWeek`.
- **Hinge und Knie gehören in jeden Plan (Änderung 16.12.).** `composeWeek` ergibt pro Woche oft 2:3. Block B tauscht darum Hinge↔Knie in Unterkörper-Blöcken mit genau einem Muster, vom häufigeren zum selteneren, `ceil(Differenz/2)` Blöcke, Tage aufsteigend. Normale zuerst; einen schweren nur, wenn A ein Muster ganz fehlt (sonst bleibt der schwere Slot über alle 4 Wochen gleich). Titel und Unterzeile der B-Sessions nennen das getauschte Muster. Die Plan-Prüfung meldet Unterkörper-Kraft ohne Hinge oder ohne Knie (außer das Muster ist mangels Kandidaten gestrichen). Power Clean und Power Snatch sind nur noch Power und zählen nicht als Hinge.
- Plyo- und Accessory-Slots bekommen Richtung bzw. Thema aus den Kontingenten.

**Kontingente** (je Dimension, über alle Slots des Plans):
1. Gewichte der Schlüssel aus `sport_priorities`.
2. Jeder Schlüssel mit Gewicht ≥ 1 bekommt 1 Slot. Gibt es weniger Slots als solche Schlüssel, bekommen die höchsten Gewichte den Vorrang.
3. Die restlichen Slots werden proportional zu den Gewichten verteilt (Hare-Niemeyer).
4. Verteilung auf A/B und die Tage: jeder Schlüssel möglichst gleichmäßig auf A und B, am selben Tag nicht zweimal, an Nachbartagen nicht derselbe Schlüssel, falls vermeidbar.
5. Hat ein Schlüssel für den Nutzer heute keine Kandidaten (Equipment, Level), geht sein Slot an den nächstbesten Schlüssel. Das wird in den Notes festgehalten.

Weil A und B je 2 Wochen gelten, wird über **die Slots eines A-Blocks plus eines B-Blocks** verteilt (2 Wochenvorlagen), nicht über 4 Wochen einzeln.

### 5.2 Auswahl je Slot

1. **Kandidaten:**
   - Rolle passt, Muster/Richtung/Thema passt
   - `is_live`, Ort und Equipment des Tages, `min_level ≤ Level ≤ max_level` bzw. `role_max_level`
   - Verletzung, Sport-Gate
   - im schweren Slot nur `heavy_ok`; ohne `light_only` im schweren Slot
2. **Punktwert** (die Konstanten sind tunbar und liegen in einer Datei):
   - Lastklasse: Klasse 2 und 3 bekommen gleich `+30`. Klasse 1 bekommt `−15`, wenn für den Slot heute eine Übung der Klasse 2 oder 3 verfügbar ist, sonst ebenfalls `+30`. So schlägt die Beinpresse nicht automatisch den Bulgarian Split Squat mit Kurzhanteln (Änderung 15.12.).
   - Neuheit:
     - schon in dieser Wochenvorlage (auch als Variante, `exerciseFamily`): ausgeschlossen, solange Alternativen da sind
     - im A-Block bereits verwendet, wenn B gewählt wird: `−25`
     - im letzten Plan an derselben Stelle: `−10`, bei schnellem Neu-Generieren `−40` (siehe 5.2a)
   - Sport-Präferenz (`exercise_sport_groups`): `+10`
   - Ebenen-Fokus: `+15`, wenn die Ebene der Übung dem Ebenen-Ziel des Slots entspricht (Kontingent `strength_plane`)
   - Level-Nähe: `+5`, wenn `min_level` im oberen Drittel unter dem Nutzer-Level liegt
   - Zu leicht (Kraft-Slots, Leonardo 16.12.): `−20`, wenn `min_level` unter einem Drittel des Nutzer-Levels liegt und der Slot eine Kandidatin mit `min_level` ≥ Level/3 hat
   - Schwerer Slot: zusätzlich `+intensity_score × 3`
3. **Gleichstand:** Rotation mit Startwert `hash(user_id, plan_count, slot_key)`.
4. **Begründung** speichern, z. B. `"hinge · Klasse 2 (Kurzhantel) · neu im Block B"`. Sie landet in `workout_plan_session_block_exercises.selection_reason` (text).

Der schwere Slot wird einmal pro Plan je Muster gewählt und gilt in A und B.

### 5.2a Neu generieren

„Gleiche Eingaben ergeben denselben Plan“ schließt die Plan-Nummer ein. Jedes Neu-Generieren legt einen neuen Plan an, damit ändern sich Startwert und Neuheits-Abzug. Das ist für Tests und Fehlersuche gedacht, nicht als Nutzer-Erlebnis.

Ein **schnelles Neu-Generieren** liegt vor, wenn der vorige Plan jünger als 7 Tage ist **oder** noch keine abgeschlossene Session hat. Es gilt als „ich will etwas anderes“:
- Übungen, die im vorigen Plan an derselben Stelle standen, bekommen `−40` statt `−10`. Damit wechseln die normalen Slots, sofern es Alternativen gibt.
- Der schwere Slot wechselt ebenfalls, wenn es mindestens 2 `heavy_ok`-Kandidaten gibt. Sonst bleibt er.
- Kontingente (Richtungen, Themen) bleiben gleich, weil sie aus der Sportgruppe kommen.

Ein **regulärer neuer Plan** (nach Ablauf oder später als 7 Tage mit abgeschlossenen Sessions) behält den kleinen Abzug `−10`. Eine gute Hauptübung darf dann weiterlaufen, damit die Progression nicht abreißt.

Test: Zwei aufeinanderfolgende schnelle Generierungen für dasselbe Profil unterscheiden sich in jedem Slot mit ≥ 2 Kandidaten.

### 5.3 Rahmen

- **Warm-up:**
  - 2–3 `warmup_mobility` passend zu den Regionen der Tagesblöcke (wie v2 `sessionPrepRegions`)
  - dann 1 `aktivierung` (Unterkörper-Tag: Hüfte/Gesäß, Oberkörper-Tag: Schulterblatt)
  - dann 1 `mini_dosis` an Tagen mit Plyo oder Unterkörper-Kraft (Regel aus v2)
  - Reihenfolge fest, maximal 30 s Halten (Regel aus v2)
- **Cool-down:** 2–4 `cooldown`, höchstens eine dynamische Übung, und die zuerst (Regel aus v2).
- Rahmen-Übungen rotieren je Woche-Block A/B über denselben Punktwert. Eine Lastklasse gibt es hier nicht.

### 5.4 Speed, Kondition, Mobility

- Gleiche Struktur wie v2, aber die Auswahl läuft über denselben Punktwert und dieselbe Rotation, nicht mehr „leichteste Übung zuerst“.
- **Hauptsprint:** Schlüssel aus `sprint_type`-Prioritäten. Distanz nach Sprint-Typ: Antritt 10–20 m, Max-Speed fliegend 20–30 m.
- **Kondition:** Das Format kommt aus der Dimension `conditioning_format` statt aus `sport_conditioning_weights`.

### 5.5 Deload

Woche 4 nutzt die Übungen von Woche 3. Die Dosierung läuft im Modus `deload`, einem neuen `DosingMode` neben `normal` und `reduced` (Änderung 15.12.):
- **Sätze:** ab 4 Sätzen `ceil(sets × 0,65)`, bei 2–3 Sätzen `sets − 1`, 1 Satz bleibt 1. Beispiele: 5 → 4, 4 → 3, 3 → 2, 2 → 1.
- **Gewicht:** 10 % unter dem Woche-3-Wert, gerundet auf die übliche Stufe (2,5 kg). Wird die Session später geöffnet, gilt dasselbe auf den dann aktuellen Wert (letzter Log aus Woche 3).
- Wiederholungen, Sekunden und Pausen bleiben gleich.

### 5.6 Power-Block: plyometric und ballistic (Änderung 16.12.)

Der Block `plyo` heißt in der App „Power“. Intern bleiben Block-Slug und Rolle `plyo`. Er enthält zwei Qualitäten, die die neue Spalte `exercises.power_type` (Enum `power_type`: `plyometric`, `ballistic`) unterscheidet:
- **plyometric:** reaktiver Bodenkontakt, Dehnungs-Verkürzungs-Zyklus, meist Körpergewicht. Die Last wird nicht projiziert. Landungs-/Stick-Übungen (`plyo_slot = landing`) zählen dazu.
- **ballistic:** Last oder Körper wird maximal beschleunigt und projiziert bzw. losgelassen, ohne bremsende Endphase. Beispiele: Cleans, Snatches, Jerks, Swings, Medizinball-Würfe, Sprünge mit Last mit Fokus auf die Beschleunigung. Die `explosive_cable_*`-Gruppe und `landmine_switch_punch` sind „weiches“ ballistic (Schnellkraft ohne echte Projektion). Treibt `power_type` später Geschwindigkeits- oder Lastvorgaben, muss diese Gruppe neu betrachtet werden.

Regeln:
- `plyo` ⇒ `power_type` (Datencheck).
- Power Clean, Power Snatch, Push Jerk, Barbell Clean and Press und die Swings bekommen zusätzlich die Rolle `plyo`. Sie bleiben `kraft` bzw. `heavy_ok`. Die Dedupe über die Wochenvorlage verhindert, dass sie in einer Woche doppelt vorkommen.
- Neue Prioritäts-Dimension `power_type` (Schlüssel `plyometric`, `ballistic`). Seed je Gruppe (plyometric : ballistic): sprint_field 2:2, jump_court 2:1, racket_throw 1:2, combat_striking 2:3, combat_grappling 1:2, combat_hybrid 1:2, general 2:2.
- Plyo-Slots tragen `power_type` als **festes** Kontingent: Es filtert die Kandidaten, mit Rückfall wie in 5.1 Punkt 5.
- `plyo_direction` wird zum **weichen** Kontingent wie `strength_plane`: Die Verteilung bleibt gleich, aber nur als Bonus `+15` (Richtungs-Ziel) im Punktwert, kein Filter mehr.
- In Slots mit Schlüssel `plyometric` zählt die Lastklasse nicht, alle Kandidaten bekommen gleich viel. Der Reiz ist das Körpergewicht, eine Last-Option soll nicht automatisch gewinnen.
- Säule unten/oben: Übungen der Kategorie `strength` mit Rolle `plyo` zählen als Unterkörper-Power.
- **Last im Power-Block (Leonardo 16.12.):**
  - Übungen mit Langhantel, Kurzhantel, Kettlebell oder Landmine bekommen eine kg-Vorgabe, nur power_type `ballistic` (die geladenen Lifts). Medball, Platte, Kabel und Körpergewicht bekommen keine; plyometric mit Last (z. B. Drop Catches) bleibt ohne Last-Zeile.
  - Die Last muss explosiv-tauglich sein, nicht die Kraft-Last:
    - Basis ist das geschätzte 1RM, aus dem letzten Satz derselben Übung oder dem Assessment-1RM.
    - Davon gilt im Power-Block `POWER_LOAD_FACTOR = 0,6`. Ein „Reps + 2“-Wert aus der Kraft-Formel gilt hier nicht.
    - Stammt der letzte Satz aus einem Power-Block, wird sein Gewicht übernommen. So wächst die Last mit dem Log, statt mit jedem Zyklus zu schrumpfen.
    - Ohne Log und ohne 1RM gibt es einen Hinweis, keine Zahl.
  - Das gilt nur in v3-Plänen, v2 bleibt unverändert. Der Deload (−10 %) greift wie in den anderen Blöcken.
  - Level-Gate: Für Kraft-Übungen mit Rolle `plyo` gilt auch im Power-Block das Kraft-Level.
- Folgepunkt, nicht Teil dieser Änderung: Einsteiger sowie Knie- und Sprunggelenk-Constraints verschieben die Gewichtung Richtung ballistic. Das gehört in die Belastungs- und Constraint-Logik, nicht in den Sport-Seed.

## 6. Persistenz und App

Heute: `workout_plan_sessions` ist **eine** Wochenvorlage; `save-plan` kopiert sie auf die Termine (aktuelle Restwoche + 4 Wochen).

v3:
- `workout_plan_sessions.week_index smallint not null default 1` (1–4). Unique wird `(plan_id, day_of_week, week_index, session_type)`.
- `save-plan` schreibt 4 Vorlagen. Jede datierte Session zeigt auf die Vorlage ihrer Woche. Die Restwoche vor dem Planstart nutzt Woche 1.
- `selection_reason` an `workout_plan_session_block_exercises` und an `workout_session_block_exercises`.
- **App:** `use-plan-query` lädt `workout_plan_sessions`. Wo die Vorlage angezeigt wird (Plan-Übersicht, flexible Fenster), muss nach `week_index` der aktuellen Woche gefiltert werden. Die datierten Sessions sind unverändert. Für die App braucht es ein OTA, Rückwärtskompatibilität über `default 1`.
- **Migrationen für laufende Pläne**, z. B. Übungs-Ersetzungen: Die Zeilen aller `week_index` sind betroffen. Bestehende Migrations-Muster funktionieren weiter, weil sie über `plan_id`/Status filtern.
- **Swap** (jemp-api): Die Kandidaten kommen über Rollen + Muster/Richtung/Thema + Lastklasse. Es gilt dieselbe Filterfunktion wie im Generator (gemeinsames Modul, wie heute).
- **Dosierungs-Route:** Sie liest den Modus aus dem Snapshot. `deload` muss sie kennen.

## 7. Wiederverwendet aus v2

`week-layout.ts` und `composition.ts` (Blockliste), `dosing.ts`/`apply-dosing.ts` (+ Modus deload), `load.ts`, `injury-constraints.ts`, `exercise-filter.ts` (Ort/Equipment/Level/Sport-Gate), `week-variation.ts` (`exerciseFamily`), Rahmen-Regeln aus `frame-mobility.ts`.

Neu unter `plan-generation/v3/`:
- `slots.ts`: Slots aus der Blockliste
- `quota.ts`: Kontingente, Verteilung auf A/B und Tage
- `score.ts`: Punktwert + Rotation + Begründung
- `select.ts`: Auswahl je Slot
- `frame.ts`: Warm-up/Cool-down
- `prebuilt.ts`: Speed/Kondition/Mobility
- `prepare-v3.ts`: IO, Orchestrierung

Der Workflow bekommt eine dritte Weiche. Die Activity `runSessionPhasesCD` entfällt für v3, die ganze Woche entsteht in der Prepare-Activity.

## 8. Migration der Übungsdaten

Die Rollen werden automatisch aus den heutigen Feldern vorbelegt:

| Rolle | Herkunft |
|---|---|
| `kraft` | Kategorie strength, `strength_pattern` gesetzt, Tag primary/secondary |
| `heavy_ok` | `kraft`, sagittal, Intensität ≥ 5, Tag primary |
| `accessory` + `focus` | Tag accessory, kein Muster. Fokus aus der Region: hamstring→hamstring, groin→leiste, hip→huefte, calf→wade, ankle→fuss, neck→nacken, forearm→griff, shoulder→schulter. Wall Sit→knie. |
| `kuer` | Region bicep/tricep/forearm/shoulder, kein Muster |
| `aktivierung` | Kategorie strength mit Tag warmup; Band Pull-Apart, Face Pull |
| `warmup_mobility` | Mobility, Tag warmup, nicht loaded |
| `mini_dosis` | heutiges `isCnsMicroDoseExercise` |
| `cooldown` | Mobility, Tag cooldown |
| `plyo` | `plyo_slot` gesetzt, Intensität ≥ 3 |
| `core` | `core_type` gesetzt |
| `sprint` / `cod` / `kondition` / `mobility_main` | `sprint_type` / Kategorie cod / heutiges `isConditioningExercise` / Mobility loaded oder dynamisch ≥ 3 |

`role_max_level.kraft` übernimmt die heutigen Deckel (Bodyweight Squat 30, Split Squat 40 …). `max_level` geht dafür auf 100.

Alle Übungen, bei denen die Ableitung unsicher ist, kommen auf eine Prüfliste, die Leonardo vor dem Umstieg durchgeht. Unsicher heißt: keine Rolle, mehr als 3 Rollen, Accessory ohne Fokus oder Fokus nur aus dem Region-Fallback.

## 9. Tests und Vergleich

- **Unit-Tests:** Kontingent-Verteilung (min-1, Hare-Niemeyer, A/B-Spreizung), Punktwert, Lastklasse, Deload-Dosierung, Rahmen-Reihenfolge, Datencheck.
- **Eigenschafts-Tests über alle Debug-Profile:**
  - kein leerer Pflicht-Slot
  - kein Schlüssel mit Gewicht ≥ 1 ohne Slot (sofern Kandidaten da)
  - keine Übung doppelt in einer Wochenvorlage
  - schwerer Slot in A und B gleich
  - Woche 4 = Woche 3 bei den Übungen
- **Vergleichsseite:** Das Debug-Skript erzeugt für jedes Profil v2 und v3 nebeneinander, mit Begründungen, als HTML. Die Seite ist die Abnahme vor dem Umschalten.
- **Bestimmtheit:** Zwei Läufe mit gleicher Eingabe ergeben denselben Plan.

## 10. Umstieg

1. Katalog-Lücken drehen (parallel).
2. Migration: Felder, `sport_priorities` + Seed, Rollen-Vorbelegung, Prüfliste.
3. v3-Module + Tests.
4. Persistenz (`week_index`, `selection_reason`), App-Anpassung (OTA), Swap und Dosierungs-Route.
5. Vergleichsseite, Abnahme.
6. Schalter: `user_profiles.generator_version` (Default v2). Erst Leonardo auf Staging, dann neue Pläne auf Prod.
7. Danach v1, v2 und die Altfelder entfernen (eigene Migration).

Laufende Pläne bleiben unverändert. v3 greift beim nächsten neu erzeugten Plan.

## 11. Dem Umsetzer überlassen

- Genaue Distanzen und Sätze im Speed-Hauptteil je Sprint-Typ (Startwerte siehe 5.4)
- Feintuning der Punktwert-Konstanten anhand der Vergleichsseite
- Wie die Begründung in der App angezeigt wird (nicht Teil von v3.0)
