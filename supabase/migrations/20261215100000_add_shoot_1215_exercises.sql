-- Dreh 15.12. (Rest, Mobility & Matte):
--   neu: half_kneeling_rotational_med_ball_slam — Halbkniestand (Kopie von rotational_med_ball_slam)
--   neu: wrist_mobility_routine                 — Handgelenk-Routine im Vierfüßler (Kopie von wrist_mobility_circles)
--   neu: knuckle_rocks                          — Vierfüßler auf den Fäusten (Kopie von plate_wrist_rocks, ohne Gerät)
--   neu: thoracic_extension                     — Rolle unter den Schulterblättern, Arme lang über Kopf (Kopie von thoracic_foam_roll)
--   neu: banded_fire_hydrant                    — Band über den Knien (Kopie von fire_hydrant)
--   neu: kettlebell_sumo_squat                  — KB vor der Brust (Kopie von kettlebell_goblet_squat)
--   neu: dumbbell_sumo_squat                    — Kurzhantel hängend zwischen den Beinen (Kopie von goblet_squat)
--   neu: banded_standing_hip_extension          — Band um die Knöchel, im Stand (Kopie von banded_kickback)
-- DB/KB-Trennung wie am 06.12. („Video soll zum Gerät passen"): loaded_lateral_lunge wurde mit
-- Kettlebell gedreht → „Kettlebell Lateral Lunge", nur Kettlebell; dumbbell_lateral_lunge nur Kurzhantel.
--
-- Ohne Video/Thumbnail. Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

create temp table new_ex (slug text, src text, name text, min_level int, intensity int, equipment text[],
  environments text[], descr jsonb) on commit drop;

insert into new_ex values
  ('half_kneeling_rotational_med_ball_slam', 'rotational_med_ball_slam', 'Half-Kneeling Rotational Med Ball Slam', 10, 5,
   array['medicine_ball'], null,
   '{"de": "Im Halbkniestand den Medizinball über den Kopf führen und mit einer kraftvollen Rumpfrotation seitlich neben das vordere Knie auf den Boden schmettern. Ball aufnehmen und wiederholen, dann Seite wechseln. Die Hüfte bleibt ruhig — die Kraft kommt aus Rumpf und Schultern.", "en": "From a half-kneeling position, bring the medicine ball overhead and slam it to the floor beside your front knee with a powerful trunk rotation. Pick up the ball and repeat, then switch sides. The hips stay quiet — the power comes from your trunk and shoulders."}'),
  ('wrist_mobility_routine', 'wrist_mobility_circles', 'Wrist Mobility Routine', 1, 1,
   array[]::text[], null,
   '{"de": "Handgelenk-Routine im Vierfüßlerstand, je 10 Wiederholungen: Handflächen nach vorn, zur Seite und nach hinten gedreht vor und zurück lehnen, dann auf den Handrücken. Langsam und nur so weit, wie es sich gut anfühlt. Bereitet die Handgelenke auf Stütz-, Druck- und Wurfbewegungen vor.", "en": "Wrist routine on all fours, 10 reps each: lean forward and back with your palms turned forward, to the side and backward, then on the backs of your hands. Move slowly and only as far as feels good. Prepares the wrists for support, pressing and throwing."}'),
  ('knuckle_rocks', 'plate_wrist_rocks', 'Knuckle Rocks', 1, 2,
   array[]::text[], array['gym', 'home', 'outdoor'],
   '{"de": "Im Vierfüßlerstand auf den Fäusten abstützen, Handgelenke gerade. Langsam vor und zurück wiegen, sodass das Gewicht über die Knöchel wandert. Kräftigt Handgelenke und Unterarme und gewöhnt die Faust an Belastung — gut für Kampfsport und Stützübungen.", "en": "On all fours, support yourself on your fists with straight wrists. Slowly rock forward and back so the weight travels over your knuckles. Strengthens the wrists and forearms and conditions the fist for load — great for combat sports and support work."}'),
  ('thoracic_extension', 'thoracic_foam_roll', 'Thoracic Extension', 1, 2,
   array['foam_roller'], null,
   '{"de": "Rückenlage mit der Faszienrolle quer unter den Schulterblättern, Füße aufgestellt, Gesäß am Boden. Arme lang über den Kopf strecken und den oberen Rücken über die Rolle nach hinten sinken lassen, ruhig atmen. Der untere Rücken bleibt neutral. Öffnet die Brustwirbelsäule für Überkopf-Bewegungen.", "en": "Lie on your back with a foam roller across your shoulder blades, feet planted, hips on the floor. Reach your arms long overhead and let your upper back sink back over the roller, breathing calmly. Keep the lower back neutral. Opens the thoracic spine for overhead movements."}'),
  ('banded_fire_hydrant', 'fire_hydrant', 'Banded Fire Hydrant', 5, 3,
   array['resistance_band'], null,
   '{"de": "Vierfüßlerstand mit einem Miniband über den Knien. Ein Knie angewinkelt gegen den Bandwiderstand zur Seite heben, kurz halten, kontrolliert absenken. Becken und Rumpf bleiben ruhig. Aktiviert den seitlichen Gesäßmuskel stärker als ohne Band.", "en": "On all fours with a mini band above your knees. Lift one bent knee out to the side against the band, pause, lower under control. Keep the pelvis and trunk still. Activates the side glutes more than the bodyweight version."}'),
  ('kettlebell_sumo_squat', 'kettlebell_goblet_squat', 'Kettlebell Sumo Squat', 10, 5,
   array['kettlebell'], null,
   '{"de": "Weiter Stand, Zehen nach außen, eine Kettlebell vor der Brust. Tief zwischen die Beine absenken, die Knie zeigen über die Zehen, der Oberkörper bleibt aufrecht. Über die ganze Fußsohle hochdrücken. Kräftigt Oberschenkel, Adduktoren und Gesäß.", "en": "Wide stance, toes turned out, a kettlebell held at your chest. Sink deep between your legs with the knees tracking over the toes and the torso upright. Drive up through the whole foot. Strengthens the quads, adductors and glutes."}'),
  ('dumbbell_sumo_squat', 'goblet_squat', 'Dumbbell Sumo Squat', 10, 5,
   array['dumbbell'], null,
   '{"de": "Weiter Stand, Zehen nach außen, eine Kurzhantel hängt mit gestreckten Armen zwischen den Beinen. Tief absenken, bis die Hantel fast den Boden berührt, Brust raus, Knie über den Zehen. Über die ganze Fußsohle hochdrücken. Kräftigt Oberschenkel, Adduktoren und Gesäß.", "en": "Wide stance, toes turned out, a dumbbell hanging between your legs with straight arms. Lower until the dumbbell almost touches the floor, chest up, knees over the toes. Drive up through the whole foot. Strengthens the quads, adductors and glutes."}'),
  ('banded_standing_hip_extension', 'banded_kickback', 'Banded Standing Hip Extension', 1, 3,
   array['resistance_band'], null,
   '{"de": "Im Stand mit einem Miniband um die Knöchel, mit einer Hand leicht abstützen. Das gestreckte Bein gegen den Bandwiderstand nach hinten führen, kurz halten, kontrolliert zurück. Oberkörper aufrecht, kein Hohlkreuz. Aktiviert das Gesäß vor dem Training.", "en": "Standing with a mini band around your ankles, holding on lightly with one hand. Push the straight leg back against the band, pause, return under control. Keep the torso upright without arching your lower back. Activates the glutes before training."}');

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

-- DB/KB-Trennung Lateral Lunge: Name und Gerät passend zum Video
update exercises set name = 'Kettlebell Lateral Lunge', updated_at = now()
where slug = 'loaded_lateral_lunge' and name is distinct from 'Kettlebell Lateral Lunge';

update exercises
set description = d.descr ->> 'en', description_i18n = d.descr, updated_at = now()
from (values (
  'loaded_lateral_lunge',
  '{"de": "Lateral Lunge mit einer Kettlebell vor der Brust (Goblet). Die Last zwingt den Rumpf aufrecht und macht die seitliche Beinkraft progressiv belastbar.", "en": "Lateral lunge holding a kettlebell at the chest (goblet). The load keeps the torso tall and lets you progressively overload lateral leg strength."}'::jsonb
)) as d(slug, descr)
where exercises.slug = d.slug and exercises.description_i18n is distinct from d.descr;

delete from exercise_equipments x
using exercises e, equipments q
where x.exercise_id = e.id and x.equipment_id = q.id
  and ((e.slug = 'loaded_lateral_lunge' and q.slug = 'dumbbell')
    or (e.slug = 'dumbbell_lateral_lunge' and q.slug = 'kettlebell'));

commit;
