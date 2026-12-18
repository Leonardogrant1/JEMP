-- Sportgruppen (18.12., Prüfpunkt 5): exercise_sport_groups kennt zusätzlich die
-- feinen Gruppen (sports.athletic_group). Der Sport-Filter prüft beide Ebenen
-- (Worker v2/v3/Legacy und jemp-api), darum braucht es diese Migration UND den Code.
--   Schlag-Übungen nur für Striking und Hybrid (BJJ/Ringen bekamen Shadow Boxing),
--   sportspezifisch, damit sie bei anderen Sportarten nicht mehr landen.
--   Rückschlag-Präferenzen zusätzlich auf racket_throw: Baseball und Golf
--   (grobe Gruppe other, feine racket_throw) bekommen sie damit auch.
--   Rugby: Säule Kondition Relevanz 2.
begin;

alter table exercise_sport_groups drop constraint exercise_sport_groups_sport_group_check;
alter table exercise_sport_groups add constraint exercise_sport_groups_sport_group_check check (sport_group = any (array[
  'combat_sports', 'team_sports', 'athletics', 'strength', 'endurance', 'racket_sports', 'other',
  'combat_striking', 'combat_hybrid', 'combat_grappling', 'sprint_field', 'jump_court', 'racket_throw', 'general'
]));

update exercises set is_sport_specific = true, updated_at = now()
where slug in ('shadow_boxing', 'heavy_bag_work', 'landmine_punch_throw', 'landmine_switch_punch', 'knuckle_rocks', 'plate_wrist_rocks')
  and not is_sport_specific;

delete from exercise_sport_groups g
using exercises e
where g.exercise_id = e.id
  and e.slug in ('shadow_boxing', 'heavy_bag_work', 'landmine_punch_throw', 'landmine_switch_punch', 'knuckle_rocks', 'plate_wrist_rocks');

insert into exercise_sport_groups (exercise_id, sport_group)
select e.id, g.sport_group
from exercises e
cross join (values ('combat_striking'), ('combat_hybrid')) as g(sport_group)
where e.slug in ('shadow_boxing', 'heavy_bag_work', 'landmine_punch_throw', 'landmine_switch_punch', 'knuckle_rocks', 'plate_wrist_rocks')
on conflict do nothing;

insert into exercise_sport_groups (exercise_id, sport_group)
select exercise_id, 'racket_throw'
from exercise_sport_groups
where sport_group = 'racket_sports'
on conflict do nothing;

update sport_category_relevance r
set relevance = 2, updated_at = now()
from sports s, categories c
where r.sport_id = s.id and r.category_id = c.id
  and s.slug = 'rugby' and c.slug = 'conditioning' and r.relevance < 2;

commit;
