-- skater_jump -> lateral_bounds zusammenführen (Dreh 07.12., Leonardo: „Skater Jump und
-- Lateral Bounds sind das gleiche"). Keeper nach Prod-Nutzung: lateral_bounds 16.162
-- Session-Refs, skater_jump 1.623. Der Keeper heißt ab jetzt „Skater Jump" und übernimmt die
-- ausführlichere Beschreibung. skater_jump_to_stick (Landung halten) ist KEINE Dublette und bleibt.
--
-- Muster wie 20260928110000_merge_sl_box_jump.sql, ergänzt um die seitdem dazugekommenen
-- Referenzen (swapped_from, Bestwerte, Bestwert-Ausschlüsse). Idempotent.
--
-- Beide standen auf Prod oft im selben Block (43 Plan-Blöcke, 167 Session-Blöcke). Dort würde
-- nach dem Umhängen zweimal dieselbe Übung stehen. Stattdessen wird der skater_jump-Eintrag
-- gegen eine andere seitliche Übung getauscht: skater_jump_to_stick, sonst side_to_side_hops,
-- und nur wenn beide schon im Block stehen, entfernt. Session-Einträge mit geloggten Sätzen
-- bleiben unangetastet (werden normal umgehängt), damit keine Trainingsdaten verloren gehen.

do $$
declare
  keeper_id uuid;
  duplicate_id uuid;
  alt1_id uuid;
  alt2_id uuid;
begin
  set local lock_timeout = '5s';

  select id into duplicate_id from exercises where slug = 'skater_jump';
  select id into keeper_id   from exercises where slug = 'lateral_bounds';
  select id into alt1_id     from exercises where slug = 'skater_jump_to_stick';
  select id into alt2_id     from exercises where slug = 'side_to_side_hops';

  if keeper_id is null then
    raise warning 'merge_skater_jump: Keeper lateral_bounds fehlt, nichts geändert';
    return;
  end if;

  if duplicate_id is not null then
    -- Plan-Blöcke, in denen der Keeper schon steht: Duplikat tauschen bzw. entfernen
    update workout_plan_session_block_exercises x
    set exercise_id = case
          when alt1_id is not null and not exists (select 1 from workout_plan_session_block_exercises y
            where y.workout_plan_session_block_id = x.workout_plan_session_block_id and y.exercise_id = alt1_id) then alt1_id
          else alt2_id end,
        updated_at = now()
    where x.exercise_id = duplicate_id
      and exists (select 1 from workout_plan_session_block_exercises k
        where k.workout_plan_session_block_id = x.workout_plan_session_block_id and k.exercise_id = keeper_id)
      and ((alt1_id is not null and not exists (select 1 from workout_plan_session_block_exercises y
              where y.workout_plan_session_block_id = x.workout_plan_session_block_id and y.exercise_id = alt1_id))
        or (alt2_id is not null and not exists (select 1 from workout_plan_session_block_exercises y
              where y.workout_plan_session_block_id = x.workout_plan_session_block_id and y.exercise_id = alt2_id)));

    delete from workout_plan_session_block_exercises x
    where x.exercise_id = duplicate_id
      and exists (select 1 from workout_plan_session_block_exercises k
        where k.workout_plan_session_block_id = x.workout_plan_session_block_id and k.exercise_id = keeper_id);

    -- Session-Blöcke genauso, aber nur Einträge ohne geloggte Sätze
    update workout_session_block_exercises x
    set exercise_id = case
          when alt1_id is not null and not exists (select 1 from workout_session_block_exercises y
            where y.workout_session_block_id = x.workout_session_block_id and y.exercise_id = alt1_id) then alt1_id
          else alt2_id end,
        updated_at = now()
    where x.exercise_id = duplicate_id
      and not exists (select 1 from workout_session_performed_sets ps where ps.workout_session_block_exercise_id = x.id)
      and exists (select 1 from workout_session_block_exercises k
        where k.workout_session_block_id = x.workout_session_block_id and k.exercise_id = keeper_id)
      and ((alt1_id is not null and not exists (select 1 from workout_session_block_exercises y
              where y.workout_session_block_id = x.workout_session_block_id and y.exercise_id = alt1_id))
        or (alt2_id is not null and not exists (select 1 from workout_session_block_exercises y
              where y.workout_session_block_id = x.workout_session_block_id and y.exercise_id = alt2_id)));

    delete from workout_session_block_exercises x
    where x.exercise_id = duplicate_id
      and not exists (select 1 from workout_session_performed_sets ps where ps.workout_session_block_exercise_id = x.id)
      and exists (select 1 from workout_session_block_exercises k
        where k.workout_session_block_id = x.workout_session_block_id and k.exercise_id = keeper_id);

    update workout_plan_session_block_exercises set exercise_id = keeper_id where exercise_id = duplicate_id;
    update workout_session_block_exercises set exercise_id = keeper_id where exercise_id = duplicate_id;
    update workout_session_block_exercises set swapped_from_exercise_id = keeper_id where swapped_from_exercise_id = duplicate_id;

    -- Ausschlüsse übernehmen, Bestwerte des Duplikats verwerfen (werden aus den Sätzen neu berechnet;
    -- Plyo-Übungen haben ohnehin keine)
    insert into user_exercise_record_exclusions (user_id, exercise_id, workout_session_id)
    select x.user_id, keeper_id, x.workout_session_id from user_exercise_record_exclusions x
    where x.exercise_id = duplicate_id
    on conflict do nothing;

    delete from exercises where id = duplicate_id;
    raise notice 'merge_skater_jump: skater_jump -> lateral_bounds zusammengeführt';
  end if;

  update exercises
  set name = 'Skater Jump',
      description = 'Jump sideways explosively from one leg to the other like a speed skater. Land softly on the outside leg, knee stable over the foot, and push straight back off. Lateral power and hip stability without equipment.',
      description_i18n = jsonb_build_object(
        'de', 'Seitlich explosiv von einem Bein aufs andere springen wie ein Eisschnellläufer, weich auf dem Außenbein landen, Knie stabil über dem Fuß, und direkt wieder abdrücken. Seitliche Sprungkraft und Hüftstabilität ohne Equipment.',
        'en', 'Jump sideways explosively from one leg to the other like a speed skater. Land softly on the outside leg, knee stable over the foot, and push straight back off. Lateral power and hip stability without equipment.'),
      updated_at = now()
  where id = keeper_id;
end $$;
