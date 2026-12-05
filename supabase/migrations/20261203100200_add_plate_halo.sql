-- Plate Halo als eigene Variante (Dreh 02.12., Clip im Medienpool). Bisher
-- lief die Scheibe als Equipment-Alternative von kettlebell_halo; die
-- Kettlebell-Variante bekommt ein eigenes Video, darum trennen:
-- plate_halo übernimmt alle Eigenschaften von kettlebell_halo, die Scheibe
-- wandert von dort hierher. Ohne Video (Explainer-Upload folgt). Idempotent.

begin;
set local lock_timeout = '5s';

insert into exercises (name, slug, category_id, body_region, movement_pattern, strength_pattern,
  min_level, max_level, intensity_score, exercise_type, mobility_type, measurement_type, laterality,
  movement_type, is_explosive, image_group, description, description_i18n)
select 'Plate Halo', 'plate_halo', k.category_id, k.body_region, k.movement_pattern, k.strength_pattern,
  k.min_level, k.max_level, k.intensity_score, k.exercise_type, k.mobility_type, k.measurement_type, k.laterality,
  k.movement_type, k.is_explosive, k.image_group, v.descr::jsonb ->> 'en', v.descr::jsonb
from exercises k
cross join (values
  ('{"de": "Gewichtsscheibe mit beiden Händen seitlich greifen und vor der Brust halten. Langsam eng um den Kopf kreisen, Ellbogen nah am Körper, Rippen unten. Der Kopf bleibt ruhig, der Rumpf dreht nicht mit. Richtung nach jeder Runde wechseln. Mobilisiert die Schultern durch ihren ganzen Rundlauf.", "en": "Grip a weight plate by its sides with both hands and hold it in front of your chest. Circle it slowly and closely around your head, elbows tight, ribs down. Keep your head still and your torso from turning. Switch direction after each circle. Mobilises the shoulders through their full circle."}')
) as v(descr)
where k.slug = 'kettlebell_halo'
  and not exists (select 1 from exercises e where e.slug = 'plate_halo');

insert into exercise_equipments (exercise_id, equipment_id)
select e.id, eq.id
from exercises e
join equipments eq on eq.slug = 'plate'
where e.slug = 'plate_halo'
  and not exists (
    select 1 from exercise_equipments ee where ee.exercise_id = e.id and ee.equipment_id = eq.id
  );

-- Die Scheibe gehört jetzt zur eigenen Variante
delete from exercise_equipments xe
using exercises e, equipments eq
where xe.exercise_id = e.id and xe.equipment_id = eq.id
  and e.slug = 'kettlebell_halo' and eq.slug = 'plate';

-- Umgebungen, Regionen, Kontraindikationen, Blöcke und Sportgruppen von der Kettlebell-Variante übernehmen
insert into exercise_environments (exercise_id, environment_id)
select n.id, x.environment_id
from exercises k
join exercise_environments x on x.exercise_id = k.id
join exercises n on n.slug = 'plate_halo'
where k.slug = 'kettlebell_halo'
  and not exists (
    select 1 from exercise_environments y where y.exercise_id = n.id and y.environment_id = x.environment_id);

insert into exercise_regions (exercise_id, region, role)
select n.id, r.region, r.role
from exercises k
join exercise_regions r on r.exercise_id = k.id
join exercises n on n.slug = 'plate_halo'
where k.slug = 'kettlebell_halo'
  and not exists (select 1 from exercise_regions x where x.exercise_id = n.id and x.region = r.region);

insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select n.id, c.contraindication_tag_id
from exercises k
join exercise_contraindications c on c.exercise_id = k.id
join exercises n on n.slug = 'plate_halo'
where k.slug = 'kettlebell_halo'
  and not exists (
    select 1 from exercise_contraindications x
    where x.exercise_id = n.id and x.contraindication_tag_id = c.contraindication_tag_id);

insert into exercise_blocks (exercise_id, block_type_id)
select n.id, b.block_type_id
from exercises k
join exercise_blocks b on b.exercise_id = k.id
join exercises n on n.slug = 'plate_halo'
where k.slug = 'kettlebell_halo'
  and not exists (
    select 1 from exercise_blocks x where x.exercise_id = n.id and x.block_type_id = b.block_type_id);

insert into exercise_sport_groups (exercise_id, sport_group)
select n.id, g.sport_group
from exercises k
join exercise_sport_groups g on g.exercise_id = k.id
join exercises n on n.slug = 'plate_halo'
where k.slug = 'kettlebell_halo'
  and not exists (
    select 1 from exercise_sport_groups x where x.exercise_id = n.id and x.sport_group = g.sport_group);

commit;
