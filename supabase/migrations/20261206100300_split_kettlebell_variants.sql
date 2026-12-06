-- Kettlebell-Varianten als eigene Übungen (Dreh 06.12.: Kurzhantel und Kettlebell getrennt gefilmt,
-- das Video soll zum Gerät des Users passen). Wie bei kettlebell_swing (20261206100200):
-- die neue Übung übernimmt alles von der Kurzhantel-Version, Equipment nur Kettlebell;
-- die Kurzhantel-Version verliert die Kettlebell und heißt jetzt ausdrücklich „Dumbbell …".
-- Innerhalb der Woche zählen beide Varianten als dieselbe Übung (exerciseFamily ohne Gerätewort).
--
--   goblet_squat                    → kettlebell_goblet_squat
--   reverse_lunge                   → kettlebell_reverse_lunge
--   dumbbell_single_leg_calf_raise  → kettlebell_single_leg_calf_raise
--
-- Ohne Video/Thumbnail. Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

create temp table kb_split (name text, slug text, source_slug text, source_name text, descr jsonb) on commit drop;

insert into kb_split values
  ('Kettlebell Goblet Squat', 'kettlebell_goblet_squat', 'goblet_squat', 'Dumbbell Goblet Squat',
   '{"de": "Kettlebell an den Hörnern vor der Brust halten, aufrecht in die tiefe Kniebeuge sinken und kraftvoll aufstehen, Ellbogen innen an den Knien vorbei. Der beste Einstieg in beladene Kniebeugen — lehrt Tiefe und aufrechten Oberkörper.", "en": "Hold a kettlebell by the horns at your chest, sink into a deep squat staying upright and drive back up, elbows tracking inside the knees. The best entry into loaded squatting — teaches depth and an upright torso."}'),
  ('Kettlebell Reverse Lunge', 'kettlebell_reverse_lunge', 'reverse_lunge', 'Dumbbell Reverse Lunge',
   '{"de": "Rückwärtsausfallschritt mit je einer Kettlebell seitlich in den Händen. Schont das Knie und entwickelt einbeinige Kraft und Balance.", "en": "Backward step lunge holding a kettlebell in each hand at your sides. Easy on the knees while developing single-leg strength and balance."}'),
  ('Kettlebell Single-Leg Calf Raise', 'kettlebell_single_leg_calf_raise', 'dumbbell_single_leg_calf_raise', 'Dumbbell Single-Leg Calf Raise',
   '{"de": "Einbeinig auf einer Stufe, Kettlebell auf der Arbeitsseite, freie Hand hält Balance: Ferse tief absenken, maximal hochdrücken, oben kurz halten. Einbeinige Wadenkraft unter steigerbarer Last — Abdruck und Landungssteifigkeit pro Bein.", "en": "Single leg on a step, kettlebell on the working side, free hand for balance: lower the heel deep, drive up fully, pause at the top. Single-leg calf strength under progressive load — push-off and landing stiffness per leg."}');

insert into exercises (name, slug, category_id, body_region, dominant_region, movement_pattern, strength_pattern,
  covered_patterns, core_type, min_level, max_level, intensity_score, exercise_type, mobility_type,
  measurement_type, laterality, movement_type, is_explosive, isometric_type, plyo_type, is_sport_specific,
  image_group, family, description, description_i18n)
select v.name, v.slug, k.category_id, k.body_region, k.dominant_region, k.movement_pattern,
  k.strength_pattern, k.covered_patterns, k.core_type, k.min_level, k.max_level, k.intensity_score, k.exercise_type,
  k.mobility_type, k.measurement_type, k.laterality, k.movement_type, k.is_explosive, k.isometric_type, k.plyo_type,
  k.is_sport_specific, k.image_group, k.family, v.descr ->> 'en', v.descr
from kb_split v
join exercises k on k.slug = v.source_slug
where not exists (select 1 from exercises e where e.slug = v.slug);

insert into exercise_equipments (exercise_id, equipment_id)
select n.id, q.id
from kb_split v
join exercises n on n.slug = v.slug
join equipments q on q.slug = 'kettlebell'
where not exists (select 1 from exercise_equipments y where y.exercise_id = n.id and y.equipment_id = q.id);

-- Umgebungen, Blöcke, Regionen, Kontraindikationen und Sportgruppen von der Kurzhantel-Version
insert into exercise_environments (exercise_id, environment_id)
select n.id, x.environment_id
from kb_split v
join exercises n on n.slug = v.slug
join exercises k on k.slug = v.source_slug
join exercise_environments x on x.exercise_id = k.id
where not exists (
  select 1 from exercise_environments y where y.exercise_id = n.id and y.environment_id = x.environment_id);

insert into exercise_blocks (exercise_id, block_type_id)
select n.id, b.block_type_id
from kb_split v
join exercises n on n.slug = v.slug
join exercises k on k.slug = v.source_slug
join exercise_blocks b on b.exercise_id = k.id
where not exists (select 1 from exercise_blocks x where x.exercise_id = n.id and x.block_type_id = b.block_type_id);

insert into exercise_regions (exercise_id, region, role)
select n.id, r.region, r.role
from kb_split v
join exercises n on n.slug = v.slug
join exercises k on k.slug = v.source_slug
join exercise_regions r on r.exercise_id = k.id
where not exists (select 1 from exercise_regions x where x.exercise_id = n.id and x.region = r.region);

insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select n.id, c.contraindication_tag_id
from kb_split v
join exercises n on n.slug = v.slug
join exercises k on k.slug = v.source_slug
join exercise_contraindications c on c.exercise_id = k.id
where not exists (
  select 1 from exercise_contraindications x
  where x.exercise_id = n.id and x.contraindication_tag_id = c.contraindication_tag_id);

insert into exercise_sport_groups (exercise_id, sport_group)
select n.id, g.sport_group
from kb_split v
join exercises n on n.slug = v.slug
join exercises k on k.slug = v.source_slug
join exercise_sport_groups g on g.exercise_id = k.id
where not exists (select 1 from exercise_sport_groups x where x.exercise_id = n.id and x.sport_group = g.sport_group);

-- Kurzhantel-Version: nur noch Kurzhantel, Name und Beschreibung ohne Kettlebell
delete from exercise_equipments x
using kb_split v, exercises e, equipments q
where e.slug = v.source_slug and x.exercise_id = e.id and x.equipment_id = q.id and q.slug = 'kettlebell';

update exercises e set name = v.source_name
from kb_split v
where e.slug = v.source_slug and e.name <> v.source_name;

update exercises set
  description = 'Hold a dumbbell vertically at your chest, sink into a deep squat staying upright and drive back up, elbows tracking inside the knees. The best entry into loaded squatting — teaches depth and an upright torso.',
  description_i18n = '{"de": "Kurzhantel senkrecht vor der Brust halten, aufrecht in die tiefe Kniebeuge sinken und kraftvoll aufstehen, Ellbogen innen an den Knien vorbei. Der beste Einstieg in beladene Kniebeugen — lehrt Tiefe und aufrechten Oberkörper.", "en": "Hold a dumbbell vertically at your chest, sink into a deep squat staying upright and drive back up, elbows tracking inside the knees. The best entry into loaded squatting — teaches depth and an upright torso."}'::jsonb
where slug = 'goblet_squat';

update exercises set
  description = 'Backward step lunge holding a dumbbell in each hand at your sides. Easy on the knees while developing single-leg strength and balance.',
  description_i18n = '{"de": "Rückwärtsausfallschritt mit je einer Kurzhantel seitlich in den Händen. Schont das Knie und entwickelt einbeinige Kraft und Balance.", "en": "Backward step lunge holding a dumbbell in each hand at your sides. Easy on the knees while developing single-leg strength and balance."}'::jsonb
where slug = 'reverse_lunge';

commit;
