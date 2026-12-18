-- Sonderfälle aus dem Code in Daten (18.12., v3):
--   Überkopfdrücken Pflicht: sport_priorities strength_balance/overhead > 0
--   (bisher Code-Liste Ringen, MMA, American Football).
--   Mini-Plyo am Oberkörper-Tag: Dimension mini_plyo, Schlüssel rotation/upper/
--   quick_feet_low; Gewicht > 0 = diese Art, höheres zuerst (bisher Code je Sportgruppe).
--   Ohne Zeile gilt Gewicht 1 → general setzt beide auf 0.
begin;

alter table sport_priorities drop constraint sport_priorities_dimension_check;
alter table sport_priorities add constraint sport_priorities_dimension_check check (dimension = any (array[
  'plyo_direction', 'accessory_focus', 'strength_plane', 'core_plane', 'conditioning_format',
  'sprint_type', 'power_type', 'footwork', 'strength_balance', 'mini_plyo'
]));

insert into sport_priorities (athletic_group, sport_id, dimension, key, weight)
values
  ('general', null, 'strength_balance', 'overhead', 0),
  ('general', null, 'mini_plyo', 'rotation', 0),
  ('general', null, 'mini_plyo', 'upper', 0),
  ('general', null, 'mini_plyo', 'quick_feet_low', 0)
on conflict do nothing;

insert into sport_priorities (athletic_group, sport_id, dimension, key, weight)
select null, s.id, 'strength_balance', 'overhead', 1
from sports s
where s.slug in ('wrestling', 'mma', 'football')
on conflict do nothing;

-- Feldsport: Rotationswürfe + ruhige schnelle Füße; Kampfsport, Sprung-/Hallen-,
-- Rückschlag- und Wurfsport: Rotation + Oberkörper; general: keiner.
insert into sport_priorities (athletic_group, sport_id, dimension, key, weight)
select g.athletic_group, null, 'mini_plyo', k.key, 1
from (values ('sprint_field', 'rotation'), ('sprint_field', 'quick_feet_low'),
             ('combat_striking', 'rotation'), ('combat_striking', 'upper'),
             ('combat_grappling', 'rotation'), ('combat_grappling', 'upper'),
             ('combat_hybrid', 'rotation'), ('combat_hybrid', 'upper'),
             ('jump_court', 'rotation'), ('jump_court', 'upper'),
             ('racket_throw', 'rotation'), ('racket_throw', 'upper')) as k(athletic_group, key)
join (select distinct athletic_group from sports) g on g.athletic_group = k.athletic_group
on conflict do nothing;

commit;
