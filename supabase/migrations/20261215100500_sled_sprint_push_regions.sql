-- Sled Sprint Push (resisted_sprint): Nebenregionen quad + calf (Leonardo 15.12.) — Schieben aus den
-- Beinen, Antritt auf dem Vorfuß. Glute bleibt Hauptregion.

insert into exercise_regions (exercise_id, region, role)
select e.id, r.region::body_region, 'secondary'
from exercises e, (values ('quad'), ('calf')) as r(region)
where e.slug = 'resisted_sprint'
on conflict (exercise_id, region) do nothing;

update exercises set updated_at = now() where slug = 'resisted_sprint';
