# Active Session als Workout-Logger — Design

Stand: 01.12.2026 · Branch: `feat/newActiveSessionScreen` · Status: Entwurf, wartet auf Freigabe

## 1. Absicht

Die aktive Session zeigt heute eine Übung nach der anderen (`app/active-session/[id].tsx`).
Das hat zwei Probleme, die der Auftraggeber benannt hat:

- **Kein Überblick.** Man sieht das Ende der Einheit nicht.
- **Anfällig für Hänger.** Der Ablauf hängt an einem gespeicherten Zustand
  »aktuelle Übung, aktueller Satz« (`exerciseIdx`, `currentSet`) samt Übergangs-Animationen
  und Overlays. Gerät dieser Zustand durcheinander, bleiben Nutzer stecken
  (siehe Satz-Tabellen-Bug vom 19.11.).

Ziel ist ein Screen nach dem bewährten Muster von Workout-Loggern (Vorbild: FitFolio):
die ganze Einheit als Liste auf einer Seite, ein Start-Knopf, Sätze werden direkt in der
aufgeklappten Übung abgehakt, Reihenfolge frei.

## 2. Ziele, Nicht-Ziele, Anti-Ziele

**Ziele**

- Alle Blöcke und Übungen der Einheit auf einer scrollbaren Seite.
- Blöcke sind klar unterscheidbar: Man erkennt sofort, was Warm-up, Plyo, Kraft usw. ist.
- Fortschritt ergibt sich ausschließlich aus den geloggten Sätzen. Es gibt keinen
  gespeicherten Ablauf-Index mehr.
- Sätze in beliebiger Reihenfolge loggen, korrigieren und wieder abwählen.
- Gewicht und Wiederholungen über ein eigenes Ziffernfeld-Sheet, nie über die System-Tastatur.

**Nicht-Ziele**

- Die Session-Detailseite (`app/session/[id].tsx`) bleibt unverändert (Vorschau plus Tausch).
- Keine Änderung am DB-Schema.
- Übungen hinzufügen, Notizen pro Übung, Pause pro Satz editieren, Muskel-Figur im Kopf
  (alles bei FitFolio vorhanden, hier bewusst weggelassen — der Plan gibt die Einheit vor).
- Sätze werden weiterhin erst beim Beenden hochgeladen (wie heute).

**Anti-Ziele**

- Ein Zustand, aus dem man nicht mehr herauskommt (blockierendes Overlay, Knopf ohne Wirkung).
- Eine Seite, die durch die System-Tastatur springt.
- Fortschritt, der an einer zweiten Stelle neben den geloggten Sätzen gespeichert wird.

## 3. Ansätze

| | Ansatz | Dafür | Dagegen |
|---|---|---|---|
| A | Liste + eigene Seite pro Übung | Platz für Video, kurze Liste | ein Tipp mehr, nicht »alles auf einer Seite« |
| **B** | **Zeilen klappen auf, Sätze in der Liste** | alles auf einer Seite, bewährtes Muster | lange Seite, Eingabe in Scroll-Liste heikel |
| C | Liste + Sheet pro Übung | Liste bleibt im Hintergrund | zu eng für Timer- und Intervall-Übungen |

**Gewählt: B** (Entscheidung des Auftraggebers, Vorbild FitFolio). Die beiden Nachteile werden
durch die Bauweise entschärft: Warm-up/Cooldown/Mobility sind reine Haken-Zeilen, es ist immer
nur eine Übung aufgeklappt, und die Eingabe läuft über ein Sheet mit eigenem Ziffernfeld.

## 4. Der Screen

```
⌄  Beintag – Kniebeuge          [Start]
 Dauer 00:00    Volumen 0 kg    Sätze 0/24
 ─────────────────────────────────────────
 WARM-UP                            0/4
 ☐ [▣] World's Greatest Stretch  2×6
 ☐ [▣] Glute Bridge              2×10

 PLYO · Sprungkraft                 0/2
 ◯ [▣] Box Jump                  3×4    ⋮ ›

 KRAFT · Unterkörper                1/3
 ◐ [▣] Back Squat                       ⋮ ⌄
        Letztes Mal: 80 kg × 5 · Vorschlag: 82,5 kg
        ◉  [ 80 kg ]  [ 5 ]
        ◯  [ 80 kg ]  [ 5 ]
        ◯  [ 80 kg ]  [ 5 ]
        Pause 2:00                 + Satz
 ✓ [▣] Romanian Deadlift         3/3    ⋮ ›
 ─────────────────────────────────────────
 ▓▓▓▓▓▓░░░░  Pause 1:12      +15 s  Überspringen
```

### 4.1 Kopf

- Links Chevron-nach-unten: verlässt den Screen. Der Stand bleibt erhalten (persistierter Store).
- Mitte: Name der Session, einzeilig gekürzt.
- Rechts: **Start**, nach dem Start **Beenden**.
- Darunter drei Kennzahlen: **Dauer** (läuft ab Start), **Volumen** (Summe Gewicht × Wdh. der
  geloggten Sätze, nur bei Lasttyp mit Einheit), **Sätze** (geloggt / geplant, über alle
  Übungen mit Satz-Tabelle).

### 4.2 Blöcke

Jeder Block ist eine eigene, optisch abgesetzte Gruppe:

- Überschrift mit Blockname über `blockTypeLabelKey` (deckt die Plyo-Varianten ab),
  bei Inhalts-Blöcken (`isContentBlock`) zusätzlich Fokus-Kategorie mit Icon
  (`CATEGORY_SVG_ICONS`), rechts ein Zähler »fertige Übungen / Übungen«.
- Deutlicher Abstand zwischen den Blöcken. Warm-up und Cooldown wirken zurückgenommen
  (gedämpfte Überschrift), Inhalts-Blöcke tragen die Akzentfarbe.
- Die genaue Optik (Karte pro Block, Farbleiste, nur Überschrift) wird am Gerät entschieden;
  Vorgabe ist allein: auf einen Blick unterscheidbar, auch beim schnellen Scrollen.

### 4.3 Übungszeile

- Status links: leer / teilweise / fertig (alle geplanten Sätze geloggt).
- Thumbnail: Tipp öffnet die bestehende Übungsseite `/exercise/[id]` (Video, Erklärung).
- Name, darunter die Verschreibung in Kurzform (Sätze × Wdh., Intervall, Distanz —
  dieselben Helfer wie auf der Detailseite).
- `⋮`: Übung tauschen, mit denselben Regeln wie auf der Detailseite
  (`isSwappableBlock`, `swapExerciseUrl`, `hasLoggedSets`).
- Tipp auf Zeile oder Chevron klappt auf. Es ist immer höchstens eine Übung offen;
  Aufklappen einer anderen schließt die bisherige.

### 4.4 Haken-Zeilen (Warm-up, Cooldown, Mobility-Block)

Übungen in Blöcken `warmup`, `cooldown` und `mobility` haben keine Satz-Tabelle, sondern
einen einzelnen Haken. Die Verschreibung steht als Text daneben.

Abhaken loggt alle geplanten Sätze mit den Zielwerten (Wdh. bzw. Dauer, bei einseitigen
Übungen beide Seiten). Erneutes Tippen entfernt sie wieder. So bleiben Zusammenfassung und
Historie konsistent, ohne dass jemand 2×6 Dehnungen einzeln einträgt.
Ausnahme: Übungen auf Zeit (`isDurationMode`) in diesen Blöcken lassen sich zusätzlich
aufklappen und zeigen dann die Dauer-Zeilen aus 4.5 mit Timer in der Zeile. Der Haken
in der Übungszeile bleibt als Abkürzung für »alles erledigt«.

### 4.5 Satz-Tabelle (aufgeklappte Übung)

Über der Tabelle eine Zeile »Letztes Mal« und, falls vorhanden, der Progressions-Vorschlag
(`usePreviousExerciseSetsQuery`, `calculateProgression` — wie heute, nur für die offene Übung).

Eine Zeile pro geplantem Satz (`plannedSetCount`). Varianten:

| Übungstyp | Zeile |
|---|---|
| Wdh. mit Last | Kreis · Gewicht · Wdh. |
| Wdh. ohne Last | Kreis · Wdh. |
| Einseitig | zwei Hälften L / R, je eigener Kreis und eigene Werte |
| Dauer (`isDurationMode`) | Kreis · Zielzeit · Play-Knopf. Die Zeile ist ein normaler, abhakbarer Satz: Tipp auf den Kreis loggt die Zielzeit ohne Timer. Play lässt den Timer in der Zeile bis zur Zielzeit laufen und hakt dann von selbst ab; vorher stoppen loggt die gelaufene Zeit. In beiden Fällen startet danach sofort die Pause |
| Intervall (`intervalPrescription`) | wie Dauer, eine Zeile pro Runde |
| Distanz (`distancePrescription`) | Kreis · »20 m« |

Verhalten:

- Werte sind vorbelegt. Gewicht: letzter geloggter Satz dieser Übung in dieser Session →
  letztes Mal → Zielwert (wie heute). Lasttyp `rpe`: kein Gewicht vorbelegen (der Zielwert
  ist dort eine RPE-Zahl, kein Gewicht); `percent_1rm` und `bodyweight` wie heute in `LoadSet`.
- Wiederholungen: letzter geloggter Satz dieser Session → letztes Mal → Zielwert.
  Bei einer Spanne (z. B. 6–8) gilt die Untergrenze (Entscheidung des Auftraggebers).
  Der Nutzer korrigiert nur, wenn es abweicht. AMRAP-Sätze haben keinen Vorgabewert: Tipp auf den Kreis öffnet zuerst das
  Ziffernfeld, geloggt wird erst mit eingetragener Zahl.
- Distanz-Zeilen und Haken schreiben dieselben Felder wie heute (Sprints als Wiederholungen,
  `performed_distance_meters` bleibt leer). Zusammenfassung, Historie und Progression werden
  nicht angefasst. *(Meine Entscheidung.)*
- Es läuft immer nur ein Übungs-Timer. Start eines zweiten stoppt den ersten, ohne ihn zu loggen.
- Tipp auf den Kreis loggt den Satz mit den angezeigten Werten und startet die Pause.
- Tipp auf einen geloggten Kreis nimmt den Satz zurück.
- Werte eines geloggten Satzes lassen sich weiter ändern; die Änderung überschreibt den Eintrag.
- Ein geändertes Gewicht wandert in die noch offenen Sätze derselben Übung.
- **+ Satz** hängt einen zusätzlichen Satz an. Nicht geloggte Zusatzsätze verschwinden beim
  Verlassen; es gibt kein Löschen-Menü.
- Ist der letzte geplante Satz geloggt: Erfolgs-Haptik, die Zeile klappt zu, die nächste
  unfertige Übung in Reihenfolge klappt auf. Kein Overlay.
- Bei einseitigen Übungen startet die Pause erst, wenn beide Seiten des Satzes geloggt sind.
  *(Meine Entscheidung — heute läuft die Pause schon nach der linken Seite.)*

### 4.5a Hinweis zur Ausführung

Über der Satz-Tabelle steht ein kurzer Hinweis, der erklärt, wie der Satz gemeint ist.
Er soll verhindern, dass jemand z. B. den Kraft-Block mit zu leichtem Gewicht abspult und
den Plan dann als »nicht fordernd« empfindet. Zwei Zeilen, Zahlen aus der Verschreibung:

| Fall | Zeile 1 | Zeile 2 |
|---|---|---|
| Kraft mit Spanne | »6–8 Wiederholungen · Lass 1–2 im Tank.« | »Schaffst du in allen Sätzen 8? Dann nimm nächstes Mal mehr Gewicht.« |
| Plyo (feste Zahl) | »5 Wiederholungen · Jede so explosiv wie möglich.« | »Wirst du langsamer? Beende den Satz.« |

Texte vom Auftraggeber (deutsch); die englische Fassung entsteht beim Bauen in `i18n/locales`.
Ein dritter Hinweis für isometrische Übungen (Halten auf Zeit) kommt später, wenn der
Auftraggeber diese Übungen einbaut — jetzt nicht Teil des Umbaus, die Zuordnung soll aber
so gebaut sein, dass ein weiterer Fall leicht dazukommt.

- Zuordnung *(meine Entscheidung)*: Plyo = Block `plyo`; Kraft = alle übrigen Inhalts-Blöcke
  mit Wiederholungs-Spanne. Alles andere (Übungen auf Zeit, Conditioning-Intervalle, Sprints,
  Haken-Zeilen) bekommt keinen Hinweis.
- Der Hinweis ist einklappbar. In den ersten Wochen ist er standardmäßig offen, danach
  standardmäßig eingeklappt (eine Zeile mit Chevron). »Erste Wochen« heißt *(meine
  Entscheidung)*: bis sechs abgeschlossene Sessions. Wer ihn von Hand ein- oder ausklappt,
  dessen Wahl gilt ab dann.

### 4.6 Ziffernfeld-Sheet

Tipp auf ein Gewichts- oder Wiederholungsfeld öffnet ein Sheet von unten:

- Großer Wert mit Einheit, links **−**, rechts **+**.
- Gewicht: Schritt 0,5 kg, Ziffern 0–9, Dezimalpunkt, Löschtaste. Nur kg — Lasten in Pfund
  gibt es in der App heute nirgends und sie sind nicht Teil dieses Umbaus.
- Wiederholungen: Schritt 1, kein Dezimalpunkt.
- Schließen (Wischen oder Tipp außerhalb) übernimmt den Wert. Kein Bestätigen-Knopf.
- Die erste Ziffer nach dem Öffnen ersetzt den vorbelegten Wert.

Das Sheet ersetzt `LoadWheel` und `SetWheel`.

### 4.7 Pause

Nach dem Loggen läuft die Pause als schmale Leiste am unteren Rand: Restzeit, **+15 s**,
**Überspringen**. Sie blockiert nichts; währenddessen kann man scrollen, Werte ändern und
weitere Sätze abhaken (ein neuer Satz startet die Pause neu). Die Dauer kommt unverändert
aus `restDurationSeconds`. Das Vollbild-`RestOverlay` entfällt.

### 4.8 Start und Ende

- Der Knopf auf dem Home-Screen (`TodaysSessionCard`) öffnet den Screen, ohne die Session
  auf `in_progress` zu setzen.
- Gestartet wird mit **Start** oder mit dem ersten geloggten Satz bzw. Haken. Dann: Status
  `in_progress`, Uhr läuft, Event `session_started`. Öffnen einer bereits laufenden Session
  meldet `session_continued` wie heute.
  *(Meine Entscheidung — Folge: `session_started` zählt ab diesem Release nur echte Starts;
  Vergleiche mit 3.2.0 und früher brechen an dieser Stelle.)*
- Schlägt das Setzen von `in_progress` fehl (kein Netz), wird trotzdem lokal geloggt. Der
  Status wird beim nächsten Loggen und spätestens beim Beenden nachgeholt; `started_at` kommt
  dann aus dem `startedAt` des Stores, damit die Dauer in der Zusammenfassung stimmt.
  *(Meine Entscheidung — die Status-Mutation muss dafür einen Startzeitpunkt annehmen.)*
- Der Store bindet sich erst beim Start bzw. ersten Loggen an eine Session, nicht beim Öffnen.
  Hält er noch ungesicherte Sätze einer anderen Session, gilt diese als laufend und blockiert
  den Start einer zweiten (wie `blockedByActiveSession`, zusätzlich zum DB-Status).
- Haken-Zeilen (4.4) starten keine Pause und zählen weder in der Kennzahl »Sätze« noch in
  der Rückfrage beim Beenden. *(Meine Entscheidung.)*
- **Beenden** ist jederzeit möglich. Sind geplante Sätze offen, kommt eine Rückfrage mit der
  Zahl der offenen Sätze. Danach unverändert: Sätze hochladen, Status `completed`,
  `SessionCongrats`, Zusammenfassung. Fehler beim Hochladen zeigen die bestehende Meldung,
  die Sätze bleiben lokal.
- Sind alle geplanten Sätze geloggt, wird **Beenden** hervorgehoben; automatisch beendet wird nicht.

## 5. Zustand

- `useActiveSessionStore` (persistiert): `sessionId`, `pendingSets`, neu `startedAt`.
  `exerciseIdx`, `currentSet`, `setProgress` bleiben für den alten Screen (siehe 6), der neue nutzt sie nicht. Neu: eine Aktion zum Entfernen
  eines Satzes (Schlüssel wie bei `logSets`: Übung, Satznummer, Seite).
- Alles Weitere wird aus `pendingSets` und der Session abgeleitet, als reine Funktionen in
  `lib/` (testbar): Status pro Übung, Zähler pro Block, Kennzahlen im Kopf, »nächste
  unfertige Übung«.
- Noch nicht geloggte, aber geänderte Werte (Entwürfe) und die aufgeklappte Übung leben im
  nicht persistierten UI-Zustand.
- Beim Wiedereinstieg ist die erste unfertige Übung aufgeklappt.
- `current_exercise_index` und `current_set_number` in der DB werden nicht mehr geschrieben
  oder gelesen; die Spalten bleiben.

## 6. Alt und neu nebeneinander (Experiment)

Entscheidung des Auftraggebers (01.12.): Der alte Screen und seine Komponenten bleiben
vorerst bestehen. Der neue Screen wird separat ausgerollt, als Experiment in PostHog, um zu
sehen, ob mehr Leute konvertieren.

- PostHog-Feature-Flag `new-active-session`. An → neuer Screen, aus oder unbekannt → alter.
  Die Route `app/active-session/[id].tsx` bleibt die einzige Einstiegsstelle und wählt.
- Nichts Altes wird gelöscht oder im Verhalten geändert. Der neue Screen liegt in einem
  eigenen Ordner mit eigenem UI-Zustand; der persistierte Store wird nur erweitert
  (`exerciseIdx`, `currentSet` bleiben für den alten Screen). Abschnitt 5 gilt für den neuen
  Screen: Er liest und schreibt diese beiden Felder nicht.
- Der Home-Knopf verhält sich je nach Variante: mit Flag nur öffnen (4.8), ohne Flag wie heute.
- Messung: `session_started` bedeutet in den beiden Varianten Verschiedenes (alt: Tipp auf
  Home, neu: echter Start) und taugt nicht als Vergleichsgröße. Verglichen wird über
  `session_completed` und Kauf nach Trial. Der neue Screen meldet zusätzlich
  `first_set_logged` und hängt `screen_variant: 'logger'` an seine Events.
- Aufräumen (alten Screen löschen, Store-Felder entfernen) ist ein späterer, eigener Schritt
  nach der Entscheidung über das Experiment.

## 7. Dem Bauenden überlassen

- Aufteilung in Komponenten und Dateien, Animationen beim Auf- und Zuklappen.
- Optik der Block-Gruppen innerhalb der Vorgabe aus 4.2.
- Ob der Dauer-Timer in der Zeile als Ring oder als Zahl läuft.
- Performance der Liste (einfache ScrollView reicht bei ≤ 20 Übungen voraussichtlich).

## 8. Prüfung

- Unit-Tests für die abgeleiteten Funktionen aus Abschnitt 5 und für die Eingabelogik
  des Ziffernfelds.
- Am Gerät (iOS und Android), je eine Session mit: Kraft mit Last, einseitiger Übung,
  Dauer-Übung, Conditioning-Intervall, Sprint-Distanz. Dazu: App mitten in der Session
  beenden und fortsetzen; Tausch einer Übung mit geloggten Sätzen bleibt gesperrt (bestehende
  Regel) und geht wieder, sobald die Sätze zurückgenommen sind; Beenden mit offenen Sätzen;
  Starten und Beenden ohne Netz.

## 9. Größe

Ein Projekt: neuer Screen, neues Eingabe-Sheet, Erweiterung des Stores, Flag-Weiche.
