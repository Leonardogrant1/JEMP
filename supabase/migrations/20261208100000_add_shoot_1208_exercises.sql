-- Dreh 08.12. (Warm-up, Cool-down & Lücken):
--   neu: seated_straight_leg_lift_off  — sitzend an der Wand, gestrecktes Bein anheben (Kopie von hip_flexion_lift_off)
--   neu: standing_knee_hug             — stehend Knie zur Brust ziehen und halten (Kopie von standing_quad_stretch,
--                                        Region Gesäß statt Quad, Hüfte sekundär)
--   Beschreibungen an die Clips angepasst: hip_flexion_lift_off (Halbknien an der Wand statt Box),
--   kneeling_lat_stretch (Ellbogen auf Box/Bank), box_breathing (konkreter Ablauf statt Fachsprache).
--
-- Ohne Video/Thumbnail. Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

create temp table new_ex (slug text, src text, name text, body_region text, descr jsonb) on commit drop;

insert into new_ex values
  ('seated_straight_leg_lift_off', 'hip_flexion_lift_off', 'Seated Straight-Leg Lift-Off', null,
   '{"de": "Aufrecht mit dem Rücken an der Wand sitzen, beide Beine gestreckt, Hände neben den Oberschenkeln. Ein Bein gestreckt ein paar Zentimeter vom Boden heben, das Knie bleibt durchgedrückt und der Oberkörper lehnt sich nicht nach hinten. Kurz halten, langsam absenken. Erst alle Wiederholungen auf einer Seite. Kräftigt die Hüftbeuger in der verkürzten Position und verbessert die aktive Hüftbeweglichkeit.", "en": "Sit tall with your back against a wall, both legs straight, hands next to your thighs. Lift one straight leg a few centimeters off the floor, keeping the knee locked and without leaning back. Hold briefly, lower slowly. Finish all reps on one side first. Strengthens the hip flexors in their shortened position and improves active hip mobility."}'),
  ('standing_knee_hug', 'standing_quad_stretch', 'Standing Knee Hug', 'glute',
   '{"de": "Aufrecht auf einem Bein stehen und das andere Knie mit beiden Händen zur Brust ziehen. Standbein gestreckt, Oberkörper aufrecht, den Rücken nicht rund machen. Halten und ruhig atmen, dann die Seite wechseln. Dehnt Gesäß und hintere Hüfte und schult nebenbei das Gleichgewicht.", "en": "Stand tall on one leg and pull the other knee to your chest with both hands. Keep the standing leg straight and your torso upright, don''t round your back. Hold and breathe calmly, then switch sides. Stretches the glutes and back of the hip while training your balance."}');

insert into exercises (name, slug, category_id, body_region, dominant_region, movement_pattern, strength_pattern,
  covered_patterns, core_type, min_level, max_level, intensity_score, exercise_type, mobility_type,
  measurement_type, laterality, movement_type, is_explosive, isometric_type, plyo_type, plyo_slot, plyo_direction,
  sprint_type, is_sport_specific, image_group, family, dosing_override, description, description_i18n)
select n.name, n.slug, k.category_id, coalesce(n.body_region::body_region, k.body_region), k.dominant_region, k.movement_pattern,
  k.strength_pattern, k.covered_patterns, k.core_type, k.min_level, k.max_level, k.intensity_score, k.exercise_type,
  k.mobility_type, k.measurement_type, k.laterality, k.movement_type, k.is_explosive, k.isometric_type, k.plyo_type,
  k.plyo_slot, k.plyo_direction, k.sprint_type, k.is_sport_specific, k.image_group, k.family, k.dosing_override,
  n.descr ->> 'en', n.descr
from new_ex n
join exercises k on k.slug = n.src
where not exists (select 1 from exercises e where e.slug = n.slug);

-- Blöcke, Umgebungen, Equipment, Kontraindikationen und Sportgruppen der Vorlage
insert into exercise_blocks (exercise_id, block_type_id)
select e.id, b.block_type_id
from new_ex n
join exercises e on e.slug = n.slug
join exercises k on k.slug = n.src
join exercise_blocks b on b.exercise_id = k.id
where not exists (select 1 from exercise_blocks y where y.exercise_id = e.id and y.block_type_id = b.block_type_id);

insert into exercise_environments (exercise_id, environment_id)
select e.id, x.environment_id
from new_ex n
join exercises e on e.slug = n.slug
join exercises k on k.slug = n.src
join exercise_environments x on x.exercise_id = k.id
where not exists (
  select 1 from exercise_environments y where y.exercise_id = e.id and y.environment_id = x.environment_id);

insert into exercise_equipments (exercise_id, equipment_id)
select e.id, q.equipment_id
from new_ex n
join exercises e on e.slug = n.slug
join exercises k on k.slug = n.src
join exercise_equipments q on q.exercise_id = k.id
where not exists (select 1 from exercise_equipments y where y.exercise_id = e.id and y.equipment_id = q.equipment_id);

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

-- Regionen: Lift-Off wie die Vorlage, Knee Hug Gesäß primär + Hüfte sekundär
insert into exercise_regions (exercise_id, region, role)
select e.id, r.region, r.role
from exercises e
join exercises k on k.slug = 'hip_flexion_lift_off'
join exercise_regions r on r.exercise_id = k.id
where e.slug = 'seated_straight_leg_lift_off'
  and not exists (select 1 from exercise_regions x where x.exercise_id = e.id and x.region = r.region);

insert into exercise_regions (exercise_id, region, role)
select e.id, v.region, v.role
from exercises e
cross join (values ('glute'::body_region, 'primary'::exercise_region_role), ('hip'::body_region, 'secondary'::exercise_region_role)) as v(region, role)
where e.slug = 'standing_knee_hug'
  and not exists (select 1 from exercise_regions x where x.exercise_id = e.id and x.region = v.region);

-- Beschreibungen an die Clips vom 08.12. angepasst
update exercises
set description = d.descr ->> 'en', description_i18n = d.descr, updated_at = now()
from (values
  ('hip_flexion_lift_off',
   '{"de": "Im Halbkniestand, Hände an der Wand, Oberkörper aufrecht. Den vorderen Fuß aktiv ein paar Zentimeter vom Boden heben, nur aus der Hüfte, ohne dich nach hinten zu lehnen. Kurz halten, absenken. Kräftigt die Hüftbeuger im End-Bereich und verbessert die aktive Hüftbeweglichkeit.", "en": "Half-kneel facing a wall, hands on the wall, torso upright. Actively lift the front foot a few centimeters off the floor using only your hip, without leaning back. Hold briefly, lower. Strengthens the hip flexors at end range and improves active hip mobility."}'::jsonb),
  ('kneeling_lat_stretch',
   '{"de": "Vor einer Box, Bank oder einem Stuhl knien, Ellbogen auf der Kante ablegen, Hände hinter dem Kopf. Hüfte nach hinten schieben und die Brust Richtung Boden sinken lassen, bis du die Dehnung seitlich im Rücken spürst. Halten und ruhig atmen. Dehnt Lat und oberen Rücken.", "en": "Kneel in front of a box, bench or chair, rest your elbows on the edge and clasp your hands behind your head. Push your hips back and let your chest sink toward the floor until you feel the stretch along the sides of your back. Hold and breathe calmly. Stretches the lats and upper back."}'::jsonb),
  ('box_breathing',
   '{"de": "Aufrecht und entspannt sitzen. 4 Sekunden durch die Nase einatmen, 4 Sekunden die Luft anhalten, 4 Sekunden langsam ausatmen, 4 Sekunden halten. Dann von vorn. Beruhigt Puls und Kopf vor dem Training, vor einem Wettkampf oder danach.", "en": "Sit upright and relaxed. Breathe in through your nose for 4 seconds, hold for 4 seconds, breathe out slowly for 4 seconds, hold for 4 seconds. Then repeat. Calms your heart rate and mind before training, before competition or afterwards."}'::jsonb)
) as d(slug, descr)
where exercises.slug = d.slug
  and exercises.description_i18n is distinct from d.descr;

commit;
