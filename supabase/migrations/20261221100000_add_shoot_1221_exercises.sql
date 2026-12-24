-- Dreh 21.12. (Gym). 4 neu:
--   box_squat                         — Langhantel hinten, beidbeinig auf die Box setzen
--   barbell_single_leg_box_squat      — Langhantel hinten, einbeinig auf die Box setzen
--   weighted_copenhagen_plank         — Copenhagen Plank, Kurzhantel auf der Hüfte
--   weighted_copenhagen_hip_adduction — Copenhagen Hip Adduction, Kurzhantel auf der Hüfte
-- Leonardo 21.12.: Box Squat Familie bilateral_squat (wie Back Squat). Neue Familie single_leg_squat
-- für den Einbein-Box-Squat + pistol_squat, assisted_pistol_squat, landmine_single_leg_squat, reverse_landmine_pistol_squat.
-- Weighted Copenhagen je eigene Übung, Familie mit der Variante ohne Gewicht, höheres Level, nur Gym.
-- Bei beiden Box Squats: Rücken nicht abrollen (Hinweis in Beschreibung + Schritten).
--
-- Ohne Video/Thumbnail. Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

create temp table new_ex (slug text, src text, name text, min_level int, intensity int,
  body_region text, movement_pattern text, strength_pattern text, laterality text, movement_type text,
  measurement_type text, isometric_type text, roles text[], image_group text, family text, heavy_ok boolean,
  focus text, blocks text[], environments text[], descr jsonb, steps jsonb) on commit drop;

insert into new_ex values
  ('box_squat', 'back_squat', 'Box Squat', 20, 7,
   'quad', 'legs', 'knee_dominant', 'bilateral', 'sagittal', 'reps', null,
   array['kraft'], 'squat_patterns', 'bilateral_squat', true, null,
   array['primary', 'secondary'], array['gym'],
   '{"de": "Kniebeuge mit der Langhantel auf dem oberen Rücken, bei der du dich kontrolliert auf eine Box setzt und wieder aufstehst. Die Box gibt eine feste Tiefe vor und lehrt, die Hüfte nach hinten zu schieben. Stärkt Oberschenkel und Gesäß. Wichtig: Auf der Box den Rücken nicht abrollen, der Oberkörper bleibt gespannt und gerade.", "en": "A squat with the barbell on your upper back where you sit down on a box under control and stand back up. The box sets a fixed depth and teaches you to push your hips back. Strengthens the quads and glutes. Important: don''t round or roll your back on the box; your torso stays braced and straight."}',
   '{"de": ["Eine Box hinter dich stellen, so hoch, dass die Oberschenkel beim Sitzen etwa waagrecht sind.", "Die Langhantel im Rack auf den oberen Rücken legen, ausheben und einen Schritt vor die Box gehen. Füße etwa schulterbreit.", "Rumpf fest anspannen, die Hüfte nach hinten schieben und kontrolliert absenken.", "Kurz auf der Box absetzen, ohne die Spannung zu verlieren. Den Rücken nicht abrollen und nicht nach hinten kippen, der Oberkörper bleibt gerade.", "Kraftvoll über die ganzen Füße aufstehen, bis Hüfte und Knie gestreckt sind."], "en": ["Place a box behind you, high enough that your thighs are about parallel when seated.", "Set the barbell on your upper back in the rack, unrack it and step in front of the box. Feet about shoulder-width.", "Brace your core, push your hips back and lower under control.", "Sit briefly on the box without losing tension. Don''t round or roll your back and don''t rock backwards; your torso stays straight.", "Drive up through your whole feet until your hips and knees are straight."]}'),
  ('barbell_single_leg_box_squat', 'back_squat', 'Barbell Single Leg Box Squat', 40, 7,
   'quad', 'legs', 'knee_dominant', 'unilateral', 'sagittal', 'reps', null,
   array['kraft'], 'squat_patterns', 'single_leg_squat', false, null,
   array['primary', 'secondary'], array['gym'],
   '{"de": "Einbeinige Kniebeuge mit der Langhantel auf dem oberen Rücken, bei der du dich auf eine Box setzt und auf einem Bein wieder aufstehst. Die Box gibt die Tiefe vor und macht die schwere einbeinige Kniebeuge kontrollierbar. Stärkt Oberschenkel und Gesäß und die Stabilität im Knie. Wichtig: Auf der Box den Rücken nicht abrollen, der Oberkörper bleibt gespannt und gerade. Die Vorgabe gilt pro Seite.", "en": "A single-leg squat with the barbell on your upper back where you sit down on a box and stand back up on one leg. The box sets the depth and makes a loaded single-leg squat controllable. Strengthens the quads and glutes and knee stability. Important: don''t round or roll your back on the box; your torso stays braced and straight. The target is per side."}',
   '{"de": ["Eine Box hinter dich stellen, so hoch, dass der Oberschenkel beim Sitzen etwa waagrecht ist.", "Die Langhantel im Rack auf den oberen Rücken legen, ausheben und vor die Box gehen.", "Ein Bein leicht nach vorn anheben, das Gewicht liegt auf dem Standbein.", "Rumpf anspannen, die Hüfte nach hinten schieben und kontrolliert auf die Box absenken. Das Knie bleibt über dem Fuß.", "Kurz absetzen, ohne den Rücken abzurollen oder nach hinten zu kippen. Der Oberkörper bleibt gerade.", "Über das Standbein aufstehen, ohne mit dem anderen Fuß abzustützen. Alle Wiederholungen auf einer Seite, dann wechseln."], "en": ["Place a box behind you, high enough that your thigh is about parallel when seated.", "Set the barbell on your upper back in the rack, unrack it and step in front of the box.", "Lift one leg slightly forward; your weight is on the standing leg.", "Brace your core, push your hips back and lower onto the box under control. Keep the knee over the foot.", "Sit briefly without rounding or rolling your back or rocking backwards. Your torso stays straight.", "Stand up through the standing leg without pushing off with the other foot. Do all reps on one side, then switch."]}'),
  ('weighted_copenhagen_plank', 'copenhagen_plank', 'Weighted Copenhagen Plank', 40, 6,
   'groin', 'isometric', null, 'unilateral', 'frontal', 'duration', 'yielding',
   array['accessory'], 'hip_thrust', 'copenhagen_plank', false, 'leiste',
   array['accessory'], array['gym'],
   '{"de": "Copenhagen Plank mit einer Kurzhantel auf der Hüfte. Der obere Fuß liegt auf einer Bank, der Körper bildet eine gerade Linie und wird über die Innenseite des oberen Beins gehalten. Das Zusatzgewicht macht die Haltung deutlich schwerer. Stärkt die Adduktoren und schützt vor Leistenproblemen. Die Vorgabe gilt pro Seite.", "en": "A Copenhagen plank with a dumbbell resting on your hip. Your top foot is on a bench and your body forms a straight line, held up by the inside of your top leg. The extra weight makes the hold much harder. Strengthens the adductors and protects against groin problems. The target is per side."}',
   '{"de": ["Seitlich neben eine Bank legen, auf den Unterarm stützen.", "Den oberen Fuß mit der Innenseite auf die Bank legen, das untere Bein liegt darunter.", "Eine Kurzhantel mit der freien Hand auf der Hüfte festhalten.", "Die Hüfte anheben, bis der Körper eine gerade Linie bildet.", "Die Position halten, die Hüfte sinkt nicht ab.", "Kontrolliert ablegen, dann die Seite wechseln."], "en": ["Lie on your side next to a bench, propped on your forearm.", "Place the inside of your top foot on the bench, bottom leg underneath.", "Hold a dumbbell on your hip with your free hand.", "Lift your hips until your body forms a straight line.", "Hold the position without letting your hips drop.", "Lower under control, then switch sides."]}'),
  ('weighted_copenhagen_hip_adduction', 'copenhagen_hip_adduction', 'Weighted Copenhagen Hip Adduction', 40, 7,
   'groin', 'legs', null, 'unilateral', 'frontal', 'reps', null,
   array['accessory'], 'hip_thrust', 'copenhagen_hip_adduction', false, 'leiste',
   array['accessory'], array['gym'],
   '{"de": "Copenhagen Hip Adduction mit einer Kurzhantel auf der Hüfte. Der obere Fuß liegt auf einer Bank, die Hüfte wird über die Innenseite des oberen Beins angehoben und wieder abgesenkt. Das Zusatzgewicht macht jede Wiederholung deutlich schwerer. Stärkt die Adduktoren und schützt vor Leistenproblemen. Die Vorgabe gilt pro Seite.", "en": "A Copenhagen hip adduction with a dumbbell resting on your hip. Your top foot is on a bench and you raise and lower your hips using the inside of your top leg. The extra weight makes every rep much harder. Strengthens the adductors and protects against groin problems. The target is per side."}',
   '{"de": ["Seitlich neben eine Bank legen, auf den Unterarm stützen.", "Den oberen Fuß mit der Innenseite auf die Bank legen, das untere Bein liegt darunter.", "Eine Kurzhantel mit der freien Hand auf der Hüfte festhalten.", "Die Hüfte anheben, bis der Körper eine gerade Linie bildet, und das untere Bein zur Bank führen.", "Kontrolliert wieder absenken, bis die Hüfte knapp über dem Boden ist.", "Alle Wiederholungen auf einer Seite, dann wechseln."], "en": ["Lie on your side next to a bench, propped on your forearm.", "Place the inside of your top foot on the bench, bottom leg underneath.", "Hold a dumbbell on your hip with your free hand.", "Lift your hips until your body forms a straight line and bring your bottom leg up towards the bench.", "Lower under control until your hips are just above the floor.", "Do all reps on one side, then switch."]}');

insert into exercises (name, slug, category_id, body_region, dominant_region, movement_pattern, strength_pattern,
  covered_patterns, core_type, min_level, max_level, intensity_score, exercise_type, mobility_type,
  measurement_type, laterality, movement_type, is_explosive, isometric_type, plyo_type, plyo_slot, plyo_direction,
  sprint_type, is_sport_specific, image_group, family, dosing_override, roles, heavy_ok, power_type,
  focus, description, description_i18n, steps_i18n)
select n.name, n.slug, k.category_id, n.body_region::body_region, k.dominant_region, n.movement_pattern::movement_pattern,
  n.strength_pattern::strength_pattern, null, null, n.min_level, 100, n.intensity, 'dynamic', null,
  n.measurement_type, n.laterality::laterality, n.movement_type::movement_type, false,
  n.isometric_type::isometric_type, null, null, null,
  null, false, n.image_group::exercise_image_group, n.family, null, n.roles::exercise_role[], n.heavy_ok, null,
  n.focus::accessory_focus, n.descr ->> 'en', n.descr, n.steps
from new_ex n
join exercises k on k.slug = n.src
where not exists (select 1 from exercises e where e.slug = n.slug);

-- Familien an Bestandsübungen (Leonardo 21.12.).
update exercises set family = 'single_leg_squat', updated_at = now()
where slug in ('pistol_squat', 'assisted_pistol_squat', 'landmine_single_leg_squat', 'reverse_landmine_pistol_squat')
  and family is distinct from 'single_leg_squat';
update exercises set family = 'copenhagen_plank', updated_at = now()
where slug = 'copenhagen_plank' and family is distinct from 'copenhagen_plank';
update exercises set family = 'copenhagen_hip_adduction', updated_at = now()
where slug = 'copenhagen_hip_adduction' and family is distinct from 'copenhagen_hip_adduction';

-- Equipment mit Gruppen: gleiche Gruppe = Alternativen, verschiedene Gruppen = alle nötig.
insert into exercise_equipments (exercise_id, equipment_id, requirement_group)
select e.id, q.id, v.grp
from (values
  ('box_squat', 'barbell', 1), ('box_squat', 'squat_rack', 2),
  ('box_squat', 'plyo_box', 3), ('box_squat', 'bench', 3),
  ('barbell_single_leg_box_squat', 'barbell', 1), ('barbell_single_leg_box_squat', 'squat_rack', 2),
  ('barbell_single_leg_box_squat', 'plyo_box', 3), ('barbell_single_leg_box_squat', 'bench', 3),
  ('weighted_copenhagen_plank', 'bench', 1), ('weighted_copenhagen_plank', 'elevation', 1),
  ('weighted_copenhagen_plank', 'dumbbell', 2), ('weighted_copenhagen_plank', 'kettlebell', 2),
  ('weighted_copenhagen_plank', 'plate', 2),
  ('weighted_copenhagen_hip_adduction', 'bench', 1), ('weighted_copenhagen_hip_adduction', 'elevation', 1),
  ('weighted_copenhagen_hip_adduction', 'dumbbell', 2), ('weighted_copenhagen_hip_adduction', 'kettlebell', 2),
  ('weighted_copenhagen_hip_adduction', 'plate', 2)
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
  ('box_squat', 'deep_knee_flexion_loaded'), ('box_squat', 'knee_extension_loaded'),
  ('box_squat', 'spinal_compression_heavy'),
  ('barbell_single_leg_box_squat', 'deep_knee_flexion_loaded'),
  ('barbell_single_leg_box_squat', 'knee_extension_loaded'),
  ('barbell_single_leg_box_squat', 'spinal_compression_heavy'),
  ('weighted_copenhagen_plank', 'adductor_loaded_stretch'),
  ('weighted_copenhagen_hip_adduction', 'adductor_loaded_stretch')
) as v(slug, tag)
join exercises e on e.slug = v.slug
join contraindication_tags t on t.slug = v.tag
where not exists (
  select 1 from exercise_contraindications x
  where x.exercise_id = e.id and x.contraindication_tag_id = t.id);

insert into exercise_regions (exercise_id, region, role)
select e.id, v.region::body_region, v.role::exercise_region_role
from (values
  ('box_squat', 'quad', 'primary'), ('box_squat', 'glute', 'secondary'),
  ('barbell_single_leg_box_squat', 'quad', 'primary'), ('barbell_single_leg_box_squat', 'glute', 'secondary'),
  ('weighted_copenhagen_plank', 'groin', 'primary'),
  ('weighted_copenhagen_hip_adduction', 'groin', 'primary')
) as v(slug, region, role)
join exercises e on e.slug = v.slug
where not exists (select 1 from exercise_regions x where x.exercise_id = e.id and x.region = v.region::body_region);

commit;
