-- Dreh 10.12. (Explosiv-Hebungen + Bänder):
--   neu: single_leg_broad_jump              — einbeinig abspringen, beidbeinig landen (Kopie von broad_jump)
--   neu: kettlebell_clean                   — einarmiger Clean mit Kettlebell (Kopie von dumbbell_clean)
--   neu: double_dumbbell_clean              — Clean mit zwei Kurzhanteln, ohne Drücken (Kopie von double_dumbbell_clean_and_press)
--   neu: single_arm_dumbbell_clean_and_press — einarmig (Kopie von double_dumbbell_clean_and_press)
--   neu: banded_overhead_triceps_extension  — Trizepsstrecken über Kopf mit Band (Kopie von banded_triceps_extension)
--   neu: banded_bent_over_row               — vorgebeugtes Rudern, Band unter den Füßen (Kopie von banded_row)
--   neu: banded_chest_press                 — stehendes Brustdrücken, Band hinter dem Körper (Kopie von banded_chest_press_floor)
--   neu: banded_glute_bridge                — Glute Bridge mit Miniband über den Knien (Kopie von glute_bridge)
--   neu: standing_banded_hip_abduction      — stehendes Abspreizen gegen das Band (Kopie von standing_hip_abduction)
--   umbenannt: resisted_hip_cars → „Banded Hip CARs“ (so heißt die Übung im Clip und im Explainer)
--
-- Ohne Video/Thumbnail. Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

create temp table new_ex (slug text, src text, name text, min_level int, intensity int, equipment text,
  laterality text, measurement text, descr jsonb) on commit drop;

insert into new_ex values
  ('single_leg_broad_jump', 'broad_jump', 'Single Leg Broad Jump', 20, 7, null, 'unilateral', null,
   '{"de": "Auf einem Bein stehen, Knie leicht gebeugt. Arme nach hinten schwingen, kurz in die Hüfte sinken und dann explosiv vom Standbein so weit wie möglich nach vorn springen. Auf beiden Beinen weich landen, Knie über den Füßen. Kurz stabilisieren, zurückgehen und neu ansetzen. Erst alle Wiederholungen auf einer Seite. Einbeinige horizontale Sprungkraft für Antritt und Sprint.", "en": "Stand on one leg, knee slightly bent. Swing your arms back, sink into your hips briefly and jump forward as far as you can off the standing leg. Land softly on both feet, knees over your toes. Stabilize briefly, walk back and reset. Finish all reps on one side first. Single-leg horizontal power for acceleration and sprinting."}'),
  ('kettlebell_clean', 'dumbbell_clean', 'Kettlebell Clean', 30, 8, 'kettlebell', null, null,
   '{"de": "Kettlebell zwischen den Füßen, Füße etwas breiter als hüftbreit. In die Hüftbeuge gehen und den Griff mit einer Hand fassen, Rücken gerade. Die Kettlebell kurz nach hinten schwingen, dann die Hüfte explosiv strecken und die Kettlebell eng am Körper nach oben führen. Die Hand dreht unter die Kugel, die Kettlebell landet weich in der Rack-Position an Schulter und Unterarm. Kontrolliert zurück in den Schwung. Erst alle Wiederholungen auf einer Seite. Explosive Hüftstreckung und sauberes Einfangen.", "en": "Kettlebell between your feet, feet slightly wider than hip-width. Hinge at the hips and grab the handle with one hand, back flat. Hike the kettlebell back, then extend your hips explosively and guide it up close to your body. Your hand rotates under the bell so it lands softly in the rack position against your shoulder and forearm. Return under control into the next swing. Finish all reps on one side first. Explosive hip extension and a clean catch."}'),
  ('double_dumbbell_clean', 'double_dumbbell_clean_and_press', 'Double Dumbbell Clean', 30, 8, 'dumbbell', null, null,
   '{"de": "Je eine Kurzhantel in den Händen, Füße schulterbreit, Hanteln vor den Oberschenkeln. In die Hüftbeuge gehen, Rücken gerade, Hanteln knapp über den Knien. Dann Hüfte und Knie explosiv strecken, die Hanteln eng am Körper nach oben ziehen und mit leicht gebeugten Knien auf den Schultern einfangen, Ellbogen nach vorn. Aufrichten, kontrolliert absenken und neu ansetzen. Explosive Hüftstreckung für Sprung und Sprint, ganz ohne Langhantel.", "en": "Hold a dumbbell in each hand, feet shoulder-width, dumbbells in front of your thighs. Hinge at the hips, back flat, dumbbells just above your knees. Then extend your hips and knees explosively, pull the dumbbells up close to your body and catch them on your shoulders with slightly bent knees, elbows forward. Stand tall, lower under control and reset. Explosive hip extension for jumping and sprinting, no barbell needed."}'),
  ('single_arm_dumbbell_clean_and_press', 'double_dumbbell_clean_and_press', 'Single-Arm Dumbbell Clean and Press', 30, 8, 'dumbbell', 'unilateral', null,
   '{"de": "Eine Kurzhantel zwischen den Füßen, Füße schulterbreit. In die Hüftbeuge gehen und die Hantel mit einer Hand greifen, Rücken gerade. Hüfte und Knie explosiv strecken, die Hantel eng am Körper nach oben ziehen und an der Schulter einfangen. Kurz stabilisieren und direkt über den Kopf drücken, bis der Arm gestreckt ist. Kontrolliert zurück zur Schulter und zum Boden. Erst alle Wiederholungen auf einer Seite. Ganzkörper-Explosivität plus Rumpfstabilität gegen die einseitige Last.", "en": "Dumbbell between your feet, feet shoulder-width. Hinge at the hips and grab it with one hand, back flat. Extend your hips and knees explosively, pull the dumbbell up close to your body and catch it at your shoulder. Stabilize briefly, then press it straight overhead until your arm is locked out. Lower under control back to your shoulder and to the floor. Finish all reps on one side first. Full-body power plus core stability against the one-sided load."}'),
  ('banded_overhead_triceps_extension', 'banded_triceps_extension', 'Banded Overhead Triceps Extension', 1, 3, null, null, null,
   '{"de": "Mit einem Fuß auf das Band treten und das andere Ende mit beiden Händen hinter dem Kopf greifen, Ellbogen zeigen nach oben. Die Oberarme bleiben neben dem Kopf, nur aus den Ellbogen die Arme nach oben strecken. Kontrolliert zurück hinter den Kopf. Bauch fest, kein Hohlkreuz. Trainiert den langen Trizepskopf in gedehnter Position, mit Band überall machbar.", "en": "Step on the band with one foot and grab the other end with both hands behind your head, elbows pointing up. Keep your upper arms beside your head and extend only at the elbows to straighten your arms overhead. Lower under control back behind your head. Core tight, no arched back. Trains the long head of the triceps in a stretched position, doable anywhere with a band."}'),
  ('banded_bent_over_row', 'banded_row', 'Banded Bent-Over Row', 1, 4, null, null, null,
   '{"de": "Mit beiden Füßen hüftbreit auf das Band stellen, die Enden in den Händen. Aus der Hüfte vorbeugen, bis der Oberkörper etwa 45 Grad geneigt ist, Rücken gerade, Knie leicht gebeugt. Die Ellbogen eng am Körper zur Hüfte ziehen und oben die Schulterblätter zusammendrücken. Langsam zurück, bis die Arme gestreckt sind. Rückenmuskulatur und Haltung, ganz ohne Verankerung.", "en": "Stand on the band with both feet hip-width, ends in your hands. Hinge at the hips until your torso is tilted about 45 degrees, back flat, knees slightly bent. Pull your elbows close to your body toward your hips and squeeze your shoulder blades together at the top. Return slowly until your arms are straight. Builds your back and posture, no anchor needed."}'),
  ('banded_chest_press', 'banded_chest_press_floor', 'Banded Chest Press', 1, 4, null, null, null,
   '{"de": "Das Band auf Brusthöhe hinter dir verankern, mit dem Rücken zur Verankerung im Schrittstand stehen, Griffe neben der Brust. Beide Arme nach vorn drücken, bis sie fast gestreckt sind, die Hände kommen vor der Brust zusammen. Langsam zurückführen, die Schultern bleiben unten. Bauch fest, der Oberkörper bleibt ruhig. Brust, Schulter und Trizeps im Stehen, ohne Bank.", "en": "Anchor the band behind you at chest height and stand in a staggered stance facing away from it, handles beside your chest. Press both arms forward until they are almost straight, hands meeting in front of your chest. Return slowly, shoulders stay down. Core tight, torso still. Chest, shoulders and triceps while standing, no bench needed."}'),
  ('banded_glute_bridge', 'glute_bridge', 'Banded Glute Bridge', 1, 3, 'resistance_band', null, null,
   '{"de": "Auf dem Rücken liegen, Füße hüftbreit aufgestellt, ein Miniband knapp über den Knien. Die Knie gegen das Band leicht nach außen drücken und die Hüfte anheben, bis Knie, Hüfte und Schultern eine Linie bilden. Oben das Gesäß fest anspannen, kurz halten, dann langsam absenken. Die Knie fallen nie nach innen. Gesäß und seitliche Hüftmuskeln in einer Bewegung.", "en": "Lie on your back, feet hip-width and flat on the floor, a mini band just above your knees. Press your knees slightly out against the band and lift your hips until knees, hips and shoulders form a line. Squeeze your glutes hard at the top, hold briefly, then lower slowly. Your knees never cave in. Glutes and lateral hip muscles in one movement."}'),
  ('standing_banded_hip_abduction', 'standing_hip_abduction', 'Standing Banded Hip Abduction', 1, 3, 'resistance_band', null, null,
   '{"de": "Aufrecht stehen, ein Miniband um die Knöchel, Hände an der Hüfte oder an einer Wand. Ein gestrecktes Bein gegen das Band seitlich vom Körper wegführen, Fuß zeigt nach vorn. Der Oberkörper bleibt aufrecht und kippt nicht zur Seite. Kurz halten, kontrolliert zurück. Erst alle Wiederholungen auf einer Seite. Kräftigt die seitliche Hüfte für stabile Knie bei Landung und Richtungswechsel.", "en": "Stand tall with a mini band around your ankles, hands on your hips or a wall. Move one straight leg out to the side against the band, toes pointing forward. Your torso stays upright and does not lean. Hold briefly, then return under control. Finish all reps on one side first. Strengthens the lateral hip for stable knees in landings and changes of direction."}');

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

update exercises
set name = 'Banded Hip CARs', updated_at = now()
where slug = 'resisted_hip_cars' and name is distinct from 'Banded Hip CARs';

-- Banded Hip Thrust: Miniband über den Knien (wie im Clip) = Aktivierung, nicht Kraft.
-- Wie die anderen Miniband-Glute-Übungen: Warm-up + Accessory, Intensität 3, alle Stufen.
update exercises
set description = d.descr ->> 'en', description_i18n = d.descr, intensity_score = 3, max_level = 100,
  updated_at = now()
from (values (
  '{"de": "Oberer Rücken auf einer Bank oder Box, ein Miniband knapp über den Knien, Füße hüftbreit aufgestellt. Die Knie gegen das Band leicht nach außen drücken und die Hüfte nach oben schieben, bis Oberkörper und Oberschenkel eine Linie bilden. Oben das Gesäß fest anspannen, kurz halten, langsam absenken. Die Knie fallen nie nach innen. Aktiviert Gesäß und seitliche Hüfte vor Sprung-, Sprint- und Beintraining.", "en": "Upper back on a bench or box, a mini band just above your knees, feet hip-width and flat. Press your knees slightly out against the band and drive your hips up until torso and thighs form a line. Squeeze your glutes hard at the top, hold briefly, lower slowly. Your knees never cave in. Activates the glutes and lateral hips before jumping, sprinting and leg training."}'::jsonb
)) as d(descr)
where exercises.slug = 'banded_hip_thrust'
  and exercises.description_i18n is distinct from d.descr;

insert into exercise_blocks (exercise_id, block_type_id)
select e.id, b.id
from exercises e
join block_types b on b.slug = 'warmup'
where e.slug = 'banded_hip_thrust'
  and not exists (select 1 from exercise_blocks y where y.exercise_id = e.id and y.block_type_id = b.id);

commit;
