-- Generator v3: Seed der Sportgruppen-Prioritäten (Gewicht 0-3) und Sport-Ausnahmen.

-- plyo_direction
insert into sport_priorities (athletic_group, dimension, key, weight)
select g, 'plyo_direction', k, w
from (values
  ('combat_striking','vertical',1),('combat_striking','horizontal',2),('combat_striking','lateral',3),('combat_striking','rotational',3),
  ('combat_hybrid','vertical',2),('combat_hybrid','horizontal',3),('combat_hybrid','lateral',2),('combat_hybrid','rotational',3),
  ('combat_grappling','vertical',1),('combat_grappling','horizontal',3),('combat_grappling','lateral',1),('combat_grappling','rotational',2),
  ('sprint_field','vertical',2),('sprint_field','horizontal',3),('sprint_field','lateral',3),('sprint_field','rotational',1),
  ('jump_court','vertical',3),('jump_court','horizontal',2),('jump_court','lateral',2),('jump_court','rotational',1),
  ('racket_throw','vertical',1),('racket_throw','horizontal',2),('racket_throw','lateral',3),('racket_throw','rotational',3),
  ('general','vertical',2),('general','horizontal',2),('general','lateral',2),('general','rotational',2)
) as t(g, k, w)
on conflict do nothing;

-- accessory_focus (Reihenfolge je Gruppe: hamstring, leiste, huefte, knie, wade, fuss, nacken, griff, schulter)
insert into sport_priorities (athletic_group, dimension, key, weight)
select t.g, 'accessory_focus', f.k, t.w[f.i]
from (values
  ('combat_striking', array[1,2,2,1,2,1,3,1,2]),
  ('combat_hybrid',   array[2,2,2,1,1,1,3,2,1]),
  ('combat_grappling',array[1,2,2,1,1,0,3,3,2]),
  ('sprint_field',    array[3,3,2,2,3,2,0,1,1]),
  ('jump_court',      array[2,2,3,3,3,2,0,1,2]),
  ('racket_throw',    array[2,2,2,2,2,2,0,2,3]),
  ('general',         array[1,1,2,1,2,1,0,1,1])
) as t(g, w)
cross join (values
  (1,'hamstring'),(2,'leiste'),(3,'huefte'),(4,'knie'),(5,'wade'),(6,'fuss'),(7,'nacken'),(8,'griff'),(9,'schulter')
) as f(i, k)
on conflict do nothing;

-- core_plane und sprint_type (combat_* = alle drei Kampfsport-Gruppen)
insert into sport_priorities (athletic_group, dimension, key, weight)
select g, 'core_plane', k, w
from (values
  ('combat_striking','sagittal',2),('combat_striking','frontal',1),('combat_striking','transverse',3),
  ('combat_hybrid','sagittal',2),('combat_hybrid','frontal',1),('combat_hybrid','transverse',3),
  ('combat_grappling','sagittal',2),('combat_grappling','frontal',1),('combat_grappling','transverse',3),
  ('racket_throw','sagittal',2),('racket_throw','frontal',1),('racket_throw','transverse',3),
  ('jump_court','sagittal',3),('jump_court','frontal',2),('jump_court','transverse',1),
  ('sprint_field','sagittal',2),('sprint_field','frontal',2),('sprint_field','transverse',2),
  ('general','sagittal',2),('general','frontal',1),('general','transverse',1)
) as t(g, k, w)
on conflict do nothing;

insert into sport_priorities (athletic_group, dimension, key, weight)
select g, 'sprint_type', k, w
from (values
  ('combat_striking','acceleration',3),('combat_striking','max_velocity',0),('combat_striking','resisted',3),
  ('combat_hybrid','acceleration',3),('combat_hybrid','max_velocity',0),('combat_hybrid','resisted',3),
  ('combat_grappling','acceleration',3),('combat_grappling','max_velocity',0),('combat_grappling','resisted',3),
  ('sprint_field','acceleration',3),('sprint_field','max_velocity',2),('sprint_field','resisted',2),
  ('jump_court','acceleration',3),('jump_court','max_velocity',1),('jump_court','resisted',1),
  ('racket_throw','acceleration',3),('racket_throw','max_velocity',0),('racket_throw','resisted',1),
  ('general','acceleration',2),('general','max_velocity',1),('general','resisted',1)
) as t(g, k, w)
on conflict do nothing;

-- strength_plane und conditioning_format aus den Alt-Tabellen (Prozent -> 0-3); Herkunft je Gruppe in der Values-Liste
insert into sport_priorities (athletic_group, dimension, key, weight)
select o.athletic_group, 'strength_plane', w.pattern || ':' || w.plane::text,
  case when w.weight = 0 then 0 when w.weight < 20 then 1 when w.weight < 50 then 2 else 3 end
from (values
  ('combat_striking','combat_sports'),('combat_hybrid','combat_sports'),('combat_grappling','combat_sports'),
  ('sprint_field','team_sports'),('jump_court','team_sports'),
  ('racket_throw','racket_sports'),('general','other')
) as o(athletic_group, origin)
join sport_plane_weights w on w.group_name = o.origin
on conflict do nothing;

insert into sport_priorities (athletic_group, dimension, key, weight)
select o.athletic_group, 'conditioning_format', w.format::text,
  case when w.weight = 0 then 0 when w.weight < 20 then 1 when w.weight < 50 then 2 else 3 end
from (values
  ('combat_striking','combat_sports'),('combat_hybrid','combat_sports'),('combat_grappling','combat_sports'),
  ('sprint_field','team_sports'),('jump_court','team_sports'),
  ('racket_throw','racket_sports'),('general','other')
) as o(athletic_group, origin)
join sport_conditioning_weights w on w.group_name = o.origin
on conflict do nothing;

-- Sport-Ausnahmen (football = American Football)
insert into sport_priorities (sport_id, dimension, key, weight)
select s.id, 'accessory_focus', t.k, t.w
from (values
  ('football','nacken',3),('rugby','nacken',3),('ice_hockey','nacken',2),('swimming','schulter',3)
) as t(slug, k, w)
join sports s on s.slug = t.slug
on conflict do nothing;
