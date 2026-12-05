-- Curtsy Lunge in vier Varianten: Körpergewicht (curtsy_lunge, bleibt),
-- Kurzhantel, Kettlebell, Landmine. Bisher gab es nur die BW-Variante und
-- loaded_curtsy_lunge mit Kurzhantel ODER Kettlebell.
-- loaded_curtsy_lunge wird zur Kurzhantel-Variante umbenannt (gleiche ID, die
-- Historie bleibt); Kettlebell und Landmine kommen als Kopien dazu.
-- Idempotent.

begin;
set local lock_timeout = '5s';

-- 1) loaded_curtsy_lunge → dumbbell_curtsy_lunge
update exercises
set slug = 'dumbbell_curtsy_lunge',
    name = 'Dumbbell Curtsy Lunge',
    description_i18n = '{"de": "Curtsy Lunge mit Kurzhantel vor der Brust (Goblet) oder je einer Kurzhantel seitlich: Ausfallschritt schräg hinter das Standbein, aufrecht bleiben, kontrolliert hochdrücken. Die Last macht Rotation und Adduktion der Hüfte progressiv belastbar — Stabilität für Schnitte und Drehungen unter echtem Gewicht.", "en": "Curtsy lunge holding a dumbbell at the chest (goblet) or one in each hand: step diagonally behind the stance leg, stay tall, drive up under control. The load makes hip rotation and adduction progressively loadable — stability for cuts and turns under real weight."}'::jsonb,
    updated_at = now()
where slug = 'loaded_curtsy_lunge'
  and not exists (select 1 from exercises e where e.slug = 'dumbbell_curtsy_lunge');

delete from exercise_equipments xe
using exercises e, equipments eq
where xe.exercise_id = e.id and xe.equipment_id = eq.id
  and e.slug = 'dumbbell_curtsy_lunge' and eq.slug = 'kettlebell';

-- 2) Kettlebell- und Landmine-Variante: alle Eigenschaften der Kurzhantel-Variante
insert into exercises (name, slug, category_id, body_region, movement_pattern, strength_pattern,
  min_level, max_level, intensity_score, exercise_type, measurement_type, laterality, movement_type,
  is_explosive, image_group, description_i18n)
select v.name, v.slug, d.category_id, d.body_region, d.movement_pattern, d.strength_pattern,
  d.min_level, d.max_level, d.intensity_score, d.exercise_type, d.measurement_type, d.laterality, d.movement_type,
  d.is_explosive, d.image_group, v.description_i18n
from exercises d
cross join (values
  ('Kettlebell Curtsy Lunge', 'kettlebell_curtsy_lunge',
   '{"de": "Curtsy Lunge mit Kettlebell vor der Brust (Goblet): Ausfallschritt schräg hinter das Standbein, aufrecht bleiben, kontrolliert hochdrücken. Die Last macht Rotation und Adduktion der Hüfte progressiv belastbar — Stabilität für Schnitte und Drehungen unter echtem Gewicht.", "en": "Curtsy lunge holding a kettlebell at the chest (goblet): step diagonally behind the stance leg, stay tall, drive up under control. The load makes hip rotation and adduction progressively loadable — stability for cuts and turns under real weight."}'::jsonb),
  ('Landmine Curtsy Lunge', 'landmine_curtsy_lunge',
   '{"de": "Curtsy Lunge an der Landmine: das Hantelende mit beiden Händen vor der Brust halten, Ausfallschritt schräg hinter das Standbein, aufrecht bleiben, kontrolliert hochdrücken. Die geführte Bahn der Stange erlaubt hohe Lasten bei stabiler Haltung — Rotation und Adduktion der Hüfte unter echtem Gewicht.", "en": "Curtsy lunge on the landmine: hold the end of the bar at the chest with both hands, step diagonally behind the stance leg, stay tall, drive up under control. The guided bar path allows heavy loads with a stable posture — hip rotation and adduction under real weight."}'::jsonb)
) as v(name, slug, description_i18n)
where d.slug = 'dumbbell_curtsy_lunge'
  and not exists (select 1 from exercises e where e.slug = v.slug);

insert into exercise_equipments (exercise_id, equipment_id)
select e.id, eq.id
from exercises e
join equipments eq on (e.slug, eq.slug) in (('kettlebell_curtsy_lunge', 'kettlebell'), ('landmine_curtsy_lunge', 'landmine'))
where not exists (
  select 1 from exercise_equipments xe where xe.exercise_id = e.id and xe.equipment_id = eq.id
);

-- Landmine nur im Gym, wie alle Landmine-Übungen
insert into exercise_environments (exercise_id, environment_id)
select e.id, env.id
from exercises e
join environments env on (e.slug, env.slug) in (
  ('kettlebell_curtsy_lunge', 'gym'), ('kettlebell_curtsy_lunge', 'home'), ('landmine_curtsy_lunge', 'gym'))
where not exists (
  select 1 from exercise_environments xe where xe.exercise_id = e.id and xe.environment_id = env.id
);

-- Regionen, Kontraindikationen, Blöcke und Sportgruppen von der Kurzhantel-Variante übernehmen
insert into exercise_regions (exercise_id, region, role)
select n.id, r.region, r.role
from exercises d
join exercise_regions r on r.exercise_id = d.id
join exercises n on n.slug in ('kettlebell_curtsy_lunge', 'landmine_curtsy_lunge')
where d.slug = 'dumbbell_curtsy_lunge'
  and not exists (select 1 from exercise_regions x where x.exercise_id = n.id and x.region = r.region);

insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select n.id, c.contraindication_tag_id
from exercises d
join exercise_contraindications c on c.exercise_id = d.id
join exercises n on n.slug in ('kettlebell_curtsy_lunge', 'landmine_curtsy_lunge')
where d.slug = 'dumbbell_curtsy_lunge'
  and not exists (
    select 1 from exercise_contraindications x
    where x.exercise_id = n.id and x.contraindication_tag_id = c.contraindication_tag_id);

insert into exercise_blocks (exercise_id, block_type_id)
select n.id, b.block_type_id
from exercises d
join exercise_blocks b on b.exercise_id = d.id
join exercises n on n.slug in ('kettlebell_curtsy_lunge', 'landmine_curtsy_lunge')
where d.slug = 'dumbbell_curtsy_lunge'
  and not exists (
    select 1 from exercise_blocks x where x.exercise_id = n.id and x.block_type_id = b.block_type_id);

insert into exercise_sport_groups (exercise_id, sport_group)
select n.id, g.sport_group
from exercises d
join exercise_sport_groups g on g.exercise_id = d.id
join exercises n on n.slug in ('kettlebell_curtsy_lunge', 'landmine_curtsy_lunge')
where d.slug = 'dumbbell_curtsy_lunge'
  and not exists (
    select 1 from exercise_sport_groups x where x.exercise_id = n.id and x.sport_group = g.sport_group);

-- Video der Körpergewichts-Variante
update exercises
set youtube_url = 'https://www.youtube.com/watch?v=rUD0rPjlxdQ', updated_at = now()
where slug = 'curtsy_lunge' and youtube_url is distinct from 'https://www.youtube.com/watch?v=rUD0rPjlxdQ';

-- Video der Kurzhantel- und Kettlebell-Variante
update exercises
set youtube_url = 'https://www.youtube.com/watch?v=RvDcKx9KsD8', updated_at = now()
where slug in ('dumbbell_curtsy_lunge', 'kettlebell_curtsy_lunge')
  and youtube_url is distinct from 'https://www.youtube.com/watch?v=RvDcKx9KsD8';

-- Video der Landmine-Variante
update exercises
set youtube_url = 'https://www.youtube.com/watch?v=3NP9ZBFpbC8', updated_at = now()
where slug = 'landmine_curtsy_lunge'
  and youtube_url is distinct from 'https://www.youtube.com/watch?v=3NP9ZBFpbC8';

commit;
