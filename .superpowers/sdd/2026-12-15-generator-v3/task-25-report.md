# Task 25 Bericht: Curl to Press nach Kür, Abzug für zu leichte Kraft-Übungen

## Migration 20261216121100_curl_to_press_kuer.sql
Lokal per psql angewendet, Eintrag in schema_migrations gesetzt. dumbbell_curl_to_press: roles {kraft} → {kuer}, strength_pattern push_vertical → null.

### v2-Wirkung (exerciseMatchesBlock, Skript t25-v2-pools.ts im Scratchpad)
| Übung | Pools vorher | Pools nachher |
|---|---|---|
| dumbbell_curl_to_press (strength, shoulder, Tags accessory/secondary) | lower_strength[push_vertical], upper_strength[push_vertical], push:push_vertical, pull:push_vertical, lower_body:push_vertical | optional (Kür) |
| landmine_squat_to_press (unverändert) | lower_strength[knee_dominant], upper_strength[knee_dominant], push/pull/lower_body:knee_dominant | gleich |

Die Übung landet im v2-Kür-Pool (optional), ohne Tag-Korrektur. Sie fällt aus allen v2-Kraft-Pools, auch aus dem Muster-Fallback. Das ist die gewollte Wirkung.

## landmine_squat_to_press (nur geprüft)
Rolle kraft, strength_pattern knee_dominant, min_level 30, heavy_ok, Intensität 7. Das trägt fachlich, weil der Squat-Teil mit Landmine-Last der Kniebeuge-Pfad ist; das Drücken ist Zugabe. Keine Änderung.

## score.ts / select.ts
SCORE.levelTooLow = -20, Begründung "zu leicht für Level". ScoreContext.hasLevelFitAlternative (optional; nur Kraft-Slots, sonst undefined = kein Abzug). Hilfsfunktion hasLevelFitAlternative(cands) (min_level ≥ user_level/3). select.ts füllt sie für schwere Slots (group.cands) und normale Kraft-Slots (choice.base, wie topLoadClass). user_level null → kein Abzug.

### Entscheidung Level-20-Fall
Der Brief ist widersprüchlich (min 1 bei Level 20 sei kein Abzug, aber Abzug gilt bei min < Level/3 = 6,67). Umgesetzt nach der Regel: Abzug nur bei min_level < user_level/3 UND Alternative mit min_level ≥ user_level/3. Test: Level 20, min 6 bekommt Abzug, min 7 nicht, min 1 mit Alternative ebenfalls Abzug.

## Tests
score.test.ts: Level 90 min 1 vs 40 (min 40 gewinnt trotz Ebenen-Bonus), nur min 1 → kein Abzug, Grenze 6/7 bei Level 20, Level null, Accessory (Kontext ohne Flag). Worker: 47 Dateien, 904 Tests grün; tsc sauber.

## Daten-Checks
check-v3-data: Fehler 0. compare-generators: 26 Profile, v3-Verstöße 0. Der Abzug taucht in 39 Auswahl-Begründungen der gewählten Übungen auf (Beispiele: push_vertical Klasse 2, pull_vertical Klasse 3 "zu leicht für Level · Intensität 5", knee_dominant/hinge Klasse 1). D.h. in diesen Fällen gewann trotz Abzug die leichte Übung, weil keine bessere Kandidatin mehr punktete; wo eine passende Alternative führt, wird die leichte nicht gewählt und taucht nicht in der Zählung auf.
