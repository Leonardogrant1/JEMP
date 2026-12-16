-- Generator v3, Final-Review M4: v3 vervierfacht die Vorlagen je Plan und fragt
-- sie per plan_id ab (same-unit-plan-sessions, loadPreviousPlan,
-- fn_unit_swap_targets). Bisher gab es auf diesen Spalten nur die PKs.
-- workout_sessions(workout_plan_session_id): Join in fn_unit_swap_targets und
-- im Pausen-Update „für alle" (use-adjust-rest-times).
begin;
set local lock_timeout = '5s';

create index if not exists workout_plan_sessions_plan_id_idx
  on public.workout_plan_sessions (plan_id);
create index if not exists workout_plans_user_id_idx
  on public.workout_plans (user_id);
create index if not exists workout_sessions_workout_plan_session_id_idx
  on public.workout_sessions (workout_plan_session_id);

commit;
