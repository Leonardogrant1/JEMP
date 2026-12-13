-- Dreh 13.12. (Rest vom 12.12. + Lücken):
--   neues Equipment: curved_treadmill (motorloses, gebogenes Laufband; nur Gym)
--   neu: curved_treadmill_sprint               — Sprint-Intervalle auf dem Curved Treadmill (Kopie von air_bike_ride)
--   neu: kettlebell_loaded_cossack_squat       — KB-Variante (Kopie von loaded_cossack_squat)
--   neu: kettlebell_loaded_deep_lunge_rotation — KB-Variante (Kopie von loaded_deep_lunge_rotation)
--   neu: split_squat_rotation                  — ohne Gewicht (Kopie von kb_split_squat_rotation)
--   neu: dumbbell_single_leg_hip_thrust        — Kurzhantel auf der Hüfte (Kopie von single_leg_hip_thrust)
--   neu: loaded_prone_neck_extension           — Hantelscheibe am Hinterkopf (Kopie von prone_neck_extension)
--   neu: loaded_supine_neck_flexion            — Hantelscheibe auf der Stirn (Kopie von supine_neck_flexion)
-- DB/KB-Trennung wie am 06.12. („Video soll zum Gerät passen"): loaded_cossack_squat und
-- loaded_deep_lunge_rotation nur noch Kurzhantel, kb_split_squat_rotation nur noch Kettlebell.
--
-- Ohne Video/Thumbnail. Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

-- Equipment: Curved Treadmill, nur im Gym
insert into equipments (slug, name_i18n)
select 'curved_treadmill', jsonb_build_object('en', 'Curved Treadmill', 'de', 'Curved Treadmill')
where not exists (select 1 from equipments where slug = 'curved_treadmill');

insert into environment_equipments (environment_id, equipment_id)
select env.id, eq.id
from environments env
join equipments eq on eq.slug = 'curved_treadmill'
where env.slug = 'gym'
  and not exists (
    select 1 from environment_equipments ee where ee.environment_id = env.id and ee.equipment_id = eq.id);

create temp table new_ex (slug text, src text, name text, min_level int, intensity int, equipment text[],
  environments text[], descr jsonb) on commit drop;

insert into new_ex values
  ('curved_treadmill_sprint', 'air_bike_ride', 'Curved Treadmill Sprint', 1, 7, array['curved_treadmill'], array['gym'],
   '{"de": "Sprint auf dem gebogenen Laufband ohne Motor — du bestimmst das Tempo selbst. Auf dem Vorfuß laufen, leicht nach vorn lehnen und die Knie hochtreiben: je weiter vorn du läufst, desto schneller wird das Band. Zum Abbremsen nach hinten in den flachen Teil gehen. Ideal für Sprint-Intervalle im Gym.", "en": "Sprint on the curved, non-motorized treadmill — you set the pace yourself. Stay on the balls of your feet, lean slightly forward and drive your knees: the further forward you run, the faster the belt moves. Step back into the flat part to slow down. Ideal for sprint intervals in the gym."}'),
  ('kettlebell_loaded_cossack_squat', 'loaded_cossack_squat', 'Kettlebell Loaded Cossack Squat', 30, 5, array['kettlebell'], null,
   '{"de": "Seitliche Kniebeuge mit einer Kettlebell vor der Brust, tief über ein gebeugtes Bein bei gestrecktem anderen, die Zehen des gestreckten Beins zeigen nach oben. Kräftigt Beine und Adduktoren und verbessert die seitliche Beweglichkeit unter Last.", "en": "Lateral squat holding a kettlebell at your chest, sinking deep over one bent leg while the other stays extended with the toes pointing up. Strengthens the legs and adductors and improves lateral mobility under load."}'),
  ('kettlebell_loaded_deep_lunge_rotation', 'loaded_deep_lunge_rotation', 'Kettlebell Loaded Deep Lunge with Rotation', 30, 5, array['kettlebell'], null,
   '{"de": "Tiefer Ausfallschritt mit einer Kettlebell vor der Brust und Rotation des Oberkörpers zur vorderen Seite. Öffnet Hüfte und Brustwirbelsäule und baut Rumpfstabilität unter Last auf.", "en": "Deep lunge holding a kettlebell at your chest with a torso rotation toward the front leg. Opens the hips and thoracic spine and builds trunk stability under load."}'),
  ('split_squat_rotation', 'kb_split_squat_rotation', 'Split Squat with Rotation', 15, 4, array[]::text[], array['gym', 'home', 'outdoor'],
   '{"de": "Split Squat ohne Gewicht, die Hände vor der Brust: in der tiefen Position den Oberkörper über das vordere Bein rotieren, zurückdrehen, hochdrücken. Beinkraft plus Rotationskontrolle — wie im Sport.", "en": "Bodyweight split squat with your hands at your chest: in the bottom position rotate the torso over the front leg, return, drive up. Leg strength plus rotational control — like in sport."}'),
  ('dumbbell_single_leg_hip_thrust', 'single_leg_hip_thrust', 'Dumbbell Single-Leg Hip Thrust', 25, 7, array['dumbbell', 'bench'], array['gym', 'home'],
   '{"de": "Einbeiniger Hip Thrust mit den Schultern auf der Bank und einer Kurzhantel auf der Hüfte: Hüfte explosiv strecken, oben kurz halten, kontrolliert absenken. Das freie Bein bleibt angewinkelt in der Luft.", "en": "Single-leg hip thrust with your shoulders on a bench and a dumbbell on your hips: extend the hips forcefully, pause at the top, lower under control. Keep the free leg bent in the air."}'),
  ('loaded_prone_neck_extension', 'prone_neck_extension', 'Loaded Prone Neck Extension', 20, 3, array['plate', 'bench'], array['gym'],
   '{"de": "In Bauchlage auf der Bank mit dem Kopf über der Kante, eine Hantelscheibe mit beiden Händen am Hinterkopf halten. Den Kopf kontrolliert heben, bis Nacken und Rücken eine Linie bilden, kurz halten, langsam senken. Leichtes Gewicht wählen.", "en": "Lying face down on a bench with your head off the edge, hold a weight plate against the back of your head with both hands. Lift the head under control until neck and back form one line, pause, lower slowly. Choose a light weight."}'),
  ('loaded_supine_neck_flexion', 'supine_neck_flexion', 'Loaded Supine Neck Flexion', 20, 3, array['plate', 'bench'], array['gym'],
   '{"de": "In Rückenlage auf der Bank mit dem Kopf über der Kante, eine Hantelscheibe mit beiden Händen auf der Stirn halten. Das Kinn kontrolliert zur Brust heben, kurz halten, langsam senken. Leichtes Gewicht wählen — kräftigt die vordere Halsmuskulatur.", "en": "Lying on your back on a bench with your head off the edge, hold a weight plate on your forehead with both hands. Lift the chin toward your chest under control, pause, lower slowly. Choose a light weight — strengthens the front of the neck."}');

insert into exercises (name, slug, category_id, body_region, dominant_region, movement_pattern, strength_pattern,
  covered_patterns, core_type, min_level, max_level, intensity_score, exercise_type, mobility_type,
  measurement_type, laterality, movement_type, is_explosive, isometric_type, plyo_type, plyo_slot, plyo_direction,
  sprint_type, is_sport_specific, image_group, family, dosing_override, description, description_i18n)
select n.name, n.slug, k.category_id, k.body_region, k.dominant_region, k.movement_pattern, k.strength_pattern,
  k.covered_patterns, k.core_type, n.min_level, k.max_level, n.intensity, k.exercise_type, k.mobility_type,
  k.measurement_type, k.laterality, k.movement_type, k.is_explosive, k.isometric_type, k.plyo_type, k.plyo_slot,
  k.plyo_direction, k.sprint_type, k.is_sport_specific, k.image_group, k.family, k.dosing_override,
  n.descr ->> 'en', n.descr
from new_ex n
join exercises k on k.slug = n.src
where not exists (select 1 from exercises e where e.slug = n.slug);

-- Equipment: immer explizit (leeres Array = ohne Gerät)
insert into exercise_equipments (exercise_id, equipment_id)
select e.id, q.id
from new_ex n
join exercises e on e.slug = n.slug
join equipments q on q.slug = any(n.equipment)
where not exists (select 1 from exercise_equipments y where y.exercise_id = e.id and y.equipment_id = q.id);

-- Umgebungen: eigene, sonst die der Vorlage
insert into exercise_environments (exercise_id, environment_id)
select e.id, v.id
from new_ex n
join exercises e on e.slug = n.slug
join environments v on v.slug = any(n.environments)
where n.environments is not null
  and not exists (select 1 from exercise_environments y where y.exercise_id = e.id and y.environment_id = v.id);

insert into exercise_environments (exercise_id, environment_id)
select e.id, x.environment_id
from new_ex n
join exercises e on e.slug = n.slug
join exercises k on k.slug = n.src
join exercise_environments x on x.exercise_id = k.id
where n.environments is null
  and not exists (
    select 1 from exercise_environments y where y.exercise_id = e.id and y.environment_id = x.environment_id);

-- Blöcke, Regionen, Kontraindikationen und Sportgruppen der Vorlage
insert into exercise_blocks (exercise_id, block_type_id)
select e.id, b.block_type_id
from new_ex n
join exercises e on e.slug = n.slug
join exercises k on k.slug = n.src
join exercise_blocks b on b.exercise_id = k.id
where not exists (select 1 from exercise_blocks y where y.exercise_id = e.id and y.block_type_id = b.block_type_id);

insert into exercise_regions (exercise_id, region, role)
select e.id, r.region, r.role
from new_ex n
join exercises e on e.slug = n.slug
join exercises k on k.slug = n.src
join exercise_regions r on r.exercise_id = k.id
where not exists (select 1 from exercise_regions x where x.exercise_id = e.id and x.region = r.region);

insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select e.id, c.contraindication_tag_id
from new_ex n
join exercises e on e.slug = n.slug
join exercises k on k.slug = n.src
join exercise_contraindications c on c.exercise_id = k.id
where not exists (
  select 1 from exercise_contraindications x
  where x.exercise_id = e.id and x.contraindication_tag_id = c.contraindication_tag_id);

insert into exercise_sport_groups (exercise_id, sport_group)
select e.id, g.sport_group
from new_ex n
join exercises e on e.slug = n.slug
join exercises k on k.slug = n.src
join exercise_sport_groups g on g.exercise_id = k.id
where not exists (
  select 1 from exercise_sport_groups x where x.exercise_id = e.id and x.sport_group = g.sport_group);

-- DB/KB-Trennung: Name und Gerät passend zum Video
update exercises set name = d.name
from (values
  ('loaded_cossack_squat', 'Dumbbell Loaded Cossack Squat'),
  ('loaded_deep_lunge_rotation', 'Dumbbell Loaded Deep Lunge with Rotation'),
  ('kb_split_squat_rotation', 'Kettlebell Split Squat with Rotation')
) as d(slug, name)
where exercises.slug = d.slug and exercises.name is distinct from d.name;

delete from exercise_equipments x
using exercises e, equipments q
where x.exercise_id = e.id and x.equipment_id = q.id
  and ((e.slug in ('loaded_cossack_squat', 'loaded_deep_lunge_rotation') and q.slug = 'kettlebell')
    or (e.slug = 'kb_split_squat_rotation' and q.slug = 'dumbbell'));

update exercises
set description = d.descr ->> 'en', description_i18n = d.descr
from (values (
  'kb_split_squat_rotation',
  '{"de": "Split Squat mit einer Kettlebell vor der Brust: in der tiefen Position den Oberkörper über das vordere Bein rotieren, zurückdrehen, hochdrücken. Beinkraft plus Rotationskontrolle — wie im Sport.", "en": "Split squat holding a kettlebell at your chest: in the bottom position rotate the torso over the front leg, return, drive up. Leg strength plus rotational control — like in sport."}'::jsonb
)) as d(slug, descr)
where exercises.slug = d.slug and exercises.description_i18n is distinct from d.descr;

update exercises set updated_at = now()
where slug in ('loaded_cossack_squat', 'loaded_deep_lunge_rotation', 'kb_split_squat_rotation');

commit;
