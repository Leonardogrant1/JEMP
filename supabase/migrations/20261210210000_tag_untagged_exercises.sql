-- Audit der Übungen ohne Kennzeichnung (10.12., Schritt 2 nach 20261210200000).
-- Nur vorhandene Tags. Maßstab sind die bereits getaggten Geschwister
-- (sliding_leg_curl, toe_touch_crunch, prowler_push_sprint, reverse_lunge,
-- loaded_deep_squat_hold, overhead_triceps_stretch, prone_weighted_shoulder_lift_off)
-- und die Beispiele im Extraktions-Prompt (schweres Wadenheben → ankle_plantar,
-- tiefe Hocke → hip_flexion_loaded_deep). Leichte Übungen behalten bei light_only
-- ihren Platz (Heavy-Filter), fallen aber bei block raus.
-- Bewusst ohne Tag: Atmung, Dehnungen/Foam Rolls ohne Endstellung, Band-Aktivierung,
-- Nacken, Tibialis, Bike/Rudern/Schattenboxen.
-- Idempotent.

with pairs(exercise_slug, tag_slug) as (
  values
    -- Hamstring unter Last (wie sliding_leg_curl / sl_romanian_deadlift / banded_romanian_deadlift)
    ('lying_leg_curl',                   'hamstring_high_speed_load'),
    ('seated_leg_curl',                  'hamstring_high_speed_load'),
    ('wall_supported_hamstring_curl',    'hamstring_high_speed_load'),
    ('single_leg_rdl_lateral_reach',     'hamstring_high_speed_load'),
    ('banded_good_morning',              'hamstring_high_speed_load'),
    ('b_skip_drill',                     'hamstring_high_speed_load'),

    -- Rumpfbeugung unter Last (wie toe_touch_crunch)
    ('bicycle_crunch',                   'spinal_flexion_loaded'),
    ('reverse_crunch',                   'spinal_flexion_loaded'),
    ('banded_bicycle',                   'spinal_flexion_loaded'),
    ('medicine_ball_slam',               'spinal_flexion_loaded'),

    -- Wade / Achillessehne: beladenes Wadenheben, Sprung- und Lauf-Drills, Schlitten
    ('barbell_standing_calf_raise',      'ankle_plantar_load_explosive'),
    ('dumbbell_single_leg_calf_raise',   'ankle_plantar_load_explosive'),
    ('kettlebell_single_leg_calf_raise', 'ankle_plantar_load_explosive'),
    ('rapid_single_leg_side_plate_taps', 'ankle_plantar_load_explosive'),
    ('a_skip_drill',                     'ankle_plantar_load_explosive'),
    ('b_skip_drill',                     'ankle_plantar_load_explosive'),
    ('high_knees',                       'ankle_plantar_load_explosive'),
    ('butt_kicks',                       'ankle_plantar_load_explosive'),
    ('sprint_in_place',                  'ankle_plantar_load_explosive'),
    ('sled_push',                        'ankle_plantar_load_explosive'),

    -- Seitliche Sprunggelenk-Belastung
    ('rapid_single_leg_side_plate_taps', 'ankle_lateral_stress'),

    -- Sprung / Landung
    ('elevated_knee_drive_lunge_jump',   'jumping_landing'),
    ('jumping_jacks',                    'jumping_landing'),

    -- Tiefe Hüftbeugung (wie reverse_lunge; tiefe Hocke laut Prompt)
    ('elevated_knee_drive_lunge_jump',   'hip_flexion_loaded_deep'),
    ('walking_lunge',                    'hip_flexion_loaded_deep'),
    ('dumbbell_walking_lunge',           'hip_flexion_loaded_deep'),
    ('deep_squat_hold',                  'hip_flexion_loaded_deep'),

    -- Tiefe Kniebeugung (wie goblet_squat / loaded_deep_squat_hold)
    ('deep_squat_hold',                  'deep_knee_flexion_loaded'),
    ('landmine_squat_to_press',          'deep_knee_flexion_loaded'),

    -- Adduktoren unter Last (Leiste)
    ('cable_hip_adduction',              'adductor_loaded_stretch'),
    ('standing_banded_hip_adduction',    'adductor_loaded_stretch'),
    ('side_lying_hip_adduction',         'adductor_loaded_stretch'),

    -- Schulter in Endstellung (wie overhead_triceps_stretch / prone_weighted_shoulder_lift_off)
    ('medicine_ball_slam',               'shoulder_end_range'),
    ('prone_shoulder_lift_off',          'shoulder_end_range'),
    ('shoulder_cars',                    'shoulder_end_range'),
    ('kneeling_lat_stretch',             'shoulder_end_range'),
    ('doorway_chest_stretch',            'shoulder_end_range'),

    -- Stütz auf gestreckten Handgelenken (wie mountain_climber / spiderman_plank)
    ('plank_shoulder_tap',               'wrist_extension_loaded')
)
insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select e.id, t.id
from pairs p
join exercises e on e.slug = p.exercise_slug
join contraindication_tags t on t.slug = p.tag_slug
on conflict do nothing;
