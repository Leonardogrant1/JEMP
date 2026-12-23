# Zeit-Kürzen nach Säulen-Level — Design (23.12.2026)

## Warum
Ein Basketball-Nutzer (Plyo „Schwerpunkt" 3, Kraft „Fokus" 2, 1×30 Min/Woche) bekam in allen
4 Wochen den Plyo-Block gestrichen, Oberkörper-Kraft blieb → Kündigung nach 8 Min
(`wrong_exercises`). Ursache: `applyScalingLevers` (week-layout.ts) sortiert jeden Kraftblock
hinter jeden Nicht-Kraftblock, das Säulen-Level vergleicht nie Plyo gegen Kraft.

Ziel: Was der Nutzer am höchsten gewichtet hat, fällt bei Zeitmangel zuletzt weg.
„Prio" = Säulen-Level aus „Deine Schwerpunkte" (`user_pillar_levels`: 1 Erhalt, 2 Fokus,
3 Schwerpunkt, Budget = Säulen + 4). Eine Rangfolge darüber hinaus gibt es in v3 nicht.

## Ziele / Nicht-Ziele / Anti-Ziele
- Ziel: Säule mit höherem Level überlebt den Minuten-Clamp gegen Kraft mit niedrigerem Level.
- Ziel: Bei Gleichstand bekommen beide etwas ab („Mix").
- Nicht-Ziel: composeWeek, fill.ts-Trimmen, Wochen-Abwechslung A/B, Chat/App-Änderungen.
- Anti-Ziel: Pläne von Nutzern, bei denen heute nichts gekürzt wird oder Kraft > andere
  Säule ist, ändern sich. Bei Gleichstand ist die Änderung (Oberkörper auf Pull kürzen
  statt Plyo streichen) gewollt. Planqualität darf sonst nicht sinken.
- Anti-Ziel: weitere Änderungen am Wochenaufbau (composeWeek) über die role-Markierung hinaus.

## Ansätze
- **A — Kürzen vor Streichen (gewählt):** Begleit-Kraftblock mit zwei Mustern schrumpft auf
  eins, bevor ein höher/gleich gewichteter Block gestrichen wird. Klein, baut auf der
  bestehenden Kompakt-Regel auf (composition.ts: kompakt + Kraft < 2 → nur Pull).
- B — Abwechseln über Wochenblöcke A/B: Layout wird einmal gebaut, müsste aufgebrochen
  werden; Nutzer hätte seine Säule nur halbe Zeit. Verworfen.
- C — Reine Level-Sortierung ohne Kürzen: löst den Fall, aber Oberkörper fiele ganz weg,
  Gleichstand bekäme keinen Mix. Verworfen.

## Regel (applyScalingLevers, Schleife solange über Budget)
1. Level-0-Blöcke (core, accessory, optional; conditioning/plyo ohne Level) fallen zuerst,
   Reihenfolge wie heute (pillarLevel, dann SANITY_DROP_ORDER).
2. Danach: niedrigster verbleibender Nicht-Kraftblock X mit Level Lx vs. Kraft-Level Ls
   (`pillarLevels.strength ?? 0`).
   - Lx < Ls → X fällt (wie heute).
   - Lx ≥ Ls → zuerst ein schrumpfbarer Kraftblock wird auf ein Muster gekürzt;
     gibt es keinen mehr: Lx > Ls → companion-Kraftblock fällt (siehe Klärung 2);
     Lx = Ls → X fällt (Kraft bleibt bei Gleichstand).
     Ist kein Kraftblock mehr schrumpf- oder streichbar → X fällt (Klärung 3).
3. Schrumpfbar = Kraftblock, emphasis ≠ heavy, ≥ 2 Muster. upper_strength behält das
   Pull-Muster, lower_strength das erste Muster. companion vor lead.
4. Immer geschützt: warmup, cooldown, emphasis heavy, letzter Kraftblock.
5. Gilt für v2 und v3 (gemeinsame Funktion). Nur Worker; jemp-api hat keine Kopie.

## Klärungen (Review 23.12.)
1. **Heavy-Schutz bleibt unverändert.** Kompakt (≤ 45 Min) kostet Warm-up + Cool-down 12,
   der größte Kraftblock 11,2 (lower 2 Muster heavy, 16 × 0,7), Plyo 4,2 → max. 27,4 ≤ 30.
   Ein einzelner (auch schwerer) Kraftblock plus Plyo passt also immer in 30 Min ohne
   Sprint-/Conditioning-Zusatz. Heavy-Schutz zu lockern hilft auch nicht: der letzte
   Kraftblock bleibt ohnehin geschützt. Test: Basketball-Fall mit heavy Lower-Lead.
2. **Welcher Kraftblock fällt bei Lx > Ls: der Begleitblock, nicht der Lead.** Die Gewichte
   in `sport_priorities.strength_plane` unterscheiden Ober/Unterkörper nicht (general und
   jump_court: knee/hinge/push/pull sagittal alle 3) — daraus lässt sich nichts ableiten.
   Datengetrieben ist dagegen die Lead-Wahl in composeWeek (Spielfenster-Schutz, Rotation,
   Säulen-Lead-Tag). composeWeek markiert die Blöcke dafür explizit
   (`role: 'lead' | 'companion'` am PlannedWorkoutBlock), statt die Position zu nutzen.
   Fallen soll der companion; Schrumpfen ebenfalls zuerst am companion. Ohne role
   (Altdaten/Tests) gilt: heavy = lead, sonst companion.
   Folge-Idee (nicht Teil dieser Änderung, BACKLOG): eigene Dimension Ober/Unterkörper
   je Sportgruppe, falls der Lead-Tag das nicht ausreichend trifft.
3. **Abbruch:** Sind nur noch geschützte Blöcke + X übrig und das Budget weiter
   überschritten, fällt X (auch bei Lx > Ls). Bleibt danach nichts Droppbares, endet die
   Schleife mit der bestehenden Note „Budget nicht erreichbar". Jede Iteration schrumpft
   oder streicht genau einen Block oder bricht ab → terminiert. Unit-Test dafür.
4. **Kraft ohne Level:** Prod (23.12.): 1.135 Nutzer mit Wizard-Leveln, 0 ohne Kraft-Level —
   `?? 0` greift in Prod nicht; der Vergleich weist solche Profile trotzdem gesondert aus.
   Verteilung Kraft vs. max(Plyo, Conditioning): Lx > Ls 307, Gleichstand 663 (davon 631
   bei 2/2), Lx < Ls 165. → Der Gleichstand-Mix (Begleit-Kraft auf Pull schrumpfen, Plyo
   bleibt) betrifft die meisten Nutzer, aber nur an Tagen über Budget; der Vergleich
   zeigt, wie viele Sessions das tatsächlich trifft.

## Qualitätssicherung
- Neue Unit-Tests in `__tests__/week-layout.test.ts`: Basketball-Fall (Plyo 3/Kraft 2,
  30 Min → Plyo bleibt, Upper auf Pull geschrumpft), Gleichstand 2/2, Kraft 3/Plyo 2
  (unverändert), Heavy/letzter Kraftblock nie geschrumpft/gestrichen.
- Bestehende Suites inkl. `v3/__tests__/plan-snapshots.test.ts` grün; jede Snapshot-
  Änderung einzeln begründet.
- Vorher/Nachher-Vergleich auf echten Prod-Profilen (read-only, lokal): Liste der Profile,
  deren Blöcke sich ändern, getrennt in drei Gruppen: Lx > Ls, Gleichstand (gewollt,
  gesondert zum Anschauen), Lx < Ls bzw. ohne Kürzung (muss leer sein).
- Deploy (Worker Staging/Prod) nur mit ausdrücklichem Go.

## Dem Builder überlassen
- Ob ein Schrumpfen als Note/`dropped`-Eintrag protokolliert wird (Vorschlag: Note, kein
  neuer reason-Wert, damit App/DB unverändert bleiben).
- Exakte Implementierungsform der Schleife.
