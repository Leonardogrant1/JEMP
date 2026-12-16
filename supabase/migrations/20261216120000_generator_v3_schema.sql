-- Generator v3 (Spec 2026-12-15 §4): Schema. Rein additiv, v2 bleibt unverändert.
-- Rollen/Fokus je Übung, Prioritäten-Tabelle, Versionsmarker an Profil/Plan,
-- Auswahlgrund + Slot-Schlüssel an den Block-Übungen. Idempotent.

begin;
set local lock_timeout = '5s';

do $$ begin
  create type exercise_role as enum (
    'kraft', 'accessory', 'kuer', 'aktivierung', 'warmup_mobility', 'mini_dosis',
    'cooldown', 'plyo', 'core', 'sprint', 'cod', 'kondition', 'mobility_main'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type accessory_focus as enum (
    'hamstring', 'leiste', 'huefte', 'knie', 'wade', 'fuss', 'nacken', 'griff', 'schulter'
  );
exception when duplicate_object then null; end $$;

-- exercises
alter table exercises
  add column if not exists roles exercise_role[] not null default '{}',
  add column if not exists heavy_ok boolean not null default false,
  add column if not exists focus accessory_focus,
  add column if not exists role_max_level jsonb;

comment on column exercises.roles is 'v3: In welche Blöcke die Übung darf (exercise_role[]).';
comment on column exercises.heavy_ok is 'v3: Übung darf den schweren Slot füllen (nur sinnvoll mit Rolle kraft).';
comment on column exercises.focus is 'v3: Accessory-Thema, Pflicht bei Rolle accessory.';
comment on column exercises.role_max_level is 'v3: Optionales Höchstlevel je Rolle, z. B. {"kraft": 40}.';

-- Prioritäten je Sportgruppe oder Sport (Spec §4.3)
create table if not exists sport_priorities (
  id uuid primary key default gen_random_uuid(),
  athletic_group text,
  sport_id uuid references sports(id) on delete cascade,
  dimension text not null check (dimension in (
    'plyo_direction', 'accessory_focus', 'strength_plane', 'core_plane',
    'conditioning_format', 'sprint_type'
  )),
  key text not null,
  weight smallint not null check (weight between 0 and 3),
  created_at timestamptz not null default now(),
  check ((athletic_group is null) <> (sport_id is null)),
  unique nulls not distinct (athletic_group, sport_id, dimension, key)
);

create index if not exists sport_priorities_dimension_idx on sport_priorities (dimension);

comment on table sport_priorities is 'v3: Gewicht 0-3 je Gruppe oder Sport, Dimension und Schlüssel; Sport-Eintrag schlägt Gruppen-Eintrag.';
comment on column sport_priorities.athletic_group is 'v3: Sportgruppe (sports.athletic_group); genau eins von athletic_group und sport_id ist gesetzt.';
comment on column sport_priorities.sport_id is 'v3: Einzelner Sport; überschreibt den Gruppen-Eintrag derselben Dimension und desselben Schlüssels.';
comment on column sport_priorities.dimension is 'v3: Art der Priorität (plyo_direction, accessory_focus, strength_plane, core_plane, conditioning_format, sprint_type).';
comment on column sport_priorities.key is 'v3: Wert innerhalb der Dimension, z. B. vertical oder hamstring.';
comment on column sport_priorities.weight is 'v3: Gewicht von 0 (nie) bis 3 (hoch).';

alter table sport_priorities enable row level security;
drop policy if exists "Authenticated users can view sport priorities" on sport_priorities;
create policy "Authenticated users can view sport priorities"
  on sport_priorities for select to authenticated using (true);

-- Versionsmarker
alter table user_profiles
  add column if not exists generator_version text not null default 'v2'
  check (generator_version in ('v2', 'v3'));
comment on column user_profiles.generator_version is 'v3: Welcher Plan-Generator für den Nutzer läuft (v2 Standard).';

alter table workout_plans add column if not exists generator_version text;
comment on column workout_plans.generator_version is 'v3: Generator, der den Plan gebaut hat; null = Altplan.';

alter table workout_plan_sessions
  add column if not exists week_index smallint not null default 1
  check (week_index between 1 and 4);
comment on column workout_plan_sessions.week_index is 'v3: Woche des 4-Wochen-Plans (1-4), Altpläne bleiben bei 1.';

-- Auswahlgrund und Slot-Schlüssel
alter table workout_plan_session_block_exercises
  add column if not exists selection_reason text,
  add column if not exists slot_key text;
alter table workout_session_block_exercises
  add column if not exists selection_reason text,
  add column if not exists slot_key text;

comment on column workout_plan_session_block_exercises.selection_reason is 'v3: Warum der Generator diese Übung gewählt hat (Debug/Anzeige).';
comment on column workout_plan_session_block_exercises.slot_key is 'v3: Stabiler Slot-Schlüssel, um im letzten Plan dieselbe Stelle wiederzufinden.';
comment on column workout_session_block_exercises.selection_reason is 'v3: Warum der Generator diese Übung gewählt hat (Debug/Anzeige).';
comment on column workout_session_block_exercises.slot_key is 'v3: Stabiler Slot-Schlüssel, um im letzten Plan dieselbe Stelle wiederzufinden.';

commit;
