-- Übungsanzahl, Einsteiger, Balance (18.12., v3):
--   Einsteiger (Kraft-Level < 30): Hauptübungen 3 × 8–10, Pause 90 s — auch im
--   schweren Slot. Eigene Dosierungsrolle „beginner“ in den Kraftblöcken.
--   Ziehen : Drücken je Woche als Gewicht statt Code-Sonderfall:
--   strength_balance/pull 1 = mind. 1 : 1 (Ziel 1 : 1,2), 2 = 1 : 1,5–2.
--   Klettern und Schwimmen 2.
begin;

alter table sport_priorities drop constraint sport_priorities_dimension_check;
alter table sport_priorities add constraint sport_priorities_dimension_check check (dimension = any (array[
  'plyo_direction', 'accessory_focus', 'strength_plane', 'core_plane', 'conditioning_format',
  'sprint_type', 'power_type', 'footwork', 'strength_balance'
]));

insert into sport_priorities (athletic_group, sport_id, dimension, key, weight)
values ('general', null, 'strength_balance', 'pull', 1)
on conflict do nothing;

insert into sport_priorities (athletic_group, sport_id, dimension, key, weight)
select null, s.id, 'strength_balance', 'pull', 2
from sports s
where s.slug in ('climbing', 'swimming')
on conflict do nothing;

insert into dosing_rules (block_type, goal, slot, stufe, unit, sets, reps_min, reps_max, seconds, rest_seconds)
select b.block_type, null, 'beginner', s.stufe, 'reps', 3, 8, 10, null, 90
from (values ('lower_strength'), ('upper_strength')) as b(block_type)
cross join (values (1), (2), (3)) as s(stufe)
on conflict do nothing;

commit;
