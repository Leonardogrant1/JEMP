-- Generator v3: Datenpflege aus der Drehliste 17.12. (Leonardo 16.12.).
--
-- - suitcase_carry: movement_type frontal. Einseitige Last, der Rumpf hält
--   gegen das seitliche Wegkippen (Anti-Seitneigung). Bisher sagittal, dadurch
--   hatte core_plane:frontal 0 Kandidaten. farmers_walk (beidseitig) bleibt sagittal.
-- - sled_pull (Rückwärts-Sled): zusätzlich Rolle accessory mit focus knie.
--   Rückwärtsziehen ist eine klassische Knie-Übung (Quadrizeps, Patellasehne);
--   accessory_focus:knie hatte nur 2 Kandidaten. Rolle sprint bleibt.
--
-- Idempotent.

begin;
set local lock_timeout = '5s';

update exercises
set movement_type = 'frontal'
where slug = 'suitcase_carry'
  and movement_type is distinct from 'frontal';

update exercises
set roles = array_append(array_remove(roles, 'accessory'::exercise_role), 'accessory'::exercise_role),
    focus = 'knie'
where slug = 'sled_pull'
  and (not roles @> array['accessory']::exercise_role[] or focus is distinct from 'knie');

commit;
