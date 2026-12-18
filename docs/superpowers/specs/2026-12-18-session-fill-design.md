# Generator v3: Einheiten nach Prioritäten auffüllen (Konzept, 18.12.)

Status: abgenommen 18.12. (reduziert), lokal gebaut, uncommitted. Abschnitte 3 und 4 gelten in der reduzierten Fassung unten (Entscheidungen).

## Problem

v3 füllt die gewählte Zeit nicht. Gemessen (Woche 1, Fußball, Level 75):

| Gewählt | v3 heute | v2 Prod (30 Tage, Ø) |
|---|---|---|
| 45 min | 35–39 | 44 |
| 60 min | 45–57 | 58 |
| 90 min | 45–62 | 83 |

Ursachen:
1. Der Wochenaufbau setzt jeden Block einmal; v3 hat feste Plätze je Block (Core 1, Accessory 1, Kür 1, +1 Core/Accessory ab 75 min). Danach kommt nichts dazu.
2. Die Dauer wird pauschal je Block geschätzt (`BLOCK_MINUTES`: Accessory 6, Core 5, Plyo 6 … unabhängig davon, wie viele Übungen und Sätze drinstehen). Auffüllen auf dieser Schätzung wäre blind.
3. Die Stufe (Sätze) hängt an der Trainingshistorie, nicht am Level: ein neuer Nutzer trainiert auf Stufe 1 mit weniger Sätzen — die Einheit wird noch kürzer.

## Ziel

- Jede Trainingseinheit liegt bei **90–105 %** der Zielzeit (45 → 41–47, 60 → 54–63, 90 → 81–95 min).
- Was dazukommt, bestimmen die **Prioritäten** (Säulen-Level + Sport-Gewichte), wie viel die **Obergrenzen je Block**, ob überhaupt **Kalender und Deload**.

## 1. Zeitschätzung je Übung (ersetzt die Block-Pauschale)

Dauer einer Übung = Sätze × (Arbeitszeit + Pause) − letzte Pause + Übergang.

| Teil | Arbeitszeit je Satz | Pause | Übergang je Übung |
|---|---|---|---|
| Hauptübung schwer (heavy) | Wdh. × 4 s | aus Dosierregel (Unterkörper 180 s, Oberkörper 150 s) | 90 s (Aufbau, Aufwärmsätze) |
| Hauptübung normal/leicht | Wdh. × 3 s | Regel (60–120 s) | 60 s |
| Plyo | Wdh. × 2 s, Sekunden wie vorgegeben | Regel (explosiv 105, Landung 75, reaktiv 75/50, Fußarbeit 60/45 s) | 45 s |
| Accessory, Kür | Wdh. × 3 s bzw. Sekunden | Regel (30–60 s) | 30 s |
| Core | Wdh. × 3 s bzw. Sekunden | 50 s | 30 s |
| Warm-up, Cool-down | Wdh. × 3 s bzw. Sekunden | 0 | 15 s |

- Einseitig/pro Seite: Arbeitszeit × 2.
- Wdh. = Mitte der Spanne (5–8 → 6,5).
- Gerechnet wird **nach** der Dosierung (echte Stufe und Sätze des Nutzers).

Beispiel Fußball Dienstag (Stufe 2, Kraftziel): Warm-up 5 Übungen ≈ 5 min, Oberkörper schwer 4×4 ≈ 12,5, zweite Oberkörper-Übung 3×6,5 ≈ 6,5, Unterkörper normal 3×6,5 ≈ 8, Core 2 × ≈ 4,8, Accessory 2 × ≈ 5, Kür ≈ 4,5, Cool-down ≈ 3 → **≈ 59 min**. Die Block-Pauschale sagt heute 50.

## 2. Was aufgefüllt werden kann, mit Obergrenzen

| Kandidat | Gewicht kommt aus | Ein Schritt = | Obergrenze je Einheit |
|---|---|---|---|
| Plyo (Plyo-Tag) | Säule lower/upper_body_plyometrics | +1 Plyo-Platz (Power-Art nach Kontingent) | Kontakt-Budget (Abschnitt 3), höchstens 4 Plyo-Übungen inkl. Oberkörper |
| Kraft | Säule strength | erst +1 Satz bei den Hauptübungen, dann eine leichte Ergänzung im Kraftblock | schwer max. 5 Sätze, normal max. 4; max. 1 leichte Ergänzung je Kraftblock |
| Accessory | Sport-Gewichte accessory_focus (höchstes Gewicht des Sports) | +1 Platz, Thema nach Kontingent | 3 je Einheit |
| Core | Säule strength (Rumpf läuft mit), fest 1 | +1 Platz, Ebene nach Kontingent | 3 je Einheit |
| Mobility | Säule mobility | +1 Mobility-Übung im Cool-down | +2 |
| Kondition | Säule conditioning | Konditions-Finisher (10 min) | 1; nur ab Säule 2 |
| Kür | fest 1 | +1 Platz | 2 je Einheit |

Verteilung: **reihum nach Gewicht** (wie die Kontingente): Plyo 3 / Kraft 2 / Core 1 heißt ungefähr 3 : 2 : 1 bei den Zusatzschritten. Je Runde bekommt der Kandidat mit dem höchsten offenen Anteil (Gewicht ÷ (1 + schon ergänzt)) den nächsten Schritt, sofern
- seine Obergrenze nicht erreicht ist und
- die Einheit danach nicht über 105 % liegt.

Ende: sobald ≥ 90 % erreicht sind oder kein Kandidat mehr passt. Neue Plätze laufen durch dieselbe Auswahl wie alle anderen (Gewichtung, keine Doppelungen am Tag und in der Woche, A/B-Wechsel, Ort/Equipment).

## 3. Plyo-Obergrenze (statt Kontakt-Budget)

Kein Kontakt-Budget, keine Kontaktzählung. Höchstzahl Plyo-Übungen je Einheit nach Level der Plyo-Kategorie: Einsteiger (< 30) 2, Mittel (30–59) 3, Fortgeschritten (≥ 60) 4. Gilt auch für die Basis-Plätze (ein schwerer Plyo-Tag eines Einsteigers hat 2 statt 3).

## 4. Mini-Plyo am Oberkörper-Tag

- 1–2 Übungen, nur wenn nach dem Auffüllen noch Zeit bis 100 % übrig ist und die Einheit danach ≤ 105 % bleibt.
- Oberkörper-Tag (Ruling beim Bauen): Oberkörper-Kraft, kein Plyo-Block, kein schwerer Unterkörper-Block — reine Oberkörper-Tage gibt es im v3-Wochenaufbau kaum.
- Nach Sportgruppe: sprint_field Rotationswurf + ruhige schnelle Füße (submaximal, Intensität ≤ 5, keine Leiter); Kampfsport, jump_court, racket_throw Rotation + Oberkörper-Plyo; general (Kraft-, Ausdauersport, auch Klettern/CrossFit/Sonstiges) keiner.
- Nie am Tag vor einem Spiel, nie für Einsteiger, nie im Deload.

## 4a. Leiter im Warm-up

- Sprint-Session: 2–3 verschiedene Leiter-Drills am Ende des Warm-ups, vor den Steigerungsläufen; je Drill 1 × 2 Leiterlängen. Auswahl gemischt (vorwärts, seitlich, optional Ickey), nimmt, was da ist.
- Kraft-Einheiten: höchstens 2 Tage je Woche, Tage mit Unterkörper-Plyo zuerst, nie an Tagen ohne Unterkörper-Kraft und ohne Unterkörper-Plyo; die Leiter ersetzt dort die Mini-Dosis. Sonst nie Leiter im Warm-up.
- Bedingung: Leiter im Equipment und Leiter-Gewicht > 0; Kampfsport ohne Drills mit crosses_feet.

## 5. Einsteiger

Einsteiger = Kraft-Level < 30. Bei viel Zeit **keine zusätzlichen Sätze**; Reihenfolge der Zusatzschritte:
1. **Technik:** eine leichte Variante des Hauptmusters des Tages (Slot „leicht“, Begründung „Technik“) — z. B. Goblet Squat neben der Kniebeuge.
2. **Mobility:** +1–2 Mobility-Übungen für die Regionen des Tages.
3. **Prophylaxe:** Accessory nach Sport-Thema (Hamstring, Knie, Fuß, Schulter …).
4. Core.
Plyo nur innerhalb des Einsteiger-Budgets (40–60), kein Mini-Plyo am Oberkörper-Tag.

## 6. Kalender und Deload

- **Tag vor einem Spiel** (Spielfenster-Schutz): nur Mobility und Core auffüllen, keine Sätze, kein Plyo.
- **Deload-Woche (4):** kein Auffüllen über die Basis hinaus; die Deload-Sätze bleiben, Zielzeit gilt dort nicht (Einheit darf kürzer sein).
- **Reduzierte Tage (maintenance/kompakt):** Zielzeit wie gewählt, aber Kraft nur über Plätze, nicht über Sätze.

## 7. Prüfungen (Edge-Skript, 10 Profile × 8 Seeds, 45/60/90 min)

- Trainingseinheiten 90–105 % der Zielzeit (ohne Deload-Woche, ohne Tag vor dem Spiel).
- Unterkörper-Kontakte ≤ Budget des Levels; ≤ 4 Plyo-Übungen je Einheit.
- Kein intensiver Unterkörper-Plyo am Tag vor Spiel oder Unterkörper-Plyo-Tag.
- Einsteiger: keine Satz-Erhöhung.
- Weiterhin: keine Doppelungen, Warm-up nie leer, alle bisherigen Plan-Checks.

## Entscheidungen (18.12.)

1. Keine Spalte contacts_per_rep; stattdessen Plyo-Obergrenze 2/3/4.
2. Level-Grenzen < 30 / 30–59 / ≥ 60.
3. Accessory-Gewicht beim Auffüllen fest 1; die Sportart bestimmt das Thema (Kontingent).
4. Die App zeigt die neue Dauer (estimated_duration_minutes der Trainingseinheiten).

## Rulings beim Bauen

- Die festen Extras ab 75 min (+1 Core, +1 Accessory, leichte Ergänzung) sind aus den Basis-Slots entfernt; das Auffüllen vergibt sie nach Prioritäten.
- Zusatzsätze reisen als extra_sets im Dosierungs-Schnappschuss; die Neu-Auflösung beim Öffnen legt sie wieder auf (gedeckelt schwer 5, sonst 4). Braucht jemp-api mit dem Worker.
- Woche 4 (Deload) ist eine Teilfolge von Woche 3: ohne Zusatz-Plätze, Zusatzsätze, ergänzte Blöcke und Finisher aus dem Auffüllen.
- Titel und Unterzeile kommen aus den Basis-Blöcken (Mini-Plyo macht keinen „Sprünge“-Tag).

## Nachtrag 18.12. (zweite Runde)

- Deload (Woche 4): Ziel 60–70 %, halbe Sätze bleiben, Auffüllen nur Mobility/Core/Technik (Gewichte 3/2/1), keine Zusatzsätze, kein Plyo. Ergänzungen von Woche 3 werden zuerst wiederverwendet; neue Plätze sind deloadOnly, werden nach allen anderen gewählt und tragen „Deload-Ergänzung“.
- Sprint-, Konditions-, Mobility-Sessions: dieselbe Zeitschätzung (Kondition: Runden × (Arbeit + Pause) je Station). Sprint bis mind. 80 % (nie über 105 %), ohne zusätzliche Sprints: Hamstring → Wade → Adduktoren → Tibialis → Core ×2 → Mobility ×2. Kondition: Stationen reihum +1 Runde (Rundenformat max. 5, sonst max. doppelt; Dauerlauf bleibt). Mobility: Hauptteil +1 Übung bis 90 % (max. +4).
- Ickey Shuffle max_level 100 (Migration 20261218110100), Sprint-Warm-up nimmt wieder den strikten Speed-Pool.
- Mini-Plyo (Würfe): Medizinball zuerst, Kabel/Landmine nur ohne Medizinball im Pool.
- Edge-Check: Einheiten unter 90 % bei erreichten Obergrenzen sind Hinweise, keine Fehler.
