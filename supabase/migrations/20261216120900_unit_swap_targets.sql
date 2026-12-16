-- Generator v3, Final-Review I2: „Für alle tauschen" über alle Wochen-Vorlagen.
-- v3-Pläne haben je Einheit (Plan, Wochentag, Session-Typ) vier Vorlagen, eine
-- je Woche (Spec §6). Die Geschwister einer Session-Zeile hängen darum nicht an
-- derselben Vorlagen-Zeile wie in v2, sondern an derselben STELLE in allen
-- Vorlagen der Einheit:
--   - slot_key ohne Wochenblock-Präfix gleich (`A:1:lower_strength:0` und
--     `B:1:lower_strength:0` sind dieselbe Stelle), ohne slot_key gleicher Blocktyp
--   - und dort steht noch die alte Übung (B-Wochen haben an der Stelle oft eine
--     andere; einzeln getauschte Termine bleiben ebenso unberührt)
--   - nur künftige Termine (ab dem Termin der Zeile), scheduled/in_progress,
--     die Zeile selbst nicht
-- Liefert je Ziel die Woche (4 = Deload), ob schon Sätze geloggt sind, und die
-- aktuelle Vorgabe, damit die App die Dosierung je Woche erhält.
-- Nutzer: App (Tausch, RLS über security invoker) und jemp-api (Zähler im
-- Dialog, service_role) — beide zählen damit dieselbe Menge. v2 nutzt die
-- Funktion nicht.
begin;
set local lock_timeout = '5s';

create or replace function public.fn_unit_swap_targets(p_block_exercise_id uuid)
returns table (
  id uuid,
  week_index smallint,
  has_logged_sets boolean,
  target_sets integer,
  target_reps_min integer,
  target_reps_max integer,
  target_duration_seconds integer,
  target_distance_meters double precision,
  target_rest_seconds integer,
  target_load_type load_type,
  target_load_value double precision,
  target_rounds integer,
  is_amrap boolean
)
language sql
stable
security invoker
set search_path = public
as $$
  with src as (
    select be.id, be.exercise_id, b.block_type_id, s.scheduled_at,
      ps.plan_id, ps.day_of_week, ps.session_type,
      regexp_replace(be.slot_key, '^[^:]*:', '') as position
    from workout_session_block_exercises be
    join workout_session_blocks b on b.id = be.workout_session_block_id
    join workout_sessions s on s.id = b.workout_session_id
    join workout_plan_sessions ps on ps.id = s.workout_plan_session_id
    where be.id = p_block_exercise_id
      and ps.plan_id is not null
  )
  select be.id, ps.week_index,
    exists (
      select 1 from workout_session_performed_sets x
      where x.workout_session_block_exercise_id = be.id
    ),
    be.target_sets, be.target_reps_min, be.target_reps_max, be.target_duration_seconds,
    be.target_distance_meters, be.target_rest_seconds, be.target_load_type, be.target_load_value,
    be.target_rounds, be.is_amrap
  from src
  join workout_plan_sessions ps
    on ps.plan_id = src.plan_id and ps.day_of_week = src.day_of_week and ps.session_type = src.session_type
  join workout_sessions s on s.workout_plan_session_id = ps.id
  join workout_session_blocks b on b.workout_session_id = s.id
  join workout_session_block_exercises be on be.workout_session_block_id = b.id
  where be.id <> src.id
    and s.scheduled_at >= src.scheduled_at
    and s.status in ('scheduled', 'in_progress')
    and be.exercise_id = src.exercise_id
    and b.block_type_id is not distinct from src.block_type_id
    and (src.position is null or regexp_replace(be.slot_key, '^[^:]*:', '') = src.position)
$$;

revoke all on function public.fn_unit_swap_targets(uuid) from public, anon;
grant execute on function public.fn_unit_swap_targets(uuid) to authenticated, service_role;

notify pgrst, 'reload schema';

commit;
