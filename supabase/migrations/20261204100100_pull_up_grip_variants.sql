-- Klimmzug nach Griffbreite trennen (Leonardo, 04.12.), wie beim Latzug
-- (20261110140000): pull_up bleibt als Slug und wird die weite Variante —
-- so zeigt es auch das Video —, close_grip_pull_up kommt als enge Variante im
-- Obergriff dazu (der Untergriff ist chin_up). Die enge Variante übernimmt
-- alle Eigenschaften von pull_up. Für die Variation innerhalb der Woche zählen
-- beide als dieselbe Übung (week-variation.ts streicht Griff-Angaben).
--
-- close_grip_pull_up ohne Video/Thumbnail (Clip folgt). Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

update exercises
set name = 'Wide-Grip Pull-Up',
    description = v.descr::jsonb ->> 'en',
    description_i18n = v.descr::jsonb
from (values
  ('{"de": "Klimmzug im Obergriff, etwas weiter als schulterbreit gegriffen. Aus dem gestreckten Hang die Brust zur Stange ziehen, Ellbogen nach unten-hinten, Kinn über die Stange. Kontrolliert ganz ablassen, ohne Schwung. Die primäre vertikale Zugübung für einen breiten Rücken.", "en": "Overhand pull-up with a grip a little wider than your shoulders. From a dead hang, pull your chest to the bar, elbows driving down and back, chin over the bar. Lower all the way under control, no swinging. The primary vertical pull for a wide back."}')
) as v(descr)
where slug = 'pull_up' and name <> 'Wide-Grip Pull-Up';

insert into exercises (name, slug, category_id, body_region, dominant_region, movement_pattern, strength_pattern,
  covered_patterns, core_type, min_level, max_level, intensity_score, exercise_type, mobility_type,
  measurement_type, laterality, movement_type, is_explosive, is_sport_specific, image_group,
  one_rm_metric_id, load_adds_bodyweight, description, description_i18n)
select 'Close-Grip Pull-Up', 'close_grip_pull_up', k.category_id, k.body_region, k.dominant_region,
  k.movement_pattern, k.strength_pattern, k.covered_patterns, k.core_type, k.min_level, k.max_level,
  k.intensity_score, k.exercise_type, k.mobility_type, k.measurement_type, k.laterality, k.movement_type,
  k.is_explosive, k.is_sport_specific, k.image_group, k.one_rm_metric_id, k.load_adds_bodyweight,
  v.descr::jsonb ->> 'en', v.descr::jsonb
from exercises k
cross join (values
  ('{"de": "Klimmzug im Obergriff, Hände schulterbreit oder etwas enger. Aus dem gestreckten Hang die Brust zur Stange ziehen, Ellbogen eng vor dem Körper nach unten, Kinn über die Stange. Kontrolliert ganz ablassen, ohne Schwung. Mehr Lat- und Armbeteiligung als beim weiten Griff.", "en": "Overhand pull-up with your hands shoulder-width or slightly closer. From a dead hang, pull your chest to the bar, elbows driving down close in front of your body, chin over the bar. Lower all the way under control, no swinging. More lat and arm involvement than the wide grip."}')
) as v(descr)
where k.slug = 'pull_up'
  and not exists (select 1 from exercises e where e.slug = 'close_grip_pull_up');

-- Equipment, Umgebungen, Regionen, Kontraindikationen, Blöcke und Sportgruppen von pull_up übernehmen
insert into exercise_equipments (exercise_id, equipment_id)
select n.id, x.equipment_id
from exercises k
join exercise_equipments x on x.exercise_id = k.id
join exercises n on n.slug = 'close_grip_pull_up'
where k.slug = 'pull_up'
  and not exists (
    select 1 from exercise_equipments y where y.exercise_id = n.id and y.equipment_id = x.equipment_id);

insert into exercise_environments (exercise_id, environment_id)
select n.id, x.environment_id
from exercises k
join exercise_environments x on x.exercise_id = k.id
join exercises n on n.slug = 'close_grip_pull_up'
where k.slug = 'pull_up'
  and not exists (
    select 1 from exercise_environments y where y.exercise_id = n.id and y.environment_id = x.environment_id);

insert into exercise_regions (exercise_id, region, role)
select n.id, r.region, r.role
from exercises k
join exercise_regions r on r.exercise_id = k.id
join exercises n on n.slug = 'close_grip_pull_up'
where k.slug = 'pull_up'
  and not exists (select 1 from exercise_regions x where x.exercise_id = n.id and x.region = r.region);

insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select n.id, c.contraindication_tag_id
from exercises k
join exercise_contraindications c on c.exercise_id = k.id
join exercises n on n.slug = 'close_grip_pull_up'
where k.slug = 'pull_up'
  and not exists (
    select 1 from exercise_contraindications x
    where x.exercise_id = n.id and x.contraindication_tag_id = c.contraindication_tag_id);

insert into exercise_blocks (exercise_id, block_type_id)
select n.id, b.block_type_id
from exercises k
join exercise_blocks b on b.exercise_id = k.id
join exercises n on n.slug = 'close_grip_pull_up'
where k.slug = 'pull_up'
  and not exists (
    select 1 from exercise_blocks x where x.exercise_id = n.id and x.block_type_id = b.block_type_id);

insert into exercise_sport_groups (exercise_id, sport_group)
select n.id, g.sport_group
from exercises k
join exercise_sport_groups g on g.exercise_id = k.id
join exercises n on n.slug = 'close_grip_pull_up'
where k.slug = 'pull_up'
  and not exists (
    select 1 from exercise_sport_groups x where x.exercise_id = n.id and x.sport_group = g.sport_group);

commit;
