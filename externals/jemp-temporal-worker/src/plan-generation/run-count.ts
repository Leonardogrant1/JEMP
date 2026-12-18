// Meter sind nur fürs Assessment (17.12.): im Plan zählt allein, WIE OFT der
// User läuft — die Strecke steckt in der Übung selbst (Sprint 10 m bleibt
// 10 m). Intern rechnen Builder, Validator und Lasten weiter mit Metern
// (Warmup-Pausen, Last-Skip); erst beim Speichern wird daraus eine Anzahl.
// Spiegel in der App: lib/prescription.ts runCountTargets (Altpläne).

export const DRILL_SECONDS = 20

export type RunCountTargets = {
  target_reps_min: number | null
  target_reps_max: number | null
  target_duration_seconds: number | null
  target_distance_meters: null
}

/** null, wenn die Zeile keine Meter trägt. Sonst entscheidet die feste Einheit
 *  der Übung: Zeit-Übungen laufen DRILL_SECONDS, alles andere ist ein Lauf =
 *  1 Wdh. pro Satz (die Sätze bleiben die Anzahl der Läufe). */
export function runCountTargets(
  measurementType: string | null | undefined,
  distanceMeters: number | null | undefined,
): RunCountTargets | null {
  if (!((distanceMeters ?? 0) > 0)) return null
  return measurementType === 'duration'
    ? { target_reps_min: null, target_reps_max: null, target_duration_seconds: DRILL_SECONDS, target_distance_meters: null }
    : { target_reps_min: 1, target_reps_max: 1, target_duration_seconds: null, target_distance_meters: null }
}
