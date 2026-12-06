-- Neue Übungen aus dem Dreh 06.12. (Karten mit „(neu)").
-- Jede Übung übernimmt die Grundwerte einer Verwandten (source_slug) und überschreibt,
-- was sich unterscheidet. Equipment, Umgebungen und Blöcke stehen pro Übung explizit,
-- Regionen, Kontraindikationen und Sportgruppen kommen von der Verwandten.
--
--   overcoming_isometric_split_squat     ← isometric_mid_thigh_pull (überwindend, Sekunden), Muster split_squat
--   barbell_reverse_lunge                ← reverse_lunge, Langhantel im Rack
--   barbell_reverse_lunge_with_rotation  ← kb_split_squat_rotation, Langhantel im Rack
--   zercher_reverse_lunge_with_rotation  ← kb_split_squat_rotation, Langhantel in der Armbeuge
--   smith_machine_jump_squat             ← jump_squat, an der Multipresse
--
-- Ohne Video/Thumbnail. Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

create temp table new_ex (
  name text, slug text, source_slug text, region_source text,
  body_region text, dominant_region text, movement_pattern text, strength_pattern text,
  laterality text, movement_type text, min_level int, intensity_score int,
  equipment text[], environments text[], blocks text[], descr jsonb
) on commit drop;

insert into new_ex values
  ('Overcoming Isometric Split Squat', 'overcoming_isometric_split_squat', 'isometric_mid_thigh_pull', 'split_squat',
   'quad', null, 'legs', 'knee_dominant', 'unilateral', 'sagittal', 40, 8,
   array['barbell', 'squat_rack'], array['gym'], array['primary', 'secondary'],
   '{"de": "Langhantel im Rack knapp unter den Sicherheitsablagen einhängen. Im Split Squat unter die Stange stellen, das hintere Knie kurz über dem Boden, Stange auf Hüfthöhe greifen. Rumpf fest anspannen, Oberkörper aufrecht. Mit voller Kraft über das vordere Bein nach oben gegen die Ablagen drücken und die Spannung halten, ohne dass sich die Stange bewegt. Danach Seite wechseln.", "en": "Set a barbell in the rack just below the safety pins. Step into a split squat under the bar, back knee just above the floor, and grip the bar at hip height. Brace your core and stay upright. Drive up through your front leg as hard as you can against the pins and hold the tension without the bar moving. Then switch sides."}'),
  ('Barbell Reverse Lunge', 'barbell_reverse_lunge', 'reverse_lunge', 'reverse_lunge',
   'quad', null, 'legs', 'knee_dominant', 'alternating', 'sagittal', 30, 7,
   array['barbell', 'squat_rack'], array['gym'], array['primary', 'secondary'],
   '{"de": "Langhantel wie bei der Kniebeuge auf den oberen Rücken legen und aus dem Rack gehen. Hüftbreit stehen, Rumpf fest. Mit einem Bein einen großen Schritt nach hinten machen und absenken, bis das hintere Knie knapp über dem Boden ist. Über die Ferse des vorderen Fußes zurück in den Stand drücken und die Seite wechseln.", "en": "Place the barbell on your upper back as for a back squat and step out of the rack. Stand hip-width apart and brace your core. Take a big step back with one leg and lower until your back knee is just above the floor. Drive through your front heel back to standing and switch sides."}'),
  ('Barbell Reverse Lunge with Rotation', 'barbell_reverse_lunge_with_rotation', 'kb_split_squat_rotation', 'kb_split_squat_rotation',
   'quad', null, 'legs', 'knee_dominant', 'alternating', 'transverse', 40, 6,
   array['barbell', 'squat_rack'], array['gym'], array['secondary', 'accessory'],
   '{"de": "Leichte Langhantel auf den oberen Rücken legen. Einen großen Schritt nach hinten machen und absenken. Unten den Oberkörper kontrolliert zur Seite des vorderen Beins drehen, die Hüfte bleibt nach vorne ausgerichtet. Zurück zur Mitte drehen, in den Stand drücken und die Seite wechseln.", "en": "Place a light barbell on your upper back. Take a big step back and lower down. At the bottom, rotate your torso under control towards your front leg while your hips stay facing forward. Rotate back to the middle, drive up to standing and switch sides."}'),
  ('Zercher Reverse Lunge with Rotation', 'zercher_reverse_lunge_with_rotation', 'kb_split_squat_rotation', 'kb_split_squat_rotation',
   'quad', null, 'legs', 'knee_dominant', 'alternating', 'transverse', 45, 6,
   array['barbell', 'squat_rack'], array['gym'], array['secondary', 'accessory'],
   '{"de": "Leichte Langhantel in die Armbeugen legen, Hände vor der Brust, Ellbogen nach vorne. Einen großen Schritt nach hinten machen und absenken. Unten den Oberkörper kontrolliert zur Seite des vorderen Beins drehen, die Hüfte bleibt nach vorne ausgerichtet. Zurück zur Mitte drehen, in den Stand drücken und die Seite wechseln.", "en": "Cradle a light barbell in the crook of your elbows, hands in front of your chest, elbows forward. Take a big step back and lower down. At the bottom, rotate your torso under control towards your front leg while your hips stay facing forward. Rotate back to the middle, drive up to standing and switch sides."}'),
  ('Smith Machine Jump Squat', 'smith_machine_jump_squat', 'jump_squat', 'jump_squat',
   'quad', null, 'plyometric', null, 'bilateral', 'sagittal', 30, 7,
   array['machines'], array['gym'], array['primary', 'secondary'],
   '{"de": "Stange der Multipresse mit leichtem Gewicht auf den oberen Rücken legen und ausklinken. Hüftbreit stehen. Schnell in eine Viertel- bis halbe Kniebeuge gehen und sofort explosiv nach oben springen, die Stange bleibt fest auf dem Rücken. Weich über den Vorfuß landen und direkt in die nächste Wiederholung übergehen.", "en": "Load the Smith machine bar lightly, place it on your upper back and unrack it. Stand hip-width apart. Dip quickly into a quarter to half squat and jump up explosively, keeping the bar tight on your back. Land softly through the balls of your feet and flow straight into the next rep."}');

insert into exercises (name, slug, category_id, body_region, dominant_region, movement_pattern, strength_pattern,
  covered_patterns, core_type, min_level, max_level, intensity_score, exercise_type, mobility_type,
  measurement_type, laterality, movement_type, is_explosive, isometric_type, plyo_type, is_sport_specific,
  image_group, description, description_i18n)
select v.name, v.slug, k.category_id, v.body_region::body_region, v.dominant_region::body_region,
  v.movement_pattern::movement_pattern, v.strength_pattern::strength_pattern,
  k.covered_patterns, k.core_type, v.min_level, k.max_level, v.intensity_score, k.exercise_type, k.mobility_type,
  k.measurement_type, v.laterality::laterality, v.movement_type::movement_type, k.is_explosive, k.isometric_type,
  k.plyo_type, k.is_sport_specific, k.image_group, v.descr ->> 'en', v.descr
from new_ex v
join exercises k on k.slug = v.source_slug
where not exists (select 1 from exercises e where e.slug = v.slug);

insert into exercise_equipments (exercise_id, equipment_id)
select n.id, q.id
from new_ex v
join exercises n on n.slug = v.slug
join equipments q on q.slug = any (v.equipment)
where not exists (select 1 from exercise_equipments y where y.exercise_id = n.id and y.equipment_id = q.id);

insert into exercise_environments (exercise_id, environment_id)
select n.id, en.id
from new_ex v
join exercises n on n.slug = v.slug
join environments en on en.slug = any (v.environments)
where not exists (select 1 from exercise_environments y where y.exercise_id = n.id and y.environment_id = en.id);

insert into exercise_blocks (exercise_id, block_type_id)
select n.id, bt.id
from new_ex v
join exercises n on n.slug = v.slug
join block_types bt on bt.slug = any (v.blocks)
where not exists (select 1 from exercise_blocks y where y.exercise_id = n.id and y.block_type_id = bt.id);

insert into exercise_regions (exercise_id, region, role)
select n.id, r.region, r.role
from new_ex v
join exercises n on n.slug = v.slug
join exercises k on k.slug = v.region_source
join exercise_regions r on r.exercise_id = k.id
where not exists (select 1 from exercise_regions x where x.exercise_id = n.id and x.region = r.region);

insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select n.id, c.contraindication_tag_id
from new_ex v
join exercises n on n.slug = v.slug
join exercises k on k.slug = v.region_source
join exercise_contraindications c on c.exercise_id = k.id
where not exists (
  select 1 from exercise_contraindications x
  where x.exercise_id = n.id and x.contraindication_tag_id = c.contraindication_tag_id);

insert into exercise_sport_groups (exercise_id, sport_group)
select n.id, g.sport_group
from new_ex v
join exercises n on n.slug = v.slug
join exercises k on k.slug = v.region_source
join exercise_sport_groups g on g.exercise_id = k.id
where not exists (select 1 from exercise_sport_groups x where x.exercise_id = n.id and x.sport_group = g.sport_group);

commit;
