-- Rotations-Rows (Leonardo 19.12.): Hauptzweck ist die Rotation, der Rücken arbeitet
-- mit. Deshalb Core-Platz statt Kraftplatz; im Core-Block über die Ebene transverse
-- (schon gesetzt). Ziehen bleibt beim normalen Half-Kneeling Cable Row.
--   half_kneeling_single_arm_cable_row_rotation, rotational_cable_row,
--   single_arm_dumbbell_row_rotation
--   → Rolle core (statt kraft), core_type stability, Block core (statt primary/secondary),
--     Dosierung höchstens 3 × 12, Nebenregionen obliques + glute (Hauptregion upper_back bleibt),
--     gemeinsame Familie rotational_row (nie zwei am selben Tag).
-- strength_pattern bleibt als Beschreibung; v3 zählt es nur bei Rolle kraft.
-- Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

update exercises set
  roles = array['core']::exercise_role[],
  core_type = 'stability',
  dosing_override = '{"max_sets": 3, "max_reps": 12}'::jsonb,
  family = 'rotational_row',
  updated_at = now()
where slug in ('half_kneeling_single_arm_cable_row_rotation', 'rotational_cable_row', 'single_arm_dumbbell_row_rotation')
  and (roles is distinct from array['core']::exercise_role[]
    or core_type is distinct from 'stability'
    or dosing_override is distinct from '{"max_sets": 3, "max_reps": 12}'::jsonb
    or family is distinct from 'rotational_row');

delete from exercise_blocks eb
using exercises e, block_types t
where eb.exercise_id = e.id and eb.block_type_id = t.id
  and e.slug in ('half_kneeling_single_arm_cable_row_rotation', 'rotational_cable_row', 'single_arm_dumbbell_row_rotation')
  and t.slug in ('primary', 'secondary');

insert into exercise_blocks (exercise_id, block_type_id)
select e.id, t.id
from exercises e
join block_types t on t.slug = 'core'
where e.slug in ('half_kneeling_single_arm_cable_row_rotation', 'rotational_cable_row', 'single_arm_dumbbell_row_rotation')
and not exists (select 1 from exercise_blocks y where y.exercise_id = e.id and y.block_type_id = t.id);

insert into exercise_regions (exercise_id, region, role)
select e.id, v.region::body_region, 'secondary'::exercise_region_role
from (values ('obliques'), ('glute')) as v(region)
join exercises e on e.slug in ('half_kneeling_single_arm_cable_row_rotation', 'rotational_cable_row', 'single_arm_dumbbell_row_rotation')
where not exists (select 1 from exercise_regions x where x.exercise_id = e.id and x.region = v.region::body_region);

commit;
