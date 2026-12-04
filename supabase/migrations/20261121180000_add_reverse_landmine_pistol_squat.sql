-- Reverse Landmine Pistol Squat (21.11., Maschinen-Dreh):
-- Einbeinige Kniebeuge, bei der das Endstück der Landmine-Stange als Gegengewicht
-- vor der Brust gehalten wird. Das Gegengewicht nimmt die Balance-Anforderung
-- heraus, die den klassischen pistol_squat (min 60) für die meisten unmöglich
-- macht — daher deutlich niedrigeres min_level bei gleichem Muster.
-- Unilateral, primary/secondary wie bulgarian_split_squat (ladbares Beinmuster).

begin;
set local lock_timeout = '5s';

insert into exercises (name, slug, category_id, body_region, movement_pattern,
  strength_pattern, min_level, max_level, intensity_score, exercise_type,
  measurement_type, laterality, movement_type, is_explosive,
  image_group, description_i18n)
select v.name, v.slug, c.id, v.body_region::body_region, v.movement_pattern::movement_pattern,
  v.strength_pattern::strength_pattern, v.min_level, v.max_level, v.intensity_score, 'dynamic',
  'reps', 'unilateral'::laterality, v.movement_type::movement_type, false,
  v.image_group::exercise_image_group, v.descr::jsonb
from (values
  ('Reverse Landmine Pistol Squat', 'reverse_landmine_pistol_squat', 'quad', 'legs', 'knee_dominant', 25, 100, 7, 'sagittal', 'squat_patterns',
   '{"de": "Das Endstück der Landmine-Stange vor der Brust halten und auf einem Bein kontrolliert nach unten setzen, das freie Bein zeigt nach vorn. Das Gegengewicht hält dich im Gleichgewicht, sodass du die volle Tiefe erreichst, ohne zu kippen — einbeinige Kraft ohne Balance-Hürde. Zwischen den Wiederholungen darf das freie Bein oben kurz aufsetzen.", "en": "Hold the end of the landmine bar at your chest and sit down on one leg under control, the free leg reaching forward. The counterweight keeps you balanced so you reach full depth without tipping — single-leg strength without the balance hurdle. Between reps it is fine to tap the free foot down at the top."}')
) as v(name, slug, body_region, movement_pattern, strength_pattern, min_level, max_level, intensity_score, movement_type, image_group, descr)
join categories c on c.slug = 'strength'
where not exists (select 1 from exercises e where e.slug = v.slug);

-- Blocks: ladbares Haupt-Beinmuster → primary + secondary
insert into exercise_blocks (exercise_id, block_type_id)
select e.id, bt.id
from exercises e
join block_types bt on bt.slug in ('primary', 'secondary')
where e.slug = 'reverse_landmine_pistol_squat'
  and not exists (
    select 1 from exercise_blocks eb
    where eb.exercise_id = e.id and eb.block_type_id = bt.id
  );

-- Equipment: Landmine (wie landmine_rotation / split_stance_landmine_press)
insert into exercise_equipments (exercise_id, equipment_id)
select e.id, eq.id
from exercises e
join equipments eq on eq.slug = 'landmine'
where e.slug = 'reverse_landmine_pistol_squat'
  and not exists (
    select 1 from exercise_equipments ee
    where ee.exercise_id = e.id and ee.equipment_id = eq.id
  );

-- Environments: Landmine gibt es nur im Gym
insert into exercise_environments (exercise_id, environment_id)
select e.id, env.id
from exercises e
join environments env on env.slug = 'gym'
where e.slug = 'reverse_landmine_pistol_squat'
  and not exists (
    select 1 from exercise_environments xe
    where xe.exercise_id = e.id and xe.environment_id = env.id
  );

insert into exercise_regions (exercise_id, region, role)
select e.id, e.body_region, 'primary'
from exercises e
where e.slug = 'reverse_landmine_pistol_squat'
  and not exists (
    select 1 from exercise_regions xr where xr.exercise_id = e.id and xr.role = 'primary'
  );

commit;
