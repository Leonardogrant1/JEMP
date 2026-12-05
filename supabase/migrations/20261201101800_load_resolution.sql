-- Lasten aus dem Code (03.12.): Das Gewicht einer Übung kommt nicht mehr vom
-- LLM, sondern aus (a) dem letzten geloggten Gewicht, (b) dem 1RM aus dem
-- Assessment, (c) gar nicht — dann zeigt die App nur einen Hinweis.
begin;
set local lock_timeout = '5s';

-- (b) Zuordnung Übung → 1RM-Metrik. Bewusst nur die fünf Übungen, für die es
-- ein Assessment gibt; verwandte Übungen werden nicht abgeleitet.
alter table public.exercises
  add column if not exists one_rm_metric_id uuid references public.metrics (id) on delete set null,
  add column if not exists load_adds_bodyweight boolean not null default false;

comment on column public.exercises.one_rm_metric_id is
  'Metrik, deren letzter Wert das 1RM dieser Übung ist (Assessment). NULL = kein 1RM bekannt.';
comment on column public.exercises.load_adds_bodyweight is
  'Das geloggte Gewicht kommt zum Körpergewicht dazu (Weighted Pull-Up) — die 1RM-Formel rechnet dann über die Gesamtlast.';

update public.exercises e set one_rm_metric_id = m.id
from (values
  ('back_squat', 'back_squat_1rm'),
  ('bench_press', 'bench_press_1rm'),
  ('hip_thrust', 'hip_thrust_1rm'),
  ('romanian_deadlift', 'romanian_deadlift_1rm'),
  ('weighted_pull_up', 'weighted_pullups_1rm')
) as map (exercise_slug, metric_slug)
join public.metrics m on m.slug = map.metric_slug
where e.slug = map.exercise_slug;

update public.exercises set load_adds_bodyweight = true where slug in ('weighted_pull_up', 'weighted_dip');

-- Was die Last-Auflösung zuletzt in die Zeile geschrieben hat:
-- {type: kg|rpe, value, source: log|one_rm|hint}. Weicht die Last der Zeile
-- davon ab (Tausch, manuell), fasst die Neu-Auflösung beim Öffnen sie nicht an.
-- source = hint: keine Zahl — die App zeigt nur den Hinweis zur Gewichtswahl.
-- null = nicht vom Code gesetzt (Altpläne, Körpergewicht, Rahmen-Blöcke).
alter table public.workout_session_block_exercises
  add column if not exists resolved_load jsonb;

-- (a) Schwerster Satz der letzten abgeschlossenen Session je Übung. Mit den
-- Wiederholungen, weil die Umrechnung auf eine andere Spanne beides braucht.
-- 12 Wochen: älteres Gewicht sagt über den heutigen Stand wenig.
create or replace function public.fn_exercise_last_top_sets(
  p_user_id uuid,
  p_exercise_ids uuid[] default null
)
returns table (exercise_id uuid, load_value double precision, reps integer, completed_at timestamptz)
language sql
stable
security invoker
set search_path = public
as $$
  with done as (
    select be.exercise_id, be.id as block_exercise_id, s.completed_at,
      row_number() over (partition by be.exercise_id order by s.completed_at desc, be.id) as rn
    from workout_sessions s
    join workout_session_blocks b on b.workout_session_id = s.id
    join workout_session_block_exercises be on be.workout_session_block_id = b.id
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
  select d.exercise_id, top.performed_load_value, top.performed_reps, d.completed_at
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

commit;
