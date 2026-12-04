-- Session-Uhr mit Pause: die App hält die Dauer-Anzeige an und schreibt die
-- pausierte Zeit beim Beenden hierher. Dauer = completed_at − started_at −
-- paused_seconds. Additiv: ältere App-Versionen lassen die Spalte auf 0.
set local lock_timeout = '5s';

alter table public.workout_sessions
  add column if not exists paused_seconds integer not null default 0;

-- NOT VALID + VALIDATE: die Prüfung der Bestandszeilen hält keinen exklusiven Lock
alter table public.workout_sessions
  add constraint workout_sessions_paused_seconds_nonneg check (paused_seconds >= 0) not valid;
alter table public.workout_sessions
  validate constraint workout_sessions_paused_seconds_nonneg;

comment on column public.workout_sessions.paused_seconds is
  'Vom User pausierte Zeit der Session-Uhr in Sekunden; von der Dauer abzuziehen.';
