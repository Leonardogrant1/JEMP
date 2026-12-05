-- Familien großer Hauptübungen (03.12.): Varianten derselben Hauptübung
-- stehen nie zusammen in einem Kraftblock (kein Romanian Deadlift als
-- Ergänzung nach Conventional Deadlift, auch nicht leicht dosiert).
-- Nullable: Übungen ohne Familie gelten als eigenständig. Die Erkennung über
-- den Namen (Equipment-/Griff-/Haltungs-Varianten) bleibt zusätzlich bestehen.
-- Sperre höchstens 5 s abwarten, damit eine hängende Transaktion den Verkehr
-- auf der Tabelle nicht aufstaut (ohne begin: Sitzungsebene statt set local).
set lock_timeout = '5s';

alter table public.exercises add column if not exists family text;

comment on column public.exercises.family is
  'Familie der Hauptübung (deadlift, bilateral_squat, bench_press, overhead_press). Varianten derselben Familie stehen nie im selben Kraftblock. NULL = eigenständig.';

update public.exercises set family = 'deadlift' where slug in (
  'conventional_deadlift', 'sumo_deadlift', 'romanian_deadlift', 'stiff_leg_deadlift',
  'trap_bar_deadlift', 'dumbbell_rdl', 'banded_romanian_deadlift');

update public.exercises set family = 'bilateral_squat' where slug in (
  'back_squat', 'front_squat', 'goblet_squat', 'sumo_squat', 'sumo_squat_body_weight', 'banded_squat', 'bodyweight_squat');

update public.exercises set family = 'bench_press' where slug in (
  'bench_press', 'incline_bench_press', 'incline_dumbbell_press', 'dumbbell_floor_press',
  'machine_chest_press', 'machine_decline_chest_press');

update public.exercises set family = 'overhead_press' where slug in (
  'overhead_press', 'push_press', 'dumbbell_shoulder_press', 'machine_shoulder_press', 'banded_overhead_press');
