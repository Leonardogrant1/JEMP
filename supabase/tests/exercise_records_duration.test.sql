-- Bestwerte: Übungen auf Zeit (measurement_type = duration) bekommen keine,
-- auch wenn kg geloggt werden. Das Gewichtsfeld selbst bleibt.
-- Lauf: supabase test db

begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users (id, instance_id, aud, role, email)
values ('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-000000000000',
        'authenticated', 'authenticated', 'records-duration@test.local');
insert into public.user_profiles (id, email)
values ('00000000-0000-0000-0000-00000000d001', 'records-duration@test.local')
on conflict (id) do nothing;

-- Zwei Füller-Übungen, die sich nur in der Messung unterscheiden
insert into public.exercises (id, name, slug, category_id, min_level, max_level, measurement_type)
select v.id::uuid, v.slug, v.slug, c.id, 1, 100, v.measurement_type
from (values
  ('00000000-0000-0000-0000-00000000e001', 'test_records_on_time', 'duration'),
  ('00000000-0000-0000-0000-00000000e002', 'test_records_on_reps', 'reps')
) as v(id, slug, measurement_type)
join public.categories c on c.slug = 'strength';

insert into public.workout_sessions (id, user_id, name, environment_id, status)
select '00000000-0000-0000-0000-00000000a001', '00000000-0000-0000-0000-00000000d001', 'Test', env.id, 'in_progress'
from public.environments env where env.slug = 'gym';

insert into public.workout_session_blocks (id, workout_session_id, block_type_id, order_index)
select '00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-00000000a001', bt.id, 0
from public.block_types bt where bt.slug = 'optional';

insert into public.workout_session_block_exercises (id, workout_session_block_id, exercise_id, order_index, target_load_type)
values
  ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-00000000e001', 0, 'kg'),
  ('00000000-0000-0000-0000-00000000c002', '00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-00000000e002', 1, 'kg');

-- Beide mit 20 kg geloggt: einmal auf Zeit, einmal auf Wiederholungen
insert into public.workout_session_performed_sets
  (workout_session_id, workout_session_block_id, workout_session_block_exercise_id, set_number,
   performed_load_value, performed_duration_seconds, performed_reps)
values
  ('00000000-0000-0000-0000-00000000a001', '00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-00000000c001', 1, 20, 30, null),
  ('00000000-0000-0000-0000-00000000a001', '00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-00000000c002', 1, 20, null, 10);

update public.workout_sessions
set status = 'completed', completed_at = now()
where id = '00000000-0000-0000-0000-00000000a001';

select is(
  (select performed_load_value from public.workout_session_performed_sets
   where workout_session_block_exercise_id = '00000000-0000-0000-0000-00000000c001'),
  20::double precision,
  'das geloggte Gewicht der Übung auf Zeit bleibt gespeichert'
);
select is(
  (select count(*) from public.user_exercise_records where exercise_id = '00000000-0000-0000-0000-00000000e001'),
  0::bigint,
  'Übung auf Zeit bekommt keinen Bestwert, obwohl kg geloggt sind'
);
select is(
  (select array_agg(kind order by kind) from public.user_exercise_records where exercise_id = '00000000-0000-0000-0000-00000000e002'),
  array['est_1rm', 'max_weight'],
  'dieselben Daten auf Wiederholungen ergeben Bestwerte'
);

-- Auch die Korrektur eines Satzes nach dem Abschluss legt keinen an
update public.workout_session_performed_sets
set performed_load_value = 25
where workout_session_block_exercise_id = '00000000-0000-0000-0000-00000000c001';
select is(
  (select count(*) from public.user_exercise_records where exercise_id = '00000000-0000-0000-0000-00000000e001'),
  0::bigint,
  'auch nach einer Satz-Korrektur kein Bestwert'
);

select * from finish();
rollback;
