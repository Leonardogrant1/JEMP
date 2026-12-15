-- Yoga Sun Salutation in laufenden Plänen durch World's Greatest Stretch ersetzen (Leonardo 15.12.).
-- Betrifft nur aktive Pläne und noch nicht gestartete (scheduled) Sessions; Historie bleibt.
-- Steht World's Greatest Stretch schon im selben Block, fliegt die Yoga-Zeile ersatzlos raus
-- (sonst doppelte Übung im Block). Dosierung (Sätze/Dauer) bleibt — beide sind Dauer-Übungen.

begin;
set local lock_timeout = '5s';

-- Plan-Vorlagen aktiver Pläne
delete from workout_plan_session_block_exercises x
using exercises y, workout_plan_session_blocks b, workout_plan_sessions s, workout_plans p
where x.exercise_id = y.id and y.slug = 'yoga_sun_salutation'
  and b.id = x.workout_plan_session_block_id and s.id = b.workout_plan_session_id and p.id = s.plan_id
  and p.status = 'active'
  and exists (
    select 1 from workout_plan_session_block_exercises z
    join exercises w on w.id = z.exercise_id and w.slug = 'worlds_greatest_stretch'
    where z.workout_plan_session_block_id = x.workout_plan_session_block_id);

update workout_plan_session_block_exercises x
set exercise_id = (select id from exercises where slug = 'worlds_greatest_stretch'), updated_at = now()
from exercises y, workout_plan_session_blocks b, workout_plan_sessions s, workout_plans p
where x.exercise_id = y.id and y.slug = 'yoga_sun_salutation'
  and b.id = x.workout_plan_session_block_id and s.id = b.workout_plan_session_id and p.id = s.plan_id
  and p.status = 'active';

-- Bereits angelegte, noch nicht gestartete Sessions
delete from workout_session_block_exercises x
using exercises y, workout_session_blocks b, workout_sessions ws
where x.exercise_id = y.id and y.slug = 'yoga_sun_salutation'
  and b.id = x.workout_session_block_id and ws.id = b.workout_session_id
  and ws.status = 'scheduled'
  and exists (
    select 1 from workout_session_block_exercises z
    join exercises w on w.id = z.exercise_id and w.slug = 'worlds_greatest_stretch'
    where z.workout_session_block_id = x.workout_session_block_id);

update workout_session_block_exercises x
set exercise_id = (select id from exercises where slug = 'worlds_greatest_stretch')
from exercises y, workout_session_blocks b, workout_sessions ws
where x.exercise_id = y.id and y.slug = 'yoga_sun_salutation'
  and b.id = x.workout_session_block_id and ws.id = b.workout_session_id
  and ws.status = 'scheduled';

commit;
