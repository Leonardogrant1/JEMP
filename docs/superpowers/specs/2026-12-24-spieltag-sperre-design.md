# Spieltag-Sperre und Tag-Vorschau — Design (Stand 24.12., Rev. 2)

## Warum
Ein 15-jähriger Basketballer (Belastung hoch, Spiele Sa+So) wählte Mo+Sa und bekam
eine einzige Session pro Woche. Er generierte dreimal neu und kündigte. Die Ursache:
Der Generator zählt Spieltage mit, wenn er festlegt, wie viele Sessions es werden.
Danach streicht er sie und gibt überzählige Tage „von hinten“ frei. Der Nutzer
erfährt davon nichts. Der Chat versprach an Spieltagen sogar „eine kurze Einheit“.

**Ziel:** Kein gewählter Tag wird mehr still gestrichen. Was der Picker als genutzt
zeigt, plant der Generator genau so.

## Fachliche Regeln (Leonardo, 24.12.)
- **Spiel- und Turniertage: kein Training.** Das Spiel ist die Hauptbelastung des Tages,
  die Aktivierung übernimmt das Aufwärmen der Mannschaft. Im Picker sind diese Tage grau
  mit Schloss und zählen nicht für die Mindestanzahl.
- **Minimum nach Belastung:** Bei hoher Belastung reicht 1 Athletik-Tag, sonst sind es mindestens 2.
- **Kein freier Tag:** Haben alle 7 Tage ein Spiel, entsteht kein Plan. Der Coach erklärt das und führt zurück zur Sport-Woche.
- **Belastungs-Limit vorher nennen.** Der Coach nennt die maximale Anzahl Tage, und der
  Picker lässt nicht mehr auswählen.
- **Generator, Punkt 1:** `allocateDays` nimmt zuerst die Spiel- und Turniertage heraus
  und berechnet erst dann die Zahl der Sessions.
- **Generator, Punkt 2:** Findet ein Sprint- oder Konditionstag keinen erlaubten Tag, wird
  daraus eine normale Session, wenn das Limit es zulässt. Sonst ist der Tag überzählig.
  Leer reservierte Tage gibt es nicht mehr.
- **Generator, Punkt 3:** Überzählige Tage werden nach ihrer Lage gestrichen, nicht von
  hinten. Zuerst fällt MD-1 weg, dann Tage direkt neben einer anderen Session, dann MD-2
  (Reihenfolge von Leonardo am 24.12. so festgelegt).
  Das ist eine allgemeine Regel ohne Sonderfälle je Sportart.
- **Eine Quelle:** Der Generator bietet eine Vorschau-Funktion.
  - Eingabe: gewählte Tage, Sport-Woche mit den Spieltagen, Belastung und Säulen-Stufen.
  - Ausgabe: die genutzten Tage mit ihrer Art (Kraft, Sprint, Kondition) und die
    gestrichenen Tage mit Grund.
  - Picker und Chat-Coach nutzen diese Funktion, statt die Logik nachzubauen.

## Ansätze für die Vorschau
| Weg | Vorteil | Nachteil |
|---|---|---|
| **Geteilter Code (gewählt)** | Eine Datei, Worker und App rufen dieselbe Funktion auf. Der Picker reagiert sofort, eine Regeländerung kommt per OTA. | Die Datei darf nichts importieren, was nicht im Handy läuft. |
| Endpoint in der jemp-api | Die Regeln liegen nur auf dem Server. | Jeder Tipp braucht Netz und hat Latenz, offline geht nichts, ein weiterer Deploy kommt dazu. |
| App-Kopie mit Paritätstest (Rev. 1) | Kein Umbau im Worker | Zwei Quellen, deshalb von Leonardo verworfen |

Leonardo hat den geteilten Code am 24.12. bestätigt. Geteilt wird nur die Entscheidung
über die Tage. Alles andere bleibt im Worker.

## Design
**Neue Datei `externals/jemp-temporal-worker/src/plan-generation/day-plan.ts`**
- Sie hat keinen einzigen Import. Docker kopiert nur den Worker-Ordner. Die App importiert
  die Datei über `@/externals/...`: Die App-tsconfig schließt `externals` bereits ein,
  und Metro blockiert den Pfad nicht.
- Sie enthält:
  - die Typen `DayPlanInput`, `DayPlan`, `PillarLevels` und `DayPlanSession`
  - die Konstanten `WORKOUT_DAY_CAP = {low:5, medium:3, high:2}` und `MIN_WORKOUT_DAYS = 2`
  - die Funktionen:
    - `effectiveSpeedLevel`
    - `allocateDays`: nimmt die Spieltage zuerst heraus
    - `assignDays`: platziert Sprint und Kondition, wandelt um und streicht nach Lage
    - `planDays`: `allocateDays` und `assignDays` zusammen
    - `maxUsableDays`: die größte Zahl an Tagen, bei der nichts gestrichen wird.
      Sie probiert alle höchstens 127 Kombinationen der Nicht-Spieltage durch.

**Worker**
- `week-layout.ts` re-exportiert die Typen und Funktionen.
- `placeWeek` übernimmt die Tage aus `assignDays`. `pool.pop()` entfällt.
- Ab Heavy-Lower bleibt alles im Worker: Finisher, Mobility, MD-Dosis, `composeWeek`
  und die Übungsauswahl.
- Die Änderung gilt für v2 und v3.

**App**
- `lib/week-allocation.ts` wird zur dünnen Hülle um `day-plan`, ohne den Vermerk „SYNC MIRROR“.
- `maxWorkoutDays` kommt aus `WORKOUT_DAY_CAP`.
- `validateWorkoutDays` nutzt `planDays` und `maxUsableDays` und meldet `too_few`,
  `too_many`, `locked_day` oder `dropped`.
- Im Picker sind Spieltage gesperrt und tragen ein Schloss. Es gibt eine harte Obergrenze
  und neue Coach-Texte.
- Sind die gespeicherten Tage ungültig, fragt der Plan-Chat sie neu ab. Der Direktstart
  prüft die Tage ebenfalls.

## Entscheidungen von Claude (zum Prüfen)
- **„Andere Session“** heißt: eine andere Athletik-Session der Woche. Vereinstraining zählt
  nicht. Nur so ergibt sich Leonardos Erwartung für den 15-Jährigen (Mo, Di, Do → Di fällt).
  Spiele zählen über MD-1 und MD-2.
- **Rangfolge beim Streichen:** MD-1, dann direkt neben einer Session, dann MD-2, dann
  der Rest.
  - Bei Gleichstand fällt zuerst der Tag mit mehr Nachbar-Sessions, dann der kürzere,
    dann der spätere Wochentag.
  - Diese Reihenfolge dient nur dazu, dass das Ergebnis immer gleich ausfällt. Fachlich
    bedeutet sie nichts.
  - Nach jedem Strich wird neu bewertet.
- **Gestrichen werden nur Kraft-Kandidaten.** Ein platzierter Sprint- oder Konditionstag bleibt.
- **Minimum im Generator:** Der Tausch Kraft gegen Sprint bei Stufe 3 bleibt bei mindestens
  2 Kraft-Sessions. Das Minimum von 1 gilt nur für Picker und Prüfung.
- **Weniger Tage ohne Spiel als das Minimum:** Der Generator baut weiterhin, was geht. Der Picker
  lässt eine solche Auswahl nicht zu (`too_few`).
- **Belastungsprofil (Leonardo, 24.12.):** Die Einstufung der App gilt auch im Generator.
  `computeLoadProfile` in `day-plan.ts` ist die einzige Berechnung (≤ 4 niedrig, ≤ 10 mittel, sonst hoch).
  Laufende Pläne bleiben unverändert, die Einstufung wirkt nur beim Erstellen eines Plans.
- **Klassischer Wizard und altes Onboarding:** Sie werden nur so angepasst, dass sie
  kompilieren. Das Flag steht seit dem 20.12. auf 100 % Chat.
- **Text `workout_marks_short`:** Er versprach eine „kurze Einheit“ und fällt ersatzlos weg.

## Nicht-Ziele
- B, also die Erklärung im Plan, kommt später.
- Übungsauswahl, Dosierung und Zeit-Kürzen bleiben unverändert.

## Abnahme
- Tests für die beiden Beispiele: der 15-Jährige und der Sprint-Fokus mit Wochenend-Spielen.
- Ein Paritätstest zeigt: Der Worker plant genau die Tage, die `planDays` als genutzt meldet.
- Vorher/Nachher auf Prod-Profilen:
  - nur lesend
  - Export im Scratchpad, danach gelöscht
  - Bericht ohne personenbezogene Daten
- Keine Commits, kein Prod-Deploy und kein OTA ohne Freigabe. Die Prod-DB wird nur gelesen.
