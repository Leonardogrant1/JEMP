import { estimateOneRepMax } from '@/helpers/units';
import cases from '@/lib/test-fixtures/one-rep-max-cases.json';

// Dieselbe Wertetabelle pinnt die SQL-Funktion fn_estimate_one_rep_max
// (supabase/test-scripts/test-exercise-records.sql) — Assessment und
// Bestwerte liefern dadurch immer dieselben Werte.
describe('estimateOneRepMax — Wertetabelle (geteilt mit der Datenbank)', () => {
    it.each(cases)('$weight kg × $reps → $expected kg', ({ weight, reps, expected }) => {
        expect(estimateOneRepMax(weight, reps)).toBe(expected);
    });
});
