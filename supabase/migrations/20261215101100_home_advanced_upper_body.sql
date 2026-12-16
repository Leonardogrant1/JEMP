-- Oberkörper für Fortgeschrittene zu Hause (Leonardo 15.12.): ab Level 60 gab es ohne Gym keine
-- Rudern-Übung, ohne Klimmzugstange gar keinen vertikalen Zug, über Kopf nur den Pike Push-up.
--
-- 1) Band-Kraftübungen nur noch außerhalb des Gyms: im Gym-Kraftblock ergeben sie keinen Sinn,
--    zu Hause sind sie mit starkem Band auch für Fortgeschrittene tauglich → Rows bis Level 100.
--    (Zu Hause MIT Hanteln kommen sie weiter infrage — dafür braucht es eine Architektur-Lösung.)
--    Bodyweight-Rows bis Level 70, bis es die schwereren Varianten als Video gibt.
-- 2) neu (ohne Video/Thumbnail):
--    feet_elevated_inverted_row   — Füße erhöht (Kopie von table_inverted_row)
--    single_arm_towel_door_row    — einarmig am Handtuch in der Tür (Kopie von towel_door_row)
--    banded_lat_pulldown          — Band über Tür/Rahmen, kniend (Kopie von lat_pulldown)
--    elevated_pike_push_up        — Füße auf Stuhl/Bank (Kopie von pike_push_up)
--    wall_handstand_push_up       — Kopfstand-Liegestütz an der Wand (Kopie von pike_push_up)
--    wall_handstand_hold          — Handstand an der Wand halten (Kopie von pike_push_up)
--    bodyweight_triceps_extension — Hände an Tischkante/Stange (Kopie von overhead_dumbbell_triceps_extension)
-- 3) Dosierung: wall_handstand_hold ist eine Halteübung im Oberkörper-Kraftblock → Regel
--    upper_strength/isometric_yielding (gab es bisher nicht).

begin;
set local lock_timeout = '5s';

-- 1) Band-Kraftübungen raus aus dem Gym, Level-Deckel anheben
delete from exercise_environments x
using exercises e, environments v
where x.exercise_id = e.id and x.environment_id = v.id and v.slug = 'gym'
  and e.slug in ('banded_row', 'banded_bent_over_row', 'banded_chest_press', 'banded_chest_press_floor',
                 'banded_overhead_press', 'banded_romanian_deadlift');

update exercises set max_level = 100, updated_at = now()
where slug in ('banded_row', 'banded_bent_over_row') and max_level < 100;

update exercises set max_level = 70, updated_at = now()
where slug in ('table_inverted_row', 'towel_door_row') and max_level < 70;

update exercises set updated_at = now()
where slug in ('banded_chest_press', 'banded_chest_press_floor', 'banded_overhead_press', 'banded_romanian_deadlift');

-- 2) Neue Übungen
create temp table new_ex (slug text, src text, name text, min_level int, intensity int, pattern text,
  measurement text, isometric text, equipment text[], environments text[], blocks text[], descr jsonb) on commit drop;

insert into new_ex values
  ('feet_elevated_inverted_row', 'table_inverted_row', 'Feet-Elevated Inverted Row', 40, 6, 'pull_horizontal', 'reps', null,
   array[]::text[], array['gym', 'home', 'outdoor'], array['primary', 'secondary'],
   '{"de": "Unter einem stabilen Tisch oder einer tiefen Stange liegen, Griff schulterbreit, die Füße auf einem Stuhl oder einer Bank erhöht. Körper in einer Linie, die Brust zur Kante ziehen, Schulterblätter zusammen, kontrolliert ablassen. Durch die erhöhten Füße trägst du mehr Körpergewicht als bei der normalen Variante.", "en": "Lie under a sturdy table or a low bar, hands shoulder-width, feet raised on a chair or bench. Keep your body in one line, pull your chest to the edge, squeeze the shoulder blades, lower under control. Raising the feet puts more of your bodyweight on your arms than the standard version."}'),
  ('single_arm_towel_door_row', 'towel_door_row', 'Single-Arm Towel Door Row', 40, 5, 'pull_horizontal', 'reps', null,
   array[]::text[], array['home'], array['secondary'],
   '{"de": "Ein Handtuch um beide Türklinken einer fest geschlossenen Tür legen und beide Enden mit einer Hand greifen. Füße nah an der Tür, zurücklehnen, Arm gestreckt. Den Körper mit einem Arm zur Tür ziehen, ohne in der Hüfte einzuknicken oder den Oberkörper zu drehen, langsam zurück. Seite wechseln. Je flacher du stehst, desto schwerer.", "en": "Loop a towel around both handles of a firmly closed door and hold both ends in one hand. Feet close to the door, lean back with a straight arm. Pull yourself to the door with one arm without bending at the hips or twisting, lower slowly. Switch sides. The flatter you lean, the harder it gets."}'),
  ('banded_lat_pulldown', 'lat_pulldown', 'Banded Lat Pulldown', 1, 4, 'pull_vertical', 'reps', null,
   array['resistance_band'], array['home', 'outdoor'], array['secondary'],
   '{"de": "Band oben an einem Türrahmen, einer Stange oder einem Ast befestigen und kniend beide Enden mit gestreckten Armen über dem Kopf greifen. Die Ellbogen nach unten zu den Rippen ziehen, Brust raus, Schulterblätter nach unten. Kontrolliert zurück nach oben. Vertikaler Zug für den breiten Rückenmuskel ohne Klimmzugstange.", "en": "Anchor a band high on a door frame, bar or branch and kneel holding both ends with straight arms overhead. Pull the elbows down to your ribs, chest up, shoulder blades down. Return to the top under control. Vertical pulling for the lats without a pull-up bar."}'),
  ('elevated_pike_push_up', 'pike_push_up', 'Elevated Pike Push-Up', 45, 6, 'push_vertical', 'reps', null,
   array[]::text[], array['gym', 'home', 'outdoor'], array['primary', 'secondary'],
   '{"de": "Füße auf einem Stuhl oder einer Bank, Hände schulterbreit am Boden, die Hüfte hoch, sodass der Oberkörper möglichst senkrecht steht. Den Kopf kontrolliert vor die Hände zum Boden senken, Ellbogen leicht nach hinten, dann kraftvoll hochdrücken. Mehr Schulterlast als beim normalen Pike Push-up.", "en": "Feet on a chair or bench, hands shoulder-width on the floor, hips high so the torso is as vertical as possible. Lower your head under control to the floor just in front of your hands, elbows angled slightly back, then press up powerfully. More shoulder load than the regular pike push-up."}'),
  ('wall_handstand_push_up', 'pike_push_up', 'Wall Handstand Push-Up', 65, 8, 'push_vertical', 'reps', null,
   array[]::text[], array['gym', 'home', 'outdoor'], array['primary', 'secondary'],
   '{"de": "Handstand mit dem Rücken zur Wand, Hände etwas breiter als schulterbreit, etwa eine Handbreit von der Wand. Rumpf fest. Kontrolliert absenken, bis der Kopf sanft den Boden berührt, dann zurück in den Handstand drücken. Wer noch nicht ganz runter kommt, legt ein Kissen unter den Kopf.", "en": "Handstand with your back to the wall, hands slightly wider than shoulder-width, about a hand length from the wall. Brace your core. Lower under control until your head lightly touches the floor, then press back up into the handstand. If you cannot go all the way down yet, put a cushion under your head."}'),
  ('wall_handstand_hold', 'pike_push_up', 'Wall Handstand Hold', 50, 5, 'push_vertical', 'duration', 'yielding',
   array[]::text[], array['gym', 'home', 'outdoor'], array['secondary'],
   '{"de": "Mit den Füßen die Wand hochlaufen, bis du im Handstand mit Bauch zur Wand stehst, Hände schulterbreit nah an der Wand. Arme durchgestreckt, Schultern zu den Ohren schieben, Rumpf und Gesäß fest, Körper in einer Linie. Halten, dann kontrolliert wieder herunterlaufen. Baut Schulterkraft und Stabilität über Kopf auf.", "en": "Walk your feet up the wall until you are in a handstand facing the wall, hands shoulder-width close to the wall. Lock the arms, push the shoulders toward your ears, squeeze core and glutes, body in one line. Hold, then walk back down under control. Builds overhead shoulder strength and stability."}'),
  ('bodyweight_triceps_extension', 'overhead_dumbbell_triceps_extension', 'Bodyweight Triceps Extension', 30, 5, null, 'reps', null,
   array[]::text[], array['gym', 'home', 'outdoor'], array['accessory'],
   '{"de": "Hände schulterbreit an einer stabilen Tischkante oder Stange auf Hüfthöhe, Körper schräg und gestreckt. Nur die Ellbogen beugen und den Kopf unter die Kante sinken lassen, die Oberarme bleiben ruhig. Aus dem Trizeps die Arme wieder strecken. Je flacher der Körper, desto schwerer.", "en": "Hands shoulder-width on the edge of a sturdy table or a bar at hip height, body straight and leaning. Bend only at the elbows and let your head sink below the edge, upper arms stay still. Straighten the arms using your triceps. The lower your body, the harder it gets."}');

insert into exercises (name, slug, category_id, body_region, dominant_region, movement_pattern, strength_pattern,
  covered_patterns, core_type, min_level, max_level, intensity_score, exercise_type, mobility_type,
  measurement_type, laterality, movement_type, is_explosive, isometric_type, plyo_type, plyo_slot, plyo_direction,
  sprint_type, is_sport_specific, image_group, family, dosing_override, description, description_i18n)
select n.name, n.slug, k.category_id, k.body_region, k.dominant_region, k.movement_pattern, n.pattern::strength_pattern,
  k.covered_patterns, k.core_type, n.min_level, 100, n.intensity, k.exercise_type, k.mobility_type,
  n.measurement, k.laterality, k.movement_type, k.is_explosive, n.isometric::isometric_type, k.plyo_type, k.plyo_slot,
  k.plyo_direction, k.sprint_type, k.is_sport_specific, k.image_group, k.family, k.dosing_override,
  n.descr ->> 'en', n.descr
from new_ex n
join exercises k on k.slug = n.src
where not exists (select 1 from exercises e where e.slug = n.slug);

update exercises set laterality = 'unilateral' where slug = 'single_arm_towel_door_row' and laterality <> 'unilateral';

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

-- 3) Dosierung Halteübung im Oberkörper-Kraftblock
insert into dosing_rules (block_type, goal, slot, stufe, unit, sets, seconds, rest_seconds) values
  ('upper_strength', null, 'isometric_yielding', 1, 'seconds', 3, 20, 60),
  ('upper_strength', null, 'isometric_yielding', 2, 'seconds', 3, 30, 60),
  ('upper_strength', null, 'isometric_yielding', 3, 'seconds', 4, 30, 60)
on conflict on constraint dosing_rules_unique do nothing;

commit;
