-- Warm-up nach Phasen (18.12., Prüfpunkt 1, nur v3 — die Rollen liest nur v3):
--   a) Puls: Jumping Jacks, Seilspringen, High Knees, Butt Kicks; im Gym die
--      Ergometer (Ort/Equipment filtert der Generator)
--   b) dynamische Mobility im Stehen oder in Bewegung: Lift-Offs (sitzend,
--      halbkniend, bauchliegend) und statische Übungen verlieren die Warm-up-Rolle,
--      bleiben in der Mobility-Einheit bzw. im Cool-down
--   d) Pogos zusätzlich als Mini-Dosis (schnelle Übung am Ende des Warm-ups)
begin;

update exercises
set roles = array_append(roles, 'puls'::exercise_role), updated_at = now()
where slug in (
  'jumping_jacks', 'jump_rope_standard', 'high_knees', 'butt_kicks',
  'air_bike_ride', 'rowing_erg', 'stationary_bike_ride'
)
  and not ('puls'::exercise_role = any(roles));

update exercises
set roles = array_remove(roles, 'warmup_mobility'::exercise_role), updated_at = now()
where slug in (
  'seated_straight_leg_lift_off', 'hip_flexion_lift_off', 'prone_shoulder_lift_off',
  'dead_hang', 'deep_squat_hold'
);

update exercises
set roles = array_append(roles, 'mini_dosis'::exercise_role), updated_at = now()
where slug = 'pogos'
  and not ('mini_dosis'::exercise_role = any(roles));

commit;
