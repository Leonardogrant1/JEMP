-- Schwere Slots (18.12., Prüfpunkt 2):
--   heavy_ok nur noch für Übungen, die schwer (3–5 Wdh.) Sinn ergeben — raus:
--   einbeinige/Körpergewichts-Kniebeugen, Goblet/Sumo, SLDL und Kurzhantel-RDL,
--   einbeiniger Hip Thrust, Pike/Handstand, Liegestütz-Varianten, Landmine-
--   Varianten, Dips, Latzug, Kabelrudern-Varianten, Inverted Rows, Sled Rope Pull.
--   Neues Feld is_combo: Kombi-Übungen (Step-Up to Press, Squat to Press,
--   Thruster) nur noch als leichte Ergänzung, nie im Hauptplatz.
--   Trap Bar Deadlift zählt zum Hinge.
begin;

update exercises set heavy_ok = false, updated_at = now()
where slug in (
  -- Knie
  'assisted_pistol_squat', 'pistol_squat', 'shrimp_squat', 'reverse_landmine_pistol_squat',
  'landmine_single_leg_squat', 'dumbbell_single_leg_sit_to_stand', 'landmine_squat_to_press',
  'goblet_squat', 'kettlebell_goblet_squat', 'kettlebell_sumo_squat', 'dumbbell_sumo_squat',
  -- Hinge
  'stiff_leg_deadlift', 'dumbbell_rdl', 'single_leg_hip_thrust', 'dumbbell_single_leg_hip_thrust',
  -- Drücken
  'decline_weighted_push_up', 'archer_push_up', 'decline_push_up', 'wall_handstand_push_up',
  'pike_push_up', 'elevated_pike_push_up', 'eccentric_landmine_press',
  'tall_kneeling_alternating_landmine_press', 'dips',
  -- Ziehen
  'lat_pulldown', 'close_grip_lat_pulldown', 'wide_grip_seated_cable_row',
  'half_kneeling_single_arm_cable_row', 'barbell_inverted_row', 'feet_elevated_inverted_row',
  'table_inverted_row', 'sled_rope_pull'
)
  and heavy_ok;

alter table exercises add column if not exists is_combo boolean not null default false;
comment on column exercises.is_combo is
  'Kombi-Übung aus zwei Bewegungen (z. B. Step-Up to Press, Thruster): im v3-Kraftblock nur als leichte Ergänzung, nie im Haupt-Musterplatz.';

update exercises set is_combo = true, updated_at = now()
where slug in ('dumbbell_step_up_to_press', 'dumbbell_thruster', 'landmine_squat_to_press');

update exercises set strength_pattern = 'hinge', updated_at = now()
where slug = 'trap_bar_deadlift' and strength_pattern is distinct from 'hinge';

commit;
