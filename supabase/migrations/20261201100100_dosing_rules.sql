-- Dosierungssystem (Spec 2026-12-01), Teil 2: Regel-Tabelle + Startwerte.
--
-- Eine Regel gilt für eine ART von Übung: (block_type, goal, slot, stufe, unit).
--   goal  null = unabhängig vom Trainingsziel
--   slot  Plyo: plyo_slot | Kraft: Rolle im Plan (heavy/normal/light) |
--         Isometrie: isometric_yielding/_overcoming | sonst: default
--   stufe Einführungsrampe 1–3 aus den Abschlüssen der letzten 6 Wochen
-- Fehlt eine Kombination, wirft die Auflösung einen Fehler — es gibt bewusst
-- keinen Standardwert.
--
-- Die Startwerte sind aus DOSING_RULE_SEED erzeugt
-- (externals/jemp-temporal-worker/src/plan-generation/v2/dosing-rules-seed.ts)
-- und per Test gegen diese Datei gepinnt.

begin;
set local lock_timeout = '5s';

create table public.dosing_rules (
  id uuid primary key default gen_random_uuid(),
  block_type text not null references public.block_types (slug),
  goal public.training_focus,
  slot text not null,
  stufe smallint not null check (stufe between 1 and 3),
  unit text not null check (unit in ('reps', 'seconds')),
  sets smallint not null check (sets > 0),
  reps_min smallint,
  reps_max smallint,
  seconds smallint,
  rest_seconds smallint not null check (rest_seconds >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint dosing_rules_unique unique nulls not distinct (block_type, goal, slot, stufe, unit),
  constraint dosing_rules_amount check (
    (unit = 'reps' and reps_min > 0 and reps_max >= reps_min and seconds is null)
    or (unit = 'seconds' and seconds > 0 and reps_min is null and reps_max is null)
  )
);

alter table public.dosing_rules enable row level security;
create policy "Authenticated users can view dosing rules"
  on public.dosing_rules for select to authenticated
  using (true);

insert into public.dosing_rules
  (block_type, goal, slot, stufe, unit, sets, reps_min, reps_max, seconds, rest_seconds)
values
  ('plyo', null, 'landing', 1, 'reps', 3, 3, 3, null, 75),
  ('plyo', null, 'landing', 2, 'reps', 3, 4, 4, null, 75),
  ('plyo', null, 'landing', 3, 'reps', 3, 5, 5, null, 75),
  ('plyo', null, 'explosive', 1, 'reps', 3, 4, 4, null, 105),
  ('plyo', null, 'explosive', 2, 'reps', 4, 4, 4, null, 105),
  ('plyo', null, 'explosive', 3, 'reps', 4, 5, 5, null, 105),
  ('plyo', null, 'reactive', 1, 'reps', 3, 6, 6, null, 75),
  ('plyo', null, 'reactive', 2, 'reps', 3, 8, 8, null, 75),
  ('plyo', null, 'reactive', 3, 'reps', 3, 10, 10, null, 75),
  ('plyo', null, 'reactive', 1, 'seconds', 3, null, null, 10, 50),
  ('plyo', null, 'reactive', 2, 'seconds', 3, null, null, 12, 50),
  ('plyo', null, 'reactive', 3, 'seconds', 3, null, null, 15, 50),
  ('lower_strength', 'strength'::public.training_focus, 'heavy', 1, 'reps', 3, 3, 5, null, 180),
  ('lower_strength', 'strength'::public.training_focus, 'heavy', 2, 'reps', 4, 3, 5, null, 180),
  ('lower_strength', 'strength'::public.training_focus, 'heavy', 3, 'reps', 4, 3, 5, null, 180),
  ('lower_strength', 'strength'::public.training_focus, 'normal', 1, 'reps', 2, 5, 8, null, 120),
  ('lower_strength', 'strength'::public.training_focus, 'normal', 2, 'reps', 3, 5, 8, null, 120),
  ('lower_strength', 'strength'::public.training_focus, 'normal', 3, 'reps', 3, 5, 8, null, 120),
  ('lower_strength', 'strength'::public.training_focus, 'light', 1, 'reps', 2, 8, 10, null, 75),
  ('lower_strength', 'strength'::public.training_focus, 'light', 2, 'reps', 2, 8, 10, null, 75),
  ('lower_strength', 'strength'::public.training_focus, 'light', 3, 'reps', 2, 8, 10, null, 75),
  ('lower_strength', 'hypertrophy'::public.training_focus, 'heavy', 1, 'reps', 3, 6, 10, null, 120),
  ('lower_strength', 'hypertrophy'::public.training_focus, 'heavy', 2, 'reps', 4, 6, 10, null, 120),
  ('lower_strength', 'hypertrophy'::public.training_focus, 'heavy', 3, 'reps', 4, 6, 10, null, 120),
  ('lower_strength', 'hypertrophy'::public.training_focus, 'normal', 1, 'reps', 2, 8, 12, null, 90),
  ('lower_strength', 'hypertrophy'::public.training_focus, 'normal', 2, 'reps', 3, 8, 12, null, 90),
  ('lower_strength', 'hypertrophy'::public.training_focus, 'normal', 3, 'reps', 3, 8, 12, null, 90),
  ('lower_strength', 'hypertrophy'::public.training_focus, 'light', 1, 'reps', 2, 10, 15, null, 60),
  ('lower_strength', 'hypertrophy'::public.training_focus, 'light', 2, 'reps', 3, 10, 15, null, 60),
  ('lower_strength', 'hypertrophy'::public.training_focus, 'light', 3, 'reps', 3, 10, 15, null, 60),
  ('lower_strength', null, 'isometric_overcoming', 1, 'seconds', 3, null, null, 5, 90),
  ('lower_strength', null, 'isometric_overcoming', 2, 'seconds', 4, null, null, 5, 90),
  ('lower_strength', null, 'isometric_overcoming', 3, 'seconds', 4, null, null, 5, 90),
  ('upper_strength', 'strength'::public.training_focus, 'heavy', 1, 'reps', 3, 3, 5, null, 150),
  ('upper_strength', 'strength'::public.training_focus, 'heavy', 2, 'reps', 4, 3, 5, null, 150),
  ('upper_strength', 'strength'::public.training_focus, 'heavy', 3, 'reps', 4, 3, 5, null, 150),
  ('upper_strength', 'strength'::public.training_focus, 'normal', 1, 'reps', 2, 5, 8, null, 90),
  ('upper_strength', 'strength'::public.training_focus, 'normal', 2, 'reps', 3, 5, 8, null, 90),
  ('upper_strength', 'strength'::public.training_focus, 'normal', 3, 'reps', 3, 5, 8, null, 90),
  ('upper_strength', 'strength'::public.training_focus, 'light', 1, 'reps', 2, 8, 10, null, 60),
  ('upper_strength', 'strength'::public.training_focus, 'light', 2, 'reps', 2, 8, 10, null, 60),
  ('upper_strength', 'strength'::public.training_focus, 'light', 3, 'reps', 2, 8, 10, null, 60),
  ('upper_strength', 'hypertrophy'::public.training_focus, 'heavy', 1, 'reps', 3, 6, 10, null, 90),
  ('upper_strength', 'hypertrophy'::public.training_focus, 'heavy', 2, 'reps', 4, 6, 10, null, 90),
  ('upper_strength', 'hypertrophy'::public.training_focus, 'heavy', 3, 'reps', 4, 6, 10, null, 90),
  ('upper_strength', 'hypertrophy'::public.training_focus, 'normal', 1, 'reps', 2, 8, 12, null, 75),
  ('upper_strength', 'hypertrophy'::public.training_focus, 'normal', 2, 'reps', 3, 8, 12, null, 75),
  ('upper_strength', 'hypertrophy'::public.training_focus, 'normal', 3, 'reps', 3, 8, 12, null, 75),
  ('upper_strength', 'hypertrophy'::public.training_focus, 'light', 1, 'reps', 2, 10, 15, null, 60),
  ('upper_strength', 'hypertrophy'::public.training_focus, 'light', 2, 'reps', 3, 10, 15, null, 60),
  ('upper_strength', 'hypertrophy'::public.training_focus, 'light', 3, 'reps', 3, 10, 15, null, 60),
  ('upper_strength', null, 'isometric_overcoming', 1, 'seconds', 3, null, null, 5, 90),
  ('upper_strength', null, 'isometric_overcoming', 2, 'seconds', 4, null, null, 5, 90),
  ('upper_strength', null, 'isometric_overcoming', 3, 'seconds', 4, null, null, 5, 90),
  ('accessory', 'strength'::public.training_focus, 'default', 1, 'reps', 2, 8, 12, null, 60),
  ('accessory', 'strength'::public.training_focus, 'default', 2, 'reps', 3, 8, 12, null, 60),
  ('accessory', 'strength'::public.training_focus, 'default', 3, 'reps', 3, 8, 12, null, 60),
  ('accessory', 'hypertrophy'::public.training_focus, 'default', 1, 'reps', 2, 10, 15, null, 45),
  ('accessory', 'hypertrophy'::public.training_focus, 'default', 2, 'reps', 3, 10, 15, null, 45),
  ('accessory', 'hypertrophy'::public.training_focus, 'default', 3, 'reps', 3, 10, 15, null, 45),
  ('core', null, 'default', 1, 'reps', 3, 8, 12, null, 50),
  ('core', null, 'default', 2, 'reps', 3, 10, 15, null, 50),
  ('core', null, 'default', 3, 'reps', 3, 10, 15, null, 50),
  ('core', null, 'isometric_yielding', 1, 'seconds', 3, null, null, 20, 50),
  ('core', null, 'isometric_yielding', 2, 'seconds', 3, null, null, 35, 50),
  ('core', null, 'isometric_yielding', 3, 'seconds', 3, null, null, 35, 50),
  ('mobility', null, 'default', 1, 'seconds', 1, null, null, 30, 0),
  ('mobility', null, 'default', 2, 'seconds', 2, null, null, 30, 0),
  ('mobility', null, 'default', 3, 'seconds', 2, null, null, 30, 0),
  ('warmup', null, 'default', 1, 'reps', 1, 8, 10, null, 0),
  ('warmup', null, 'default', 2, 'reps', 1, 8, 10, null, 0),
  ('warmup', null, 'default', 3, 'reps', 1, 8, 10, null, 0),
  ('warmup', null, 'default', 1, 'seconds', 1, null, null, 25, 0),
  ('warmup', null, 'default', 2, 'seconds', 1, null, null, 25, 0),
  ('warmup', null, 'default', 3, 'seconds', 1, null, null, 25, 0),
  ('cooldown', null, 'default', 1, 'seconds', 1, null, null, 45, 0),
  ('cooldown', null, 'default', 2, 'seconds', 1, null, null, 45, 0),
  ('cooldown', null, 'default', 3, 'seconds', 1, null, null, 45, 0);

commit;
