-- Bestwerte aus den bestehenden Logs nachfüllen: einmal je User über alle
-- Übungen seiner abgeschlossenen Sessions. Eigene Migration, damit sie auf
-- Prod getrennt von Tabelle und Triggern laufen und gemessen werden kann.
-- Wiederholbar: die Neuberechnung ersetzt vorhandene Zeilen.

do $$
declare
  r record;
begin
  for r in
    select s.user_id, array_agg(distinct be.exercise_id) as ids
    from workout_sessions s
    join workout_session_blocks b on b.workout_session_id = s.id
    join workout_session_block_exercises be on be.workout_session_block_id = b.id
    where s.status = 'completed' and s.user_id is not null
    group by s.user_id
  loop
    perform public.fn_recompute_exercise_records(r.user_id, r.ids);
  end loop;
end;
$$;
