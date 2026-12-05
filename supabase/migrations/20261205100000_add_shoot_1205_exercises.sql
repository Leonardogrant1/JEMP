-- Dreh 05.12.: sechs neue Übungen (Karten im Rohvideo mit „(neu)" markiert,
-- Clips im Medienpool). Jede übernimmt die Eigenschaften ihrer nächsten
-- Verwandten und weicht nur dort ab, wo die Ausführung es verlangt.
--
-- Eigene Festlegungen (bitte prüfen):
--   - crossover_plyo_push_up (von clap_push_up): Hände auf zwei Platten, Arme
--     kreuzen in der Luft; ab Level 40, Intensität 7. Equipment Platte.
--   - plate_in_and_outs (von clap_push_up): Hände springen zwischen Platte
--     (eng) und Boden (weit); kleinere Flughöhe, darum ab Level 25, Intensität 6.
--   - plyo_push_up_taps (von clap_push_up): im Flug mit beiden Händen eine
--     Platte vor dem Kopf antippen; ab Level 25, Intensität 7.
--   - plyo_push_up_to_single_arm_plank (von clap_push_up): explosiv
--     hochdrücken, mit einer Hand auf der Scheibe landen und die einarmige
--     Planke halten; alternating, ab Level 50, Intensität 8, core_type stability.
--   - single_arm_stability_row (von renegade_row): Stützhand auf der
--     Kettlebell, die andere Hand rudert; unilateral, ab Level 45,
--     Intensität 6. Equipment Kurzhantel + Kettlebell.
--   - tall_kneeling_alternating_landmine_press (von landmine_press): beide
--     Knie am Boden, Arme im Wechsel; alternating, ab Level 15, Intensität 5.
--
-- Ohne Video/Thumbnail. Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

insert into exercises (name, slug, category_id, body_region, dominant_region, movement_pattern, strength_pattern,
  covered_patterns, core_type, min_level, max_level, intensity_score, exercise_type, mobility_type, plyo_type,
  plyo_direction, measurement_type, laterality, movement_type, is_explosive, is_sport_specific, image_group,
  description, description_i18n)
select v.name, v.slug, k.category_id, k.body_region, k.dominant_region, k.movement_pattern, k.strength_pattern,
  k.covered_patterns, coalesce(v.core_type::core_type, k.core_type),
  v.min_level, k.max_level, v.intensity_score, k.exercise_type, k.mobility_type, k.plyo_type,
  k.plyo_direction, k.measurement_type, v.laterality::laterality, k.movement_type, k.is_explosive,
  k.is_sport_specific, k.image_group,
  v.descr::jsonb ->> 'en', v.descr::jsonb
from (values
  ('Crossover Plyo Push-up', 'crossover_plyo_push_up', 'clap_push_up', 40, 7, 'bilateral', null,
   '{"de": "Liegestützposition, je eine Hand auf einer Hantelscheibe, Körper in einer Linie. Brust zwischen die Scheiben absenken und explosiv hochdrücken, sodass die Hände abheben. In der Luft die Arme vor der Brust kreuzen, wieder öffnen und weich auf den Scheiben landen. Direkt in die nächste Wiederholung gehen. Rumpf fest, Hüfte hängt nicht durch.", "en": "Push-up position with one hand on each weight plate, body in a straight line. Lower your chest between the plates and push up explosively so your hands leave the plates. Cross your arms in front of your chest in the air, open them again and land softly on the plates. Go straight into the next rep. Keep your core tight and do not let your hips sag."}'),
  ('Plate In and Outs', 'plate_in_and_outs', 'clap_push_up', 25, 6, 'bilateral', null,
   '{"de": "Liegestützposition, beide Hände eng auf einer Hantelscheibe. Explosiv abdrücken und mit den Händen weit links und rechts neben der Scheibe auf dem Boden landen, in den Liegestütz abfedern. Wieder explosiv hochdrücken und eng auf der Scheibe landen. Zügig im Wechsel arbeiten, Rumpf fest, Ellbogen bei der Landung leicht gebeugt.", "en": "Push-up position with both hands close together on a weight plate. Push off explosively and land with your hands wide on the floor on either side of the plate, absorbing into a push-up. Push up explosively again and land narrow on the plate. Work at a quick rhythm, core tight, elbows slightly bent on landing."}'),
  ('Plyo Push-up Taps', 'plyo_push_up_taps', 'clap_push_up', 25, 7, 'bilateral', null,
   '{"de": "Liegestützposition, eine Hantelscheibe liegt vor dem Kopf auf dem Boden. Brust absenken und explosiv hochdrücken, sodass die Hände abheben. In der Luft mit beiden Händen die Scheibe antippen, Hände zurückziehen und weich in der Ausgangsposition landen. Rumpf fest, Hüfte bleibt in einer Linie mit den Schultern.", "en": "Push-up position with a weight plate on the floor in front of your head. Lower your chest and push up explosively so your hands leave the floor. Tap the plate with both hands in the air, pull your hands back and land softly in the start position. Keep your core tight and your hips in line with your shoulders."}'),
  ('Plyo Push-up to Single-Arm Plank', 'plyo_push_up_to_single_arm_plank', 'clap_push_up', 50, 8, 'alternating', 'stability',
   '{"de": "Liegestützposition neben einer Hantelscheibe, Füße etwas weiter als hüftbreit. Brust absenken und explosiv hochdrücken, sodass eine Hand auf der Scheibe landet. Die Landung abfangen und direkt in die einarmige Planke gehen: die freie Hand abheben und kurz halten. Hüfte und Schultern bleiben parallel zum Boden — nicht aufdrehen. Kontrolliert zurück auf den Boden, dann die Seite wechseln. Es zählt eine stabile, ruhige Landung, nicht das Tempo.", "en": "Push-up position next to a weight plate, feet slightly wider than hip-width. Lower your chest and push up explosively so that one hand lands on the plate. Absorb the landing and go straight into a single-arm plank: lift the free hand and hold briefly. Keep hips and shoulders square to the floor — do not rotate open. Return to the floor under control, then switch sides. Aim for a stable, quiet landing, not for speed."}'),
  ('Single-Arm Stability Row', 'single_arm_stability_row', 'renegade_row', 45, 6, 'unilateral', null,
   '{"de": "Liegestützposition, eine Hand stützt auf dem Griff einer Kettlebell, die andere hält eine Kurzhantel. Füße etwas weiter als hüftbreit. Die Kurzhantel zur Hüfte rudern, Ellbogen eng am Körper, kontrolliert ablassen. Die Stützseite hält den Körper ruhig — Hüfte und Schultern bleiben parallel zum Boden. Alle Wiederholungen auf einer Seite, dann wechseln.", "en": "Push-up position with one hand supported on a kettlebell handle and the other holding a dumbbell. Feet slightly wider than hip-width. Row the dumbbell to your hip with the elbow close to your body, lower under control. The support side keeps your body still — hips and shoulders stay square to the floor. Do all reps on one side, then switch."}'),
  ('Tall-Kneeling Alternating Landmine Press', 'tall_kneeling_alternating_landmine_press', 'landmine_press', 15, 5, 'alternating', null,
   '{"de": "Auf beide Knie gehen, Oberkörper aufrecht, Hüfte gestreckt. Das Ende der Langhantel mit einer Hand an der Schulter halten. Die Hantel nach vorn oben drücken, bis der Arm gestreckt ist, kontrolliert zurück zur Brust führen und dort die Hand wechseln. Mit dem anderen Arm drücken. Gesäß und Bauch bleiben angespannt, kein Hohlkreuz.", "en": "Kneel on both knees with your torso upright and hips extended. Hold the end of the barbell at your shoulder with one hand. Press it up and forward until the arm is straight, bring it back to your chest under control and switch hands there. Press with the other arm. Keep glutes and abs tight and do not arch your lower back."}')
) as v(name, slug, source_slug, min_level, intensity_score, laterality, core_type, descr)
join exercises k on k.slug = v.source_slug
where not exists (select 1 from exercises e where e.slug = v.slug);

-- Equipment: wie die Verwandte, dazu das zusätzliche Gerät der Variante
insert into exercise_equipments (exercise_id, equipment_id)
select n.id, x.equipment_id
from (values
  ('crossover_plyo_push_up', 'clap_push_up'),
  ('plate_in_and_outs', 'clap_push_up'),
  ('plyo_push_up_taps', 'clap_push_up'),
  ('plyo_push_up_to_single_arm_plank', 'clap_push_up'),
  ('single_arm_stability_row', 'renegade_row'),
  ('tall_kneeling_alternating_landmine_press', 'landmine_press')
) as v(slug, source_slug)
join exercises n on n.slug = v.slug
join exercises k on k.slug = v.source_slug
join exercise_equipments x on x.exercise_id = k.id
where not exists (
  select 1 from exercise_equipments y where y.exercise_id = n.id and y.equipment_id = x.equipment_id);

insert into exercise_equipments (exercise_id, equipment_id)
select e.id, eq.id
from (values
  ('crossover_plyo_push_up', 'plate'),
  ('plate_in_and_outs', 'plate'),
  ('plyo_push_up_taps', 'plate'),
  ('plyo_push_up_to_single_arm_plank', 'plate'),
  ('single_arm_stability_row', 'kettlebell')
) as v(exercise_slug, equipment_slug)
join exercises e on e.slug = v.exercise_slug
join equipments eq on eq.slug = v.equipment_slug
where not exists (
  select 1 from exercise_equipments ee where ee.exercise_id = e.id and ee.equipment_id = eq.id
);

-- Umgebungen, Blöcke, Regionen, Kontraindikationen und Sportgruppen von der Verwandten übernehmen
insert into exercise_environments (exercise_id, environment_id)
select n.id, x.environment_id
from (values
  ('crossover_plyo_push_up', 'clap_push_up'),
  ('plate_in_and_outs', 'clap_push_up'),
  ('plyo_push_up_taps', 'clap_push_up'),
  ('plyo_push_up_to_single_arm_plank', 'clap_push_up'),
  ('single_arm_stability_row', 'renegade_row'),
  ('tall_kneeling_alternating_landmine_press', 'landmine_press')
) as v(slug, source_slug)
join exercises n on n.slug = v.slug
join exercises k on k.slug = v.source_slug
join exercise_environments x on x.exercise_id = k.id
where not exists (
  select 1 from exercise_environments y where y.exercise_id = n.id and y.environment_id = x.environment_id);

insert into exercise_blocks (exercise_id, block_type_id)
select n.id, b.block_type_id
from (values
  ('crossover_plyo_push_up', 'clap_push_up'),
  ('plate_in_and_outs', 'clap_push_up'),
  ('plyo_push_up_taps', 'clap_push_up'),
  ('plyo_push_up_to_single_arm_plank', 'clap_push_up'),
  ('single_arm_stability_row', 'renegade_row'),
  ('tall_kneeling_alternating_landmine_press', 'landmine_press')
) as v(slug, source_slug)
join exercises n on n.slug = v.slug
join exercises k on k.slug = v.source_slug
join exercise_blocks b on b.exercise_id = k.id
where not exists (
  select 1 from exercise_blocks x where x.exercise_id = n.id and x.block_type_id = b.block_type_id);

insert into exercise_regions (exercise_id, region, role)
select n.id, r.region, r.role
from (values
  ('crossover_plyo_push_up', 'clap_push_up'),
  ('plate_in_and_outs', 'clap_push_up'),
  ('plyo_push_up_taps', 'clap_push_up'),
  ('plyo_push_up_to_single_arm_plank', 'clap_push_up'),
  ('single_arm_stability_row', 'renegade_row'),
  ('tall_kneeling_alternating_landmine_press', 'landmine_press')
) as v(slug, source_slug)
join exercises n on n.slug = v.slug
join exercises k on k.slug = v.source_slug
join exercise_regions r on r.exercise_id = k.id
where not exists (select 1 from exercise_regions x where x.exercise_id = n.id and x.region = r.region);

insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select n.id, c.contraindication_tag_id
from (values
  ('crossover_plyo_push_up', 'clap_push_up'),
  ('plate_in_and_outs', 'clap_push_up'),
  ('plyo_push_up_taps', 'clap_push_up'),
  ('plyo_push_up_to_single_arm_plank', 'clap_push_up'),
  ('single_arm_stability_row', 'renegade_row'),
  ('tall_kneeling_alternating_landmine_press', 'landmine_press')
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
  ('crossover_plyo_push_up', 'clap_push_up'),
  ('plate_in_and_outs', 'clap_push_up'),
  ('plyo_push_up_taps', 'clap_push_up'),
  ('plyo_push_up_to_single_arm_plank', 'clap_push_up'),
  ('single_arm_stability_row', 'renegade_row'),
  ('tall_kneeling_alternating_landmine_press', 'landmine_press')
) as v(slug, source_slug)
join exercises n on n.slug = v.slug
join exercises k on k.slug = v.source_slug
join exercise_sport_groups g on g.exercise_id = k.id
where not exists (
  select 1 from exercise_sport_groups x where x.exercise_id = n.id and x.sport_group = g.sport_group);

commit;
