-- Generator v3, Task 25: Curl to Press ist eine Kür-Übung, keine Kraft-Übung
-- (Leonardo 16.12.). Zu leichte Last (min_level 1) bei Level-90-Nutzern.
--
-- - dumbbell_curl_to_press verliert die Rolle kraft und bekommt kuer
--   (v3: Block Optional, nicht Accessory).
-- - strength_pattern = null, damit auch v2 die Übung nicht mehr als
--   Kraft-Drücken (push_vertical) nimmt.
--
-- Wirkung auf v2 (vorher/nachher per exerciseMatchesBlock) steht im Task-Bericht.
-- landmine_squat_to_press bleibt unverändert.
--
-- Idempotent: ändert nur Zeilen, die noch abweichen.

begin;
set local lock_timeout = '5s';

update exercises
set roles = array_append(array_remove(roles, 'kraft'::exercise_role), 'kuer'::exercise_role)
where slug = 'dumbbell_curl_to_press'
  and (roles @> array['kraft']::exercise_role[] or not roles @> array['kuer']::exercise_role[]);

update exercises
set strength_pattern = null
where slug = 'dumbbell_curl_to_press'
  and strength_pattern is not null;

commit;
