-- Generator v3, Last im Power-Block (Spec §5.6, Task 22): Der letzte Satz muss
-- wissen, aus welchem Blocktyp er stammt. Stammt er aus einem Power-Block
-- (plyo), übernimmt v3 sein Gewicht; sonst rechnet es über das 1RM × 0,6.
-- Nur additiv: neue Spalte block_type am Ende, Auswahl und Reihenfolge der
-- Zeilen unverändert (v2 liest die Spalte nicht).
-- Der Rückgabetyp ändert sich, darum drop + create (create or replace geht nicht).
begin;
set local lock_timeout = '5s';

drop function if exists public.fn_exercise_last_top_sets(uuid, uuid[]);

create function public.fn_exercise_last_top_sets(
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
    where s.user_id = p_user_id
      and s.status = 'completed'
      and s.completed_at >= now() - interval '12 weeks'
      and be.target_load_type in ('kg', 'rpe')
      and (p_exercise_ids is null or be.exercise_id = any (p_exercise_ids))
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
