-- Dosierungssystem (Spec 2026-12-01), Teil 3: Tags an bestehenden Übungen.
--
-- plyo_slot bestimmt die Dosierung im Plyo-Block, plyo_direction wird vorerst
-- nur gepflegt (Gewichtung nach Sportgruppe folgt später). Tag-Liste von
-- Leonardo am 01.12. geprüft.
--
-- Ohne plyo_slot bleibt, was kein Sprung/Wurf ist — diese Übungen fallen damit
-- aus dem Plyo-Pool: leg_swing_front_to_back, leg_swing_side_to_side,
-- band_pull_apart, scapular_pull_up, reverse_lunge_knee_drive.
-- explosive_cable_swing: Slot gesetzt, Richtung offen (keine Beschreibung in
-- der DB — Hinge oder Rotation ist noch zu klären).

begin;
set local lock_timeout = '5s';

-- ── Plyo: Slot + Richtung ───────────────────────────────────────────────────
update public.exercises e
  set plyo_slot = t.slot::public.plyo_slot,
      plyo_direction = t.direction::public.plyo_direction,
      updated_at = now()
from (values
  -- Unterkörper
  ('squat_jump_to_stick',                  'landing',   'vertical'),
  ('dumbbell_split_drop_catches',          'landing',   'vertical'),
  ('box_jump',                             'explosive', 'vertical'),
  ('vertical_jump',                        'explosive', 'vertical'),
  ('jump_squat',                           'explosive', 'vertical'),
  ('tuck_jump',                            'explosive', 'vertical'),
  ('single_leg_box_jump',                  'explosive', 'vertical'),
  ('alternating_jump_lunge',               'explosive', 'vertical'),
  ('bulgarian_split_squat_high_knee_jump', 'explosive', 'vertical'),
  ('elevated_knee_drive_lunge_jump',       'explosive', 'vertical'),
  ('star_jump',                            'explosive', 'vertical'),
  ('dumbbell_clean',                       'explosive', 'vertical'),
  ('dumbbell_snatch',                      'explosive', 'vertical'),
  ('depth_jump',                           'explosive', 'vertical'),
  ('broad_jump',                           'explosive', 'horizontal'),
  ('lateral_bounds',                       'explosive', 'lateral'),
  ('skater_jump',                          'explosive', 'lateral'),
  ('mb_skater_hops',                       'explosive', 'lateral'),
  ('lateral_skater_hop_to_plate',          'explosive', 'lateral'),
  ('pogos',                                'reactive',  'vertical'),
  ('single_leg_pogo_hop',                  'reactive',  'vertical'),
  ('hurdle_hops',                          'reactive',  'vertical'),
  ('single_leg_reactive_box_jump',         'reactive',  'vertical'),
  ('side_to_side_hops',                    'reactive',  'lateral'),
  ('lateral_hurdle_hop',                   'reactive',  'lateral'),
  ('rapid_single_leg_side_plate_taps',     'reactive',  'lateral'),
  -- Oberkörper (kein landing-Slot)
  ('clap_push_up',                         'explosive', 'horizontal'),
  ('depth_push_up',                        'explosive', 'horizontal'),
  ('incline_plyo_push_up',                 'explosive', 'horizontal'),
  ('kneeling_plyo_push_up',                'explosive', 'horizontal'),
  ('med_ball_chest_pass',                  'explosive', 'horizontal'),
  ('explosive_cable_press',                'explosive', 'horizontal'),
  ('explosive_cable_row',                  'explosive', 'horizontal'),
  ('medicine_ball_slam',                   'explosive', 'vertical'),
  ('med_ball_overhead_throw',              'explosive', 'vertical'),
  -- Beschreibung: „upward hip extension toss" → vertikal, nicht rotational
  ('med_ball_scoop_toss',                  'explosive', 'vertical'),
  ('rotational_med_ball_slam',             'explosive', 'rotational'),
  ('rotational_med_ball_throw',            'explosive', 'rotational'),
  ('explosive_rotational_cable_press',     'explosive', 'rotational'),
  ('landmine_punch_throw',                 'explosive', 'rotational'),
  ('landmine_switch_punch',                'explosive', 'rotational'),
  ('explosive_cable_swing',                'explosive', null),
  ('wall_plyo_push_up',                    'reactive',  'horizontal')
) as t (slug, slot, direction)
where e.slug = t.slug;

-- ── Deckel für hochintensive Übungen ────────────────────────────────────────
update public.exercises
  set dosing_override = '{"max_sets": 3, "max_reps": 5}'::jsonb, updated_at = now()
  where slug in ('depth_jump', 'depth_push_up');

-- ── Isometrie ───────────────────────────────────────────────────────────────
-- copenhagen_hip_adduction ist die DYNAMISCHE Variante (die haltende ist
-- copenhagen_plank) → raus aus der Isometrie, Wiederholungen.
update public.exercises
  set movement_pattern = 'legs', measurement_type = 'reps', updated_at = now()
  where slug = 'copenhagen_hip_adduction';

update public.exercises
  set isometric_type = 'yielding', updated_at = now()
  where movement_pattern = 'isometric';

-- Tragen über Zeit zählt als Halten; die Einheit muss dann Sekunden sein.
update public.exercises
  set measurement_type = 'duration', updated_at = now()
  where slug in ('farmers_walk', 'suitcase_carry') and measurement_type <> 'duration';

-- Einzige überwindende Isometrie im Bestand (zieht gegen die fixierte Stange).
update public.exercises
  set isometric_type = 'overcoming', updated_at = now()
  where slug = 'isometric_mid_thigh_pull';

commit;
