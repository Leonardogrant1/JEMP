-- lateral_hop_and_stick -> skater_jump_to_stick zusammenführen (07.12., Leonardo): Unter
-- „Lateral Hop and Stick" findet man nur die einbeinige Variante, also dieselbe Übung wie
-- Skater Jump to Stick. Die beidbeinige Version aus 20261201100400 gibt es so praktisch nicht.
-- Keeper nach Prod-Nutzung (46 vs. 31 Session-Refs) und mit fertigem Video.
--
-- Muster wie 20261207100100_merge_skater_jump_into_lateral_bounds.sql. Idempotent.

do $$
declare
  keeper_id uuid;
  duplicate_id uuid;
begin
  set local lock_timeout = '5s';

  select id into duplicate_id from exercises where slug = 'lateral_hop_and_stick';
  select id into keeper_id   from exercises where slug = 'skater_jump_to_stick';

  if duplicate_id is null then
    raise notice 'merge_lateral_hop_and_stick: lateral_hop_and_stick nicht vorhanden, übersprungen';
    return;
  end if;

  if keeper_id is null then
    raise warning 'merge_lateral_hop_and_stick: Keeper skater_jump_to_stick fehlt, nichts geändert';
    return;
  end if;

  update workout_plan_session_block_exercises set exercise_id = keeper_id where exercise_id = duplicate_id;
  update workout_session_block_exercises set exercise_id = keeper_id where exercise_id = duplicate_id;
  update workout_session_block_exercises set swapped_from_exercise_id = keeper_id where swapped_from_exercise_id = duplicate_id;

  insert into user_exercise_record_exclusions (user_id, exercise_id, workout_session_id)
  select x.user_id, keeper_id, x.workout_session_id from user_exercise_record_exclusions x
  where x.exercise_id = duplicate_id
  on conflict do nothing;

  delete from exercises where id = duplicate_id;
  raise notice 'merge_lateral_hop_and_stick: lateral_hop_and_stick -> skater_jump_to_stick zusammengeführt';
end $$;
