-- Plyo-Block v3 (18.12.): Kontingent power_type mit drei Power-Arten statt
-- plyometric/ballistic. swing = ballistic, max_jump = plyometric maximal/Landung,
-- quick_feet = plyometric submaximal (Zuordnung im Worker, powerKind).
-- Gewichte 0–3 je Gruppe, Ausnahmen je Sportart; ohne Zeile gilt general.

delete from public.sport_priorities where dimension = 'power_type';

insert into public.sport_priorities (athletic_group, sport_id, dimension, key, weight)
select g.athletic_group, null, 'power_type', k.key, k.weight
from (values
  ('general',          2, 2, 2),
  ('sprint_field',     1, 2, 3),
  ('jump_court',       1, 3, 2),
  ('combat_striking',  3, 2, 2),
  ('combat_hybrid',    3, 2, 2),
  ('combat_grappling', 3, 2, 2)
) as g(athletic_group, swing, max_jump, quick_feet)
cross join lateral (values
  ('swing', g.swing), ('max_jump', g.max_jump), ('quick_feet', g.quick_feet)
) as k(key, weight);

insert into public.sport_priorities (athletic_group, sport_id, dimension, key, weight)
select null, s.id, 'power_type', k.key, k.weight
from (values
  ('sprinting',    2, 3, 3),
  ('handball',     1, 2, 3),
  ('tennis',       1, 2, 3),
  ('badminton',    1, 2, 3),
  ('padel',        1, 2, 3),
  ('squash',       1, 2, 3),
  ('table_tennis', 1, 2, 3)
) as v(slug, swing, max_jump, quick_feet)
join public.sports s on s.slug = v.slug
cross join lateral (values
  ('swing', v.swing), ('max_jump', v.max_jump), ('quick_feet', v.quick_feet)
) as k(key, weight);
