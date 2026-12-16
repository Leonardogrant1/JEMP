-- Generator v3: Prüfliste zur Rollen-Vorbelegung (Spec §8). Read-only.
-- Listet unsichere Ableitungen bei aktiven Übungen (is_live):
-- keine Rolle, mehr als 3 Rollen, accessory ohne focus, oder focus aus
-- body_region, ohne dass exercise_regions diese Region als primary führt.
-- Eine Übung kann mit mehreren Gründen mehrfach erscheinen.
-- Lokal: psql -f supabase/checks/v3-role-review.sql
select e.slug, e.name, e.roles, e.focus, g.grund
from exercises e
cross join lateral (values
  ('keine Rolle', cardinality(e.roles) = 0),
  ('mehr als 3 Rollen', cardinality(e.roles) > 3),
  ('accessory ohne focus', 'accessory' = any(e.roles) and e.focus is null),
  ('focus nur aus body_region',
    e.focus is not null
    and e.focus::text = case e.body_region::text
      when 'hamstring' then 'hamstring' when 'groin' then 'leiste' when 'hip' then 'huefte'
      when 'calf' then 'wade' when 'ankle' then 'fuss' when 'neck' then 'nacken'
      when 'forearm' then 'griff' when 'shoulder' then 'schulter' end
    and not exists (
      select 1 from exercise_regions er
      where er.exercise_id = e.id and er.role = 'primary' and er.region = e.body_region))
) as g(grund, trifft)
where e.is_live and g.trifft
order by g.grund, e.slug;
