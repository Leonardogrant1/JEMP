-- Rotation beim Ziehen läuft seit 19.12. über den Core-Block (Rotations-Rows, Migration
-- 20261219130000). Im Kraftblock gibt es keine transversale Zugübung mehr → Gewicht 0.
-- Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

update sport_priorities set weight = 0
where dimension = 'strength_plane' and key = 'pull:transverse' and weight <> 0;

commit;
