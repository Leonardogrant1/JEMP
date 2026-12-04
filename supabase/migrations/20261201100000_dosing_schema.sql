-- Dosierungssystem (Spec 2026-12-01), Teil 1: Schema.
--
-- Sätze, Wiederholungen/Sekunden und Pausen kommen künftig aus dosing_rules
-- (Teil 2) statt vom LLM. Dafür brauchen Übungen Tags (Slot, Isometrie-Typ)
-- und der Plan ein Ziel (Kraft vs. Hypertrophie).
--
-- Alles additiv und nullable bzw. mit Default — bestehende Zeilen bleiben gültig.

begin;
set local lock_timeout = '5s';

create type public.plyo_slot as enum ('landing', 'explosive', 'reactive');
-- movement_type (sagittal/frontal/transverse) bleibt, reicht aber nicht:
-- sagittal vermischt vertikal (Box Jump) und horizontal (Broad Jump).
create type public.plyo_direction as enum ('vertical', 'horizontal', 'lateral', 'rotational');
-- yielding = halten (Plank, Copenhagen), overcoming = maximal gegen Fixiertes.
create type public.isometric_type as enum ('yielding', 'overcoming');
create type public.training_focus as enum ('strength', 'hypertrophy');

alter table public.exercises
  add column plyo_slot public.plyo_slot,
  add column plyo_direction public.plyo_direction,
  add column isometric_type public.isometric_type,
  -- Deckel für Sonderfälle (z. B. Depth Jump): {"max_sets":3,"max_reps":5}
  add column dosing_override jsonb,
  add constraint exercises_dosing_override_shape check (
    dosing_override is null or (
      jsonb_typeof(dosing_override) = 'object'
      and (dosing_override - 'max_sets' - 'max_reps') = '{}'::jsonb
      and (not dosing_override ? 'max_sets' or jsonb_typeof(dosing_override -> 'max_sets') = 'number')
      and (not dosing_override ? 'max_reps' or jsonb_typeof(dosing_override -> 'max_reps') = 'number')
    )
  );

-- Quelle des Ziels am Nutzer; die UI dafür kommt später, bis dahin 'strength'.
alter table public.user_profiles
  add column training_focus public.training_focus not null default 'strength';

-- Der Generator übernimmt training_focus beim Erzeugen in den Plan.
alter table public.workout_plans
  add column hypertrophy_focus boolean not null default false;

-- Was die Regel-Auflösung zuletzt in die Zeile geschrieben hat. Weichen die
-- target_*-Werte davon ab, hat jemand sie geändert (Tausch, manuell) — dann
-- fasst die Neu-Auflösung beim Öffnen der Session die Zeile nicht an.
-- null = nicht regelbasiert dosiert (Altpläne, Sprint, Conditioning).
alter table public.workout_session_block_exercises
  add column resolved_dosing jsonb;

commit;
