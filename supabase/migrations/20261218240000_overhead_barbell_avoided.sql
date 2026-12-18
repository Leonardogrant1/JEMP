-- Langhantel über Kopf bei Überkopfsport meiden (18.12.):
--   Merkmal overhead_barbell_heavy an Overhead Press, Push Press, Push Jerk,
--   Clean and Press, Power Snatch; gemieden bei racket_throw, Volleyball, Schwimmen.
--   Kurzhantel-Schulterdrücken, Landmine-Varianten und Sots Press (leichte Mobility) bleiben.
--   Chair Dip: Gerät Erhöhung (Stuhl) — war ohne Gerät eingetragen.
begin;

insert into contraindication_tags (slug) values ('overhead_barbell_heavy')
on conflict (slug) do nothing;

insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select e.id, t.id
from exercises e, contraindication_tags t
where e.slug in ('overhead_press', 'push_press', 'push_jerk', 'barbell_clean_and_press', 'power_snatch')
  and t.slug = 'overhead_barbell_heavy'
  and not exists (select 1 from exercise_contraindications c where c.exercise_id = e.id and c.contraindication_tag_id = t.id);

insert into sport_avoided_tags (athletic_group, sport_id, contraindication_tag_id)
select 'racket_throw', null, t.id from contraindication_tags t where t.slug = 'overhead_barbell_heavy'
on conflict do nothing;

insert into sport_avoided_tags (athletic_group, sport_id, contraindication_tag_id)
select null, s.id, t.id from sports s, contraindication_tags t
where s.slug in ('volleyball', 'swimming') and t.slug = 'overhead_barbell_heavy'
on conflict do nothing;

insert into exercise_equipments (exercise_id, equipment_id, requirement_group)
select e.id, q.id, 1 from exercises e, equipments q
where e.slug = 'chair_dip' and q.slug = 'elevation'
  and not exists (select 1 from exercise_equipments y where y.exercise_id = e.id and y.equipment_id = q.id);

commit;
