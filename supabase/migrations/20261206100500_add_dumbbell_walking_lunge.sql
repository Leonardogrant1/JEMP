-- Dumbbell Walking Lunge als eigene Übung (Dreh 06.12.: zweite Szene im Walking-Lunge-Clip
-- mit Kurzhanteln). Übernimmt alles von walking_lunge; abweichend Kurzhantel, etwas höheres
-- Level/Intensität und als beladene Übung nicht im Warm-up, dafür im Kraftblock als Ergänzung.
-- Innerhalb der Woche zählen beide als dieselbe Übung (exerciseFamily → walking_lunge).
--
-- Ohne Video/Thumbnail. Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

insert into exercises (name, slug, category_id, body_region, dominant_region, movement_pattern, strength_pattern,
  covered_patterns, core_type, min_level, max_level, intensity_score, exercise_type, mobility_type,
  measurement_type, laterality, movement_type, is_explosive, isometric_type, plyo_type, is_sport_specific,
  image_group, family, description, description_i18n)
select 'Dumbbell Walking Lunge', 'dumbbell_walking_lunge', k.category_id, k.body_region, k.dominant_region,
  k.movement_pattern, k.strength_pattern, k.covered_patterns, k.core_type, 15, k.max_level, 5, k.exercise_type,
  k.mobility_type, k.measurement_type, k.laterality, k.movement_type, k.is_explosive, k.isometric_type, k.plyo_type,
  k.is_sport_specific, k.image_group, k.family, v.descr ->> 'en', v.descr
from exercises k
cross join (select '{"de": "Je eine Kurzhantel seitlich in den Händen, aufrecht stehen. Mit einem Bein einen langen Schritt nach vorne machen und absenken, bis beide Knie etwa 90 Grad gebeugt sind. Über die vordere Ferse abdrücken und mit dem hinteren Bein direkt in den nächsten Schritt gehen. Oberkörper bleibt aufrecht, Rumpf fest.", "en": "Hold a dumbbell in each hand at your sides and stand tall. Take a long step forward and lower until both knees are bent to about ninety degrees. Push off the front heel and bring the back leg straight through into the next step. Keep your torso upright and core braced."}'::jsonb as descr) v
where k.slug = 'walking_lunge'
  and not exists (select 1 from exercises e where e.slug = 'dumbbell_walking_lunge');

insert into exercise_equipments (exercise_id, equipment_id)
select n.id, q.id
from exercises n
join equipments q on q.slug = 'dumbbell'
where n.slug = 'dumbbell_walking_lunge'
  and not exists (select 1 from exercise_equipments y where y.exercise_id = n.id and y.equipment_id = q.id);

insert into exercise_blocks (exercise_id, block_type_id)
select n.id, bt.id
from exercises n
join block_types bt on bt.slug in ('secondary', 'accessory')
where n.slug = 'dumbbell_walking_lunge'
  and not exists (select 1 from exercise_blocks y where y.exercise_id = n.id and y.block_type_id = bt.id);

-- Umgebungen, Regionen, Kontraindikationen und Sportgruppen von walking_lunge
insert into exercise_environments (exercise_id, environment_id)
select n.id, x.environment_id
from exercises n
join exercises k on k.slug = 'walking_lunge'
join exercise_environments x on x.exercise_id = k.id
where n.slug = 'dumbbell_walking_lunge'
  and not exists (
    select 1 from exercise_environments y where y.exercise_id = n.id and y.environment_id = x.environment_id);

insert into exercise_regions (exercise_id, region, role)
select n.id, r.region, r.role
from exercises n
join exercises k on k.slug = 'walking_lunge'
join exercise_regions r on r.exercise_id = k.id
where n.slug = 'dumbbell_walking_lunge'
  and not exists (select 1 from exercise_regions x where x.exercise_id = n.id and x.region = r.region);

insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select n.id, c.contraindication_tag_id
from exercises n
join exercises k on k.slug = 'walking_lunge'
join exercise_contraindications c on c.exercise_id = k.id
where n.slug = 'dumbbell_walking_lunge'
  and not exists (
    select 1 from exercise_contraindications x
    where x.exercise_id = n.id and x.contraindication_tag_id = c.contraindication_tag_id);

insert into exercise_sport_groups (exercise_id, sport_group)
select n.id, g.sport_group
from exercises n
join exercises k on k.slug = 'walking_lunge'
join exercise_sport_groups g on g.exercise_id = k.id
where n.slug = 'dumbbell_walking_lunge'
  and not exists (
    select 1 from exercise_sport_groups x where x.exercise_id = n.id and x.sport_group = g.sport_group);

commit;
