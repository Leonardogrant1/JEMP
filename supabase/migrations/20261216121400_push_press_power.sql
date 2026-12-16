-- Generator v3, Task 27: Push Press nur Power, Einarm-Curl-to-Press nach Kür
-- (Leonardo 16.12.).
--
-- - push_press: Rolle kraft raus, plyo dazu; strength_pattern null, heavy_ok
--   false; power_type ballistic, plyo_direction vertical, plyo_slot explosive.
--   Tags (exercise_blocks) auf {plyo}, wie bei barbell_clean_and_press in
--   20261216121300, damit v2 die Übung nicht über Tags/Region in Kraft-Pools
--   zieht (leere Tags erlauben alles).
-- - single_arm_dumbbell_curl_to_press: wie dumbbell_curl_to_press in
--   20261216121100: kraft raus, kuer dazu, strength_pattern null.
-- - overhead_press bleibt unverändert.
--
-- Idempotent: Rollen ohne Doppelte, Updates nur auf abweichende Zeilen.

begin;
set local lock_timeout = '5s';

update exercises
set roles = array_append(array_remove(array_remove(roles, 'kraft'::exercise_role), 'plyo'::exercise_role), 'plyo'::exercise_role),
    strength_pattern = null,
    heavy_ok = false,
    power_type = 'ballistic',
    plyo_direction = 'vertical',
    plyo_slot = 'explosive'
where slug = 'push_press'
  and (roles @> array['kraft']::exercise_role[]
       or not roles @> array['plyo']::exercise_role[]
       or strength_pattern is not null
       or heavy_ok is distinct from false
       or power_type is distinct from 'ballistic'
       or plyo_direction is distinct from 'vertical'
       or plyo_slot is distinct from 'explosive');

delete from exercise_blocks xb
using exercises e, block_types b
where xb.exercise_id = e.id and xb.block_type_id = b.id
  and e.slug = 'push_press'
  and b.slug <> 'plyo';

insert into exercise_blocks (exercise_id, block_type_id)
select e.id, b.id
from exercises e, block_types b
where e.slug = 'push_press' and b.slug = 'plyo'
  and not exists (select 1 from exercise_blocks xb where xb.exercise_id = e.id and xb.block_type_id = b.id);

update exercises
set roles = array_append(array_remove(array_remove(roles, 'kraft'::exercise_role), 'kuer'::exercise_role), 'kuer'::exercise_role)
where slug = 'single_arm_dumbbell_curl_to_press'
  and (roles @> array['kraft']::exercise_role[] or not roles @> array['kuer']::exercise_role[]);

update exercises
set strength_pattern = null
where slug = 'single_arm_dumbbell_curl_to_press'
  and strength_pattern is not null;

commit;
