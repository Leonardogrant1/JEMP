-- Neue Übungen aus dem zweiten Video vom Dreh 08.12. (1208 (1).mp4, ohne Karten):
--   plate_halo_to_press            — Plate Halo plus diagonaler Push mit Rotation (Kopie von plate_halo)
--   barbell_clean_and_press        — Langhantel umsetzen und über Kopf drücken (Kopie von power_clean)
--   rotational_plate_swing_on_plate — auf einer Scheibe stehend, Scheibe diagonal von Hüfte zu Hüfte schwingen
--                                    (Kopie von standing_cable_rotation, Scheibe statt Kabel, wechselseitig)
--   plate_swing_on_plate           — auf einer Scheibe stehend, Füße geschlossen, Scheibe aus der Hüftbeuge über Kopf schwingen
--                                    (Kopie von dumbbell_swing)
--   plate_wrist_rocks              — Scheibe vorn halten und mit dem Handgelenk vor und zurück wippen
--                                    (Kopie von vertical_bar_catch, Scheibe statt Langhantel)
--   double_dumbbell_swing          — zwei Kurzhanteln aus der Hüftbeuge über Kopf schwingen (Kopie von dumbbell_swing)
--   double_dumbbell_clean_and_press — beidarmig umsetzen und über Kopf drücken (Kopie von dumbbell_clean, das einarmig bleibt)
--
-- Ohne Video/Thumbnail. Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

create temp table new_ex (slug text, src text, name text, min_level int, intensity int, equipment text,
  laterality text, measurement text, descr jsonb) on commit drop;

insert into new_ex values
  ('plate_halo_to_press', 'plate_halo', 'Plate Halo to Press', 15, 5, null, null, null,
   '{"de": "Hantelscheibe mit beiden Händen vor der Brust halten, Schrittstand. Die Scheibe eng um den Kopf kreisen, dann mit einer Rumpfdrehung diagonal nach vorn-oben wegdrücken und kontrolliert zurückholen. Beim nächsten Durchgang zur anderen Seite. Bauch fest, kein Hohlkreuz. Mobilisiert die Schultern und kräftigt den Rumpf in der Rotation.", "en": "Hold a weight plate with both hands in front of your chest in a staggered stance. Circle the plate tightly around your head, then rotate your torso and press it diagonally forward and up, and bring it back under control. Switch sides on the next rep. Keep your core tight and do not arch your lower back. Mobilizes the shoulders and strengthens the core through rotation."}'),
  ('barbell_clean_and_press', 'power_clean', 'Barbell Clean and Press', 35, 9, null, null, null,
   '{"de": "Langhantel schulterbreit greifen, Rücken gerade, Hüfte hinten. Die Stange explosiv vom Boden ziehen und in die Frontrack-Position umsetzen, Ellbogen nach vorn. Kurz stabilisieren, dann ohne Beinschwung über den Kopf drücken, bis die Arme gestreckt sind. Kontrolliert zurück auf die Schultern und ablegen. Explosive Ganzkörperkraft plus Überkopfkraft.", "en": "Grip the barbell shoulder-width, back flat, hips back. Pull the bar explosively off the floor and catch it in the front rack, elbows forward. Stabilize briefly, then press it overhead without leg drive until your arms are locked out. Lower it under control to your shoulders and back down. Explosive full-body power plus overhead strength."}'),
  ('rotational_plate_swing_on_plate', 'standing_cable_rotation', 'Rotational Plate Swing on Plate', 20, 5, 'plate', 'alternating', null,
   '{"de": "Mit geschlossenen Füßen auf eine liegende Hantelscheibe stellen, Knie leicht gebeugt, eine zweite Scheibe mit gestreckten Armen vor dem Körper halten. Die Scheibe mit einer Rumpfdrehung diagonal von der einen Hüfte auf die andere Seite schwingen, die Füße bleiben dabei auf der Scheibe. Die Bewegung kommt aus Hüfte und Rumpf, nicht aus den Armen. Kontrolliert abbremsen und zurückschwingen. Rotationskraft für Würfe, Schläge und Richtungswechsel, die schmale Standfläche fordert zusätzlich Balance.", "en": "Stand on a weight plate lying on the floor with your feet together and knees slightly bent, holding a second plate in front of you with straight arms. Rotate your torso and swing the plate diagonally from one hip across to the other side while your feet stay on the plate. The movement comes from your hips and core, not your arms. Brake under control and swing back. Rotational power for throwing, striking and changes of direction; the narrow base also challenges balance."}'),
  ('plate_swing_on_plate', 'dumbbell_swing', 'Plate Swing on Plate', 10, 5, 'plate', null, null,
   '{"de": "Mit eng geschlossenen Füßen auf eine liegende Hantelscheibe stellen, eine zweite Scheibe mit beiden Händen an den Rändern greifen. In die Hüftbeuge gehen und die Scheibe vor den Oberschenkeln nach unten führen, Rücken gerade. Dann die Hüfte explosiv nach vorn strecken und die Scheibe mit gestreckten Armen bis über den Kopf schwingen. Kontrolliert zurück in die Hüftbeuge. Explosive Hüftstreckung für Sprint und Sprung, die schmale, leicht erhöhte Standfläche fordert zusätzlich Balance und Fußgelenke.", "en": "Stand on a weight plate lying on the floor with your feet close together and grip a second plate by its edges with both hands. Hinge at the hips and lower the plate in front of your thighs, back flat. Then drive your hips forward explosively and swing the plate with straight arms all the way overhead. Return to the hinge under control. Explosive hip extension for sprinting and jumping; the narrow, slightly raised base also challenges balance and the ankles."}'),
  ('plate_wrist_rocks', 'vertical_bar_catch', 'Plate Wrist Rocks', 1, 2, 'plate', 'bilateral', 'reps_or_duration',
   '{"de": "Eine leichte Hantelscheibe mit beiden Händen vor dem Körper halten, Ellbogen leicht gebeugt, Oberarme ruhig. Die Scheibe nur aus den Handgelenken nach vorn und wieder zurück wippen, langsam und über den ganzen Bewegungsweg. Kräftigt Handgelenke und Unterarme, gut als Vorbereitung für Würfe, Stützübungen und Kampfsport.", "en": "Hold a light weight plate in front of you with both hands, elbows slightly bent, upper arms still. Rock the plate forward and back using only your wrists, slowly and through the full range. Strengthens the wrists and forearms, great prep for throwing, support work and combat sports."}'),
  ('double_dumbbell_swing', 'dumbbell_swing', 'Double Dumbbell Swing', 15, 6, 'dumbbell', 'bilateral', null,
   '{"de": "Je eine Kurzhantel in den Händen, Füße etwa hüftbreit. Hüfte nach hinten schieben und die Hanteln neben den Beinen nach hinten-unten führen, Rücken gerade. Dann die Hüfte explosiv nach vorn strecken und beide Hanteln mit fast gestreckten Armen bis über den Kopf schwingen. Kontrolliert zurückschwingen und direkt in die nächste Wiederholung. Explosive Hüftstreckung für Sprint und Sprung, dazu Schulterkraft über Kopf.", "en": "Hold a dumbbell in each hand, feet about hip-width. Push your hips back and let the dumbbells travel back and down beside your legs, back flat. Then drive your hips forward explosively and swing both dumbbells with nearly straight arms all the way overhead. Swing back down under control and flow into the next rep. Explosive hip extension for sprinting and jumping, plus overhead shoulder strength."}'),
  ('double_dumbbell_clean_and_press', 'dumbbell_clean', 'Double Dumbbell Clean and Press', 35, 9, null, 'bilateral', null,
   '{"de": "Je eine Kurzhantel in den Händen, schulterbreit stehen, Hanteln vor den Oberschenkeln. Leicht in die Hüftbeuge gehen, Rücken gerade. Hüfte und Knie explosiv strecken und die Hanteln in einem Zug auf die Schultern umsetzen, Ellbogen nach vorn. Kurz stabilisieren, dann beide Hanteln über den Kopf drücken, bis die Arme gestreckt sind. Kontrolliert zurück auf die Schultern und absenken. Explosive Zugkraft plus Überkopfkraft, ohne Langhantel.", "en": "Hold a dumbbell in each hand and stand shoulder-width, dumbbells in front of your thighs. Hinge slightly at the hips, back flat. Extend your hips and knees explosively and pull the dumbbells up onto your shoulders in one motion, elbows forward. Stabilize briefly, then press both dumbbells overhead until your arms are locked out. Lower under control to your shoulders and back down. Explosive pulling power plus overhead strength, no barbell needed."}');

insert into exercises (name, slug, category_id, body_region, dominant_region, movement_pattern, strength_pattern,
  covered_patterns, core_type, min_level, max_level, intensity_score, exercise_type, mobility_type,
  measurement_type, laterality, movement_type, is_explosive, isometric_type, plyo_type, plyo_slot, plyo_direction,
  sprint_type, is_sport_specific, image_group, family, dosing_override, description, description_i18n)
select n.name, n.slug, k.category_id, k.body_region, k.dominant_region, k.movement_pattern, k.strength_pattern,
  k.covered_patterns, k.core_type, n.min_level, k.max_level, n.intensity, k.exercise_type, k.mobility_type,
  coalesce(n.measurement, k.measurement_type), coalesce(n.laterality::laterality, k.laterality), k.movement_type,
  k.is_explosive, k.isometric_type, k.plyo_type, k.plyo_slot, k.plyo_direction, k.sprint_type, k.is_sport_specific,
  k.image_group, k.family, k.dosing_override, n.descr ->> 'en', n.descr
from new_ex n
join exercises k on k.slug = n.src
where not exists (select 1 from exercises e where e.slug = n.slug);

-- Equipment: eigenes, sonst das der Vorlage
insert into exercise_equipments (exercise_id, equipment_id)
select e.id, q.id
from new_ex n
join exercises e on e.slug = n.slug
join equipments q on q.slug = n.equipment
where n.equipment is not null
  and not exists (select 1 from exercise_equipments y where y.exercise_id = e.id and y.equipment_id = q.id);

insert into exercise_equipments (exercise_id, equipment_id)
select e.id, x.equipment_id
from new_ex n
join exercises e on e.slug = n.slug
join exercises k on k.slug = n.src
join exercise_equipments x on x.exercise_id = k.id
where n.equipment is null
  and not exists (select 1 from exercise_equipments y where y.exercise_id = e.id and y.equipment_id = x.equipment_id);

-- Blöcke, Umgebungen, Regionen, Kontraindikationen und Sportgruppen der Vorlage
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

-- dumbbell_clean bleibt einarmig: Beschreibung präzisieren, damit sie sich klar von der beidarmigen Variante abgrenzt
update exercises
set description = d.descr ->> 'en', description_i18n = d.descr, laterality = 'unilateral', updated_at = now()
from (values (
  'dumbbell_clean',
  '{"de": "Eine Kurzhantel in einer Hand vor dem Oberschenkel, schulterbreit stehen. Leicht in die Hüftbeuge gehen, Rücken gerade. Dann Hüfte und Knie explosiv strecken und die Hantel einarmig in einem Zug auf die Schulter umsetzen, Ellbogen nach vorn, Knie leicht gebeugt fangen. Aufrichten, kontrolliert absenken. Erst alle Wiederholungen auf einer Seite. Explosive Zugkraft, einseitig.", "en": "Hold a dumbbell in one hand in front of your thigh and stand shoulder-width. Hinge slightly at the hips, back flat. Then extend your hips and knees explosively and pull the dumbbell up onto your shoulder in one motion, elbow forward, catching with soft knees. Stand tall and lower under control. Finish all reps on one side first. Explosive pulling power, one side at a time."}'::jsonb)
) as d(slug, descr)
where exercises.slug = d.slug
  and exercises.description_i18n is distinct from d.descr;

commit;
