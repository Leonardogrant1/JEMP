-- Generator v3, Final-Review:
--   I1  fn_exercise_last_top_sets ignoriert Deload-Sätze (20261216120800)
--   I2  fn_unit_swap_targets findet die Stelle in allen Wochen-Vorlagen (20261216120900)
-- Lauf: supabase test db  (oder psql -f, alles in einer Transaktion mit rollback)

begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, instance_id, aud, role, email) values
  ('00000000-0000-0000-0000-0000000f0001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'v3-final-a@test.local'),
  ('00000000-0000-0000-0000-0000000f0002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'v3-final-b@test.local');
insert into public.user_profiles (id, email) values
  ('00000000-0000-0000-0000-0000000f0001', 'v3-final-a@test.local'),
  ('00000000-0000-0000-0000-0000000f0002', 'v3-final-b@test.local')
on conflict (id) do nothing;

-- Füller-Übungen X, Y, Z (I2) und E1–E4 (I1)
insert into public.exercises (id, name, slug, category_id, min_level, max_level, measurement_type)
select v.id::uuid, v.slug, v.slug, c.id, 1, 100, 'reps'
from (values
  ('00000000-0000-0000-0000-0000000fe001', 'test_v3_final_x'),
  ('00000000-0000-0000-0000-0000000fe002', 'test_v3_final_y'),
  ('00000000-0000-0000-0000-0000000fe003', 'test_v3_final_z'),
  ('00000000-0000-0000-0000-0000000fe011', 'test_v3_final_e1'),
  ('00000000-0000-0000-0000-0000000fe012', 'test_v3_final_e2'),
  ('00000000-0000-0000-0000-0000000fe013', 'test_v3_final_e3'),
  ('00000000-0000-0000-0000-0000000fe014', 'test_v3_final_e4')
) as v(id, slug)
join public.categories c on c.slug = 'strength';

insert into public.workout_plans (id, user_id, name, status, start_date, end_date, duration_weeks, generator_version)
values ('00000000-0000-0000-0000-0000000fa001', '00000000-0000-0000-0000-0000000f0001', 'v3 Test', 'active',
        current_date, current_date + 28, 4, 'v3');

-- Vorlagen: Montag Training W1–W4, Mittwoch Training W1, Montag Mobility W1
insert into public.workout_plan_sessions (id, plan_id, name, session_type, day_of_week, order_index, week_index, environment_id)
select v.id::uuid, '00000000-0000-0000-0000-0000000fa001', v.id, v.st::session_type, v.dow, 0, v.wk, env.id
from (values
  ('00000000-0000-0000-0000-0000000fb001', 'training', 1, 1),
  ('00000000-0000-0000-0000-0000000fb002', 'training', 1, 2),
  ('00000000-0000-0000-0000-0000000fb003', 'training', 1, 3),
  ('00000000-0000-0000-0000-0000000fb004', 'training', 1, 4),
  ('00000000-0000-0000-0000-0000000fb005', 'training', 3, 1),
  ('00000000-0000-0000-0000-0000000fb006', 'mobility', 1, 1)
) as v(id, st, dow, wk)
cross join (select id from public.environments where slug = 'gym') env;

-- Sessions: s1 Quelle, s2–s4 Folgewochen, s5 anderer Tag, s6 früher, s7 anderer Typ, s8 übersprungen
insert into public.workout_sessions (id, user_id, workout_plan_id, workout_plan_session_id, name, session_type, scheduled_at, status, environment_id)
select v.id::uuid, '00000000-0000-0000-0000-0000000f0001', '00000000-0000-0000-0000-0000000fa001', v.tpl::uuid, 'T',
  v.st::session_type, now() + (v.days || ' days')::interval, v.status::session_status, env.id
from (values
  ('00000000-0000-0000-0000-0000000fc001', '00000000-0000-0000-0000-0000000fb001', 'training', 1, 'scheduled'),
  ('00000000-0000-0000-0000-0000000fc002', '00000000-0000-0000-0000-0000000fb002', 'training', 8, 'scheduled'),
  ('00000000-0000-0000-0000-0000000fc003', '00000000-0000-0000-0000-0000000fb003', 'training', 15, 'scheduled'),
  ('00000000-0000-0000-0000-0000000fc004', '00000000-0000-0000-0000-0000000fb004', 'training', 22, 'in_progress'),
  ('00000000-0000-0000-0000-0000000fc005', '00000000-0000-0000-0000-0000000fb005', 'training', 3, 'scheduled'),
  ('00000000-0000-0000-0000-0000000fc006', '00000000-0000-0000-0000-0000000fb001', 'training', -6, 'scheduled'),
  ('00000000-0000-0000-0000-0000000fc007', '00000000-0000-0000-0000-0000000fb006', 'mobility', 1, 'scheduled'),
  ('00000000-0000-0000-0000-0000000fc008', '00000000-0000-0000-0000-0000000fb002', 'training', 9, 'skipped')
) as v(id, tpl, st, days, status)
cross join (select id from public.environments where slug = 'gym') env;

insert into public.workout_session_blocks (id, workout_session_id, block_type_id, order_index)
select replace(v.s, 'fc', 'fd')::uuid, v.s::uuid, bt.id, 0
from (values
  ('00000000-0000-0000-0000-0000000fc001'), ('00000000-0000-0000-0000-0000000fc002'),
  ('00000000-0000-0000-0000-0000000fc003'), ('00000000-0000-0000-0000-0000000fc004'),
  ('00000000-0000-0000-0000-0000000fc005'), ('00000000-0000-0000-0000-0000000fc006'),
  ('00000000-0000-0000-0000-0000000fc007'), ('00000000-0000-0000-0000-0000000fc008')
) as v(s)
cross join (select id from public.block_types where slug = 'lower_strength') bt;

insert into public.workout_session_block_exercises
  (id, workout_session_block_id, exercise_id, order_index, slot_key, target_sets, target_reps_min, target_reps_max, target_load_type, target_load_value)
values
  -- s1 (W1, Quelle): X an Stelle 0, Z an Stelle 1
  ('00000000-0000-0000-0000-0000000f1001', '00000000-0000-0000-0000-0000000fd001', '00000000-0000-0000-0000-0000000fe001', 0, 'A:1:lower_strength:0', 4, 6, 8, 'kg', 80),
  ('00000000-0000-0000-0000-0000000f1002', '00000000-0000-0000-0000-0000000fd001', '00000000-0000-0000-0000-0000000fe003', 1, 'A:1:lower_strength:1', 3, 8, 10, 'kg', 40),
  -- s2 (W2): wie W1
  ('00000000-0000-0000-0000-0000000f2001', '00000000-0000-0000-0000-0000000fd002', '00000000-0000-0000-0000-0000000fe001', 0, 'A:1:lower_strength:0', 4, 6, 8, 'kg', 80),
  ('00000000-0000-0000-0000-0000000f2002', '00000000-0000-0000-0000-0000000fd002', '00000000-0000-0000-0000-0000000fe003', 1, 'A:1:lower_strength:1', 3, 8, 10, 'kg', 40),
  -- s3 (W3, B): X an Stelle 0, an Stelle 1 Y statt Z
  ('00000000-0000-0000-0000-0000000f3001', '00000000-0000-0000-0000-0000000fd003', '00000000-0000-0000-0000-0000000fe001', 0, 'B:1:lower_strength:0', 4, 6, 8, 'kg', 82.5),
  ('00000000-0000-0000-0000-0000000f3002', '00000000-0000-0000-0000-0000000fd003', '00000000-0000-0000-0000-0000000fe002', 1, 'B:1:lower_strength:1', 3, 8, 10, 'kg', 40),
  -- s4 (W4, Deload, schon begonnen und geloggt)
  ('00000000-0000-0000-0000-0000000f4001', '00000000-0000-0000-0000-0000000fd004', '00000000-0000-0000-0000-0000000fe001', 0, 'B:1:lower_strength:0', 3, 6, 8, 'kg', 75),
  -- s5–s8: X an derselben Stelle, aber falscher Tag / früher / anderer Typ / übersprungen
  ('00000000-0000-0000-0000-0000000f5001', '00000000-0000-0000-0000-0000000fd005', '00000000-0000-0000-0000-0000000fe001', 0, 'A:3:lower_strength:0', 4, 6, 8, 'kg', 80),
  ('00000000-0000-0000-0000-0000000f6001', '00000000-0000-0000-0000-0000000fd006', '00000000-0000-0000-0000-0000000fe001', 0, 'A:1:lower_strength:0', 4, 6, 8, 'kg', 80),
  ('00000000-0000-0000-0000-0000000f7001', '00000000-0000-0000-0000-0000000fd007', '00000000-0000-0000-0000-0000000fe001', 0, 'A:1:lower_strength:0', 4, 6, 8, 'kg', 80),
  ('00000000-0000-0000-0000-0000000f8001', '00000000-0000-0000-0000-0000000fd008', '00000000-0000-0000-0000-0000000fe001', 0, 'A:1:lower_strength:0', 4, 6, 8, 'kg', 80);

insert into public.workout_session_performed_sets
  (workout_session_id, workout_session_block_id, workout_session_block_exercise_id, set_number, performed_reps, performed_load_value)
values ('00000000-0000-0000-0000-0000000fc004', '00000000-0000-0000-0000-0000000fd004', '00000000-0000-0000-0000-0000000f4001', 1, 8, 75);

-- ── I2 ────────────────────────────────────────────────────────────────────
select is(
  (select array_agg(id::text order by week_index) from public.fn_unit_swap_targets('00000000-0000-0000-0000-0000000f1001')),
  array['00000000-0000-0000-0000-0000000f2001', '00000000-0000-0000-0000-0000000f3001', '00000000-0000-0000-0000-0000000f4001'],
  'X: dieselbe Stelle in W2, W3 und W4 (B-Präfix egal); anderer Tag/Typ, früher und übersprungen nicht'
);
select is(
  (select array_agg(week_index || ':' || has_logged_sets || ':' || target_sets order by week_index)
   from public.fn_unit_swap_targets('00000000-0000-0000-0000-0000000f1001')),
  array['2:false:4', '3:false:4', '4:true:3'],
  'Woche, Log-Sperre und aktuelle Sätze je Ziel'
);
select is(
  (select array_agg(id::text) from public.fn_unit_swap_targets('00000000-0000-0000-0000-0000000f1002')),
  array['00000000-0000-0000-0000-0000000f2002'],
  'Z: in den B-Wochen steht an der Stelle Y — dort kein Ziel'
);

-- RLS (security invoker): der Besitzer sieht seine Ziele, ein anderer Nutzer keine
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000f0001", "role": "authenticated"}';
select is(
  (select count(*) from public.fn_unit_swap_targets('00000000-0000-0000-0000-0000000f1001')),
  3::bigint,
  'als Besitzer (authenticated): 3 Ziele'
);
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000f0002", "role": "authenticated"}';
select is(
  (select count(*) from public.fn_unit_swap_targets('00000000-0000-0000-0000-0000000f1001')),
  0::bigint,
  'als fremder Nutzer: nichts'
);
reset role;

-- ── I1 ────────────────────────────────────────────────────────────────────
-- Abgeschlossene Sessions: W3 vor 8 Tagen, W4 vor 1 Tag; dazu eine ohne Vorlage (v2-artig)
insert into public.workout_sessions (id, user_id, workout_plan_id, workout_plan_session_id, name, scheduled_at, status, environment_id)
select v.id::uuid, '00000000-0000-0000-0000-0000000f0001', '00000000-0000-0000-0000-0000000fa001', v.tpl::uuid, 'T',
  now() - (v.days || ' days')::interval, 'in_progress', env.id
from (values
  ('00000000-0000-0000-0000-0000000fc103', '00000000-0000-0000-0000-0000000fb003', 8),
  ('00000000-0000-0000-0000-0000000fc104', '00000000-0000-0000-0000-0000000fb004', 1),
  ('00000000-0000-0000-0000-0000000fc100', null, 2)
) as v(id, tpl, days)
cross join (select id from public.environments where slug = 'gym') env;

insert into public.workout_session_blocks (id, workout_session_id, block_type_id, order_index)
select replace(v.s, 'fc', 'fd')::uuid, v.s::uuid, bt.id, 0
from (values ('00000000-0000-0000-0000-0000000fc103'), ('00000000-0000-0000-0000-0000000fc104'), ('00000000-0000-0000-0000-0000000fc100')) as v(s)
cross join (select id from public.block_types where slug = 'lower_strength') bt;

insert into public.workout_session_block_exercises
  (id, workout_session_block_id, exercise_id, order_index, target_load_type, target_load_value, resolved_dosing)
values
  -- E1: W3 100 kg, W4 90 kg mit Deload-Schnappschuss
  ('00000000-0000-0000-0000-0000000f9031', '00000000-0000-0000-0000-0000000fd103', '00000000-0000-0000-0000-0000000fe011', 0, 'kg', 100, '{"mode": "normal"}'),
  ('00000000-0000-0000-0000-0000000f9041', '00000000-0000-0000-0000-0000000fd104', '00000000-0000-0000-0000-0000000fe011', 0, 'kg', 90, '{"mode": "deload"}'),
  -- E2: W3 60 kg, W4 50 kg ohne Schnappschuss (nur week_index 4 verrät den Deload)
  ('00000000-0000-0000-0000-0000000f9032', '00000000-0000-0000-0000-0000000fd103', '00000000-0000-0000-0000-0000000fe012', 1, 'kg', 60, null),
  ('00000000-0000-0000-0000-0000000f9042', '00000000-0000-0000-0000-0000000fd104', '00000000-0000-0000-0000-0000000fe012', 1, 'kg', 50, null),
  -- E3: Session ohne Vorlage, 40 kg — unverändert
  ('00000000-0000-0000-0000-0000000f9003', '00000000-0000-0000-0000-0000000fd100', '00000000-0000-0000-0000-0000000fe013', 0, 'kg', 40, null),
  -- E4: nur im Deload geloggt
  ('00000000-0000-0000-0000-0000000f9044', '00000000-0000-0000-0000-0000000fd104', '00000000-0000-0000-0000-0000000fe014', 2, 'kg', 30, '{"mode": "deload"}');

insert into public.workout_session_performed_sets
  (workout_session_id, workout_session_block_id, workout_session_block_exercise_id, set_number, performed_reps, performed_load_value)
values
  ('00000000-0000-0000-0000-0000000fc103', '00000000-0000-0000-0000-0000000fd103', '00000000-0000-0000-0000-0000000f9031', 1, 6, 100),
  ('00000000-0000-0000-0000-0000000fc104', '00000000-0000-0000-0000-0000000fd104', '00000000-0000-0000-0000-0000000f9041', 1, 6, 90),
  ('00000000-0000-0000-0000-0000000fc103', '00000000-0000-0000-0000-0000000fd103', '00000000-0000-0000-0000-0000000f9032', 1, 8, 60),
  ('00000000-0000-0000-0000-0000000fc104', '00000000-0000-0000-0000-0000000fd104', '00000000-0000-0000-0000-0000000f9042', 1, 8, 50),
  ('00000000-0000-0000-0000-0000000fc100', '00000000-0000-0000-0000-0000000fd100', '00000000-0000-0000-0000-0000000f9003', 1, 10, 40),
  ('00000000-0000-0000-0000-0000000fc104', '00000000-0000-0000-0000-0000000fd104', '00000000-0000-0000-0000-0000000f9044', 1, 10, 30);

update public.workout_sessions
set status = 'completed', completed_at = scheduled_at
where id in ('00000000-0000-0000-0000-0000000fc103', '00000000-0000-0000-0000-0000000fc104', '00000000-0000-0000-0000-0000000fc100');

select is(
  (select load_value from public.fn_exercise_last_top_sets('00000000-0000-0000-0000-0000000f0001', array['00000000-0000-0000-0000-0000000fe011']::uuid[])),
  100::double precision,
  'E1: Deload-Satz (resolved_dosing.mode) zählt nicht — W3-Gewicht'
);
select is(
  (select load_value from public.fn_exercise_last_top_sets('00000000-0000-0000-0000-0000000f0001', array['00000000-0000-0000-0000-0000000fe012']::uuid[])),
  60::double precision,
  'E2: W4-Vorlage ohne Schnappschuss zählt ebenso nicht'
);
select is(
  (select load_value from public.fn_exercise_last_top_sets('00000000-0000-0000-0000-0000000f0001', array['00000000-0000-0000-0000-0000000fe013']::uuid[])),
  40::double precision,
  'E3: Session ohne Vorlage (v2-artig) unverändert'
);
select is(
  (select count(*) from public.fn_exercise_last_top_sets('00000000-0000-0000-0000-0000000f0001', array['00000000-0000-0000-0000-0000000fe014']::uuid[])),
  0::bigint,
  'E4: nur im Deload geloggt → kein letzter Satz (Rückfall auf 1RM/Hinweis)'
);
select is(
  (select block_type from public.fn_exercise_last_top_sets('00000000-0000-0000-0000-0000000f0001', array['00000000-0000-0000-0000-0000000fe011']::uuid[])),
  'lower_strength',
  'Blocktyp-Spalte aus 120600 bleibt'
);
select is(
  (select array_agg(privilege_type::text || ':' || grantee order by grantee) from information_schema.routine_privileges
   where routine_name = 'fn_exercise_last_top_sets' and grantee in ('anon', 'authenticated', 'service_role')),
  array['EXECUTE:service_role'],
  'Rechte wie 120600: nur service_role'
);

select * from finish();
rollback;
