-- Dosierungssystem (Spec 2026-12-01), Teil 4: Abschluss-Historie je Übung.
--
-- Die Stufe einer Übung hängt an den abgeschlossenen Sessions der letzten
-- 6 Wochen, in denen sie geloggt wurde (höchstens die letzten 4 zählen).
-- Logs liegen pro SATZ vor — gezählt wird pro SESSION. EINE Abfrage für alle
-- Übungen (p_exercise_ids null = alle des Users), genutzt vom Generator und
-- von der Neu-Auflösung beim Öffnen einer Session.
--
-- Index: user_id/completed_at leben in workout_sessions, exercise_id in
-- workout_session_block_exercises (dort existiert der Index schon). Der
-- Teilindex hier trägt den Einstieg „abgeschlossene Sessions des Users,
-- neueste zuerst"; denormalisiert wird bewusst nichts.

begin;
set local lock_timeout = '5s';

create index if not exists workout_sessions_user_completed_at_idx
  on public.workout_sessions (user_id, completed_at desc)
  where status = 'completed';

create or replace function public.fn_exercise_dosing_history(
  p_user_id uuid,
  p_exercise_ids uuid[] default null
)
returns table (
  exercise_id uuid,
  completed_count integer,
  last_completed_at timestamptz,
  last_reps integer,
  last_load_value double precision
)
language sql
stable
security invoker
set search_path = public
as $$
  with done as (
    select be.exercise_id, s.id as session_id, s.completed_at, min(be.id::text)::uuid as block_exercise_id
    from workout_sessions s
    join workout_session_blocks b on b.workout_session_id = s.id
    join workout_session_block_exercises be on be.workout_session_block_id = b.id
    where s.user_id = p_user_id
      and s.status = 'completed'
      and s.completed_at >= now() - interval '6 weeks'
      and (p_exercise_ids is null or be.exercise_id = any (p_exercise_ids))
      and exists (
        select 1 from workout_session_performed_sets ps
        where ps.workout_session_block_exercise_id = be.id
      )
    group by be.exercise_id, s.id, s.completed_at
  ),
  ranked as (
    select d.*, row_number() over (partition by d.exercise_id order by d.completed_at desc) as rn
    from done d
  )
  select
    r.exercise_id,
    count(*)::integer as completed_count,
    max(r.completed_at) as last_completed_at,
    (array_agg(last_set.performed_reps order by r.rn))[1] as last_reps,
    (array_agg(last_set.performed_load_value order by r.rn))[1] as last_load_value
  from ranked r
  left join lateral (
    select ps.performed_reps, ps.performed_load_value
    from workout_session_performed_sets ps
    where ps.workout_session_block_exercise_id = r.block_exercise_id
    order by ps.set_number desc
    limit 1
  ) last_set on r.rn = 1
  where r.rn <= 4
  group by r.exercise_id
$$;

revoke all on function public.fn_exercise_dosing_history(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.fn_exercise_dosing_history(uuid, uuid[]) to service_role;

commit;
