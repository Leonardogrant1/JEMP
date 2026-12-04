-- Dreh 04.12.: drei neue Übungen (Karten im Rohvideo mit „(neu)" markiert,
-- Clips im Medienpool). Jede übernimmt die Eigenschaften ihrer nächsten
-- Verwandten und weicht nur dort ab, wo die Ausführung es verlangt.
--
-- Eigene Festlegungen (bitte prüfen):
--   - lunge_with_twist (von deep_lunge_rotation): stehender Ausfallschritt im
--     Wechsel statt tiefer Bodenposition, darum alternating und ab Level 1,
--     Intensität 3.
--   - kettlebell_tibialis_raise (von tibialis_raise): beladen und einbeinig,
--     darum reps, unilateral, Intensität 5, ab Level 20, nur accessory (kein
--     Warm-up), nur Gym. Equipment Kettlebell + Bank.
--   - push_up_renegade_row (von renegade_row): Liegestütz vor jedem Ruderpaar,
--     deckt darum zusätzlich push_horizontal ab; ab Level 65.
--
-- Ohne Video/Thumbnail. Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

insert into exercises (name, slug, category_id, body_region, dominant_region, movement_pattern, strength_pattern,
  covered_patterns, core_type, min_level, max_level, intensity_score, exercise_type, mobility_type,
  measurement_type, laterality, movement_type, is_explosive, is_sport_specific, image_group,
  description, description_i18n)
select v.name, v.slug, k.category_id, k.body_region, k.dominant_region, k.movement_pattern, k.strength_pattern,
  coalesce(v.covered_patterns::strength_pattern[], k.covered_patterns), k.core_type,
  v.min_level, k.max_level, v.intensity_score, k.exercise_type, k.mobility_type,
  v.measurement_type, v.laterality::laterality, k.movement_type, k.is_explosive, k.is_sport_specific, k.image_group,
  v.descr::jsonb ->> 'en', v.descr::jsonb
from (values
  ('Lunge with Twist', 'lunge_with_twist', 'deep_lunge_rotation', 1, 3, 'reps_or_duration', 'alternating', null,
   '{"de": "Aufrecht stehen, Hände vor der Brust zusammen. Einen großen Schritt nach vorn in den Ausfallschritt, das hintere Knie knapp über dem Boden. Unten den Oberkörper über das vordere Bein drehen, Hüfte und Knie bleiben nach vorn gerichtet. Zurück zur Mitte drehen, hochdrücken und die Seite wechseln. Wärmt Hüfte, Beine und Brustwirbelsäule auf.", "en": "Stand tall with your hands together in front of your chest. Take a big step forward into a lunge, back knee just above the floor. At the bottom, rotate your torso over the front leg while hips and knee keep pointing forward. Rotate back to centre, push up and switch sides. Warms up hips, legs and upper back."}'),
  ('Kettlebell Tibialis Raise', 'kettlebell_tibialis_raise', 'tibialis_raise', 20, 5, 'reps', 'unilateral', null,
   '{"de": "Auf eine Bank setzen, ein Bein gestreckt auflegen, sodass der Fuß über das Bankende ragt. Eine leichte Kettlebell mit dem Griff über den Fußrücken hängen. Die Fußspitze so weit wie möglich zum Schienbein ziehen, oben kurz halten, langsam ablassen. Das Bein bleibt ruhig liegen — die Bewegung kommt nur aus dem Sprunggelenk. Dann Seite wechseln.", "en": "Sit on a bench with one leg straight along it so the foot hangs over the end. Hang a light kettlebell by its handle over the top of your foot. Pull your toes as far towards your shin as you can, pause at the top, lower slowly. Keep the leg still on the bench — the movement comes from the ankle only. Then switch sides."}'),
  ('Push-Up Renegade Row', 'push_up_renegade_row', 'renegade_row', 65, 7, 'reps_or_duration', 'alternating',
   '{pull_horizontal,push_horizontal}',
   '{"de": "Liegestützposition auf zwei Kurzhanteln, Füße etwas weiter als hüftbreit. Einen Liegestütz machen, dann oben erst die eine, dann die andere Hantel zur Hüfte rudern. Hüfte und Schultern bleiben parallel zum Boden — nicht aufdrehen. Das ist eine Wiederholung.", "en": "Push-up position on two dumbbells, feet slightly wider than hip-width. Do one push-up, then at the top row one dumbbell to your hip, then the other. Keep hips and shoulders square to the floor — do not rotate open. That is one rep."}')
) as v(name, slug, source_slug, min_level, intensity_score, measurement_type, laterality, covered_patterns, descr)
join exercises k on k.slug = v.source_slug
where not exists (select 1 from exercises e where e.slug = v.slug);

insert into exercise_equipments (exercise_id, equipment_id)
select e.id, eq.id
from (values
  ('kettlebell_tibialis_raise', 'kettlebell'), ('kettlebell_tibialis_raise', 'bench'),
  ('push_up_renegade_row', 'dumbbell')
) as v(exercise_slug, equipment_slug)
join exercises e on e.slug = v.exercise_slug
join equipments eq on eq.slug = v.equipment_slug
where not exists (
  select 1 from exercise_equipments ee where ee.exercise_id = e.id and ee.equipment_id = eq.id
);

-- Umgebungen: wie die Verwandte; die Kettlebell-Variante braucht die Bank und läuft nur im Gym
insert into exercise_environments (exercise_id, environment_id)
select n.id, x.environment_id
from (values
  ('lunge_with_twist', 'deep_lunge_rotation'),
  ('push_up_renegade_row', 'renegade_row')
) as v(slug, source_slug)
join exercises n on n.slug = v.slug
join exercises k on k.slug = v.source_slug
join exercise_environments x on x.exercise_id = k.id
where not exists (
  select 1 from exercise_environments y where y.exercise_id = n.id and y.environment_id = x.environment_id);

insert into exercise_environments (exercise_id, environment_id)
select e.id, env.id
from exercises e
join environments env on env.slug = 'gym'
where e.slug = 'kettlebell_tibialis_raise'
  and not exists (
    select 1 from exercise_environments y where y.exercise_id = e.id and y.environment_id = env.id);

-- Blöcke: wie die Verwandte; die beladene Tibialis-Variante nur als Ergänzung
insert into exercise_blocks (exercise_id, block_type_id)
select n.id, b.block_type_id
from (values
  ('lunge_with_twist', 'deep_lunge_rotation'),
  ('push_up_renegade_row', 'renegade_row')
) as v(slug, source_slug)
join exercises n on n.slug = v.slug
join exercises k on k.slug = v.source_slug
join exercise_blocks b on b.exercise_id = k.id
where not exists (
  select 1 from exercise_blocks x where x.exercise_id = n.id and x.block_type_id = b.block_type_id);

insert into exercise_blocks (exercise_id, block_type_id)
select e.id, bt.id
from exercises e
join block_types bt on bt.slug = 'accessory'
where e.slug = 'kettlebell_tibialis_raise'
  and not exists (
    select 1 from exercise_blocks x where x.exercise_id = e.id and x.block_type_id = bt.id);

-- Regionen, Kontraindikationen und Sportgruppen von der Verwandten übernehmen
insert into exercise_regions (exercise_id, region, role)
select n.id, r.region, r.role
from (values
  ('lunge_with_twist', 'deep_lunge_rotation'),
  ('kettlebell_tibialis_raise', 'tibialis_raise'),
  ('push_up_renegade_row', 'renegade_row')
) as v(slug, source_slug)
join exercises n on n.slug = v.slug
join exercises k on k.slug = v.source_slug
join exercise_regions r on r.exercise_id = k.id
where not exists (select 1 from exercise_regions x where x.exercise_id = n.id and x.region = r.region);

insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select n.id, c.contraindication_tag_id
from (values
  ('lunge_with_twist', 'deep_lunge_rotation'),
  ('kettlebell_tibialis_raise', 'tibialis_raise'),
  ('push_up_renegade_row', 'renegade_row')
) as v(slug, source_slug)
join exercises n on n.slug = v.slug
join exercises k on k.slug = v.source_slug
join exercise_contraindications c on c.exercise_id = k.id
where not exists (
  select 1 from exercise_contraindications x
  where x.exercise_id = n.id and x.contraindication_tag_id = c.contraindication_tag_id);

insert into exercise_sport_groups (exercise_id, sport_group)
select n.id, g.sport_group
from (values
  ('lunge_with_twist', 'deep_lunge_rotation'),
  ('kettlebell_tibialis_raise', 'tibialis_raise'),
  ('push_up_renegade_row', 'renegade_row')
) as v(slug, source_slug)
join exercises n on n.slug = v.slug
join exercises k on k.slug = v.source_slug
join exercise_sport_groups g on g.exercise_id = k.id
where not exists (
  select 1 from exercise_sport_groups x where x.exercise_id = n.id and x.sport_group = g.sport_group);

commit;
