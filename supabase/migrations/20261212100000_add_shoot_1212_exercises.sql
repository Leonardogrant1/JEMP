-- Dreh 12.12. (Core):
--   neu: side_lying_hip_abduction        — seitlich liegend oberes Bein abspreizen (Kopie von standing_hip_abduction)
--   neu: banded_side_lying_hip_abduction — dasselbe mit Mini-Band um die Knie (Kopie von standing_banded_hip_abduction)
-- Die Karten im Clip heißen „Side Lying Hip Adduction", gezeigt wird aber Abduktion (oberes Bein hebt);
-- side_lying_hip_adduction bleibt unverändert und ohne Video (Leonardo 12.12.).
--
-- Ohne Video/Thumbnail. Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

create temp table new_ex (slug text, src text, name text, min_level int, intensity int, equipment text,
  laterality text, measurement text, descr jsonb) on commit drop;

insert into new_ex values
  ('side_lying_hip_abduction', 'standing_hip_abduction', 'Side-Lying Hip Abduction', 1, 2, null, null, null,
   '{"de": "Auf der Seite liegen, Kopf auf dem unteren Arm, das untere Bein leicht angewinkelt. Das obere Bein gestreckt in Linie mit dem Körper, Zehen zeigen nach vorn. Das obere Bein langsam nach oben heben, ohne die Hüfte nach hinten zu kippen. Oben kurz halten und kontrolliert absenken. Erst alle Wiederholungen auf einer Seite. Kräftigt die seitliche Hüfte für stabile Knie beim Landen und bei Richtungswechseln.", "en": "Lie on your side, head resting on your lower arm, bottom leg slightly bent. Keep your top leg straight in line with your body, toes pointing forward. Slowly raise your top leg without rolling your hips back. Hold briefly at the top and lower under control. Finish all reps on one side first. Strengthens the lateral hip for stable knees in landings and changes of direction."}'),
  ('banded_side_lying_hip_abduction', 'standing_banded_hip_abduction', 'Banded Side-Lying Hip Abduction', 1, 3, null, null, null,
   '{"de": "Mini-Band um die Knie oder knapp darüber. Auf der Seite liegen, auf den Unterarm gestützt, beide Beine gestreckt übereinander. Das obere Bein gegen den Widerstand des Bands nach oben heben, Zehen zeigen nach vorn, die Hüfte kippt nicht nach hinten. Oben kurz halten und kontrolliert absenken. Erst alle Wiederholungen auf einer Seite. Kräftigt die seitliche Hüfte für stabile Knie beim Landen und bei Richtungswechseln.", "en": "Mini band around or just above your knees. Lie on your side, propped on your forearm, both legs straight and stacked. Raise your top leg against the band, toes pointing forward, without rolling your hips back. Hold briefly at the top and lower under control. Finish all reps on one side first. Strengthens the lateral hip for stable knees in landings and changes of direction."}');

insert into exercises (name, slug, category_id, body_region, dominant_region, movement_pattern, strength_pattern,
  covered_patterns, core_type, min_level, max_level, intensity_score, exercise_type, mobility_type,
  measurement_type, laterality, movement_type, is_explosive, isometric_type, plyo_type, plyo_slot, plyo_direction,
  sprint_type, is_sport_specific, image_group, family, dosing_override, description, description_i18n)
select n.name, n.slug, k.category_id, k.body_region, k.dominant_region, k.movement_pattern, k.strength_pattern,
  k.covered_patterns, k.core_type, n.min_level, k.max_level, n.intensity, k.exercise_type, k.mobility_type,
  coalesce(n.measurement, k.measurement_type), coalesce(n.laterality::laterality, k.laterality), k.movement_type,
  k.is_explosive, k.isometric_type, k.plyo_type, k.plyo_slot, k.plyo_direction, k.sprint_type, k.is_sport_specific,
  k.image_group, k.family, k.dosing_override, n.descr ->> 'en', n.descr
from new_ex n
join exercises k on k.slug = n.src
where not exists (select 1 from exercises e where e.slug = n.slug);

-- Equipment: eigenes, sonst das der Vorlage
insert into exercise_equipments (exercise_id, equipment_id)
select e.id, q.id
from new_ex n
join exercises e on e.slug = n.slug
join equipments q on q.slug = n.equipment
where n.equipment is not null
  and not exists (select 1 from exercise_equipments y where y.exercise_id = e.id and y.equipment_id = q.id);

insert into exercise_equipments (exercise_id, equipment_id)
select e.id, x.equipment_id
from new_ex n
join exercises e on e.slug = n.slug
join exercises k on k.slug = n.src
join exercise_equipments x on x.exercise_id = k.id
where n.equipment is null
  and not exists (select 1 from exercise_equipments y where y.exercise_id = e.id and y.equipment_id = x.equipment_id);

-- Blöcke, Umgebungen, Regionen, Kontraindikationen und Sportgruppen der Vorlage
insert into exercise_blocks (exercise_id, block_type_id)
select e.id, b.block_type_id
from new_ex n
join exercises e on e.slug = n.slug
join exercises k on k.slug = n.src
join exercise_blocks b on b.exercise_id = k.id
where not exists (select 1 from exercise_blocks y where y.exercise_id = e.id and y.block_type_id = b.block_type_id);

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
