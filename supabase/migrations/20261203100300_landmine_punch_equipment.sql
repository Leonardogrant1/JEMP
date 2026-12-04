-- landmine_punch_throw und landmine_switch_punch trugen noch `barbell` als
-- Equipment — Stand der Anlage-Migration (20260826120000), als es das
-- Equipment `landmine` noch nicht gab. Alle anderen Landmine-Übungen wurden
-- später umgestellt, diese beiden nicht: wer nur eine Langhantel hat, bekam
-- sie, wer eine Landmine angegeben hat, nicht.
-- Dazu die Bildgruppe von landmine_punch_throw auf explosive_push, wie bei
-- landmine_switch_punch und explosive_rotational_cable_press. Idempotent.

begin;
set local lock_timeout = '5s';

insert into exercise_equipments (exercise_id, equipment_id)
select e.id, eq.id
from exercises e
join equipments eq on eq.slug = 'landmine'
where e.slug in ('landmine_punch_throw', 'landmine_switch_punch')
  and not exists (
    select 1 from exercise_equipments ee where ee.exercise_id = e.id and ee.equipment_id = eq.id
  );

delete from exercise_equipments xe
using exercises e, equipments eq
where xe.exercise_id = e.id and xe.equipment_id = eq.id
  and e.slug in ('landmine_punch_throw', 'landmine_switch_punch') and eq.slug = 'barbell';

update exercises
set image_group = 'explosive_push', updated_at = now()
where slug = 'landmine_punch_throw' and image_group is distinct from 'explosive_push';

commit;
