-- Generator v3, Final-Review I1: Der Deload-Satz (Woche 4, Last −10 %) ist nie
-- der „letzte Satz" für die Lastauflösung. Sonst startet der Folgeplan in
-- Woche 1 mit dem Deload-Gewicht, und beim Öffnen einer W4-Session senkte
-- deloadLoad ein schon gesenktes Gewicht ein zweites Mal.
-- Deload erkennt die Funktion zweifach:
--   - resolved_dosing.mode = 'deload' (Schnappschuss der regel-dosierten Zeilen)
--   - Vorlage der Session mit week_index 4 (deckt Zeilen ohne Schnappschuss ab:
--     Sprint/Distanz, Power-Block, Sessions aus dem Creator-Reset)
-- week_index 4 gibt es nur in v3-Plänen, v2 ist damit unverändert.
-- Gleiche Signatur und Rückgabe wie 20261216120600, darum create or replace.
-- Rechte wie dort: security invoker, EXECUTE nur service_role (und Owner postgres).
begin;
set local lock_timeout = '5s';

create or replace function public.fn_exercise_last_top_sets(
  p_user_id uuid,
  p_exercise_ids uuid[] default null
)
returns table (exercise_id uuid, load_value double precision, reps integer, completed_at timestamptz, block_type text)
language sql
stable
security invoker
set search_path = public
as $$
  with done as (
    select be.exercise_id, be.id as block_exercise_id, s.completed_at, bt.slug as block_type,
      row_number() over (partition by be.exercise_id order by s.completed_at desc, be.id) as rn
    from workout_sessions s
    join workout_session_blocks b on b.workout_session_id = s.id
    join workout_session_block_exercises be on be.workout_session_block_id = b.id
    left join block_types bt on bt.id = b.block_type_id
    left join workout_plan_sessions wps on wps.id = s.workout_plan_session_id
    where s.user_id = p_user_id
      and s.status = 'completed'
      and s.completed_at >= now() - interval '12 weeks'
      and be.target_load_type in ('kg', 'rpe')
      and (p_exercise_ids is null or be.exercise_id = any (p_exercise_ids))
      -- Deload-Sätze zählen nicht (I1).
      and (be.resolved_dosing ->> 'mode') is distinct from 'deload'
      and wps.week_index is distinct from 4
      and exists (
        select 1 from workout_session_performed_sets ps
        where ps.workout_session_block_exercise_id = be.id and ps.performed_load_value > 0
      )
  )
  select d.exercise_id, top.performed_load_value, top.performed_reps, d.completed_at, d.block_type
  from done d
  cross join lateral (
    select ps.performed_load_value, ps.performed_reps
    from workout_session_performed_sets ps
    where ps.workout_session_block_exercise_id = d.block_exercise_id and ps.performed_load_value > 0
    order by ps.performed_load_value desc, ps.performed_reps desc nulls last
    limit 1
  ) top
  where d.rn = 1
$$;

revoke all on function public.fn_exercise_last_top_sets(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.fn_exercise_last_top_sets(uuid, uuid[]) to service_role;

notify pgrst, 'reload schema';

commit;
