-- Generator v3, Task 28: Power Snatch nur Power (Leonardo 16.12.: "formal ein
-- Hinge, aber kein Kraft-Hinge").
--
-- Mit Intensität 9 belegte power_snatch den schweren Hinge-Slot und verdrängte
-- echte Hinges (Kreuzheben, RDL, Hip Thrust) aus der schweren Hinterketten-Arbeit.
-- Wie push_press in 20261216121400: Rolle kraft raus (plyo bleibt),
-- strength_pattern null, heavy_ok false. Tags (exercise_blocks) auf {plyo},
-- damit v2 sie nicht über Tags/Region in Kraft-Pools zieht.
-- power_type, plyo_direction und plyo_slot stehen schon auf ballistic/vertical/
-- explosive.
--
-- Idempotent.

begin;
set local lock_timeout = '5s';

update exercises
set roles = array_append(array_remove(array_remove(roles, 'kraft'::exercise_role), 'plyo'::exercise_role), 'plyo'::exercise_role),
    strength_pattern = null,
    heavy_ok = false
where slug = 'power_snatch'
  and (roles @> array['kraft']::exercise_role[]
       or not roles @> array['plyo']::exercise_role[]
       or strength_pattern is not null
       or heavy_ok is distinct from false);

delete from exercise_blocks xb
using exercises e, block_types b
where xb.exercise_id = e.id and xb.block_type_id = b.id
  and e.slug = 'power_snatch'
  and b.slug <> 'plyo';

insert into exercise_blocks (exercise_id, block_type_id)
select e.id, b.id
from exercises e, block_types b
where e.slug = 'power_snatch' and b.slug = 'plyo'
  and not exists (select 1 from exercise_blocks xb where xb.exercise_id = e.id and xb.block_type_id = b.id);

commit;
