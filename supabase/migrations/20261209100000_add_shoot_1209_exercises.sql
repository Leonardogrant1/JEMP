-- Dreh 09.12. (Push-Tag):
--   neu: push_jerk                         — Push Press mit Einfangen in der Halbhocke (Kopie von push_press)
--   neu: dumbbell_skull_crusher            — Skull Crusher mit zwei Kurzhanteln (Kopie von skull_crusher, Equipment Kurzhantel)
--   neu: single_arm_dumbbell_curl_to_press — einarmig (Kopie von dumbbell_curl_to_press)
--   neu: front_rack_sots_press             — Sots Press aus der Frontrack-Position (Kopie von sots_press)
--   neu: eccentric_landmine_press          — 2:1-Exzentrik: mit beiden Armen hoch, einarmig ablassen (Kopie von landmine_press)
--   neu: plank_shoulder_tap                — Schultertaps im Stütz ohne Liegestütz, für Einsteiger (Kopie von bird_dog)
--   neu: plate_swing                       — Plate Swing am Boden, Füße breit (Kopie von plate_swing_on_plate)
--   neu: rotational_plate_swing            — Rotational Plate Swing am Boden (Kopie von rotational_plate_swing_on_plate)
--   neu: switch_stance_plate_swing         — Rotational Plate Swing mit Beinwechsel (Kopie von rotational_plate_swing_on_plate)
--   umgebaut: machine_decline_chest_press → machine_incline_chest_press (eine Decline-Maschine gibt es so nicht,
--             gefilmt wurde die Incline-Maschine; auf Prod 0 Plan-Einträge)
--   umbenannt: landmine_press → „Half-Kneeling Landmine Press“ (Einstiegsvariante, Clip im Halbkniestand)
--   Beschreibungen: barbell_biceps_curl + skull_crusher (Langhantel oder SZ-Stange), sots_press (hinter dem Nacken),
--                   push_press (konkreter Ablauf), shoulder_tap_push_up (ein Tap pro Liegestütz, Seite wechselt)
--
-- Ohne Video/Thumbnail. Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

create temp table new_ex (slug text, src text, name text, min_level int, intensity int, equipment text,
  laterality text, measurement text, descr jsonb) on commit drop;

insert into new_ex values
  ('push_jerk', 'push_press', 'Push Jerk', 40, 9, null, null, null,
   '{"de": "Langhantel in der Frontrack-Position auf den Schultern, Füße hüftbreit. Kurz und gerade in die Knie dippen, dann Beine und Hüfte explosiv strecken und die Stange nach oben treiben. Während die Stange steigt, schnell unter sie in eine flache Halbhocke springen und sie mit gestreckten Armen einfangen. Erst dann komplett aufrichten. Kontrolliert zurück auf die Schultern. Explosive Kraftübertragung von den Beinen in die Arme, schneller und schwerer als die Push Press.", "en": "Hold the barbell in the front rack on your shoulders, feet hip-width. Dip straight down briefly, then extend your legs and hips explosively and drive the bar up. As the bar rises, drop quickly under it into a shallow quarter squat and catch it with locked arms. Only then stand all the way up. Lower it under control back to your shoulders. Explosive power transfer from legs to arms, faster and heavier than the push press."}'),
  ('dumbbell_skull_crusher', 'skull_crusher', 'Dumbbell Skull Crusher', 10, 5, 'dumbbell', null, null,
   '{"de": "Mit dem Rücken auf einer Bank liegen, je eine Kurzhantel mit gestreckten Armen über der Brust, Handflächen zeigen zueinander. Nur aus den Ellbogen die Hanteln kontrolliert neben den Kopf absenken, die Oberarme bleiben ruhig. Dann kraftvoll wieder strecken. Trainiert den Trizeps und jede Seite muss allein arbeiten, ganz ohne Langhantel.", "en": "Lie on your back on a bench with a dumbbell in each hand, arms straight above your chest, palms facing each other. Bend only at the elbows and lower the dumbbells under control beside your head, upper arms stay still. Then extend powerfully. Trains the triceps, each side has to work on its own, no barbell needed."}'),
  ('single_arm_dumbbell_curl_to_press', 'dumbbell_curl_to_press', 'Single-Arm Dumbbell Curl to Press', 1, 5, null, 'unilateral', null,
   '{"de": "Aufrecht stehen, eine Kurzhantel in einer Hand neben dem Oberschenkel. Die Hantel ohne Schwung zur Schulter curlen, dann direkt über den Kopf drücken, bis der Arm gestreckt ist. Kontrolliert zurück zur Schulter und nach unten. Bauch fest, der Oberkörper kippt nicht zur Seite. Erst alle Wiederholungen auf einer Seite. Bizeps und Schulter in einer Bewegung, dazu Rumpfstabilität gegen die einseitige Last.", "en": "Stand tall with a dumbbell in one hand beside your thigh. Curl it to your shoulder without swinging, then press it straight overhead until your arm is locked out. Lower under control back to your shoulder and down. Keep your core tight and do not lean to the side. Finish all reps on one side first. Biceps and shoulders in one movement, plus core stability against the one-sided load."}'),
  ('front_rack_sots_press', 'sots_press', 'Front Rack Sots Press', 50, 6, null, null, null,
   '{"de": "Langhantel in der Frontrack-Position vor dem Hals, Füße schulterbreit. In die tiefe Hocke gehen, Oberkörper aufrecht, Fersen am Boden. Unten bleiben und die Stange langsam über den Kopf drücken, bis die Arme gestreckt sind, dann kontrolliert zurück vor den Hals. Erst nach dem letzten Drücken aufstehen. Verlangt viel Mobilität in Schultern, Brustwirbelsäule und Hüfte und kräftigt die Überkopf-Position in voller Tiefe.", "en": "Hold the barbell in the front rack in front of your neck, feet shoulder-width. Drop into a deep squat, torso upright, heels down. Stay at the bottom and press the bar slowly overhead until your arms are locked out, then lower it under control back to the front of your neck. Only stand up after the last press. Demands a lot of shoulder, thoracic and hip mobility and strengthens the overhead position at full depth."}'),
  ('eccentric_landmine_press', 'landmine_press', '2:1 Eccentric Landmine Press', 20, 7, null, null, null,
   '{"de": "Im Schrittstand vor der Landmine stehen, das Hantelende mit beiden Händen vor der Brust. Mit beiden Armen schräg nach vorn-oben drücken, dann oben eine Hand lösen und die Stange nur mit einem Arm langsam zurück zur Schulter ablassen, etwa drei Sekunden. Wieder mit beiden Armen hoch und mit demselben Arm ablassen, erst alle Wiederholungen auf einer Seite. Die langsame Absenkphase mit einem Arm kräftigt Schulter und Brust mit mehr Last, als du einarmig drücken könntest.", "en": "Stand in a staggered stance facing the landmine, holding the end of the bar with both hands in front of your chest. Press up and forward with both arms, then let go with one hand at the top and lower the bar slowly with one arm back to your shoulder, about three seconds. Press up with both arms again and lower with the same arm, finishing all reps on one side first. The slow one-arm lowering builds shoulder and chest strength with more load than you could press with one arm."}'),
  ('plank_shoulder_tap', 'bird_dog', 'Plank Shoulder Tap', 1, 3, null, 'alternating', 'reps_or_duration',
   '{"de": "Hoher Stütz auf den Händen, Hände unter den Schultern, Füße etwas breiter als hüftbreit. Abwechselnd eine Hand anheben und die gegenüberliegende Schulter antippen. Die Hüfte bleibt ruhig und kippt nicht zur Seite, der Bauch ist fest. Einstieg in die Anti-Rotations-Stabilität, die Vorstufe zur Shoulder Tap Push-Up.", "en": "Hold a high plank on your hands, hands under your shoulders, feet slightly wider than hip-width. Alternate lifting one hand to tap the opposite shoulder. Your hips stay still and do not rock to the side, core tight. An entry into anti-rotation stability and the step before the shoulder tap push-up."}'),
  ('plate_swing', 'plate_swing_on_plate', 'Plate Swing', 5, 5, null, null, null,
   '{"de": "Füße etwas breiter als hüftbreit, eine Hantelscheibe mit beiden Händen an den Rändern greifen. In die Hüftbeuge gehen und die Scheibe zwischen den Beinen nach hinten führen, Rücken gerade. Dann die Hüfte explosiv nach vorn strecken und die Scheibe mit gestreckten Armen bis über den Kopf schwingen. Kontrolliert zurück in die Hüftbeuge und direkt in die nächste Wiederholung. Explosive Hüftstreckung für Sprint und Sprung, ganz ohne Kettlebell.", "en": "Feet slightly wider than hip-width, grip a weight plate by its edges with both hands. Hinge at the hips and let the plate travel back between your legs, back flat. Then drive your hips forward explosively and swing the plate with straight arms all the way overhead. Return to the hinge under control and flow into the next rep. Explosive hip extension for sprinting and jumping, no kettlebell needed."}'),
  ('rotational_plate_swing', 'rotational_plate_swing_on_plate', 'Rotational Plate Swing', 15, 5, null, null, null,
   '{"de": "Füße hüftbreit am Boden, Knie leicht gebeugt, eine Hantelscheibe mit gestreckten Armen vor dem Körper halten. Die Scheibe mit einer Rumpfdrehung diagonal von der einen Hüfte auf die andere Seite schwingen, die Füße bleiben stehen. Die Bewegung kommt aus Hüfte und Rumpf, nicht aus den Armen. Kontrolliert abbremsen und zurückschwingen. Rotationskraft für Würfe, Schläge und Richtungswechsel.", "en": "Feet hip-width on the floor, knees slightly bent, holding a weight plate in front of you with straight arms. Rotate your torso and swing the plate diagonally from one hip across to the other side while your feet stay planted. The movement comes from your hips and core, not your arms. Brake under control and swing back. Rotational power for throwing, striking and changes of direction."}'),
  ('switch_stance_plate_swing', 'rotational_plate_swing_on_plate', 'Switch Stance Plate Swing', 25, 6, null, null, null,
   '{"de": "Im Schrittstand, eine Hantelscheibe mit gestreckten Armen vor dem Körper. Die Scheibe mit einer Rumpfdrehung diagonal zur Seite des hinteren Beins schwingen. Beim Zurückschwingen die Beine im Sprung wechseln und die Scheibe zur anderen Seite führen. Hüfte, Rumpf und Beinwechsel arbeiten im selben Rhythmus, landen weich auf den Fußballen. Rotationskraft plus Koordination und schnelle Füße.", "en": "Stand in a staggered stance holding a weight plate in front of you with straight arms. Rotate your torso and swing the plate diagonally toward the side of your back leg. As you swing back, switch your legs with a small jump and take the plate to the other side. Hips, core and leg switch move in one rhythm, land softly on the balls of your feet. Rotational power plus coordination and quick feet."}');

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

-- Decline-Maschine wird zur Incline-Maschine (Slug, Name, Beschreibung)
update exercises
set slug = 'machine_incline_chest_press', name = 'Machine Incline Chest Press',
  description = d.descr ->> 'en', description_i18n = d.descr, updated_at = now()
from (values (
  '{"de": "Auf der schrägen Bank der Maschine sitzen, Rücken fest an der Lehne, Griffe auf Höhe der oberen Brust. Schräg nach oben drücken, bis die Arme fast gestreckt sind, dann langsam zurückführen. Die Schultern bleiben hinten und unten. Trifft vor allem die obere Brust und die vordere Schulter, auf geführter Bahn und gut dosierbar.", "en": "Sit on the incline seat of the machine, back flat against the pad, handles at upper-chest height. Press up and forward until your arms are almost straight, then return slowly. Keep your shoulders back and down. Targets the upper chest and front delts on a guided path that is easy to load."}'::jsonb
)) as d(descr)
where exercises.slug = 'machine_decline_chest_press'
  and not exists (select 1 from exercises x where x.slug = 'machine_incline_chest_press');

-- Landmine Press wird zur Half-Kneeling-Variante (Einstieg)
update exercises
set name = 'Half-Kneeling Landmine Press', description = d.descr ->> 'en', description_i18n = d.descr, updated_at = now()
from (values (
  '{"de": "Im Halbkniestand seitlich vor der Landmine, das Knie der Druckseite am Boden. Das Hantelende mit einer Hand an der Schulter halten. Die Stange schräg nach vorn-oben drücken, bis der Arm gestreckt ist, und kontrolliert zurück zur Schulter führen. Gesäß der unteren Seite anspannen, Oberkörper aufrecht, kein Hohlkreuz. Erst alle Wiederholungen auf einer Seite. Schulterkraft mit fixierter Hüfte, schonend für die Schulter und gut für den Einstieg.", "en": "Half-kneel in front of the landmine with the knee of your pressing side on the floor. Hold the end of the bar at your shoulder with one hand. Press it up and forward until your arm is locked out, then lower it under control back to your shoulder. Squeeze the glute of the down leg, stay tall, do not arch your back. Finish all reps on one side first. Shoulder strength with locked-in hips, joint-friendly and a great entry point."}'::jsonb
)) as d(descr)
where exercises.slug = 'landmine_press'
  and exercises.description_i18n is distinct from d.descr;

-- Beschreibungen an die Clips vom 09.12. angepasst
update exercises
set description = d.descr ->> 'en', description_i18n = d.descr, updated_at = now()
from (values
  ('barbell_biceps_curl',
   '{"de": "Langhantel oder SZ-Stange schulterbreit im Untergriff greifen, aufrecht stehen. Ohne Schwung Richtung Brust curlen, die Ellbogen bleiben am Körper, dann langsam absenken. Die SZ-Stange schont die Handgelenke, die Langhantel erlaubt etwas mehr Gewicht. Die schwerste Curl-Variante für maximalen Bizepsreiz.", "en": "Grip a barbell or EZ bar shoulder-width with palms up and stand tall. Curl it toward your chest without momentum, elbows stay at your sides, then lower slowly. The EZ bar is easier on the wrists, the barbell lets you load a little more. The heaviest curl variation for maximal biceps stimulus."}'::jsonb),
  ('skull_crusher',
   '{"de": "Mit dem Rücken auf einer Bank liegen, Langhantel oder SZ-Stange mit gestreckten Armen über der Brust. Nur aus den Ellbogen die Stange kontrolliert Richtung Stirn absenken, die Oberarme bleiben ruhig. Dann kraftvoll strecken. Die SZ-Stange schont die Handgelenke. Der Volumen-Klassiker für den Trizeps.", "en": "Lie on your back on a bench holding a barbell or EZ bar with straight arms above your chest. Bend only at the elbows and lower the bar under control toward your forehead, upper arms stay still. Then extend powerfully. The EZ bar is easier on the wrists. The classic volume builder for the triceps."}'::jsonb),
  ('sots_press',
   '{"de": "Langhantel hinter dem Nacken auf den Schultern, Füße schulterbreit. In die tiefe Hocke gehen, Oberkörper aufrecht, Fersen am Boden. Unten bleiben und die Stange langsam über den Kopf drücken, bis die Arme gestreckt sind, dann kontrolliert zurück in den Nacken. Erst nach dem letzten Drücken aufstehen. Verlangt extreme Mobilität in Schultern, Brustwirbelsäule und Hüfte und kräftigt die Überkopf-Position in maximaler Tiefe.", "en": "Hold the barbell behind your neck on your shoulders, feet shoulder-width. Drop into a deep squat, torso upright, heels down. Stay at the bottom and press the bar slowly overhead until your arms are locked out, then lower it under control behind your neck. Only stand up after the last press. Demands extreme shoulder, thoracic and hip mobility and strengthens the overhead position at maximum depth."}'::jsonb),
  ('shoulder_tap_push_up',
   '{"de": "Hoher Stütz, Hände unter den Schultern, Körper in einer Linie. Einen Liegestütz machen, oben eine Hand lösen und die gegenüberliegende Schulter antippen, ohne dass die Hüfte mitdreht. Nach dem nächsten Liegestütz mit der anderen Hand tippen, also pro Liegestütz ein Tap und die Seite immer wechseln. Druckkraft plus Anti-Rotations-Stabilität im Rumpf.", "en": "High plank, hands under your shoulders, body in one line. Do one push-up, then lift one hand at the top and tap the opposite shoulder without letting your hips rotate. After the next push-up, tap with the other hand, so one tap per push-up and always switch sides. Pushing strength plus anti-rotation core stability."}'::jsonb),
  ('push_press',
   '{"de": "Langhantel in der Frontrack-Position auf den Schultern, Füße hüftbreit. Kurz und gerade in die Knie dippen, dann Beine und Hüfte explosiv strecken und den Schwung nutzen, um die Stange über den Kopf zu drücken, bis die Arme gestreckt sind. Die Beine bleiben dabei gestreckt, kein Einfangen in der Hocke. Kontrolliert zurück auf die Schultern. Verbindet Beinkraft mit Überkopfkraft.", "en": "Hold the barbell in the front rack on your shoulders, feet hip-width. Dip straight down briefly, then extend your legs and hips explosively and use that drive to press the bar overhead until your arms are locked out. Your legs stay straight, no catch in a squat. Lower it under control back to your shoulders. Links leg power with overhead strength."}'::jsonb)
) as d(slug, descr)
where exercises.slug = d.slug
  and exercises.description_i18n is distinct from d.descr;

commit;
