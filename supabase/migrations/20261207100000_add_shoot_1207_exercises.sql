-- Neue Übungen aus dem Dreh 07.12. (Lower-Body-Plyo, Karten mit „(neu)"):
--   dumbbell_split_squat                 — Split Squat mit Kurzhanteln (Kopie von split_squat)
--   single_leg_box_jump_with_knee_drive  — einbeiniger Box Jump, freies Knie hochziehen (Kopie von single_leg_box_jump)
--   kettlebell_split_drop_catches        — Split Drop Catches mit Kettlebells (Kopie von dumbbell_split_drop_catches)
-- Equipment-Varianten zählen über exerciseFamily (Slug ohne Equipment-Wort) als dieselbe Übung.
--
-- Ohne Video/Thumbnail. Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

create temp table new_ex (slug text, src text, name text, min_level int, intensity int, equipment text, blocks text[], descr jsonb) on commit drop;

insert into new_ex values
  ('dumbbell_split_squat', 'split_squat', 'Dumbbell Split Squat', 15, 5, 'dumbbell', array['secondary', 'accessory'],
   '{"de": "Je eine Kurzhantel seitlich in den Händen, ein Bein vorne, eins hinten in Schrittstellung, beide Füße bleiben am Boden. Senkrecht absenken, bis das hintere Knie knapp über dem Boden ist und das vordere Knie etwa 90 Grad gebeugt ist. Über den vorderen Fuß hochdrücken. Oberkörper aufrecht, erst alle Wiederholungen auf einer Seite.", "en": "Hold a dumbbell in each hand at your sides and stand in a split stance, both feet staying on the floor. Lower straight down until the back knee hovers just above the floor and the front knee is bent to about ninety degrees. Drive up through the front foot. Keep your torso upright and finish all reps on one side first."}'),
  ('single_leg_box_jump_with_knee_drive', 'single_leg_box_jump', 'Single-Leg Box Jump with Knee Drive', 55, 8, 'plyo_box', array['primary', 'secondary'],
   '{"de": "Auf einem Bein vor der Box stehen. Mit Armschwung explosiv vom Standbein abspringen und dabei das freie Knie kraftvoll nach oben ziehen. Einbeinig und leise auf der Box landen, Knie stabil über dem Fuß, kurz halten. Herabsteigen statt springen. Erst alle Wiederholungen auf einer Seite.", "en": "Stand on one leg in front of the box. Swing your arms and jump explosively off the standing leg while driving the free knee up hard. Land softly on one leg on the box, knee stable over the foot, and hold briefly. Step down, don''t jump down. Finish all reps on one side first."}'),
  ('kettlebell_split_drop_catches', 'dumbbell_split_drop_catches', 'Kettlebell Split Drop Catches', 40, 7, 'kettlebell', null,
   '{"de": "Je eine Kettlebell seitlich in den Händen, aufrecht stehen. Schnell in einen Split Squat fallen lassen und die Landung sofort abfangen: vorderes Knie stabil über dem Fuß, Hüfte und Oberkörper ruhig. Kurz halten, zurück in den Stand und die Seite wechseln. Fallen schnell, Abfangen fest.", "en": "Hold a kettlebell in each hand at your sides and stand tall. Drop quickly into a split squat and catch the landing right away: front knee stable over the foot, hips and torso quiet. Hold briefly, return to standing and switch sides. Drop fast, catch strong."}');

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

insert into exercise_equipments (exercise_id, equipment_id)
select e.id, q.id
from new_ex n
join exercises e on e.slug = n.slug
join equipments q on q.slug = n.equipment
where not exists (select 1 from exercise_equipments y where y.exercise_id = e.id and y.equipment_id = q.id);

-- Blöcke: eigene Liste, sonst die der Vorlage
insert into exercise_blocks (exercise_id, block_type_id)
select e.id, bt.id
from new_ex n
join exercises e on e.slug = n.slug
join block_types bt on bt.slug = any(n.blocks)
where n.blocks is not null
  and not exists (select 1 from exercise_blocks y where y.exercise_id = e.id and y.block_type_id = bt.id);

insert into exercise_blocks (exercise_id, block_type_id)
select e.id, b.block_type_id
from new_ex n
join exercises e on e.slug = n.slug
join exercises k on k.slug = n.src
join exercise_blocks b on b.exercise_id = k.id
where n.blocks is null
  and not exists (select 1 from exercise_blocks y where y.exercise_id = e.id and y.block_type_id = b.block_type_id);

-- Umgebungen, Regionen, Kontraindikationen und Sportgruppen der Vorlage
insert into exercise_environments (exercise_id, environment_id)
select e.id, x.environment_id
from new_ex n
join exercises e on e.slug = n.slug
join exercises k on k.slug = n.src
join exercise_environments x on x.exercise_id = k.id
where not exists (
  select 1 from exercise_environments y where y.exercise_id = e.id and y.environment_id = x.environment_id);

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

commit;
