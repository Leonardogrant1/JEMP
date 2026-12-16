-- Schlitten-Sprints zusammenlegen (Leonardo 15.12.): Für den Resisted Sprint im Hüftgurt fehlt den
-- meisten das Spezialequipment. Stattdessen: leichter Schlitten, so schnell wie möglich geschoben —
-- gleiche Beinarbeit wie beim Antritt, nur ohne Gurt. Das deckt sich mit prowler_push_sprint, der
-- darum aus der Rotation fliegt (0 Nutzungen in 60 Tagen, falsche Region upper_back) und in laufenden
-- Plänen durch resisted_sprint ersetzt wird. sled_push bleibt die schwere Kraft-Variante.

begin;
set local lock_timeout = '5s';

update exercises
set name = 'Sled Sprint Push',
    description = d.descr ->> 'en', description_i18n = d.descr, updated_at = now()
from (values ('{"de": "Leichter Schlitten, so schnell wie möglich über 10–20 m schieben. Hände an den Stangen, Körper tief und nach vorn gelehnt, schnelle, kräftige Schritte auf dem Vorfuß — wie die ersten Meter eines Sprints. Gewicht so wählen, dass du sprintest und nicht schleppst.", "en": "Push a light sled as fast as you can for 10–20 m. Hands on the poles, body low and leaning forward, quick, powerful steps on the balls of your feet — like the first meters of a sprint. Pick a load that lets you sprint, not grind."}'::jsonb))
  as d(descr)
where exercises.slug = 'resisted_sprint';

-- Schlitten steht im Gym
delete from exercise_environments x
using exercises e, environments v
where x.exercise_id = e.id and x.environment_id = v.id
  and e.slug = 'resisted_sprint' and v.slug <> 'gym';

insert into exercise_environments (exercise_id, environment_id)
select e.id, v.id from exercises e, environments v
where e.slug = 'resisted_sprint' and v.slug = 'gym'
  and not exists (select 1 from exercise_environments y where y.exercise_id = e.id and y.environment_id = v.id);

-- Prowler Push Sprint raus aus Generator + Swap
delete from exercise_blocks eb
using exercises e
where eb.exercise_id = e.id and e.slug = 'prowler_push_sprint';

update exercises set updated_at = now() where slug = 'prowler_push_sprint';

-- Laufende Pläne und noch nicht gestartete Sessions: Prowler → Sled Sprint Push (Dosierung bleibt;
-- steht resisted_sprint schon im Block, fällt die Zeile weg)
delete from workout_plan_session_block_exercises x
using exercises y, workout_plan_session_blocks b, workout_plan_sessions s, workout_plans p
where x.exercise_id = y.id and y.slug = 'prowler_push_sprint'
  and b.id = x.workout_plan_session_block_id and s.id = b.workout_plan_session_id and p.id = s.plan_id
  and p.status = 'active'
  and exists (
    select 1 from workout_plan_session_block_exercises z
    join exercises w on w.id = z.exercise_id and w.slug = 'resisted_sprint'
    where z.workout_plan_session_block_id = x.workout_plan_session_block_id);

update workout_plan_session_block_exercises x
set exercise_id = (select id from exercises where slug = 'resisted_sprint'), updated_at = now()
from exercises y, workout_plan_session_blocks b, workout_plan_sessions s, workout_plans p
where x.exercise_id = y.id and y.slug = 'prowler_push_sprint'
  and b.id = x.workout_plan_session_block_id and s.id = b.workout_plan_session_id and p.id = s.plan_id
  and p.status = 'active';

delete from workout_session_block_exercises x
using exercises y, workout_session_blocks b, workout_sessions ws
where x.exercise_id = y.id and y.slug = 'prowler_push_sprint'
  and b.id = x.workout_session_block_id and ws.id = b.workout_session_id
  and ws.status = 'scheduled'
  and exists (
    select 1 from workout_session_block_exercises z
    join exercises w on w.id = z.exercise_id and w.slug = 'resisted_sprint'
    where z.workout_session_block_id = x.workout_session_block_id);

update workout_session_block_exercises x
set exercise_id = (select id from exercises where slug = 'resisted_sprint')
from exercises y, workout_session_blocks b, workout_sessions ws
where x.exercise_id = y.id and y.slug = 'prowler_push_sprint'
  and b.id = x.workout_session_block_id and ws.id = b.workout_session_id
  and ws.status = 'scheduled';

commit;
