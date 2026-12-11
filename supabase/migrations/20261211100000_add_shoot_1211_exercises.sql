-- Dreh 11.12. (Pull-Day):
--   neu: half_kneeling_single_arm_cable_row_rotation — kniend einarmig rudern mit Rumpfrotation (Kopie von rotational_cable_row)
--   neu: landmine_clean_and_press                   — einarmig vom Boden an die Schulter und über Kopf (Kopie von single_arm_dumbbell_clean_and_press)
--   neu: switch_stance_landmine_rotation            — Landmine-Rotation mit Standwechsel per Hop (Kopie von landmine_rotation)
--   Beschreibung: landmine_t_bar_row auch mit Handtuch um die Stange (zweiter Shot im Clip)
--
-- Ohne Video/Thumbnail. Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

create temp table new_ex (slug text, src text, name text, min_level int, intensity int, equipment text,
  laterality text, measurement text, descr jsonb) on commit drop;

insert into new_ex values
  ('half_kneeling_single_arm_cable_row_rotation', 'rotational_cable_row', 'Half-Kneeling Single-Arm Cable Row with Rotation', 15, 5, null, 'unilateral', null,
   '{"de": "Im Halbknien seitlich versetzt vor dem Kabelzug, das Knie der Zugseite am Boden, Griff auf Brusthöhe. Mit gestrecktem Arm starten, der Oberkörper ist leicht zum Kabel gedreht. Den Ellbogen eng zur Hüfte ziehen und dabei den Oberkörper aufdrehen, bis die Brust nach vorn zeigt und der freie Arm nach hinten öffnet. Kontrolliert zurück in die Rotation. Becken bleibt ruhig nach vorn. Erst alle Wiederholungen auf einer Seite. Zugkraft plus Rotationskontrolle aus einer stabilen Hüfte.", "en": "Half-kneel side-on in front of the cable, pulling-side knee on the floor, handle at chest height. Start with your arm straight and your torso slightly turned toward the cable. Pull your elbow close to your hip and rotate your torso open until your chest faces forward and your free arm reaches back. Return under control into the rotation. Your pelvis stays square to the front. Finish all reps on one side first. Pulling strength plus rotational control from a stable hip."}'),
  ('landmine_clean_and_press', 'single_arm_dumbbell_clean_and_press', 'Landmine Clean and Press', 30, 8, 'landmine', 'unilateral', null,
   '{"de": "Seitlich neben dem Ende der Landmine-Stange stehen, Füße schulterbreit. In die Hüftbeuge gehen und das Stangenende mit einer Hand greifen, Rücken gerade. Hüfte und Knie explosiv strecken und die Stange eng am Körper an die Schulter ziehen. Ohne Pause mit einem kurzen Dip aus den Beinen über Kopf drücken, bis der Arm gestreckt ist. Kontrolliert zur Schulter und zurück zum Boden. Erst alle Wiederholungen auf einer Seite. Ganzkörper-Explosivität vom Boden bis über Kopf, schulterfreundlich durch die Landmine.", "en": "Stand side-on to the end of the landmine bar, feet shoulder-width. Hinge at the hips and grab the end of the bar with one hand, back flat. Extend your hips and knees explosively and pull the bar close to your body up to your shoulder. Without pausing, dip briefly with your legs and press overhead until your arm is locked out. Lower under control to your shoulder and back to the floor. Finish all reps on one side first. Full-body power from the floor to overhead, shoulder-friendly thanks to the landmine."}'),
  ('switch_stance_landmine_rotation', 'landmine_rotation', 'Switch Stance Landmine Rotation', 25, 7, null, null, null,
   '{"de": "Stange in der Landmine, das Ende mit beiden Händen vor der Brust. Im Schrittstand starten und die Stange mit langen Armen zur Seite des hinteren Beins drehen. Dann explosiv zur anderen Seite rotieren und dabei mit einem kleinen Hop die Beine wechseln, sodass das andere Bein hinten landet. Hüfte und Füße drehen mit, der Rumpf bleibt fest. Seiten im Wechsel. Rotationskraft mit Fußarbeit, wie beim Schlagen und Werfen.", "en": "Bar in the landmine, holding the end with both hands in front of your chest. Start in a staggered stance and rotate the bar with long arms toward your back leg. Then rotate explosively to the other side and switch your stance with a small hop so the other leg lands behind. Hips and feet turn with you, core stays tight. Alternate sides. Rotational power with footwork, like punching and throwing."}');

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

-- T-Bar Row: Griff ODER Handtuch um die Stange (beides im Clip)
update exercises
set description = d.descr ->> 'en', description_i18n = d.descr, updated_at = now()
from (values (
  '{"de": "Über der in der Landmine verankerten Stange stehen, das beladene Ende zwischen den Füßen. Mit einem V-Griff unter die Stange greifen oder ein Handtuch um die Stange legen und beide Enden fassen. In die Hüftbeuge gehen, Rücken gerade, Knie leicht gebeugt. Das Stangenende zur Brust ziehen, Ellbogen eng, Schulterblätter zusammen. Kontrolliert absenken, ohne den Oberkörper aufzurichten. Das Handtuch trainiert zusätzlich den Griff.", "en": "Stand over the bar anchored in the landmine, loaded end between your feet. Grip under the bar with a V-handle or loop a towel around the bar and hold both ends. Hinge at the hips, back flat, knees soft. Pull the end of the bar to your chest, elbows close, shoulder blades together. Lower with control without raising your torso. The towel also trains your grip."}'::jsonb
)) as d(descr)
where exercises.slug = 'landmine_t_bar_row'
  and exercises.description_i18n is distinct from d.descr;

commit;
