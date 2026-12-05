-- Latzug und Kabelrudern belasten den Griff wie jedes andere Ziehen. Den vier
-- Varianten aus dem Maschinen-Set fehlte der Tag — wer „kann nichts ziehen"
-- angibt, bekam sie trotzdem verschrieben (Befund 02.12.).
begin;

insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select e.id, t.id
from (values
  ('lat_pulldown', 'grip_pulling_loaded'),
  ('close_grip_lat_pulldown', 'grip_pulling_loaded'),
  ('seated_cable_row', 'grip_pulling_loaded'),
  ('wide_grip_seated_cable_row', 'grip_pulling_loaded')
) as v(exercise_slug, tag_slug)
join exercises e on e.slug = v.exercise_slug
join contraindication_tags t on t.slug = v.tag_slug
where not exists (
  select 1 from exercise_contraindications xc where xc.exercise_id = e.id and xc.contraindication_tag_id = t.id
);

commit;
