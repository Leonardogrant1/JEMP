-- Bandübungen auch im Gym (18.12.): seit „erst Ort, dann Übungen“ zieht ein
-- Gym-Tag nur noch Gym-Übungen. Diese 6 waren nur für Home/Outdoor freigegeben
-- und fielen an Gym-Tagen ganz weg. Der Equipment-Filter gilt weiter: sie kommen
-- nur für Nutzer mit Band im Gym in Frage. Bewusst NICHT im Gym: banded_lat_pulldown
-- (dort Klimmzug/Latzug) und banded_straight_arm_pulldown (Lat-Isolation,
-- Migration 20261218150100).
begin;

insert into exercise_environments (exercise_id, environment_id)
select e.id, v.id
from exercises e
join environments v on v.slug = 'gym'
where e.slug in (
  'banded_bent_over_row',
  'banded_row',
  'banded_chest_press',
  'banded_chest_press_floor',
  'banded_overhead_press',
  'banded_romanian_deadlift'
)
and not exists (select 1 from exercise_environments y where y.exercise_id = e.id and y.environment_id = v.id);

commit;
