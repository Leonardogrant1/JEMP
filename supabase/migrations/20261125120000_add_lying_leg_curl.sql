-- Lying Leg Curl (25.11., Maschinen-Dreh):
-- Beinbeuger-Isolation in Bauchlage. Gegenstück zum seated_leg_curl — gleiche
-- Muskulatur, aber mit gestreckter Hüfte, dadurch etwas weniger Vordehnung.
-- Tags deshalb identisch zu seated_leg_curl (accessory / machines / gym).

begin;
set local lock_timeout = '5s';

insert into exercises (name, slug, category_id, body_region, movement_pattern,
  min_level, max_level, intensity_score, exercise_type,
  measurement_type, laterality, movement_type, is_explosive,
  image_group, description_i18n)
select v.name, v.slug, c.id, v.body_region::body_region, v.movement_pattern::movement_pattern,
  v.min_level, v.max_level, v.intensity_score, 'dynamic',
  'reps', 'bilateral'::laterality, v.movement_type::movement_type, false,
  v.image_group::exercise_image_group, v.descr::jsonb
from (values
  ('Lying Leg Curl', 'lying_leg_curl', 'hamstring', 'legs', 1, 100, 4, 'sagittal', 'posterior_chain_iso',
   '{"de": "Bäuchlings auf der Bank, Polster knapp oberhalb der Fersen, die Hüfte bleibt fest am Pad. Die Fersen zum Gesäß ziehen, oben kurz halten und langsam zurückführen. Gezielte Beinbeuger-Arbeit mit gestreckter Hüfte — Hamstring-Kraft als Schutz für Sprints und harte Stopps.", "en": "Lie face down on the bench, pad just above the heels, hips pressed into the pad. Curl the heels toward your glutes, hold briefly at the top and lower slowly. Direct hamstring work with the hips extended — hamstring strength that protects you in sprints and hard decelerations."}')
) as v(name, slug, body_region, movement_pattern, min_level, max_level, intensity_score, movement_type, image_group, descr)
join categories c on c.slug = 'strength'
where not exists (select 1 from exercises e where e.slug = v.slug);

-- Blocks: Isolation → accessory (wie seated_leg_curl)
insert into exercise_blocks (exercise_id, block_type_id)
select e.id, bt.id
from exercises e
join block_types bt on bt.slug = 'accessory'
where e.slug = 'lying_leg_curl'
  and not exists (
    select 1 from exercise_blocks eb
    where eb.exercise_id = e.id and eb.block_type_id = bt.id
  );

insert into exercise_equipments (exercise_id, equipment_id)
select e.id, eq.id
from exercises e
join equipments eq on eq.slug = 'machines'
where e.slug = 'lying_leg_curl'
  and not exists (
    select 1 from exercise_equipments ee
    where ee.exercise_id = e.id and ee.equipment_id = eq.id
  );

insert into exercise_environments (exercise_id, environment_id)
select e.id, env.id
from exercises e
join environments env on env.slug = 'gym'
where e.slug = 'lying_leg_curl'
  and not exists (
    select 1 from exercise_environments xe
    where xe.exercise_id = e.id and xe.environment_id = env.id
  );

insert into exercise_regions (exercise_id, region, role)
select e.id, e.body_region, 'primary'
from exercises e
where e.slug = 'lying_leg_curl'
  and not exists (
    select 1 from exercise_regions xr where xr.exercise_id = e.id and xr.role = 'primary'
  );

commit;
