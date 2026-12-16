-- Generator v3, Task 23: Rumänisches Kreuzheben mit Kurzhantel, Einbein und Band
-- als Kraft-Übung (Freigabe Leonardo 16.12.). Eigene Datei für eine getrennte Freigabe.
--
-- - strength_pattern = 'hinge' und zusätzlich die Rolle kraft für dumbbell_rdl,
--   sl_romanian_deadlift und banded_romanian_deadlift. Die Rolle accessory und
--   focus = hamstring bleiben (v3: Hamstring-Kontingent im Accessory-Slot).
-- - heavy_ok = true nur für dumbbell_rdl (schwerer Kraft-Slot).
-- - movement_type: alle drei sind schon sagittal; die Migration setzt es nur,
--   falls es leer ist.
--
-- Wirkung auf v2, geprüft 16.12. per exerciseMatchesBlock (Kraft je Muster, Legacy-
-- Blöcke, Core, Plyo, Accessory, Kür, Warm-up, Cool-down): keine Änderung. Die drei
-- standen schon über das Region-Grobmuster (hamstring → hinge) und ihre Tags
-- (primary/secondary) im v2-Hinge-Kraftpool; im Accessory-Pool waren sie nie, weil
-- hamstring keine Accessory-Region ist. Mit strength_pattern = hinge ist der
-- Kraft-Pool jetzt explizit statt über den Fallback. heavy_ok liest v2 nicht.
--
-- Idempotent: ändert nur Zeilen, die noch abweichen.

begin;
set local lock_timeout = '5s';

update exercises
set strength_pattern = 'hinge'
where slug in ('dumbbell_rdl', 'sl_romanian_deadlift', 'banded_romanian_deadlift')
  and strength_pattern is distinct from 'hinge';

update exercises
set roles = array_append(roles, 'kraft'::exercise_role)
where slug in ('dumbbell_rdl', 'sl_romanian_deadlift', 'banded_romanian_deadlift')
  and not ('kraft'::exercise_role = any(roles));

update exercises
set heavy_ok = true
where slug = 'dumbbell_rdl'
  and heavy_ok is distinct from true;

update exercises
set movement_type = 'sagittal'
where slug in ('dumbbell_rdl', 'sl_romanian_deadlift', 'banded_romanian_deadlift')
  and movement_type is null;

commit;
