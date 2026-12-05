-- Persönliche Bestwerte je Übung (Spec 2026-12-01).
--
-- Bestwerte werden nicht bei jedem Lesen aus den rohen Sätzen berechnet,
-- sondern festgeschrieben: eine Zeile je erreichtem Bestwert. Der aktuelle
-- Bestwert ist die jüngste Zeile je (User, Übung, Art); alle Zeilen zusammen
-- sind die Meilenstein-Historie.
--
-- Arten:
--   max_weight  schwerster Satz (Last in kg)
--   est_1rm     geschätztes Maximum nach Brzycki — dieselbe Formel wie das
--               Kraft-Assessment (helpers/units.ts estimateOneRepMax); für
--               Bestwerte zählen nur Sätze bis 12 Wiederholungen
--   max_reps    meiste Wiederholungen in einem Satz ohne Gewicht
--
-- Bestwerte bekommen nur Übungen in Kraft-, Accessory- und Optional-Blöcken
-- (dazu Kraft-Übungen in den alten Hauptblöcken primary/secondary).
-- Ausgeschlossen: explosive und Plyo-Übungen, Halteübungen, alle Übungen auf
-- Zeit (measurement_type = duration, auch wenn kg geloggt werden — Suitcase
-- Carry, Vertical Bar Catch), Warm-up, Cooldown, Mobility — dort sind
-- Wdh./Zeit vorgegeben, und Gewichts-Rekorde würden bei explosiven Übungen
-- das Falsche belohnen.
--
-- EINE Berechnung für alles: fn_recompute_exercise_records baut die Zeilen
-- einer Übung aus ihrer ganzen Historie neu. Abschließen, Zurücksetzen,
-- Löschen, Satz-Korrekturen und das Verwerfen eines Bestwerts rufen alle
-- dieselbe Funktion — dadurch idempotent und nie aus dem Tritt.

begin;
set local lock_timeout = '5s';

create table if not exists public.user_exercise_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  kind text not null check (kind in ('max_weight', 'est_1rm', 'max_reps')),
  value double precision not null,
  -- Bestwert davor; null beim ersten Log (Ausgangswert)
  previous_value double precision,
  -- Der Satz, der den Wert trägt (für „100 kg × 5")
  load_value double precision,
  reps integer,
  workout_session_id uuid not null references public.workout_sessions (id) on delete cascade,
  achieved_at timestamptz not null,
  -- Erster Log der Übung: Ausgangswert, kein gefeierter Meilenstein
  is_baseline boolean not null default false,
  -- Mehr als 50 % über dem bisherigen Bestwert: möglicher Tippfehler
  is_suspect boolean not null default false,
  created_at timestamptz not null default now(),
  constraint user_exercise_records_session_kind_key unique (user_id, exercise_id, kind, workout_session_id)
);

create index if not exists user_exercise_records_current_idx
  on public.user_exercise_records (user_id, exercise_id, kind, achieved_at desc);
create index if not exists user_exercise_records_session_idx
  on public.user_exercise_records (workout_session_id);

alter table public.user_exercise_records enable row level security;
drop policy if exists "Users can read their own exercise records" on public.user_exercise_records;
create policy "Users can read their own exercise records"
  on public.user_exercise_records for select to authenticated
  using (auth.uid() = user_id);

-- Vom User verworfene Bestwerte: die Sätze dieser Übung in dieser Session
-- zählen nicht mehr — sonst würde die Neuberechnung den Wert wieder anlegen.
create table if not exists public.user_exercise_record_exclusions (
  user_id uuid not null references public.user_profiles (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  workout_session_id uuid not null references public.workout_sessions (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, exercise_id, workout_session_id)
);

alter table public.user_exercise_record_exclusions enable row level security;
drop policy if exists "Users can read their own record exclusions" on public.user_exercise_record_exclusions;
create policy "Users can read their own record exclusions"
  on public.user_exercise_record_exclusions for select to authenticated
  using (auth.uid() = user_id);

-- Brzycki, auf ganze kg gerundet — identisch zu estimateOneRepMax in
-- helpers/units.ts. Beide sind per Test gegen dieselbe Wertetabelle gepinnt
-- (lib/test-fixtures/one-rep-max-cases.json).
create or replace function public.fn_estimate_one_rep_max(p_weight_kg double precision, p_reps integer)
returns integer
language sql
immutable
set search_path = public
as $$
  select case
    when p_weight_kg is null or p_reps is null or p_reps < 1 or p_reps >= 37 then null
    else round(p_weight_kg::numeric * 36 / (37 - p_reps))::integer
  end
$$;

-- Baut die Bestwert-Zeilen der genannten Übungen eines Users neu auf.
-- p_exclude_session_id: Session, die gerade gelöscht wird und nicht mehr zählt.
create or replace function public.fn_recompute_exercise_records(
  p_user_id uuid,
  p_exercise_ids uuid[],
  p_exclude_session_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_user_id is null or p_exercise_ids is null or cardinality(p_exercise_ids) = 0 then
    return;
  end if;

  delete from user_exercise_records
  where user_id = p_user_id and exercise_id = any (p_exercise_ids);

  with sets as (
    select be.exercise_id, s.id as session_id, s.completed_at,
           be.target_load_type, ps.performed_load_value as load_value, ps.performed_reps as reps
    from workout_sessions s
    join workout_session_blocks b on b.workout_session_id = s.id
    join block_types bt on bt.id = b.block_type_id
    join workout_session_block_exercises be on be.workout_session_block_id = b.id
    join exercises e on e.id = be.exercise_id
    left join categories c on c.id = e.category_id
    join workout_session_performed_sets ps on ps.workout_session_block_exercise_id = be.id
    where s.user_id = p_user_id
      and s.status = 'completed'
      and s.completed_at is not null
      and (p_exclude_session_id is null or s.id <> p_exclude_session_id)
      and be.exercise_id = any (p_exercise_ids)
      and (
        bt.slug in ('lower_strength', 'upper_strength', 'accessory', 'optional')
        -- Pläne vor Oktober 2026: Hauptblöcke hießen primary/secondary und
        -- trugen jede Kategorie (Prod: nur ~40 % der Sätze dort sind Kraft)
        or (bt.slug in ('primary', 'secondary') and c.slug = 'strength')
      )
      and not e.is_explosive
      and e.plyo_slot is null
      and e.isometric_type is null
      and e.measurement_type <> 'duration'
      and not exists (
        select 1 from user_exercise_record_exclusions x
        where x.user_id = p_user_id and x.exercise_id = be.exercise_id and x.workout_session_id = s.id
      )
  ),
  candidates as (
    select exercise_id, session_id, completed_at, 'max_weight' as kind,
           load_value as value, load_value, reps
    from sets
    where target_load_type = 'kg' and load_value > 0
    union all
    select exercise_id, session_id, completed_at, 'est_1rm',
           fn_estimate_one_rep_max(load_value, reps)::double precision, load_value, reps
    from sets
    where target_load_type = 'kg' and load_value > 0 and reps between 1 and 12
    union all
    select exercise_id, session_id, completed_at, 'max_reps',
           reps::double precision, null, reps
    from sets
    where coalesce(load_value, 0) = 0 and reps > 0
  ),
  -- Bester Satz je Session; links/rechts werden nicht getrennt geführt
  session_best as (
    select distinct on (exercise_id, kind, session_id) *
    from candidates
    order by exercise_id, kind, session_id, value desc, reps desc nulls last, load_value desc nulls last
  ),
  running as (
    select sb.*,
           max(sb.value) over (
             partition by sb.exercise_id, sb.kind
             order by sb.completed_at, sb.session_id
             rows between unbounded preceding and 1 preceding
           ) as previous_value
    from session_best sb
  )
  insert into user_exercise_records
    (user_id, exercise_id, kind, value, previous_value, load_value, reps,
     workout_session_id, achieved_at, is_baseline, is_suspect)
  select p_user_id, r.exercise_id, r.kind, r.value, r.previous_value, r.load_value, r.reps,
         r.session_id, r.completed_at,
         r.previous_value is null,
         r.previous_value is not null and r.value > r.previous_value * 1.5
  from running r
  where r.previous_value is null or r.value > r.previous_value;
end;
$$;

revoke all on function public.fn_recompute_exercise_records(uuid, uuid[], uuid) from public, anon, authenticated;

-- ── Session: abgeschlossen bzw. zurückgesetzt ──────────────────────────────
create or replace function public.trg_session_status_exercise_records()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ids uuid[];
begin
  select array_agg(distinct be.exercise_id) into v_ids
  from workout_session_performed_sets ps
  join workout_session_block_exercises be on be.id = ps.workout_session_block_exercise_id
  where ps.workout_session_id = new.id;

  perform fn_recompute_exercise_records(new.user_id, v_ids);
  return null;
end;
$$;

drop trigger if exists workout_sessions_exercise_records_status on public.workout_sessions;
create trigger workout_sessions_exercise_records_status
  after update of status, completed_at on public.workout_sessions
  for each row
  when ((old.status is distinct from new.status and 'completed' in (old.status::text, new.status::text))
        or (new.status = 'completed' and old.completed_at is distinct from new.completed_at))
  execute function public.trg_session_status_exercise_records();

-- ── Session: gelöscht ──────────────────────────────────────────────────────
-- BEFORE DELETE, weil die Sätze danach per Cascade weg sind. Wird der ganze
-- User gelöscht, ist sein Profil hier schon fort — dann gibt es nichts neu zu
-- berechnen (und ein Insert würde am Fremdschlüssel scheitern).
create or replace function public.trg_session_delete_exercise_records()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ids uuid[];
begin
  if not exists (select 1 from user_profiles where id = old.user_id) then
    return old;
  end if;

  select array_agg(distinct exercise_id) into v_ids
  from user_exercise_records
  where workout_session_id = old.id;

  perform fn_recompute_exercise_records(old.user_id, v_ids, old.id);
  return old;
end;
$$;

drop trigger if exists workout_sessions_exercise_records_delete on public.workout_sessions;
create trigger workout_sessions_exercise_records_delete
  before delete on public.workout_sessions
  for each row
  when (old.status = 'completed')
  execute function public.trg_session_delete_exercise_records();

-- ── Sätze einer ABGESCHLOSSENEN Session geändert ───────────────────────────
-- Statement-Trigger mit Transition-Table: ein Durchlauf je Statement. Beim
-- normalen Beenden werden die Sätze VOR dem Statuswechsel geschrieben — dann
-- findet der Join keine abgeschlossene Session und es passiert nichts.
create or replace function public.trg_performed_sets_exercise_records()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
begin
  for r in
    select s.user_id, array_agg(distinct be.exercise_id) as ids
    from changed c
    join workout_sessions s on s.id = c.workout_session_id and s.status = 'completed'
    join workout_session_block_exercises be on be.id = c.workout_session_block_exercise_id
    group by s.user_id
  loop
    perform fn_recompute_exercise_records(r.user_id, r.ids);
  end loop;
  return null;
end;
$$;

drop trigger if exists performed_sets_exercise_records_insert on public.workout_session_performed_sets;
create trigger performed_sets_exercise_records_insert
  after insert on public.workout_session_performed_sets
  referencing new table as changed
  for each statement execute function public.trg_performed_sets_exercise_records();

drop trigger if exists performed_sets_exercise_records_update on public.workout_session_performed_sets;
create trigger performed_sets_exercise_records_update
  after update on public.workout_session_performed_sets
  referencing new table as changed
  for each statement execute function public.trg_performed_sets_exercise_records();

drop trigger if exists performed_sets_exercise_records_delete on public.workout_session_performed_sets;
create trigger performed_sets_exercise_records_delete
  after delete on public.workout_session_performed_sets
  referencing old table as changed
  for each statement execute function public.trg_performed_sets_exercise_records();

-- ── Bestwert verwerfen (User) ──────────────────────────────────────────────
create or replace function public.fn_dismiss_exercise_record(p_record_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_record user_exercise_records%rowtype;
begin
  select * into v_record
  from user_exercise_records
  where id = p_record_id and user_id = auth.uid();

  if not found then
    raise exception 'exercise record not found' using errcode = 'P0002';
  end if;

  insert into user_exercise_record_exclusions (user_id, exercise_id, workout_session_id)
  values (v_record.user_id, v_record.exercise_id, v_record.workout_session_id)
  on conflict do nothing;

  perform fn_recompute_exercise_records(v_record.user_id, array[v_record.exercise_id]);
end;
$$;

revoke all on function public.fn_dismiss_exercise_record(uuid) from public, anon;
grant execute on function public.fn_dismiss_exercise_record(uuid) to authenticated;

commit;
