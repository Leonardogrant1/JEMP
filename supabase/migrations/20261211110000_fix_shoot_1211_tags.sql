-- Kennzeichnungs-Check Dreh 11.12.:
--   hanging_leg_raise              + hip_flexion_loaded_deep (Few-Shot nennt „schwere Leg Raises"), Region quad → core
--   cross_body_kettlebell_deadlift + spinal_rotation_loaded, hamstring_high_speed_load (wie rotational_single_leg_rdl)
--   single_leg_broad_jump_to_stick + ankle_plantar_load_explosive (wie single_leg_broad_jump)
--
-- Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

with pairs(exercise_slug, tag_slug) as (values
  ('hanging_leg_raise', 'hip_flexion_loaded_deep'),
  ('cross_body_kettlebell_deadlift', 'spinal_rotation_loaded'),
  ('cross_body_kettlebell_deadlift', 'hamstring_high_speed_load'),
  ('single_leg_broad_jump_to_stick', 'ankle_plantar_load_explosive')
)
insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select e.id, t.id
from pairs p
join exercises e on e.slug = p.exercise_slug
join contraindication_tags t on t.slug = p.tag_slug
on conflict do nothing;

-- Hanging Leg Raise trainiert Bauch und Hüftbeuger, nicht den Quadrizeps
update exercise_regions r
set region = 'core'
from exercises e
where r.exercise_id = e.id and e.slug = 'hanging_leg_raise' and r.region = 'quad'
  and not exists (select 1 from exercise_regions x where x.exercise_id = e.id and x.region = 'core');

update exercises set updated_at = now()
where slug in ('hanging_leg_raise', 'cross_body_kettlebell_deadlift', 'single_leg_broad_jump_to_stick');

commit;
