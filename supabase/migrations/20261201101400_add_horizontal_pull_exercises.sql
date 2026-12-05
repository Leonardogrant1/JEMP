-- Horizontaler Zug: acht neue Übungen (Leonardo, 02.12.).
--
-- Für pull_horizontal gab es keine echte schwere Hauptübung: die stärkste war
-- dumbbell_hip_hinge_row (Intensität 7), alles andere lag bei 5 oder darunter.
-- Im schweren Slot landete dadurch z. B. eine Renegade Row mit 3×3–5. Es
-- fehlten Langhantel, gestützte Variante, Landmine und Maschine.
--
-- Eigene Festlegungen (bitte prüfen):
--   - Intensität 8 für die beiden Langhantel-Varianten, 7 für Chest-Supported
--     und T-Bar: der schwere Slot nimmt nur die oberste Stufe, mit zwei
--     Übungen auf 8 hat er im voll ausgestatteten Gym eine echte Wahl.
--   - Slugs so gewählt, dass die Variation innerhalb der Woche (Familie = Slug
--     ohne Equipment-Wort) sie nicht mit dumbbell_row/banded_row zusammenlegt.
--     Die beiden brustgestützten Varianten (Kurzhantel, Maschine) zählen
--     bewusst als dieselbe Familie.
--   - Kontraindikationen: Griff bei allen; schwere Wirbelsäulen-Last bei den
--     vorgebeugten Varianten ohne Stütze.
--   - Equipment ist „eines davon" (Katalog-Konvention); Übungen, die Bank oder
--     Rack zusätzlich brauchen, sind nur im Gym freigegeben.
--
-- Ohne Video/Thumbnail. Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

insert into exercises (name, slug, category_id, body_region, movement_pattern,
  min_level, max_level, intensity_score, exercise_type, measurement_type,
  laterality, movement_type, is_explosive, strength_pattern, image_group, description, description_i18n)
select v.name, v.slug, c.id, 'upper_back', 'pull',
  v.min_level, 100, v.intensity_score, 'dynamic', 'reps',
  v.laterality::laterality, 'sagittal', false, 'pull_horizontal', 'upper_pull',
  v.descr::jsonb ->> 'en', v.descr::jsonb
from (values
  ('Barbell Bent-Over Row', 'barbell_bent_over_row', 30, 8, 'bilateral',
   '{"de": "Hüftbreit stehen, Langhantel im Obergriff etwas weiter als schulterbreit. Aus der Hüfte vorbeugen, bis der Oberkörper fast waagerecht ist, Rücken gerade, Knie leicht gebeugt. Die Hantel zum unteren Rippenbogen ziehen, Ellbogen eng am Körper, Schulterblätter zusammen. Kontrolliert ablassen. Der Oberkörper bleibt ruhig — kein Schwung aus der Hüfte.", "en": "Stand hip-width, barbell in an overhand grip slightly wider than your shoulders. Hinge at the hips until your torso is nearly horizontal, back flat, knees soft. Pull the bar to your lower ribs, elbows close, shoulder blades together. Lower with control. Keep your torso still — no swing from the hips."}'),
  ('Pendlay Row', 'pendlay_row', 40, 8, 'bilateral',
   '{"de": "Langhantel liegt am Boden. Aus der Hüfte vorbeugen, Oberkörper waagerecht, Rücken gerade, Obergriff etwas weiter als schulterbreit. Die Hantel explosiv vom Boden zum unteren Brustkorb ziehen und nach jeder Wiederholung wieder ganz ablegen. Der Oberkörper bleibt waagerecht — jede Wiederholung startet aus dem Stillstand.", "en": "The barbell rests on the floor. Hinge at the hips with your torso horizontal, back flat, overhand grip slightly wider than your shoulders. Pull the bar explosively from the floor to your lower chest and set it fully down after every rep. Keep your torso horizontal — every rep starts from a dead stop."}'),
  ('Chest-Supported Dumbbell Row', 'chest_supported_dumbbell_row', 10, 7, 'bilateral',
   '{"de": "Bäuchlings auf eine Schrägbank legen, Brust auf dem Polster, in jeder Hand eine Kurzhantel, Arme hängen gestreckt. Beide Hanteln zur Hüfte ziehen, Ellbogen nah am Körper, Schulterblätter zusammen. Oben kurz halten, kontrolliert ablassen. Die Brust bleibt auf der Bank — so arbeitet nur der Rücken, nicht der untere Rücken.", "en": "Lie face down on an incline bench, chest on the pad, a dumbbell in each hand, arms hanging straight. Pull both dumbbells towards your hips, elbows close, shoulder blades together. Pause at the top, lower with control. Keep your chest on the bench — your back does the work, not your lower back."}'),
  ('Landmine T-Bar Row', 'landmine_t_bar_row', 20, 7, 'bilateral',
   '{"de": "Über der Langhantel stehen, die in der Landmine steckt, das beladene Ende mit beiden Händen oder einem Griff fassen. Aus der Hüfte vorbeugen, Rücken gerade, Knie leicht gebeugt. Das Hantelende zur Brust ziehen, Ellbogen nah am Körper, Schulterblätter zusammen. Kontrolliert ablassen, ohne den Oberkörper aufzurichten.", "en": "Stand over the barbell anchored in the landmine and grip the loaded end with both hands or a handle. Hinge at the hips, back flat, knees soft. Pull the end of the bar to your chest, elbows close, shoulder blades together. Lower with control without raising your torso."}'),
  ('Barbell Inverted Row', 'barbell_inverted_row', 10, 6, 'bilateral',
   '{"de": "Eine Langhantel auf Hüfthöhe ins Rack legen, darunter hängen, Obergriff schulterbreit, Körper von Kopf bis Ferse eine Linie. Die Brust zur Stange ziehen, Schulterblätter zusammen, Hüfte bleibt oben. Kontrolliert ablassen. Füße weiter nach vorn oder erhöht macht es schwerer.", "en": "Set a barbell in the rack at hip height, hang underneath it with a shoulder-width overhand grip, body in one line from head to heels. Pull your chest to the bar, shoulder blades together, hips stay up. Lower with control. Walking your feet forward or elevating them makes it harder."}'),
  ('Chest-Supported Machine Row', 'chest_supported_machine_row', 1, 6, 'bilateral',
   '{"de": "An der Rudermaschine sitzen, Brust am Polster, Griffe mit gestreckten Armen fassen. Die Griffe zum Körper ziehen, Ellbogen nach hinten, Schulterblätter zusammen. Kurz halten, kontrolliert zurück, bis die Arme fast gestreckt sind. Die Brust bleibt am Polster.", "en": "Sit at the row machine with your chest on the pad and take the handles with straight arms. Pull the handles towards your body, elbows back, shoulder blades together. Pause, then return with control until your arms are nearly straight. Keep your chest on the pad."}'),
  ('Single-Arm Landmine Row', 'single_arm_landmine_row', 20, 6, 'unilateral',
   '{"de": "Seitlich neben dem beladenen Ende der Landmine-Hantel stehen, Schrittstellung, aus der Hüfte vorbeugen. Das Hantelende mit einer Hand fassen und zur Hüfte ziehen, Ellbogen nah am Körper. Der Oberkörper bleibt ruhig und dreht nicht mit auf. Kontrolliert ablassen, dann Seite wechseln.", "en": "Stand side-on to the loaded end of the landmine bar in a split stance and hinge at the hips. Grip the end of the bar with one hand and pull it to your hip, elbow close. Keep your torso still and do not rotate open. Lower with control, then switch sides."}'),
  ('Half-Kneeling Single-Arm Cable Row', 'half_kneeling_single_arm_cable_row', 10, 5, 'unilateral',
   '{"de": "Im Halbkniestand vor dem Kabelzug, das Knie der Zugseite am Boden, Griff auf Brusthöhe. Mit einem Arm zur Hüfte ziehen, Ellbogen nah am Körper, Schulterblatt nach hinten. Rumpf und Becken bleiben gerade nach vorn gerichtet — nicht mitdrehen. Kontrolliert zurück, dann Seite wechseln.", "en": "Half-kneel in front of the cable machine with the pulling-side knee on the floor, handle at chest height. Row with one arm to your hip, elbow close, shoulder blade back. Keep your torso and pelvis square to the front — do not rotate. Return with control, then switch sides."}')
) as v(name, slug, min_level, intensity_score, laterality, descr)
join categories c on c.slug = 'strength'
where not exists (select 1 from exercises e where e.slug = v.slug);

insert into exercise_blocks (exercise_id, block_type_id)
select e.id, bt.id
from exercises e
join block_types bt on bt.slug in ('primary', 'secondary')
where e.slug in ('barbell_bent_over_row', 'pendlay_row', 'chest_supported_dumbbell_row', 'landmine_t_bar_row',
                 'barbell_inverted_row', 'chest_supported_machine_row', 'single_arm_landmine_row',
                 'half_kneeling_single_arm_cable_row')
  and not exists (
    select 1 from exercise_blocks eb where eb.exercise_id = e.id and eb.block_type_id = bt.id
  );

insert into exercise_equipments (exercise_id, equipment_id)
select e.id, eq.id
from (values
  ('barbell_bent_over_row', 'barbell'),
  ('pendlay_row', 'barbell'),
  ('chest_supported_dumbbell_row', 'dumbbell'), ('chest_supported_dumbbell_row', 'incline_bench'),
  ('landmine_t_bar_row', 'landmine'),
  ('barbell_inverted_row', 'barbell'), ('barbell_inverted_row', 'squat_rack'),
  ('chest_supported_machine_row', 'machines'),
  ('single_arm_landmine_row', 'landmine'),
  ('half_kneeling_single_arm_cable_row', 'cable_machine')
) as v(exercise_slug, equipment_slug)
join exercises e on e.slug = v.exercise_slug
join equipments eq on eq.slug = v.equipment_slug
where not exists (
  select 1 from exercise_equipments ee where ee.exercise_id = e.id and ee.equipment_id = eq.id
);

-- Environments: nur die reinen Langhantel-Varianten gehen auch zuhause
insert into exercise_environments (exercise_id, environment_id)
select e.id, env.id
from (values
  ('barbell_bent_over_row', 'gym'), ('barbell_bent_over_row', 'home'),
  ('pendlay_row', 'gym'), ('pendlay_row', 'home'),
  ('chest_supported_dumbbell_row', 'gym'),
  ('landmine_t_bar_row', 'gym'),
  ('barbell_inverted_row', 'gym'),
  ('chest_supported_machine_row', 'gym'),
  ('single_arm_landmine_row', 'gym'),
  ('half_kneeling_single_arm_cable_row', 'gym')
) as v(exercise_slug, environment_slug)
join exercises e on e.slug = v.exercise_slug
join environments env on env.slug = v.environment_slug
where not exists (
  select 1 from exercise_environments xe where xe.exercise_id = e.id and xe.environment_id = env.id
);

insert into exercise_regions (exercise_id, region, role)
select e.id, v.region::body_region, v.role::exercise_region_role
from (values
  ('barbell_bent_over_row', 'upper_back', 'primary'), ('barbell_bent_over_row', 'bicep', 'secondary'), ('barbell_bent_over_row', 'lower_back', 'secondary'),
  ('pendlay_row', 'upper_back', 'primary'), ('pendlay_row', 'bicep', 'secondary'), ('pendlay_row', 'lower_back', 'secondary'),
  ('chest_supported_dumbbell_row', 'upper_back', 'primary'), ('chest_supported_dumbbell_row', 'bicep', 'secondary'),
  ('landmine_t_bar_row', 'upper_back', 'primary'), ('landmine_t_bar_row', 'bicep', 'secondary'), ('landmine_t_bar_row', 'lower_back', 'secondary'),
  ('barbell_inverted_row', 'upper_back', 'primary'), ('barbell_inverted_row', 'bicep', 'secondary'), ('barbell_inverted_row', 'core', 'secondary'),
  ('chest_supported_machine_row', 'upper_back', 'primary'), ('chest_supported_machine_row', 'bicep', 'secondary'),
  ('single_arm_landmine_row', 'upper_back', 'primary'), ('single_arm_landmine_row', 'bicep', 'secondary'),
  ('half_kneeling_single_arm_cable_row', 'upper_back', 'primary'), ('half_kneeling_single_arm_cable_row', 'core', 'secondary')
) as v(exercise_slug, region, role)
join exercises e on e.slug = v.exercise_slug
where not exists (
  select 1 from exercise_regions xr where xr.exercise_id = e.id and xr.region = v.region::body_region
);

insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select e.id, t.id
from (values
  ('barbell_bent_over_row', 'grip_pulling_loaded'), ('barbell_bent_over_row', 'spinal_compression_heavy'),
  ('pendlay_row', 'grip_pulling_loaded'), ('pendlay_row', 'spinal_compression_heavy'),
  ('chest_supported_dumbbell_row', 'grip_pulling_loaded'),
  ('landmine_t_bar_row', 'grip_pulling_loaded'), ('landmine_t_bar_row', 'spinal_compression_heavy'),
  ('barbell_inverted_row', 'grip_pulling_loaded'),
  ('chest_supported_machine_row', 'grip_pulling_loaded'),
  ('single_arm_landmine_row', 'grip_pulling_loaded'),
  ('half_kneeling_single_arm_cable_row', 'grip_pulling_loaded')
) as v(exercise_slug, tag_slug)
join exercises e on e.slug = v.exercise_slug
join contraindication_tags t on t.slug = v.tag_slug
where not exists (
  select 1 from exercise_contraindications xc where xc.exercise_id = e.id and xc.contraindication_tag_id = t.id
);

commit;
