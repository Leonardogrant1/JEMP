-- Banded Sprint Resistance Run → verankerte Variante auf der Stelle (Leonardo 15.12.): Band an Pfosten
-- oder Rack, in die Spannung lehnen und im Sprinttempo die Knie treiben — ohne Partner, zu Hause,
-- draußen und im Gym machbar. Partner-Übungen folgen später separat.
-- Messart Strecke → Zeit. Laufende Pläne: Meter in Sekunden umgerechnet (≤15 m → 10 s, ≤25 m → 12 s,
-- sonst 15 s), Sätze und Pausen bleiben.

begin;
set local lock_timeout = '5s';

update exercises
set measurement_type = 'duration',
    description = d.descr ->> 'en', description_i18n = d.descr, updated_at = now()
from (values ('{"de": "Widerstandsband um die Hüfte, das andere Ende fest an einem Pfosten oder Rack hinter dir. Nach vorn gehen, bis das Band stark gespannt ist, dann in die Spannung lehnen und auf der Stelle sprinten: Knie kräftig hochtreiben, auf dem Vorfuß bleiben, Arme wie beim Sprint. 10–15 Sekunden mit vollem Tempo, dann Pause.", "en": "Resistance band around your hips, the other end anchored to a post or rack behind you. Walk forward until the band is under strong tension, then lean into it and sprint in place: drive your knees up hard, stay on the balls of your feet, arms pumping like a sprint. 10–15 seconds at full speed, then rest."}'::jsonb))
  as d(descr)
where exercises.slug = 'banded_sprint_resistance_run';

update workout_plan_session_block_exercises x
set target_duration_seconds = case
      when coalesce(x.target_distance_meters, 0) <= 15 then 10
      when x.target_distance_meters <= 25 then 12
      else 15 end,
    target_distance_meters = null,
    target_reps_min = null, target_reps_max = null,
    updated_at = now()
from exercises y, workout_plan_session_blocks b, workout_plan_sessions s, workout_plans p
where x.exercise_id = y.id and y.slug = 'banded_sprint_resistance_run'
  and b.id = x.workout_plan_session_block_id and s.id = b.workout_plan_session_id and p.id = s.plan_id
  and p.status = 'active';

update workout_session_block_exercises x
set target_duration_seconds = case
      when coalesce(x.target_distance_meters, 0) <= 15 then 10
      when x.target_distance_meters <= 25 then 12
      else 15 end,
    target_distance_meters = null,
    target_reps_min = null, target_reps_max = null
from exercises y, workout_session_blocks b, workout_sessions ws
where x.exercise_id = y.id and y.slug = 'banded_sprint_resistance_run'
  and b.id = x.workout_session_block_id and ws.id = b.workout_session_id
  and ws.status = 'scheduled';

commit;
