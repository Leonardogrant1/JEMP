-- Dreh 19.12. (Gym: Unterkörper-Plyo). 9 neu:
--   bulgarian_split_lateral_hop          — hinterer Fuß auf der Box, Standbein hüpft seitlich über eine Linie
--   plate_reactive_split_squat_jump      — Split-Stellung, Scheibe vor der Brust, schnelle kurze Sprünge
--   bulgarian_split_double_plate_taps    — Split-Stellung, Fuß tippt abwechselnd auf zwei Scheiben
--   dumbbell_split_squat_iso_hold        — Halten unten, vorderer Fuß erhöht, Kurzhantel vor der Brust
--   kneeling_med_ball_jump_to_single_leg — aus dem Knien mit Medizinball hochspringen, einbeinig landen
--   band_resisted_pogos                  — Pogos mit langen Bändern an zwei Kettlebells
--   kneeling_band_resisted_jump          — mit Bändern aus dem Knien auf die Füße, direkt Strecksprung
--   seated_box_jump                      — aus dem Sitzen auf die Box
--   single_leg_weight_release_box_jump   — einbeinig, Hanteln unten fallen lassen, auf die Box springen
-- Karte „Knee Drive Lunge Jumps“ = bulgarian_split_squat_high_knee_jump → nur neuer Clip.
-- Karte „Reactive Lunge Jumps“ wurde mit Scheibe gedreht → Scheibe im Namen (Leonardo 19.12.).
-- Iso Hold nur Accessory mit Fokus Knie (kein Kraftplatz). Sprünge aus dem Knien bekommen den
-- neuen Tag kneeling_knee_pressure (jemp-api-Prompt kennt ihn; die Slug-Liste kommt live aus der DB).
--
-- Generator-Spalten stehen hier explizit, die Vorlage liefert nur Kategorie und dominant_region.
-- Ohne Video/Thumbnail. Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

create temp table new_ex (slug text, src text, name text, min_level int, intensity int,
  body_region text, movement_pattern text, strength_pattern text, laterality text, movement_type text,
  measurement_type text, plyo_type text, plyo_slot text, plyo_direction text, isometric_type text,
  roles text[], image_group text, blocks text[], environments text[], descr jsonb, steps jsonb) on commit drop;

insert into new_ex values
  ('bulgarian_split_lateral_hop', 'rapid_single_leg_side_plate_taps', 'Bulgarian Split Lateral Hop', 40, 6,
   'calf', 'plyometric', null, 'unilateral', 'frontal',
   'reps', 'submaximal', 'reactive', 'lateral', null,
   array['plyo', 'kondition'], 'reactive_jumps', array['primary', 'secondary'], array['gym', 'home', 'outdoor'],
   '{"de": "Hinterer Fuß auf der Box, das Standbein springt schnell seitlich über eine Linie am Boden hin und her. Trainiert reaktive Sprunggelenke und Stabilität auf einem Bein für Richtungswechsel. Kurze Bodenkontakte, der hintere Fuß bleibt auf der Box. Jeder Bodenkontakt ist eine Wiederholung, die Vorgabe gilt pro Bein.", "en": "Rear foot on the box, your standing leg hops quickly side to side over a line on the floor. Builds reactive ankles and single-leg stability for changes of direction. Keep ground contacts short; the rear foot stays on the box. Each ground contact is one rep; the target is per leg."}',
   '{"de": ["Eine Linie am Boden markieren, zum Beispiel mit einem Band.", "Mit dem Rücken zur Box stehen und den hinteren Fuß mit dem Spann darauflegen.", "Das Standbein steht neben der Linie, Knie leicht gebeugt.", "Auf dem Fußballen schnell seitlich über die Linie und zurück hüpfen.", "Kurz am Boden bleiben, die Arme laufen im Sprintrhythmus mit.", "Alle Wiederholungen auf einem Bein, dann wechseln."], "en": ["Mark a line on the floor, for example with a band.", "Stand with your back to the box and rest the top of your rear foot on it.", "Your standing leg is next to the line, knee slightly bent.", "Hop quickly sideways over the line and back on the ball of your foot.", "Keep ground contacts short, arms moving in sprint rhythm.", "Do all reps on one leg, then switch."]}'),
  ('plate_reactive_split_squat_jump', 'bulgarian_split_squat_high_knee_jump', 'Plate Reactive Split Squat Jump', 45, 7,
   'quad', 'legs', null, 'unilateral', 'sagittal',
   'reps', 'submaximal', 'reactive', 'vertical', null,
   array['plyo'], 'reactive_jumps', array['primary', 'secondary'], array['gym', 'home'],
   '{"de": "Hinterer Fuß auf der Box, eine Hantelscheibe vor der Brust. Das vordere Bein springt schnell und flach immer wieder nach oben. Trainiert reaktive Kraft auf einem Bein, wie beim Abdruck im Sprint. Kurze Bodenkontakte statt maximaler Höhe. Die Vorgabe gilt pro Bein.", "en": "Rear foot on the box, a weight plate held at your chest. Your front leg bounces up quickly and low, rep after rep. Builds reactive single-leg strength like the push-off in a sprint. Short ground contacts matter more than height. The target is per leg."}',
   '{"de": ["Mit dem Rücken zur Box stehen und den hinteren Fuß mit dem Spann darauflegen.", "Die Hantelscheibe mit beiden Händen vor der Brust halten.", "Leicht in den Split Squat sinken, Oberkörper etwas nach vorn.", "Über das vordere Bein kurz und schnell nach oben springen.", "Auf dem Fußballen landen und sofort wieder abspringen.", "Alle Wiederholungen auf einem Bein, dann wechseln."], "en": ["Stand with your back to the box and rest the top of your rear foot on it.", "Hold the weight plate at your chest with both hands.", "Sink slightly into the split squat, torso leaning a little forward.", "Bounce up quickly and briefly off your front leg.", "Land on the ball of your foot and take off again straight away.", "Do all reps on one leg, then switch."]}'),
  ('bulgarian_split_double_plate_taps', 'rapid_single_leg_side_plate_taps', 'Bulgarian Split Double Plate Taps', 30, 5,
   'calf', 'plyometric', null, 'unilateral', 'frontal',
   'duration', 'submaximal', 'reactive', 'lateral', null,
   array['plyo', 'kondition'], 'agility', array['primary', 'secondary'], array['gym', 'home'],
   '{"de": "Hinterer Fuß auf der Box, vor dir liegen zwei Hantelscheiben nebeneinander. Der vordere Fuß tippt so schnell wie möglich abwechselnd auf die linke und die rechte Scheibe. Trainiert schnelle Füße und Stabilität auf einem Bein. Die Zeit gilt pro Bein.", "en": "Rear foot on the box, two weight plates lying side by side in front of you. Your front foot taps the left and right plate alternately as fast as you can. Builds fast feet and single-leg stability. The time is per leg."}',
   '{"de": ["Zwei Hantelscheiben nebeneinander flach vor die Box legen.", "Mit dem Rücken zur Box stehen und den hinteren Fuß mit dem Spann darauflegen.", "Der vordere Fuß steht zwischen den Scheiben, Knie leicht gebeugt.", "Abwechselnd schnell auf die linke und die rechte Scheibe tippen.", "Nur mit dem Fußballen tippen, die Arme laufen mit.", "Nach der Zeit Bein wechseln."], "en": ["Lay two weight plates flat side by side in front of the box.", "Stand with your back to the box and rest the top of your rear foot on it.", "Your front foot is between the plates, knee slightly bent.", "Tap the left and right plate alternately as fast as you can.", "Tap only with the ball of your foot, arms moving along.", "Switch legs when the time is up."]}'),
  ('dumbbell_split_squat_iso_hold', 'dumbbell_bulgarian_split_squat', 'Dumbbell Split Squat Iso Hold', 10, 5,
   'quad', 'isometric', 'knee_dominant', 'unilateral', 'sagittal',
   'duration', null, null, null, 'yielding',
   array['accessory'], 'squat_patterns', array['accessory'], array['gym', 'home'],
   '{"de": "Hinterer Fuß auf der Box, vorderer Fuß leicht erhöht, eine Kurzhantel vor der Brust. In der tiefen Position des Split Squats halten. Kräftigt Oberschenkel und Gesäß und macht Knie und Sehnen belastbar. Ruhig atmen, nicht absinken. Die Zeit gilt pro Bein.", "en": "Rear foot on the box, front foot slightly raised, a dumbbell held at your chest. Hold the bottom position of the split squat. Strengthens the thighs and glutes and makes knees and tendons more resilient. Breathe calmly and don''t sink. The time is per leg."}',
   '{"de": ["Vorderen Fuß auf eine flache Erhöhung stellen, zum Beispiel eine Hantelscheibe.", "Hinteren Fuß mit dem Spann auf die Box legen.", "Eine Kurzhantel senkrecht vor der Brust halten.", "Absenken, bis der vordere Oberschenkel etwa waagerecht ist.", "Die Position halten, Oberkörper leicht nach vorn, Knie über dem Fuß.", "Nach der Zeit Bein wechseln."], "en": ["Place your front foot on a low step, for example a weight plate.", "Rest the top of your rear foot on the box.", "Hold a dumbbell upright at your chest.", "Lower until your front thigh is about horizontal.", "Hold the position, torso slightly forward, knee over the foot.", "Switch legs when the time is up."]}'),
  ('kneeling_med_ball_jump_to_single_leg', 'box_jump', 'Kneeling Med Ball Jump to Single-Leg Landing', 50, 7,
   'glute', 'legs', null, 'unilateral', 'sagittal',
   'reps', 'maximal', 'explosive', 'vertical', null,
   array['plyo'], 'vertical_jumps', array['primary', 'secondary'], array['gym', 'home', 'outdoor'],
   '{"de": "Aus dem Knien mit einem Medizinball vor dem Körper explosiv hochspringen und auf einem Bein landen. Trainiert Hüftstreckung ohne Ausholbewegung der Beine und eine stabile einbeinige Landung. Den Ball eng am Körper halten. Die Vorgabe gilt pro Landebein.", "en": "From kneeling, with a medicine ball in front of you, jump up explosively and land on one leg. Builds hip extension without a leg countermovement and a stable single-leg landing. Keep the ball close to your body. The target is per landing leg."}',
   '{"de": ["Auf beiden Knien aufrecht stehen, Fußspitzen aufgestellt.", "Den Medizinball mit beiden Händen vor dem Körper halten.", "Ball kurz nach hinten zur Hüfte führen.", "Ball kraftvoll nach vorn-oben schwingen und explosiv aus der Hüfte hochspringen.", "Auf einem Bein in einer halben Kniebeuge landen, Knie über dem Fuß.", "Landung kurz halten, zurück auf die Knie und das Landebein wechseln."], "en": ["Kneel tall on both knees with your toes tucked under.", "Hold the medicine ball in front of you with both hands.", "Bring the ball back towards your hips.", "Swing the ball forward and up hard and jump explosively from your hips.", "Land on one leg in a half squat, knee over the foot.", "Hold the landing briefly, return to your knees and switch landing legs."]}'),
  ('band_resisted_pogos', 'pogos', 'Band Resisted Pogos', 20, 5,
   'calf', 'plyometric', null, 'bilateral', 'sagittal',
   'reps', 'submaximal', 'reactive', 'vertical', null,
   array['plyo', 'kondition'], 'reactive_jumps', array['primary', 'secondary'], array['gym', 'home'],
   '{"de": "Pogo-Sprünge zwischen zwei Kettlebells, an denen je ein langes Band hängt. Die Bänder ziehen dich nach unten, dadurch müssen die Sprunggelenke mehr Kraft aufbringen. Knie fast gestreckt, Fersen berühren den Boden nicht. Jeder Bodenkontakt ist eine Wiederholung.", "en": "Pogo hops between two kettlebells, each with a long band attached. The bands pull you down, so your ankles have to produce more force. Knees almost straight, heels never touch the floor. Each ground contact is one rep."}',
   '{"de": ["Je ein langes Band am Griff von zwei Kettlebells befestigen.", "Zwischen die Kettlebells stellen und die Bandenden mit gestreckten Armen greifen.", "Aufrecht stehen, Füße hüftbreit, Knie fast gestreckt.", "Aus den Sprunggelenken klein und schnell nach oben springen.", "Auf den Fußballen landen und sofort wieder abspringen.", "Gleichmäßigen, schnellen Rhythmus halten."], "en": ["Attach a long band to the handle of each of two kettlebells.", "Stand between the kettlebells and hold the band ends with straight arms.", "Stand tall, feet hip-width, knees almost straight.", "Hop up small and fast using your ankles.", "Land on the balls of your feet and bounce straight back up.", "Keep a steady, fast rhythm."]}'),
  ('kneeling_band_resisted_jump', 'jump_squat', 'Kneeling Band Resisted Jump', 40, 7,
   'glute', 'legs', null, 'bilateral', 'sagittal',
   'reps', 'maximal', 'explosive', 'vertical', null,
   array['plyo'], 'vertical_jumps', array['primary', 'secondary'], array['gym', 'home'],
   '{"de": "Mit langen Bändern an zwei Kettlebells aus dem Knien auf die Füße springen und direkt danach senkrecht hochspringen. Trainiert explosive Hüftstreckung und den schnellen Übergang von Landung zu Absprung. Die Bänder geben zusätzlichen Widerstand. Jede Kombination ist eine Wiederholung.", "en": "With long bands attached to two kettlebells, jump from kneeling onto your feet and straight into a vertical jump. Builds explosive hip extension and a fast switch from landing to take-off. The bands add resistance. Each combination is one rep."}',
   '{"de": ["Je ein langes Band am Griff von zwei Kettlebells befestigen.", "Zwischen den Kettlebells auf beide Knie gehen und die Bandenden greifen.", "Arme nach hinten schwingen und explosiv aus der Hüfte auf die Füße springen.", "In einer tiefen Hocke landen, Füße hüftbreit.", "Ohne Pause senkrecht so hoch wie möglich springen.", "Weich landen, zurück auf die Knie und neu starten."], "en": ["Attach a long band to the handle of each of two kettlebells.", "Kneel between the kettlebells and hold the band ends.", "Swing your arms back and jump explosively from your hips onto your feet.", "Land in a deep squat, feet hip-width.", "Without pausing, jump straight up as high as you can.", "Land softly, return to your knees and start again."]}'),
  ('seated_box_jump', 'box_jump', 'Seated Box Jump', 35, 7,
   'quad', 'plyometric', null, 'bilateral', 'sagittal',
   'reps', 'maximal', 'explosive', 'vertical', null,
   array['plyo'], 'vertical_jumps', array['primary', 'secondary'], array['gym', 'home', 'outdoor'],
   '{"de": "Aus dem Sitzen ohne Ausholbewegung der Beine auf eine Box springen. Trainiert Startkraft aus dem Stand, weil die Beine keinen Schwung holen können. Mit kräftigem Armschwung abspringen und leise landen.", "en": "Jump from a seated position onto a box without a leg countermovement. Builds starting strength because your legs can''t pre-load. Take off with a strong arm swing and land quietly."}',
   '{"de": ["Auf einer niedrigen Box oder Bank sitzen, eine höhere Box steht vor dir.", "Füße hüftbreit flach am Boden, Oberkörper aufrecht.", "Oberkörper leicht nach vorn lehnen, Arme nach hinten schwingen.", "Mit kräftigem Armschwung explosiv aus dem Sitzen abspringen.", "Mit beiden Füßen leise auf der Box landen, Knie über den Zehen.", "Heruntersteigen, wieder hinsetzen und neu starten."], "en": ["Sit on a low box or bench with a higher box in front of you.", "Feet hip-width and flat on the floor, torso upright.", "Lean your torso slightly forward and swing your arms back.", "Swing your arms hard and jump explosively from the seat.", "Land quietly on the box with both feet, knees over toes.", "Step down, sit back down and start again."]}'),
  ('single_leg_weight_release_box_jump', 'single_leg_box_jump', 'Single-Leg Weight Release Box Jump', 60, 8,
   'glute', 'plyometric', null, 'unilateral', 'sagittal',
   'reps', 'maximal', 'explosive', 'vertical', null,
   array['plyo'], 'vertical_jumps', array['primary', 'secondary'], array['gym'],
   '{"de": "Auf einem Bein mit zwei Kurzhanteln langsam in der Hüfte nach vorn beugen, die Hanteln unten fallen lassen und sofort auf die Box springen. Die Last verstärkt die Vorspannung, der Sprung ist danach umso explosiver. Nur auf Gummiboden. Die Vorgabe gilt pro Bein.", "en": "On one leg with two dumbbells, hinge slowly at the hips, drop the dumbbells at the bottom and jump straight onto the box. The load increases the pre-stretch, which makes the jump more explosive. Rubber floor only. The target is per leg."}',
   '{"de": ["Neben der Box stehen, in jeder Hand eine leichte Kurzhantel.", "Gewicht auf ein Bein, der andere Fuß berührt nur leicht mit der Spitze den Boden.", "Langsam in der Hüfte nach vorn beugen, Rücken gerade, Hanteln nah am Bein.", "Ganz unten die Hanteln loslassen.", "Sofort explosiv vom Standbein auf die Box springen und stabil landen.", "Heruntersteigen, Hanteln aufnehmen. Alle Wiederholungen auf einem Bein, dann wechseln."], "en": ["Stand next to the box with a light dumbbell in each hand.", "Put your weight on one leg; the other foot only lightly touches the floor with its toes.", "Hinge slowly forward at the hips, back flat, dumbbells close to your leg.", "Let go of the dumbbells at the bottom.", "Immediately jump explosively off the standing leg onto the box and land stable.", "Step down and pick up the dumbbells. Do all reps on one leg, then switch."]}');

insert into exercises (name, slug, category_id, body_region, dominant_region, movement_pattern, strength_pattern,
  covered_patterns, core_type, min_level, max_level, intensity_score, exercise_type, mobility_type,
  measurement_type, laterality, movement_type, is_explosive, isometric_type, plyo_type, plyo_slot, plyo_direction,
  sprint_type, is_sport_specific, image_group, family, dosing_override, roles, heavy_ok, power_type,
  description, description_i18n, steps_i18n)
select n.name, n.slug, k.category_id, n.body_region::body_region, k.dominant_region, n.movement_pattern::movement_pattern,
  n.strength_pattern::strength_pattern, null, null, n.min_level, 100, n.intensity, 'dynamic', null,
  n.measurement_type, n.laterality::laterality, n.movement_type::movement_type, n.plyo_type is not null,
  n.isometric_type::isometric_type, n.plyo_type::plyo_type, n.plyo_slot::plyo_slot, n.plyo_direction::plyo_direction,
  null, false, n.image_group::exercise_image_group, null, null, n.roles::exercise_role[], false,
  case when n.plyo_type is not null then 'plyometric'::power_type end,
  n.descr ->> 'en', n.descr, n.steps
from new_ex n
join exercises k on k.slug = n.src
where not exists (select 1 from exercises e where e.slug = n.slug);

-- Familien („höchstens eine je Tag“): Varianten derselben Bewegung nicht am selben Tag.
-- single_leg_box_jump und pogos haben keine family, ihre Familie kommt aus dem Slug
-- (single_leg_box_jump bzw. pogo) — die neuen Varianten bekommen denselben Namen.
update exercises e set family = v.family, updated_at = now()
from (values
  ('rapid_single_leg_side_plate_taps', 'plate_taps'),
  ('bulgarian_split_double_plate_taps', 'plate_taps'),
  ('single_leg_weight_release_box_jump', 'single_leg_box_jump'),
  ('band_resisted_pogos', 'pogo')
) as v(slug, family)
where e.slug = v.slug and e.family is distinct from v.family;

-- Halteübung nur als Accessory mit Fokus Knie (wie spanish_squat), nicht auf den Kraftplatz
update exercises set focus = 'knie', updated_at = now()
where slug = 'dumbbell_split_squat_iso_hold' and focus is distinct from 'knie';

-- Neuer Tag: Knie im Knien belastet (Start aus dem Knien)
insert into contraindication_tags (slug)
select 'kneeling_knee_pressure'
where not exists (select 1 from contraindication_tags where slug = 'kneeling_knee_pressure');

-- Equipment mit Gruppen: gleiche Gruppe = Alternativen, verschiedene Gruppen = alle nötig.
-- bulgarian_split_squat_high_knee_jump (Bestand, nur Bank): hinterer Fuß geht auch auf Box/Erhöhung.
insert into exercise_equipments (exercise_id, equipment_id, requirement_group)
select e.id, q.id, v.grp
from (values
  ('bulgarian_split_squat_high_knee_jump', 'plyo_box', 1),
  ('bulgarian_split_squat_high_knee_jump', 'elevation', 1),
  ('bulgarian_split_lateral_hop', 'bench', 1), ('bulgarian_split_lateral_hop', 'plyo_box', 1),
  ('bulgarian_split_lateral_hop', 'elevation', 1),
  ('plate_reactive_split_squat_jump', 'plate', 1), ('plate_reactive_split_squat_jump', 'bench', 2),
  ('plate_reactive_split_squat_jump', 'plyo_box', 2), ('plate_reactive_split_squat_jump', 'elevation', 2),
  ('bulgarian_split_double_plate_taps', 'plate', 1), ('bulgarian_split_double_plate_taps', 'bench', 2),
  ('bulgarian_split_double_plate_taps', 'plyo_box', 2), ('bulgarian_split_double_plate_taps', 'elevation', 2),
  ('dumbbell_split_squat_iso_hold', 'dumbbell', 1), ('dumbbell_split_squat_iso_hold', 'kettlebell', 1),
  ('dumbbell_split_squat_iso_hold', 'bench', 2), ('dumbbell_split_squat_iso_hold', 'plyo_box', 2),
  ('dumbbell_split_squat_iso_hold', 'elevation', 2),
  ('kneeling_med_ball_jump_to_single_leg', 'medicine_ball', 1),
  ('band_resisted_pogos', 'long_band', 1), ('band_resisted_pogos', 'kettlebell', 2),
  ('kneeling_band_resisted_jump', 'long_band', 1), ('kneeling_band_resisted_jump', 'kettlebell', 2),
  ('seated_box_jump', 'plyo_box', 1),
  ('single_leg_weight_release_box_jump', 'dumbbell', 1), ('single_leg_weight_release_box_jump', 'kettlebell', 1),
  ('single_leg_weight_release_box_jump', 'plyo_box', 2)
) as v(slug, equipment, grp)
join exercises e on e.slug = v.slug
join equipments q on q.slug = v.equipment
where not exists (select 1 from exercise_equipments y where y.exercise_id = e.id and y.equipment_id = q.id);

insert into exercise_environments (exercise_id, environment_id)
select e.id, v.id
from new_ex n
join exercises e on e.slug = n.slug
join environments v on v.slug = any(n.environments)
where not exists (select 1 from exercise_environments y where y.exercise_id = e.id and y.environment_id = v.id);

insert into exercise_blocks (exercise_id, block_type_id)
select e.id, t.id
from new_ex n
join exercises e on e.slug = n.slug
join block_types t on t.slug = any(n.blocks)
where not exists (select 1 from exercise_blocks y where y.exercise_id = e.id and y.block_type_id = t.id);

insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select e.id, t.id
from (values
  ('bulgarian_split_lateral_hop', 'ankle_plantar_load_explosive'), ('bulgarian_split_lateral_hop', 'ankle_lateral_stress'),
  ('plate_reactive_split_squat_jump', 'ankle_plantar_load_explosive'), ('plate_reactive_split_squat_jump', 'jumping_landing'),
  ('bulgarian_split_double_plate_taps', 'ankle_plantar_load_explosive'), ('bulgarian_split_double_plate_taps', 'ankle_lateral_stress'),
  ('dumbbell_split_squat_iso_hold', 'hip_flexion_loaded_deep'), ('dumbbell_split_squat_iso_hold', 'deep_knee_flexion_loaded'),
  ('kneeling_med_ball_jump_to_single_leg', 'jumping_landing'),
  ('kneeling_med_ball_jump_to_single_leg', 'ankle_plantar_load_explosive'),
  ('kneeling_med_ball_jump_to_single_leg', 'kneeling_knee_pressure'),
  ('band_resisted_pogos', 'ankle_plantar_load_explosive'),
  ('kneeling_band_resisted_jump', 'jumping_landing'),
  ('kneeling_band_resisted_jump', 'kneeling_knee_pressure'),
  ('seated_box_jump', 'jumping_landing'), ('seated_box_jump', 'ankle_plantar_load_explosive'),
  ('single_leg_weight_release_box_jump', 'jumping_landing'),
  ('single_leg_weight_release_box_jump', 'ankle_plantar_load_explosive')
) as v(slug, tag)
join exercises e on e.slug = v.slug
join contraindication_tags t on t.slug = v.tag
where not exists (
  select 1 from exercise_contraindications x
  where x.exercise_id = e.id and x.contraindication_tag_id = t.id);

-- Bestand: Kniestand und Halbkniestand, also Gewicht oder Last direkt auf dem Knie.
-- Nicht: Vierfüßlerstand (geringe Kniebelastung, wertvoll bei Knieproblemen), childs_pose
-- (Gewicht auf den Schienbeinen), bear_crawl (Knie in der Luft), hip_cars (auch im Stand).
insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select e.id, t.id
from exercises e
join contraindication_tags t on t.slug = 'kneeling_knee_pressure'
where e.slug in (
  'ab_wheel_rollout', 'banded_ankle_distraction', 'banded_lat_pulldown',
  'half_kneeling_kb_chops', 'half_kneeling_rotational_med_ball_slam', 'half_kneeling_single_arm_cable_row',
  'half_kneeling_single_arm_cable_row_rotation', 'hip_flexion_lift_off', 'hip_flexor_lunge_stretch',
  'kneeling_adductor_stretch', 'kneeling_lat_stretch', 'kneeling_oscillatory_pallof_hold',
  'kneeling_plyo_push_up', 'landmine_press', 'nordic_hamstring_curl',
  'tall_kneeling_alternating_landmine_press', 'turkish_get_up', 'weighted_thoracic_extension')
and not exists (
  select 1 from exercise_contraindications x
  where x.exercise_id = e.id and x.contraindication_tag_id = t.id);

insert into exercise_regions (exercise_id, region, role)
select e.id, v.region::body_region, v.role::exercise_region_role
from (values
  ('bulgarian_split_lateral_hop', 'calf', 'primary'), ('bulgarian_split_lateral_hop', 'quad', 'secondary'),
  ('plate_reactive_split_squat_jump', 'quad', 'primary'), ('plate_reactive_split_squat_jump', 'glute', 'secondary'),
  ('bulgarian_split_double_plate_taps', 'calf', 'primary'),
  ('dumbbell_split_squat_iso_hold', 'quad', 'primary'), ('dumbbell_split_squat_iso_hold', 'glute', 'secondary'),
  ('kneeling_med_ball_jump_to_single_leg', 'glute', 'primary'),
  ('kneeling_med_ball_jump_to_single_leg', 'quad', 'secondary'),
  ('band_resisted_pogos', 'calf', 'primary'),
  ('kneeling_band_resisted_jump', 'glute', 'primary'), ('kneeling_band_resisted_jump', 'quad', 'secondary'),
  ('seated_box_jump', 'quad', 'primary'), ('seated_box_jump', 'glute', 'secondary'),
  ('single_leg_weight_release_box_jump', 'glute', 'primary'),
  ('single_leg_weight_release_box_jump', 'hamstring', 'secondary')
) as v(slug, region, role)
join exercises e on e.slug = v.slug
where not exists (select 1 from exercise_regions x where x.exercise_id = e.id and x.region = v.region::body_region);

commit;
