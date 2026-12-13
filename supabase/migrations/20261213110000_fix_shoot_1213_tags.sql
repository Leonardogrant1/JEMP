-- Nachzug Dreh 13.12. (Leonardo 13.12.):
--   Nacken-Übungen → Sportgruppe combat_sports (vorher keine, MMA-Pläne bekamen nie Nackenarbeit)
--   curved_treadmill_sprint → Region full_body:primary + hamstring_high_speed_load wie build_up_run
--
-- Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

insert into exercise_sport_groups (exercise_id, sport_group)
select e.id, 'combat_sports'
from exercises e
where e.slug in ('prone_neck_extension', 'supine_neck_flexion', 'four_way_neck_isometrics',
                 'loaded_prone_neck_extension', 'loaded_supine_neck_flexion')
  and not exists (
    select 1 from exercise_sport_groups g where g.exercise_id = e.id and g.sport_group = 'combat_sports');

insert into exercise_regions (exercise_id, region, role)
select e.id, 'full_body', 'primary'
from exercises e
where e.slug = 'curved_treadmill_sprint'
  and not exists (select 1 from exercise_regions r where r.exercise_id = e.id and r.region = 'full_body');

insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select e.id, t.id
from exercises e
join contraindication_tags t on t.slug = 'hamstring_high_speed_load'
where e.slug = 'curved_treadmill_sprint'
on conflict do nothing;

update exercises set updated_at = now()
where slug in ('prone_neck_extension', 'supine_neck_flexion', 'four_way_neck_isometrics',
               'loaded_prone_neck_extension', 'loaded_supine_neck_flexion', 'curved_treadmill_sprint');

commit;
