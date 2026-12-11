-- reverse_hyperextension -> back_extension_45deg zusammenführen (Leonardo 11.12.: „hab ich noch
-- nie gesehen, sehr speziell"). Die Reverse-Hyper-Maschine hat kaum ein Studio; auf Prod 45
-- Plan-Einträge bei 10 Nutzern, 221 Session-Einträge, aber nur 6 geloggte Sätze. Ohne Video.
-- Keeper back_extension_45deg hat Video und dieselbe Kennzeichnung (spinal_extension_loaded).
--
-- Muster wie 20261207100100_merge_skater_jump_into_lateral_bounds.sql. Steht der Keeper schon im
-- selben Block (Prod: 10 Plan-, 48 Session-Blöcke), wird der Duplikat-Eintrag entfernt statt
-- doppelt umgehängt. Session-Einträge mit geloggten Sätzen werden immer umgehängt, nie gelöscht.
-- Bestwerte des Duplikats fallen per Cascade weg (Prod: 2), Ausschlüsse werden übernommen.
-- Idempotent.

do $$
declare
  keeper_id uuid;
  duplicate_id uuid;
begin
  set local lock_timeout = '5s';

  select id into duplicate_id from exercises where slug = 'reverse_hyperextension';
  select id into keeper_id   from exercises where slug = 'back_extension_45deg';

  if keeper_id is null then
    raise warning 'merge_reverse_hyperextension: Keeper back_extension_45deg fehlt, nichts geändert';
    return;
  end if;
  if duplicate_id is null then
    return;
  end if;

  delete from workout_plan_session_block_exercises x
  where x.exercise_id = duplicate_id
    and exists (select 1 from workout_plan_session_block_exercises k
      where k.workout_plan_session_block_id = x.workout_plan_session_block_id and k.exercise_id = keeper_id);

  delete from workout_session_block_exercises x
  where x.exercise_id = duplicate_id
    and not exists (select 1 from workout_session_performed_sets ps where ps.workout_session_block_exercise_id = x.id)
    and exists (select 1 from workout_session_block_exercises k
      where k.workout_session_block_id = x.workout_session_block_id and k.exercise_id = keeper_id);

  update workout_plan_session_block_exercises set exercise_id = keeper_id, updated_at = now() where exercise_id = duplicate_id;
  update workout_session_block_exercises set exercise_id = keeper_id, updated_at = now() where exercise_id = duplicate_id;
  update workout_session_block_exercises set swapped_from_exercise_id = keeper_id where swapped_from_exercise_id = duplicate_id;

  insert into user_exercise_record_exclusions (user_id, exercise_id, workout_session_id)
  select x.user_id, keeper_id, x.workout_session_id from user_exercise_record_exclusions x
  where x.exercise_id = duplicate_id
  on conflict do nothing;

  delete from exercises where id = duplicate_id;
  raise notice 'merge_reverse_hyperextension: reverse_hyperextension -> back_extension_45deg zusammengeführt';
end $$;
