-- Kettlebell Swing als eigene Übung (Dreh 06.12.: beide Varianten getrennt gefilmt).
-- Übernimmt alles von dumbbell_swing, Equipment nur Kettlebell. dumbbell_swing verliert
-- dafür die Kettlebell, sonst bekämen User mit nur Kettlebells weiter „Dumbbell Swing".
-- Innerhalb der Woche zählen beide als dieselbe Übung (exerciseFamily → swing).
--
-- Ohne Video/Thumbnail. Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

insert into exercises (name, slug, category_id, body_region, dominant_region, movement_pattern, strength_pattern,
  covered_patterns, core_type, min_level, max_level, intensity_score, exercise_type, mobility_type,
  measurement_type, laterality, movement_type, is_explosive, isometric_type, plyo_type, is_sport_specific,
  image_group, family, description, description_i18n)
select 'Kettlebell Swing', 'kettlebell_swing', k.category_id, k.body_region, k.dominant_region, k.movement_pattern,
  k.strength_pattern, k.covered_patterns, k.core_type, k.min_level, k.max_level, k.intensity_score, k.exercise_type,
  k.mobility_type, k.measurement_type, k.laterality, k.movement_type, k.is_explosive, k.isometric_type, k.plyo_type,
  k.is_sport_specific, k.image_group, k.family, v.descr ->> 'en', v.descr
from exercises k
cross join (select '{"de": "Kettlebell mit beiden Händen am Griff fassen, Füße etwas breiter als hüftbreit. Hüfte nach hinten schieben und die Kettlebell zwischen den Beinen nach hinten schwingen, der Rücken bleibt gerade. Dann die Hüfte explosiv nach vorne strecken und die Kettlebell bis auf Brusthöhe schwingen lassen, die Arme führen nur. Oben Gesäß und Rumpf fest anspannen, die Kettlebell kontrolliert zurückfallen lassen und direkt in die nächste Wiederholung gehen.", "en": "Grip the kettlebell handle with both hands, feet slightly wider than hip-width. Push your hips back and swing the kettlebell back between your legs, keeping your back flat. Then snap your hips forward explosively and let the kettlebell swing up to chest height, your arms only guide it. Squeeze your glutes and brace at the top, let the kettlebell fall back under control and flow straight into the next rep."}'::jsonb as descr) v
where k.slug = 'dumbbell_swing'
  and not exists (select 1 from exercises e where e.slug = 'kettlebell_swing');

insert into exercise_equipments (exercise_id, equipment_id)
select n.id, q.id
from exercises n
join equipments q on q.slug = 'kettlebell'
where n.slug = 'kettlebell_swing'
  and not exists (select 1 from exercise_equipments y where y.exercise_id = n.id and y.equipment_id = q.id);

delete from exercise_equipments x
using exercises e, equipments q
where x.exercise_id = e.id and x.equipment_id = q.id
  and e.slug = 'dumbbell_swing' and q.slug = 'kettlebell';

-- Umgebungen, Blöcke, Regionen, Kontraindikationen und Sportgruppen von dumbbell_swing
insert into exercise_environments (exercise_id, environment_id)
select n.id, x.environment_id
from exercises n
join exercises k on k.slug = 'dumbbell_swing'
join exercise_environments x on x.exercise_id = k.id
where n.slug = 'kettlebell_swing'
  and not exists (
    select 1 from exercise_environments y where y.exercise_id = n.id and y.environment_id = x.environment_id);

insert into exercise_blocks (exercise_id, block_type_id)
select n.id, b.block_type_id
from exercises n
join exercises k on k.slug = 'dumbbell_swing'
join exercise_blocks b on b.exercise_id = k.id
where n.slug = 'kettlebell_swing'
  and not exists (
    select 1 from exercise_blocks x where x.exercise_id = n.id and x.block_type_id = b.block_type_id);

insert into exercise_regions (exercise_id, region, role)
select n.id, r.region, r.role
from exercises n
join exercises k on k.slug = 'dumbbell_swing'
join exercise_regions r on r.exercise_id = k.id
where n.slug = 'kettlebell_swing'
  and not exists (select 1 from exercise_regions x where x.exercise_id = n.id and x.region = r.region);

insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select n.id, c.contraindication_tag_id
from exercises n
join exercises k on k.slug = 'dumbbell_swing'
join exercise_contraindications c on c.exercise_id = k.id
where n.slug = 'kettlebell_swing'
  and not exists (
    select 1 from exercise_contraindications x
    where x.exercise_id = n.id and x.contraindication_tag_id = c.contraindication_tag_id);

insert into exercise_sport_groups (exercise_id, sport_group)
select n.id, g.sport_group
from exercises n
join exercises k on k.slug = 'dumbbell_swing'
join exercise_sport_groups g on g.exercise_id = k.id
where n.slug = 'kettlebell_swing'
  and not exists (
    select 1 from exercise_sport_groups x where x.exercise_id = n.id and x.sport_group = g.sport_group);

commit;
