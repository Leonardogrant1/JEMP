-- Dreh 04.12. (Nachzügler): Alternating Dumbbell Curl with Supination.
-- Übernimmt alles von dumbbell_biceps_curl; abweichend nur die Ausführung:
-- Start im Neutralgriff, Eindrehen während des Curls, Arme im Wechsel
-- (laterality alternating).
--
-- Ohne Video/Thumbnail. Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

insert into exercises (name, slug, category_id, body_region, dominant_region, movement_pattern, strength_pattern,
  covered_patterns, core_type, min_level, max_level, intensity_score, exercise_type, mobility_type,
  measurement_type, laterality, movement_type, is_explosive, is_sport_specific, image_group,
  description, description_i18n)
select v.name, v.slug, k.category_id, k.body_region, k.dominant_region, k.movement_pattern, k.strength_pattern,
  k.covered_patterns, k.core_type, k.min_level, k.max_level, k.intensity_score, k.exercise_type, k.mobility_type,
  k.measurement_type, v.laterality::laterality, k.movement_type, k.is_explosive, k.is_sport_specific, k.image_group,
  v.descr::jsonb ->> 'en', v.descr::jsonb
from (values
  ('Alternating Dumbbell Curl with Supination', 'alternating_dumbbell_curl_with_supination', 'dumbbell_biceps_curl', 'alternating',
   '{"de": "Aufrecht stehen, Kurzhanteln im Neutralgriff neben dem Körper, Handflächen zeigen zueinander. Eine Hantel Richtung Schulter curlen und dabei das Handgelenk eindrehen, bis die Handfläche oben zur Schulter zeigt. Langsam ablassen und zurück in den Neutralgriff drehen, dann der andere Arm. Ellbogen bleiben am Körper, der Oberkörper schwingt nicht mit.", "en": "Stand tall with dumbbells at your sides in a neutral grip, palms facing each other. Curl one dumbbell toward the shoulder while rotating the wrist until the palm faces your shoulder at the top. Lower slowly, rotating back to neutral, then switch arms. Keep your elbows pinned to your sides and do not swing your torso."}')
) as v(name, slug, source_slug, laterality, descr)
join exercises k on k.slug = v.source_slug
where not exists (select 1 from exercises e where e.slug = v.slug);

-- Equipment, Umgebungen, Blöcke, Regionen, Kontraindikationen und Sportgruppen von der Verwandten übernehmen
insert into exercise_equipments (exercise_id, equipment_id)
select n.id, x.equipment_id
from exercises n
join exercises k on k.slug = 'dumbbell_biceps_curl'
join exercise_equipments x on x.exercise_id = k.id
where n.slug = 'alternating_dumbbell_curl_with_supination'
  and not exists (
    select 1 from exercise_equipments y where y.exercise_id = n.id and y.equipment_id = x.equipment_id);

insert into exercise_environments (exercise_id, environment_id)
select n.id, x.environment_id
from exercises n
join exercises k on k.slug = 'dumbbell_biceps_curl'
join exercise_environments x on x.exercise_id = k.id
where n.slug = 'alternating_dumbbell_curl_with_supination'
  and not exists (
    select 1 from exercise_environments y where y.exercise_id = n.id and y.environment_id = x.environment_id);

insert into exercise_blocks (exercise_id, block_type_id)
select n.id, b.block_type_id
from exercises n
join exercises k on k.slug = 'dumbbell_biceps_curl'
join exercise_blocks b on b.exercise_id = k.id
where n.slug = 'alternating_dumbbell_curl_with_supination'
  and not exists (
    select 1 from exercise_blocks x where x.exercise_id = n.id and x.block_type_id = b.block_type_id);

insert into exercise_regions (exercise_id, region, role)
select n.id, r.region, r.role
from exercises n
join exercises k on k.slug = 'dumbbell_biceps_curl'
join exercise_regions r on r.exercise_id = k.id
where n.slug = 'alternating_dumbbell_curl_with_supination'
  and not exists (select 1 from exercise_regions x where x.exercise_id = n.id and x.region = r.region);

insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select n.id, c.contraindication_tag_id
from exercises n
join exercises k on k.slug = 'dumbbell_biceps_curl'
join exercise_contraindications c on c.exercise_id = k.id
where n.slug = 'alternating_dumbbell_curl_with_supination'
  and not exists (
    select 1 from exercise_contraindications x
    where x.exercise_id = n.id and x.contraindication_tag_id = c.contraindication_tag_id);

insert into exercise_sport_groups (exercise_id, sport_group)
select n.id, g.sport_group
from exercises n
join exercises k on k.slug = 'dumbbell_biceps_curl'
join exercise_sport_groups g on g.exercise_id = k.id
where n.slug = 'alternating_dumbbell_curl_with_supination'
  and not exists (
    select 1 from exercise_sport_groups x where x.exercise_id = n.id and x.sport_group = g.sport_group);

commit;
