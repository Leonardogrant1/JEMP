-- Neue Übung (Leonardo 14.12., gedreht in 1214.mp4): sled_rope_pull — Schlitten am Seil
-- Hand über Hand heranziehen, Stand bleibt fest. Abgrenzung zu sled_pull (rückwärts gehen,
-- Arme gestreckt, Beinübung): hier arbeiten Rücken, Arme und Griff. Kopie von
-- landmine_t_bar_row (stehendes horizontales Ziehen), gemessen über Strecke, wechselseitig.
--
-- Ohne Video/Thumbnail. Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

create temp table new_ex (slug text, src text, name text, min_level int, intensity int, equipment text[],
  environments text[], descr jsonb) on commit drop;

insert into new_ex values
  ('sled_rope_pull', 'landmine_t_bar_row', 'Sled Rope Pull', 15, 6, array['sled'], array['gym'],
   '{"de": "Schlitten mit Seil oder Griffen vor dir, Abstand so, dass das Seil gespannt ist. Athletischer Stand, Knie leicht gebeugt, Rücken gerade. Den Schlitten explosiv zur Hüfte rudern, Ellbogen eng am Körper, Schulterblätter zusammen. Arme wieder strecken, zurückgehen, bis das Seil gespannt ist, und wiederholen. Trainiert Rücken, Arme und Griffkraft.", "en": "Sled in front of you with a rope or handles, standing far enough back that the rope is taut. Athletic stance, knees slightly bent, back straight. Row the sled explosively toward your hips, elbows close to your body, squeeze your shoulder blades. Extend your arms, step back until the rope is taut again and repeat. Trains back, arms and grip strength."}');

insert into exercises (name, slug, category_id, body_region, dominant_region, movement_pattern, strength_pattern,
  covered_patterns, core_type, min_level, max_level, intensity_score, exercise_type, mobility_type,
  measurement_type, laterality, movement_type, is_explosive, isometric_type, plyo_type, plyo_slot, plyo_direction,
  sprint_type, is_sport_specific, image_group, family, dosing_override, description, description_i18n)
select n.name, n.slug, k.category_id, k.body_region, k.dominant_region, k.movement_pattern, k.strength_pattern,
  k.covered_patterns, k.core_type, n.min_level, k.max_level, n.intensity, k.exercise_type, k.mobility_type,
  k.measurement_type, k.laterality, k.movement_type, k.is_explosive, k.isometric_type, k.plyo_type, k.plyo_slot,
  k.plyo_direction, k.sprint_type, k.is_sport_specific, k.image_group, k.family, k.dosing_override,
  n.descr ->> 'en', n.descr
from new_ex n
join exercises k on k.slug = n.src
where not exists (select 1 from exercises e where e.slug = n.slug);

insert into exercise_equipments (exercise_id, equipment_id)
select e.id, q.id
from new_ex n
join exercises e on e.slug = n.slug
join equipments q on q.slug = any(n.equipment)
where not exists (select 1 from exercise_equipments y where y.exercise_id = e.id and y.equipment_id = q.id);

insert into exercise_environments (exercise_id, environment_id)
select e.id, v.id
from new_ex n
join exercises e on e.slug = n.slug
join environments v on v.slug = any(n.environments)
where not exists (select 1 from exercise_environments y where y.exercise_id = e.id and y.environment_id = v.id);

-- Blöcke, Regionen, Kontraindikationen und Sportgruppen der Vorlage
insert into exercise_blocks (exercise_id, block_type_id)
select e.id, b.block_type_id
from new_ex n
join exercises e on e.slug = n.slug
join exercises k on k.slug = n.src
join exercise_blocks b on b.exercise_id = k.id
where not exists (select 1 from exercise_blocks y where y.exercise_id = e.id and y.block_type_id = b.block_type_id);

insert into exercise_regions (exercise_id, region, role)
select e.id, r.region, r.role
from new_ex n
join exercises e on e.slug = n.slug
join exercises k on k.slug = n.src
join exercise_regions r on r.exercise_id = k.id
where not exists (select 1 from exercise_regions x where x.exercise_id = e.id and x.region = r.region);

insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select e.id, c.contraindication_tag_id
from new_ex n
join exercises e on e.slug = n.slug
join exercises k on k.slug = n.src
join exercise_contraindications c on c.exercise_id = k.id
where not exists (
  select 1 from exercise_contraindications x
  where x.exercise_id = e.id and x.contraindication_tag_id = c.contraindication_tag_id);

insert into exercise_sport_groups (exercise_id, sport_group)
select e.id, g.sport_group
from new_ex n
join exercises e on e.slug = n.slug
join exercises k on k.slug = n.src
join exercise_sport_groups g on g.exercise_id = k.id
where not exists (
  select 1 from exercise_sport_groups x where x.exercise_id = e.id and x.sport_group = g.sport_group);

-- Hand über Hand über eine Strecke, nicht in Wiederholungen
update exercises set measurement_type = 'distance', laterality = 'alternating'
where slug = 'sled_rope_pull'
  and (measurement_type is distinct from 'distance' or laterality is distinct from 'alternating');

commit;
