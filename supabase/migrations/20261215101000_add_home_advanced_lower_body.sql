-- Fortgeschrittene Unterkörper-Kraft ohne Geräte (Leonardo 15.12.): Wer zu Hause ohne Equipment
-- trainiert, hatte ab Level 60 nur Pistol Squat + Split Squat Rotation als Squat-Muster.
--   neu: shrimp_squat                       — einbeinig, hinterer Fuß in der Hand (Kopie von pistol_squat)
--   neu: bodyweight_bulgarian_split_squat   — hinterer Fuß auf Stuhl/Sofa (Kopie von bulgarian_split_squat)
--   neu: step_up                            — auf Stuhl/Treppe/Bank (Kopie von lateral_step_up)
--   neu: bodyweight_single_leg_rdl          — einbeiniges Hüftbeugen ohne Last (Kopie von sl_romanian_deadlift)
--   neu: tempo_split_squat                  — 3 s runter, 1 s Pause unten (Kopie von split_squat)
-- Skater Squat bewusst nicht angelegt: zu nah am Shrimp Squat.
-- Alle im Kraftblock (secondary, Shrimp auch primary), Muster explizit. Ohne Video/Thumbnail,
-- Shrimp Squat mit YouTube-Link. Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

create temp table new_ex (slug text, src text, name text, min_level int, intensity int, pattern text,
  blocks text[], youtube text, descr jsonb) on commit drop;

insert into new_ex values
  ('shrimp_squat', 'pistol_squat', 'Shrimp Squat', 50, 7, 'knee_dominant', array['primary', 'secondary'],
   'https://www.youtube.com/watch?v=_K3mchRTtqM',
   '{"de": "Auf einem Bein stehen, den Fuß des anderen Beins hinter dem Körper mit der Hand greifen. Kontrolliert absenken, bis das hintere Knie den Boden berührt, der Oberkörper neigt sich leicht nach vorn. Über die ganze Fußsohle des Standbeins hochdrücken. Einbeinige Kraft und Kniekontrolle ohne Gewicht.", "en": "Stand on one leg and grab the foot of the other leg behind you with your hand. Lower under control until the back knee touches the floor, leaning the torso slightly forward. Drive up through the whole foot of the standing leg. Single-leg strength and knee control without weights."}'),
  ('bodyweight_bulgarian_split_squat', 'bulgarian_split_squat', 'Bodyweight Bulgarian Split Squat', 15, 5, 'knee_dominant', array['secondary'],
   null,
   '{"de": "Hinterer Fuß mit dem Spann auf einem Stuhl, Sofa oder einer Bank, vorderer Fuß gut einen Schritt davor. Senkrecht absenken, bis der vordere Oberschenkel etwa waagerecht ist, das vordere Knie zeigt über die Zehen. Über die vordere Ferse hochdrücken. Fordert Bein und Gesäß einbeinig, ganz ohne Gewichte.", "en": "Back foot laces-down on a chair, sofa or bench, front foot a good step ahead. Lower straight down until the front thigh is roughly parallel, front knee tracking over the toes. Drive up through the front heel. Works the legs and glutes one side at a time, no weights needed."}'),
  ('step_up', 'lateral_step_up', 'Step-Up', 5, 4, 'knee_dominant', array['secondary'],
   null,
   '{"de": "Einen Fuß komplett auf einen stabilen Stuhl, eine Treppenstufe oder Bank stellen. Nur mit dem oberen Bein hochdrücken, bis du aufrecht stehst — das untere Bein schiebt nicht mit. Kontrolliert wieder absenken. Je höher die Stufe, desto schwerer.", "en": "Place one foot fully on a sturdy chair, stair or bench. Drive up with the top leg only until you stand tall — the bottom leg does not push. Lower back down under control. The higher the step, the harder it gets."}'),
  ('bodyweight_single_leg_rdl', 'sl_romanian_deadlift', 'Bodyweight Single-Leg RDL', 10, 4, 'hinge', array['secondary'],
   null,
   '{"de": "Auf einem Bein stehen, Knie leicht gebeugt. Die Hüfte nach hinten schieben und den Oberkörper nach vorn neigen, während das freie Bein gestreckt nach hinten geht, bis Oberkörper und Bein fast waagerecht sind. Rücken gerade, Hüfte bleibt parallel zum Boden. Über das Gesäß zurück in den Stand. Kräftigt hintere Oberschenkel und Gesäß und schult das Gleichgewicht.", "en": "Stand on one leg with a soft knee. Push the hips back and tip the torso forward while the free leg reaches straight back, until torso and leg are almost horizontal. Keep the back flat and the hips square to the floor. Squeeze the glutes to return to standing. Strengthens the hamstrings and glutes and trains balance."}'),
  ('tempo_split_squat', 'split_squat', 'Tempo Split Squat', 25, 5, 'knee_dominant', array['secondary'],
   null,
   '{"de": "Schrittstellung, Oberkörper aufrecht. 3 Sekunden langsam absenken, bis das hintere Knie knapp über dem Boden ist, unten 1 Sekunde halten, dann kraftvoll hochdrücken. Das langsame Tempo macht die Übung ohne Gewicht deutlich schwerer.", "en": "Split stance, torso upright. Lower slowly for 3 seconds until the back knee hovers just above the floor, hold for 1 second at the bottom, then drive up powerfully. The slow tempo makes it much harder without any weight."}');

insert into exercises (name, slug, category_id, body_region, dominant_region, movement_pattern, strength_pattern,
  covered_patterns, core_type, min_level, max_level, intensity_score, exercise_type, mobility_type,
  measurement_type, laterality, movement_type, is_explosive, isometric_type, plyo_type, plyo_slot, plyo_direction,
  sprint_type, is_sport_specific, image_group, family, dosing_override, youtube_url, description, description_i18n)
select n.name, n.slug, k.category_id, k.body_region, k.dominant_region, k.movement_pattern, n.pattern::strength_pattern,
  k.covered_patterns, k.core_type, n.min_level, 100, n.intensity, k.exercise_type, k.mobility_type,
  k.measurement_type, k.laterality, k.movement_type, k.is_explosive, k.isometric_type, k.plyo_type, k.plyo_slot,
  k.plyo_direction, k.sprint_type, k.is_sport_specific, k.image_group, k.family, k.dosing_override,
  n.youtube, n.descr ->> 'en', n.descr
from new_ex n
join exercises k on k.slug = n.src
where not exists (select 1 from exercises e where e.slug = n.slug);

-- Vorlage sl_romanian_deadlift steht auf reps_or_duration — einbeiniges RDL wird gezählt
update exercises set measurement_type = 'reps'
where slug = 'bodyweight_single_leg_rdl' and measurement_type is distinct from 'reps';

-- Ohne Gerät (Stuhl/Treppe zählt als Haushalt), überall machbar
insert into exercise_environments (exercise_id, environment_id)
select e.id, v.id
from new_ex n
join exercises e on e.slug = n.slug
join environments v on v.slug in ('gym', 'home', 'outdoor')
where not exists (select 1 from exercise_environments y where y.exercise_id = e.id and y.environment_id = v.id);

insert into exercise_blocks (exercise_id, block_type_id)
select e.id, bt.id
from new_ex n
join exercises e on e.slug = n.slug
join block_types bt on bt.slug = any(n.blocks)
where not exists (select 1 from exercise_blocks y where y.exercise_id = e.id and y.block_type_id = bt.id);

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

commit;
