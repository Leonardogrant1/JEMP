-- Sprung-Sportarten (jump_court: Basketball, Volleyball, Handball): Rotation im Core-Block
-- von 1 auf 2 (sagittal 3 / frontal 2 / transverse 2) — Wurf (Handball) und Angriffsschlag
-- (Volleyball) leben von der Rumpfrotation (Leonardo 19.12.). Gruppenregel, keine Sportart-Sonderregel.
-- Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

update sport_priorities set weight = 2
where dimension = 'core_plane' and key = 'transverse' and athletic_group = 'jump_court' and sport_id is null
  and weight <> 2;

commit;
