-- Dreh 17.12. (Gym: Core-Lücken). Alle neu, alle Rolle core:
--   frontal:    side_plank, side_plank_hip_dip, single_leg_kettlebell_lateral_sweep,
--               double_leg_kettlebell_lateral_sweep
--   transverse: banded_pallof_press, cable_pallof_press, standing_oscillatory_pallof_hold,
--               kneeling_oscillatory_pallof_hold, seated_straddle_kettlebell_pass,
--               plank_kettlebell_pull_through, plank_landmine_steering_wheel
--   sagittal:   v_sit_landmine_press
-- Vorher hatte core_plane:frontal nur suitcase_carry, es gab keinen Side Plank und
-- keinen Pallof Press.
-- Karte „Kneeling Oscillatory Pallof Hold“ (2. Karte) zeigte den Seated Straddle
-- Kettlebell Pass, die 2. Karte „Single-Leg Lateral Sweep“ den Plank Kettlebell
-- Pull-Through (Namen von Leonardo 17.12.).
-- banded_lat_pulldown hat jetzt einen Clip (keine Datenänderung).
--
-- Vorlagen für Blöcke, Regionen, Kontraindikationen, Sportgruppen: landmine_rotation
-- (Rumpf-Rotation, obliques) bzw. dead_bug (sagittal). Spalten des Generators stehen
-- hier explizit. Halten = isometric yielding (Core-Dosierung nach Sekunden gibt es nur dafür).
-- Ohne Video/Thumbnail. Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

create temp table new_ex (slug text, src text, name text, min_level int, intensity int,
  movement_type text, measurement_type text, laterality text, isometric_type text,
  body_region text, equipment text[], environments text[], descr jsonb) on commit drop;

insert into new_ex values
  ('side_plank', 'landmine_rotation', 'Side Plank', 1, 3,
   'frontal', 'duration', 'unilateral', 'yielding', 'obliques',
   array[]::text[], array['gym', 'home', 'outdoor'],
   '{"de": "Seitlich auf den Unterarm stützen, Ellbogen unter der Schulter, Füße übereinander. Hüfte anheben, bis der Körper von Kopf bis Fuß eine Linie bildet. Position halten, ruhig atmen, die Hüfte nicht absinken lassen, dann Seite wechseln. Kräftigt die seitliche Rumpfmuskulatur gegen seitliches Wegkippen.", "en": "Prop yourself up on one forearm, elbow under the shoulder, feet stacked. Lift your hips until your body forms a straight line from head to feet. Hold and breathe calmly without letting the hips sag, then switch sides. Strengthens the lateral core against side bending."}'),
  ('side_plank_hip_dip', 'landmine_rotation', 'Side Plank with Hip Dip', 10, 4,
   'frontal', 'reps', 'unilateral', null, 'obliques',
   array[]::text[], array['gym', 'home', 'outdoor'],
   '{"de": "Seitstütz auf dem Unterarm, Körper in einer Linie. Die Hüfte langsam Richtung Boden absenken, ohne sie abzulegen, dann kraftvoll wieder über die Linie hinaus anheben. Kontrolliert wiederholen, dann Seite wechseln. Trainiert die seitliche Rumpfmuskulatur dynamisch.", "en": "Side plank on your forearm with your body in a straight line. Slowly lower your hip toward the floor without touching it, then drive it back up past the line. Repeat under control, then switch sides. Trains the lateral core dynamically."}'),
  ('banded_pallof_press', 'landmine_rotation', 'Banded Pallof Press', 1, 3,
   'transverse', 'reps', 'unilateral', null, 'obliques',
   array['resistance_band'], array['gym', 'home', 'outdoor'],
   '{"de": "Band auf Brusthöhe verankern und seitlich dazu stehen, Füße hüftbreit, Knie leicht gebeugt. Band mit beiden Händen an der Brust halten. Arme gerade nach vorn strecken, kurz halten und zurückführen. Der Rumpf darf sich nicht zum Band drehen. Seite wechseln. Trainiert Anti-Rotation.", "en": "Anchor a band at chest height and stand side-on to it, feet hip-width, knees soft. Hold the band at your chest with both hands. Press your arms straight out, pause and bring them back. Do not let your torso rotate toward the band. Switch sides. Trains anti-rotation."}'),
  ('cable_pallof_press', 'landmine_rotation', 'Cable Pallof Press', 1, 4,
   'transverse', 'reps', 'unilateral', null, 'obliques',
   array['cable_machine'], array['gym'],
   '{"de": "Kabelzug auf Brusthöhe, seitlich dazu stehen, Griff mit beiden Händen an der Brust. Arme gerade nach vorn strecken, kurz halten, zurück zur Brust. Hüfte und Schultern bleiben nach vorn ausgerichtet, der Zug darf dich nicht drehen. Seite wechseln. Trainiert Anti-Rotation unter steigerbarer Last.", "en": "Set the cable at chest height, stand side-on and hold the handle at your chest with both hands. Press your arms straight out, pause, return to the chest. Hips and shoulders stay square; don''t let the cable twist you. Switch sides. Trains anti-rotation with scalable load."}'),
  ('standing_oscillatory_pallof_hold', 'landmine_rotation', 'Standing Oscillatory Pallof Hold', 10, 4,
   'transverse', 'duration', 'unilateral', 'yielding', 'obliques',
   array['resistance_band'], array['gym', 'home', 'outdoor'],
   '{"de": "Seitlich zum Band stehen, Arme mit dem Band gestreckt vor der Brust. In dieser Position die Hände in kleinen, schnellen Bewegungen nach links und rechts pendeln lassen, der Rumpf bleibt dabei völlig ruhig. Über die Zeit halten, dann Seite wechseln. Trainiert Anti-Rotation gegen wechselnde Kräfte.", "en": "Stand side-on to the band with your arms extended in front of your chest. Make small, quick side-to-side oscillations with your hands while your torso stays completely still. Hold for time, then switch sides. Trains anti-rotation against changing forces."}'),
  ('kneeling_oscillatory_pallof_hold', 'landmine_rotation', 'Kneeling Oscillatory Pallof Hold', 1, 3,
   'transverse', 'duration', 'unilateral', 'yielding', 'obliques',
   array['resistance_band'], array['gym', 'home', 'outdoor'],
   '{"de": "Auf beiden Knien seitlich zum Band, Oberkörper aufrecht, Gesäß angespannt. Arme mit dem Band gestreckt vor der Brust und die Hände in kleinen, schnellen Bewegungen nach links und rechts pendeln lassen. Der Rumpf bleibt ruhig. Über die Zeit halten, dann Seite wechseln. Die kniende Position nimmt die Beine raus und isoliert den Rumpf.", "en": "Kneel tall side-on to the band, glutes squeezed. Extend your arms in front of your chest and make small, quick side-to-side oscillations with your hands while your torso stays still. Hold for time, then switch sides. Kneeling takes the legs out and isolates the core."}'),
  ('seated_straddle_kettlebell_pass', 'landmine_rotation', 'Seated Straddle Kettlebell Pass', 10, 4,
   'transverse', 'reps', 'alternating', null, 'obliques',
   array['kettlebell'], array['gym', 'home'],
   '{"de": "Im Grätschsitz aufrecht auf dem Boden sitzen, Beine gestreckt. Die Kettlebell mit beiden Händen vor dem Körper halten und kontrolliert zur einen Hüfte und dann zur anderen führen. Die Rotation kommt aus dem Oberkörper, der Rücken bleibt lang. Trainiert Rotation und Rumpfkontrolle. Führe die Kettlebell von einer Seite durch die Beine zur anderen Seite – das ist eine Wiederholung. Wechsle mit jeder Wiederholung die Richtung.", "en": "Sit tall on the floor in a wide straddle, legs straight. Hold the kettlebell in front of you with both hands and move it under control to one hip, then the other. The rotation comes from the upper body; keep your back long. Trains rotation and trunk control. Move the kettlebell from one side through your legs to the other side — that is one rep. Switch direction with every rep."}'),
  ('single_leg_kettlebell_lateral_sweep', 'landmine_rotation', 'Single-Leg Lateral Sweep over Kettlebell', 10, 4,
   'frontal', 'reps', 'alternating', null, 'core',
   array['kettlebell'], array['gym', 'home'],
   '{"de": "Im Sitz mit gestreckten Beinen auf die Hände hinter dem Körper stützen, Kettlebell neben einem Bein. Das Bein gestreckt anheben und seitlich über die Kettlebell und zurück führen, ohne sie zu berühren. Oberkörper ruhig halten, Seite wechseln. Kräftigt Hüftbeuger und seitliche Rumpfmuskulatur. Einmal hinüber und zurück ist eine Wiederholung, die Vorgabe gilt pro Bein.", "en": "Sit with straight legs, hands on the floor behind you, a kettlebell beside one leg. Lift the straight leg and sweep it sideways over the kettlebell and back without touching it. Keep your upper body still, then switch sides. Strengthens the hip flexors and lateral core. Over and back once is one rep; the target is per leg."}'),
  ('double_leg_kettlebell_lateral_sweep', 'landmine_rotation', 'Double-Leg Lateral Sweep over Kettlebell', 30, 6,
   'frontal', 'reps', 'alternating', null, 'core',
   array['kettlebell'], array['gym', 'home'],
   '{"de": "Auf die Unterarme oder Hände zurückgelehnt sitzen, Kettlebell seitlich neben den Beinen. Beide Beine zusammen anheben und in einem Bogen über die Kettlebell auf die andere Seite führen, dann zurück. Rumpf fest, Beine berühren den Boden nicht. Fortgeschrittene Variante für Hüftbeuger und seitliche Rumpfmuskulatur. Jeder Schwung auf eine Seite ist eine Wiederholung, die Vorgabe gilt pro Seite.", "en": "Sit leaning back on your forearms or hands, kettlebell beside your legs. Lift both legs together and sweep them in an arc over the kettlebell to the other side, then back. Keep the core tight and the feet off the floor. Advanced variation for the hip flexors and lateral core. Each sweep to one side is one rep; the target is per side."}'),
  ('plank_kettlebell_pull_through', 'landmine_rotation', 'Plank Kettlebell Pull-Through', 10, 5,
   'transverse', 'reps', 'alternating', null, 'core',
   array['kettlebell'], array['gym', 'home'],
   '{"de": "Hohe Plank, Füße etwas breiter als hüftbreit, Kettlebell neben dem Körper. Mit der gegenüberliegenden Hand unter dem Körper hindurchgreifen und die Kettlebell auf die andere Seite ziehen. Hüfte bleibt ruhig und gerade, dann mit der anderen Hand zurückziehen. Trainiert Anti-Rotation in der Stützposition. Jedes Durchziehen auf die andere Seite ist eine Wiederholung, die Vorgabe gilt pro Seite.", "en": "High plank with feet slightly wider than hips, kettlebell beside your body. Reach under your body with the opposite hand and drag the kettlebell to the other side. Keep the hips still and level, then pull it back with the other hand. Trains anti-rotation in the plank position. Each drag to the other side is one rep; the target is per side."}'),
  ('v_sit_landmine_press', 'dead_bug', 'Seated V-Sit Landmine Press', 25, 6,
   'sagittal', 'reps', 'bilateral', null, 'core',
   array['landmine'], array['gym'],
   '{"de": "In V-Sitz-Position zurückgelehnt sitzen, Rücken lang, Knie leicht gebeugt. Das Ende der Landmine-Stange mit beiden Händen vor der Brust halten und nach oben drücken, dann kontrolliert zurück. Der Oberkörper bleibt stabil, kein Zurückfallen. Trainiert Rumpfstabilität unter Last mit Druckbewegung.", "en": "Sit leaning back in a V-sit, back long, knees slightly bent. Hold the end of the landmine bar at your chest with both hands and press it up, then lower under control. Keep the torso stable without falling back. Trains core stability under load with a press."}'),
  ('plank_landmine_steering_wheel', 'landmine_rotation', 'Plank Landmine Steering Wheel', 30, 6,
   'transverse', 'reps', 'alternating', null, 'obliques',
   array['landmine'], array['gym'],
   '{"de": "Hohe Plank mit den Händen auf der Hantelscheibe am Ende der Landmine-Stange. Die Scheibe wie ein Lenkrad abwechselnd nach links und rechts drehen. Hüfte und Schultern bleiben ruhig, der Körper bildet eine Linie. Trainiert Anti-Rotation und Schulterstabilität. Jede Drehung zu einer Seite ist eine Wiederholung, die Vorgabe gilt pro Seite.", "en": "High plank with your hands on the weight plate at the end of the landmine bar. Turn the plate left and right like a steering wheel. Keep your hips and shoulders still with your body in a straight line. Trains anti-rotation and shoulder stability. Each turn to one side is one rep; the target is per side."}');

insert into exercises (name, slug, category_id, body_region, dominant_region, movement_pattern, strength_pattern,
  covered_patterns, core_type, min_level, max_level, intensity_score, exercise_type, mobility_type,
  measurement_type, laterality, movement_type, is_explosive, isometric_type, plyo_type, plyo_slot, plyo_direction,
  sprint_type, is_sport_specific, image_group, family, dosing_override, roles, heavy_ok,
  description, description_i18n)
select n.name, n.slug, k.category_id, n.body_region::body_region, k.dominant_region, k.movement_pattern, null,
  null, 'stability'::core_type, n.min_level, 100, n.intensity, 'dynamic', null,
  n.measurement_type, n.laterality::laterality, n.movement_type::movement_type, false, n.isometric_type::isometric_type, null, null, null,
  null, false, k.image_group, null, null, array['core']::exercise_role[], false,
  n.descr ->> 'en', n.descr
from new_ex n
join exercises k on k.slug = n.src
where not exists (select 1 from exercises e where e.slug = n.slug);

-- Equipment: immer explizit (leeres Array = ohne Gerät)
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

-- Blöcke und Sportgruppen der Vorlage
insert into exercise_blocks (exercise_id, block_type_id)
select e.id, b.block_type_id
from new_ex n
join exercises e on e.slug = n.slug
join exercises k on k.slug = n.src
join exercise_blocks b on b.exercise_id = k.id
where not exists (select 1 from exercise_blocks y where y.exercise_id = e.id and y.block_type_id = b.block_type_id);

-- Kontraindikationen je Übung (nicht von der Vorlage: landmine_rotation trägt
-- spinal_rotation_loaded, das gilt nur für aktive Rotation: Straddle Pass und
-- Steering Wheel). Anti-Rotation (Pallof) und Side Plank bleiben ohne Tag.
insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select e.id, t.id
from (values
  ('seated_straddle_kettlebell_pass', 'spinal_rotation_loaded'),
  ('plank_landmine_steering_wheel', 'spinal_rotation_loaded'),
  ('double_leg_kettlebell_lateral_sweep', 'hip_flexion_loaded_deep'),
  ('plank_kettlebell_pull_through', 'wrist_extension_loaded'),
  ('v_sit_landmine_press', 'overhead_pressing')
) as v(slug, tag)
join exercises e on e.slug = v.slug
join contraindication_tags t on t.slug = v.tag
where not exists (
  select 1 from exercise_contraindications x
  where x.exercise_id = e.id and x.contraindication_tag_id = t.id);

insert into exercise_sport_groups (exercise_id, sport_group)
select e.id, g.sport_group
from new_ex n
join exercises e on e.slug = n.slug
join exercises k on k.slug = n.src
join exercise_sport_groups g on g.exercise_id = k.id
where not exists (
  select 1 from exercise_sport_groups x where x.exercise_id = e.id and x.sport_group = g.sport_group);

-- Region: die eigene als primary
insert into exercise_regions (exercise_id, region, role)
select e.id, n.body_region::body_region, 'primary'::exercise_region_role
from new_ex n
join exercises e on e.slug = n.slug
where not exists (select 1 from exercise_regions x where x.exercise_id = e.id and x.region = n.body_region::body_region);

commit;
