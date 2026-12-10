-- Kennzeichnungs-Lücken schließen (10.12.).
-- Anlass: Notiz "Kein Bankdrücken wegen Schulter" wurde zu shoulder_end_range
-- (block) extrahiert, bench_press trug aber keine Kennzeichnung und blieb im Plan.
--   shoulder_end_range: Bank-/Maschinen-Drücken mit tiefer Schulter-Dehnung unten,
--                       Dips, Pullover (Boden-, Band- und Landmine-Drücken bewusst nicht)
--   deep_knee_flexion_loaded: Beinpresse, einbeinige tiefe Kniebeugen, Ausfallschritte
--                       (analog split_squat / Reverse-Lunge-Varianten)
--   overhead_pressing: Drücken über Kopf, das bisher fehlte
-- Idempotent.

with pairs(exercise_slug, tag_slug) as (
  values
    ('bench_press',                      'shoulder_end_range'),
    ('incline_bench_press',              'shoulder_end_range'),
    ('incline_dumbbell_press',           'shoulder_end_range'),
    ('machine_chest_press',              'shoulder_end_range'),
    ('machine_incline_chest_press',      'shoulder_end_range'),
    ('decline_weighted_push_up',         'shoulder_end_range'),
    ('dips',                             'shoulder_end_range'),
    ('weighted_dip',                     'shoulder_end_range'),
    ('chair_dip',                        'shoulder_end_range'),
    ('plate_pullover',                   'shoulder_end_range'),

    ('leg_press',                        'deep_knee_flexion_loaded'),
    ('reverse_landmine_pistol_squat',    'deep_knee_flexion_loaded'),
    ('dumbbell_single_leg_sit_to_stand', 'deep_knee_flexion_loaded'),
    ('curtsy_lunge',                     'deep_knee_flexion_loaded'),
    ('dumbbell_curtsy_lunge',            'deep_knee_flexion_loaded'),
    ('kettlebell_curtsy_lunge',          'deep_knee_flexion_loaded'),
    ('landmine_curtsy_lunge',            'deep_knee_flexion_loaded'),
    ('walking_lunge',                    'deep_knee_flexion_loaded'),
    ('dumbbell_walking_lunge',           'deep_knee_flexion_loaded'),

    ('machine_shoulder_press',              'overhead_pressing'),
    ('landmine_squat_to_press',             'overhead_pressing'),
    ('plate_halo_to_press',                 'overhead_pressing'),
    ('barbell_clean_and_press',             'overhead_pressing'),
    ('double_dumbbell_clean_and_press',     'overhead_pressing'),
    ('single_arm_dumbbell_clean_and_press', 'overhead_pressing')
)
insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select e.id, t.id
from pairs p
join exercises e on e.slug = p.exercise_slug
join contraindication_tags t on t.slug = p.tag_slug
on conflict do nothing;
