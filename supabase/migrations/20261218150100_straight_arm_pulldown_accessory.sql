-- Banded Straight-Arm Pulldown ist eine Lat-Isolation, kein vertikaler Zug (18.12.):
-- Er stand als kraft/pull_vertical in Haupt-Musterplätzen und verdrängte im Gym
-- Klimmzüge (3×5–8). Jetzt nur noch Accessory mit Schwerpunkt Schulter
-- (Schulterblatt/Lat), ohne Kraft-Muster und ohne Legacy-Blocktag secondary —
-- gilt für alle Orte und alle Generator-Pfade.
begin;

update exercises
set roles = array['accessory']::exercise_role[],
    strength_pattern = null,
    focus = 'schulter',
    heavy_ok = false,
    updated_at = now()
where slug = 'banded_straight_arm_pulldown';

delete from exercise_blocks eb
using exercises e, block_types bt
where eb.exercise_id = e.id and eb.block_type_id = bt.id
  and e.slug = 'banded_straight_arm_pulldown' and bt.slug = 'secondary';

commit;
