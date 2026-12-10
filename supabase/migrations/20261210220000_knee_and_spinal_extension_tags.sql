-- Zwei neue Kontraindikations-Tags (10.12.).
--   knee_extension_loaded: Knie streckt gegen Last (Quadrizeps, Patella/Patellasehne).
--     Für Patellasehne, Jumper's Knee, Osgood-Schlatter, Kreuzband-Reha — bisher nur
--     über deep_knee_flexion_loaded/jumping_landing abgebildet, Leg Extension, Wall Sit
--     und Step-Ups blieben drin. Alle knie-dominanten Kraftübungen unabhängig von der
--     Tiefe; Sprünge laufen über jumping_landing, Mobility (deep_squat_hold, Cossack,
--     Lunge-Dehnungen) bleibt ohne.
--   spinal_extension_loaded: Lendenwirbelsäule streckt gegen Last oder in Endstellung.
--     Für Facettengelenke, Spondylolyse/-listhese — bisher ohne passenden Tag.
-- Die App braucht für beide die Labels injuries.tag_<slug> (de/en), bevor die
-- Migration auf Prod geht; ältere App-Versionen zeigen sonst den rohen Schlüssel.
-- Idempotent.

insert into contraindication_tags (slug) values
  ('knee_extension_loaded'),
  ('spinal_extension_loaded')
on conflict (slug) do nothing;

with pairs(exercise_slug, tag_slug) as (
  values
    ('assisted_pistol_squat',               'knee_extension_loaded'),
    ('atg_split_squat',                     'knee_extension_loaded'),
    ('back_squat',                          'knee_extension_loaded'),
    ('banded_squat',                        'knee_extension_loaded'),
    ('barbell_reverse_lunge',               'knee_extension_loaded'),
    ('barbell_reverse_lunge_with_rotation', 'knee_extension_loaded'),
    ('bodyweight_squat',                    'knee_extension_loaded'),
    ('bulgarian_split_squat',               'knee_extension_loaded'),
    ('curtsy_lunge',                        'knee_extension_loaded'),
    ('dumbbell_bulgarian_split_squat',      'knee_extension_loaded'),
    ('dumbbell_curtsy_lunge',               'knee_extension_loaded'),
    ('dumbbell_goblet_reverse_lunge',       'knee_extension_loaded'),
    ('dumbbell_lateral_lunge',              'knee_extension_loaded'),
    ('dumbbell_single_leg_sit_to_stand',    'knee_extension_loaded'),
    ('dumbbell_split_squat',                'knee_extension_loaded'),
    ('dumbbell_step_up_to_press',           'knee_extension_loaded'),
    ('dumbbell_thruster',                   'knee_extension_loaded'),
    ('dumbbell_walking_lunge',              'knee_extension_loaded'),
    ('front_squat',                         'knee_extension_loaded'),
    ('goblet_squat',                        'knee_extension_loaded'),
    ('kb_split_squat_rotation',             'knee_extension_loaded'),
    ('kettlebell_curtsy_lunge',             'knee_extension_loaded'),
    ('kettlebell_goblet_squat',             'knee_extension_loaded'),
    ('kettlebell_reverse_lunge',            'knee_extension_loaded'),
    ('landmine_curtsy_lunge',               'knee_extension_loaded'),
    ('landmine_single_leg_squat',           'knee_extension_loaded'),
    ('landmine_squat_to_press',             'knee_extension_loaded'),
    ('lateral_lunge',                       'knee_extension_loaded'),
    ('lateral_step_up',                     'knee_extension_loaded'),
    ('leg_extension',                       'knee_extension_loaded'),
    ('leg_press',                           'knee_extension_loaded'),
    ('loaded_atg_split_squat',              'knee_extension_loaded'),
    ('loaded_cossack_squat',                'knee_extension_loaded'),
    ('loaded_deep_lunge_rotation',          'knee_extension_loaded'),
    ('loaded_deep_squat_hold',              'knee_extension_loaded'),
    ('loaded_lateral_lunge',                'knee_extension_loaded'),
    ('overcoming_isometric_split_squat',    'knee_extension_loaded'),
    ('overhead_squat_loaded',               'knee_extension_loaded'),
    ('pistol_squat',                        'knee_extension_loaded'),
    ('reverse_landmine_pistol_squat',       'knee_extension_loaded'),
    ('reverse_lunge',                       'knee_extension_loaded'),
    ('reverse_lunge_knee_drive',            'knee_extension_loaded'),
    ('split_squat',                         'knee_extension_loaded'),
    ('sumo_squat',                          'knee_extension_loaded'),
    ('walking_lunge',                       'knee_extension_loaded'),
    ('wall_sit',                            'knee_extension_loaded'),
    ('zercher_reverse_lunge_with_rotation', 'knee_extension_loaded'),
    ('zercher_squat',                       'knee_extension_loaded'),

    ('back_extension_45deg',                'spinal_extension_loaded'),
    ('reverse_hyperextension',              'spinal_extension_loaded'),
    ('superman_hold',                       'spinal_extension_loaded'),
    ('cobra_stretch',                       'spinal_extension_loaded')
)
insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select e.id, t.id
from pairs p
join exercises e on e.slug = p.exercise_slug
join contraindication_tags t on t.slug = p.tag_slug
on conflict do nothing;
