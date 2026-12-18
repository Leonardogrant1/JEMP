-- Golf ohne Koordinationsleiter (18.12.): footwork/ladder Gewicht 0, wie Laufen/Radfahren/Schwimmen.
insert into sport_priorities (athletic_group, sport_id, dimension, key, weight)
select null, s.id, 'footwork', 'ladder', 0
from sports s
where s.slug = 'golf'
on conflict do nothing;
