-- acceleration_sprint_10m -> sprint_10m zusammenführen (Leonardo 23.12.: dieselbe Übung,
-- sprint_10m bleibt, weil Score/RST daran hängen). Der Start aus tiefer Schrittstellung mit
-- Vorlage ist die EINZIGE Variante; ein Start aus aufrechtem Stand ist ungewöhnlich und fällt weg.
-- Keeper übernimmt deshalb die Beschleunigungs-Beschreibung (tiefe Vorlage, kraftvolle erste Schritte).
--
-- Muster wie 20261207100100_merge_skater_jump_into_lateral_bounds.sql. Idempotent.
-- Stehen beide im selben Block, wird der Duplikat-Eintrag entfernt (Session-Einträge mit
-- geloggten Sätzen bleiben und werden normal umgehängt, damit keine Trainingsdaten verloren gehen).

do $$
declare
  keeper_id uuid;
  duplicate_id uuid;
begin
  set local lock_timeout = '5s';

  select id into duplicate_id from exercises where slug = 'acceleration_sprint_10m';
  select id into keeper_id   from exercises where slug = 'sprint_10m';

  if keeper_id is null then
    raise warning 'merge_acceleration_sprint: Keeper sprint_10m fehlt, nichts geändert';
    return;
  end if;

  if duplicate_id is not null then
    delete from workout_plan_session_block_exercises x
    where x.exercise_id = duplicate_id
      and exists (select 1 from workout_plan_session_block_exercises k
        where k.workout_plan_session_block_id = x.workout_plan_session_block_id and k.exercise_id = keeper_id);

    delete from workout_session_block_exercises x
    where x.exercise_id = duplicate_id
      and not exists (select 1 from workout_session_performed_sets ps where ps.workout_session_block_exercise_id = x.id)
      and exists (select 1 from workout_session_block_exercises k
        where k.workout_session_block_id = x.workout_session_block_id and k.exercise_id = keeper_id);

    update workout_plan_session_block_exercises set exercise_id = keeper_id where exercise_id = duplicate_id;
    update workout_session_block_exercises set exercise_id = keeper_id where exercise_id = duplicate_id;
    update workout_session_block_exercises set swapped_from_exercise_id = keeper_id where swapped_from_exercise_id = duplicate_id;

    insert into user_exercise_record_exclusions (user_id, exercise_id, workout_session_id)
    select x.user_id, keeper_id, x.workout_session_id from user_exercise_record_exclusions x
    where x.exercise_id = duplicate_id
    on conflict do nothing;

    delete from exercises where id = duplicate_id;
    raise notice 'merge_acceleration_sprint: acceleration_sprint_10m -> sprint_10m zusammengeführt';
  end if;

  update exercises
  set description = 'Maximal 10 m sprint from a low split stance with a clear forward lean. Trains and tests acceleration: powerful first steps, staying low instead of popping up. No tape needed: pace out about 10 big steps. Take full rest between runs. One run is one rep.',
      description_i18n = jsonb_build_object(
        'de', 'Maximaler Sprint über 10 m aus tiefer Schrittstellung mit deutlicher Vorlage. Trainiert und testet den Antritt: kraftvolle erste Schritte, tief bleiben statt sofort aufrichten. Strecke ohne Maßband: ca. 10 große Schritte abschreiten. Volle Pause zwischen den Läufen. Ein Lauf ist eine Wiederholung.',
        'en', 'Maximal 10 m sprint from a low split stance with a clear forward lean. Trains and tests acceleration: powerful first steps, staying low instead of popping up. No tape needed: pace out about 10 big steps. Take full rest between runs. One run is one rep.'),
      steps_i18n = jsonb_build_object(
        'de', jsonb_build_array(
          'Strecke abschreiten: ca. 10 große Schritte, Start und Ziel markieren.',
          'Hinter der Startlinie in tiefe Schrittstellung gehen, Gewicht auf dem vorderen Bein, Oberkörper deutlich nach vorn geneigt.',
          'Explosiv starten, jeden Schritt kraftvoll nach hinten unten in den Boden drücken.',
          'Vorlage beibehalten, nicht sofort aufrichten, Arme groß und kräftig.',
          'Mit Vollgas über die Ziellinie laufen und erst danach abbremsen.',
          'Zurückgehen und vollständig erholen.'),
        'en', jsonb_build_array(
          'Pace out about 10 big steps and mark start and finish.',
          'Take a low split stance behind the start line, weight on the front leg, torso clearly leaning forward.',
          'Start explosively, driving each step hard back and down into the ground.',
          'Keep the forward lean instead of popping up; arms big and strong.',
          'Sprint full speed through the finish line and only then slow down.',
          'Walk back and recover fully.')),
      updated_at = now()
  where id = keeper_id;
end $$;
