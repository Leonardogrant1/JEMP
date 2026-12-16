-- Generator v3, Task 26: Ballistische Übungen im Kraftblock bereinigen
-- (Leonardo 16.12.).
--
-- - push_jerk und barbell_clean_and_press: Rolle kraft raus, strength_pattern
--   null, heavy_ok false. Rolle plyo und power_type ballistic bleiben; die
--   Übungen laufen nur noch im Power-Block (v2: fallen aus allen Kraft-Pools).
-- - Swings (kettlebell, dumbbell, double_dumbbell, plate, plate_on_plate) und
--   dumbbell_thruster: heavy_ok false. Rollen bleiben, sie laufen weiter als
--   normale Kraft-/Plyo-Übung, nur nicht mehr im schweren Slot.
-- - power_clean, power_snatch, push_press bleiben unverändert.
--
-- Idempotent: array_remove vor dem Anhängen, Updates nur auf abweichende Zeilen.

begin;
set local lock_timeout = '5s';

update exercises
set roles = array_remove(roles, 'kraft'::exercise_role),
    strength_pattern = null,
    heavy_ok = false
where slug in ('push_jerk', 'barbell_clean_and_press')
  and (roles @> array['kraft']::exercise_role[] or strength_pattern is not null or heavy_ok is distinct from false);

update exercises
set heavy_ok = false
where slug in ('kettlebell_swing', 'dumbbell_swing', 'double_dumbbell_swing',
               'plate_swing', 'plate_swing_on_plate', 'dumbbell_thruster')
  and heavy_ok is distinct from false;

commit;
