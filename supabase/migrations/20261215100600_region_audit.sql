-- Regionen-Audit (Leonardo 15.12.).
-- 1) Hauptregionen: Hüft-Aktivierungen ohne Muster-Tag standen auf glute und galten über den
--    Region→Pattern-Fallback als Hinge — banded_monster_walk lief so 9× im Kraftblock (Prod, 14 Tage).
--    Auf hip landen sie im Accessory-Block wie fire_hydrant/standing_hip_extension. Dazu Regionen,
--    die nicht zum Muster/Block passen (Swap sucht nur in derselben Region).
-- 2) Nebenregionen für Mobility: steuern, welche Warm-up-/Cool-down-Übungen zu den Blöcken des Tages passen.

begin;
set local lock_timeout = '5s';

-- 1) Hauptregion (alle betroffenen Übungen sind nicht full_body → primary-Row = body_region)
create temp table _primary_fix (slug text, region body_region) on commit drop;
insert into _primary_fix values
  ('banded_monster_walk', 'hip'),
  ('lateral_band_walk', 'hip'),
  ('banded_clamshell', 'hip'),
  ('donkey_kick', 'hip'),
  ('banded_kickback', 'hip'),
  ('banded_standing_hip_extension', 'hip'),
  ('trap_bar_deadlift', 'quad'),
  ('suitcase_carry', 'core'),
  ('rotational_med_ball_throw', 'obliques'),
  ('shoulder_tap_push_up', 'chest');

update exercises e
set body_region = f.region, updated_at = now()
from _primary_fix f
where e.slug = f.slug;

delete from exercise_regions r
using exercises e, _primary_fix f
where r.exercise_id = e.id and e.slug = f.slug and r.role = 'primary' and r.region <> f.region;

insert into exercise_regions (exercise_id, region, role)
select e.id, f.region, 'primary'
from exercises e join _primary_fix f on f.slug = e.slug
on conflict (exercise_id, region) do update set role = 'primary';

-- 2) Nebenregionen Mobility
insert into exercise_regions (exercise_id, region, role)
select e.id, v.region::body_region, 'secondary'
from (values
  ('worlds_greatest_stretch', 'thoracic'), ('worlds_greatest_stretch', 'hamstring'), ('worlds_greatest_stretch', 'groin'),
  ('dowel_overhead_squat', 'hip'), ('dowel_overhead_squat', 'ankle'), ('dowel_overhead_squat', 'shoulder'),
  ('deep_squat_hold', 'ankle'), ('deep_squat_hold', 'groin'),
  ('loaded_deep_squat_hold', 'ankle'), ('loaded_deep_squat_hold', 'groin'),
  ('cossack_squat', 'hip'), ('loaded_cossack_squat', 'hip'), ('kettlebell_loaded_cossack_squat', 'hip'),
  ('lunge_with_twist', 'thoracic'),
  ('deep_lunge_rotation', 'thoracic'), ('loaded_deep_lunge_rotation', 'thoracic'), ('kettlebell_loaded_deep_lunge_rotation', 'thoracic'),
  ('jefferson_curl', 'hamstring'),
  ('atg_split_squat', 'hip'),
  ('standing_calf_stretch', 'ankle'),
  ('thread_the_needle', 'shoulder'),
  ('wall_slide', 'shoulder'),
  ('prone_ytw_raise', 'shoulder'),
  ('dead_hang', 'shoulder'),
  ('scap_push_up', 'shoulder')
) as v(slug, region)
join exercises e on e.slug = v.slug
on conflict (exercise_id, region) do nothing;

update exercises set updated_at = now()
where slug in ('worlds_greatest_stretch', 'dowel_overhead_squat', 'deep_squat_hold', 'loaded_deep_squat_hold',
  'cossack_squat', 'loaded_cossack_squat', 'kettlebell_loaded_cossack_squat', 'lunge_with_twist',
  'deep_lunge_rotation', 'loaded_deep_lunge_rotation', 'kettlebell_loaded_deep_lunge_rotation',
  'jefferson_curl', 'atg_split_squat', 'standing_calf_stretch', 'thread_the_needle', 'wall_slide',
  'prone_ytw_raise', 'dead_hang', 'scap_push_up');

commit;
