-- Loaded Mobility für den Oberkörper (Leonardo, 02.12.).
--
-- Von neun Loaded-Übungen waren sechs für Hüfte und Beine; für Schulter und
-- Brustwirbelsäule gab es nur sots_press (ab Level 50) und
-- overhead_squat_loaded (ab Level 40), beide mit Langhantel. Die
-- Mobility-Session bestand dadurch praktisch nur aus Beinen. Sechs neue
-- Übungen mit Kettlebell, Kurzhantel oder Scheibe schließen die Lücke.
-- Dazu zwei dynamische Übungen fürs Warm-up: der Shoulder Pass-Through (mit
-- Last ergibt er keinen Sinn, man nimmt einen Stab oder ein Band) und der
-- Prone Shoulder Lift-Off ohne Gewicht als Vorstufe der Loaded-Variante.
--
-- Eigene Festlegungen (bitte prüfen):
--   - Level 10–30: bewusst niedriger als die vorhandenen Schulter-Übungen.
--   - Kontraindikation shoulder_end_range bei den sechs Loaded-Übungen und
--     beim Pass-Through: jede bringt die Schulter an das Ende ihres
--     Bewegungsumfangs. Der Lift-Off ohne Gewicht bleibt ohne Tag, wie
--     prone_ytw_raise.
--   - Equipment ist „eines davon". Pullover und BWS-Streckung brauchen
--     zusätzlich eine Bank und sind darum nur im Gym freigegeben.
--   - Pass-Through: ohne Equipment-Eintrag — ein Stab ist kein Equipment im
--     Katalog (wie bei dowel_overhead_squat), ein Band wäre eine Hürde.
--   - Freigaben primary/secondary/accessory wie bei den übrigen
--     Loaded-Übungen — ohne jede Freigabe gälte eine Übung als überall erlaubt.
--
-- YouTube-Links von Leonardo, eigene Videos folgen. Idempotent, prod-portierbar. Setzt
-- 20261201101000_mobility_type.sql voraus.

begin;
set local lock_timeout = '5s';

insert into exercises (name, slug, category_id, body_region, movement_pattern,
  min_level, max_level, intensity_score, exercise_type, mobility_type, measurement_type,
  laterality, movement_type, is_explosive, image_group, description, description_i18n)
select v.name, v.slug, c.id, v.body_region::body_region, 'mobility',
  v.min_level, 100, v.intensity_score, 'dynamic', 'loaded', 'reps_or_duration',
  v.laterality::laterality, v.movement_type::movement_type, false,
  'mobility_development', v.descr::jsonb ->> 'en', v.descr::jsonb
from (values
  ('Kettlebell Arm Bar', 'kettlebell_arm_bar', 'shoulder', 30, 5, 'unilateral', 'transverse',
   '{"de": "Auf dem Rücken liegen, Kettlebell mit gestrecktem Arm senkrecht über der Schulter halten. Das Bein derselben Seite über den Körper führen und langsam in die Bauchlage rollen, der Arm bleibt senkrecht. Brust zum Boden sinken lassen, kurz halten, kontrolliert zurückrollen. Öffnet Schulter und Brustwirbelsäule unter leichter Last.", "en": "Lie on your back holding a kettlebell straight up over your shoulder. Bring the same-side leg across your body and roll slowly towards your front while the arm stays vertical. Let your chest sink towards the floor, pause, then roll back with control. Opens the shoulder and thoracic spine under light load."}'),
  ('Kettlebell Windmill', 'kettlebell_windmill', 'shoulder', 30, 5, 'unilateral', 'frontal',
   '{"de": "Kettlebell mit gestrecktem Arm über dem Kopf halten, Füße leicht zur Gegenseite gedreht. Hüfte zur Seite der Kettlebell schieben und den Oberkörper seitlich absenken, die freie Hand gleitet am Bein nach unten. Blick bleibt an der Kettlebell, der Arm senkrecht. Kontrolliert aufrichten. Schult Überkopf-Stabilität und Beweglichkeit von Hüfte und seitlicher Kette.", "en": "Hold a kettlebell overhead with a straight arm, feet turned slightly away from it. Push your hips towards the kettlebell side and lower your torso sideways while the free hand slides down your leg. Keep your eyes on the kettlebell and the arm vertical. Stand back up with control. Builds overhead stability and mobility in the hips and side body."}'),
  ('Kettlebell Halo', 'kettlebell_halo', 'shoulder', 10, 4, 'bilateral', 'transverse',
   '{"de": "Kettlebell mit beiden Händen kopfüber vor der Brust halten. Langsam eng um den Kopf kreisen, Ellbogen nah am Körper, Rippen unten. Der Kopf bleibt ruhig, der Rumpf dreht nicht mit. Richtung nach jeder Runde wechseln. Mobilisiert die Schultern durch ihren ganzen Rundlauf.", "en": "Hold a kettlebell upside down in both hands in front of your chest. Circle it slowly and closely around your head, elbows tight, ribs down. Keep your head still and your torso from turning. Switch direction after each circle. Mobilises the shoulders through their full circle."}'),
  ('Dumbbell Pullover Stretch', 'dumbbell_pullover_stretch', 'upper_back', 15, 4, 'bilateral', 'sagittal',
   '{"de": "Mit dem oberen Rücken quer auf einer Bank liegen, eine leichte Hantel mit beiden Händen über der Brust halten. Arme fast gestreckt langsam hinter den Kopf senken, bis Lat und Brustkorb deutlich gedehnt sind. 2–3 Sekunden halten, kontrolliert zurück. Rippen bleiben unten. Öffnet Lat und Brustwirbelsäule über Kopf.", "en": "Lie with your upper back across a bench holding a light dumbbell in both hands over your chest. With arms nearly straight, lower it slowly behind your head until your lats and rib cage are clearly stretched. Hold for 2–3 seconds, return with control. Keep your ribs down. Opens the lats and thoracic spine overhead."}'),
  ('Prone Weighted Shoulder Lift-Off', 'prone_weighted_shoulder_lift_off', 'shoulder', 20, 4, 'bilateral', 'sagittal',
   '{"de": "In Bauchlage, Stirn am Boden, Arme gestreckt nach vorn, in jeder Hand eine sehr leichte Scheibe oder Hantel. Arme so hoch wie möglich vom Boden heben, ohne ins Hohlkreuz zu gehen, 2 Sekunden halten, absenken. Kräftigt das aktive Ende der Überkopf-Bewegung.", "en": "Lie face down, forehead on the floor, arms straight out in front holding a very light plate or dumbbell in each hand. Lift your arms as high off the floor as you can without arching your lower back, hold for 2 seconds, lower. Strengthens the active end of the overhead range."}'),
  ('Weighted Thoracic Extension', 'weighted_thoracic_extension', 'thoracic', 20, 4, 'bilateral', 'sagittal',
   '{"de": "Vor einer Bank knien, Ellbogen auf die Bank stützen, ein leichtes Gewicht mit beiden Händen hinter dem Kopf halten. Hüfte nach hinten schieben und die Brust zwischen den Armen nach unten sinken lassen. 2–3 Sekunden halten, zurück. Der untere Rücken bleibt neutral. Streckt die Brustwirbelsäule und öffnet die Schultern über Kopf.", "en": "Kneel in front of a bench with your elbows on it, holding a light weight in both hands behind your head. Push your hips back and let your chest sink down between your arms. Hold for 2–3 seconds, return. Keep your lower back neutral. Extends the thoracic spine and opens the shoulders overhead."}')
) as v(name, slug, body_region, min_level, intensity_score, laterality, movement_type, descr)
join categories c on c.slug = 'mobility'
where not exists (select 1 from exercises e where e.slug = v.slug);

insert into exercises (name, slug, category_id, body_region, movement_pattern,
  min_level, max_level, intensity_score, exercise_type, mobility_type, measurement_type,
  laterality, movement_type, is_explosive, image_group, description, description_i18n)
select v.name, v.slug, c.id, 'shoulder', 'mobility',
  1, 100, v.intensity_score, 'dynamic', 'dynamic', 'reps_or_duration',
  'bilateral', 'sagittal', false, 'mobility', v.descr::jsonb ->> 'en', v.descr::jsonb
from (values
  ('Prone Shoulder Lift-Off', 'prone_shoulder_lift_off', 3,
   '{"de": "In Bauchlage, Stirn am Boden, Arme gestreckt nach vorn, Daumen zeigen nach oben. Arme so hoch wie möglich vom Boden heben, ohne ins Hohlkreuz zu gehen, 2 Sekunden halten, absenken. Kräftigt das aktive Ende der Überkopf-Bewegung — die Variante ohne Gewicht.", "en": "Lie face down, forehead on the floor, arms straight out in front, thumbs up. Lift your arms as high off the floor as you can without arching your lower back, hold for 2 seconds, lower. Strengthens the active end of the overhead range — the unweighted version."}'),
  ('Shoulder Pass-Through', 'shoulder_pass_through', 2,
   '{"de": "Einen Stab oder ein Band weit greifen. Mit gestreckten Armen langsam über den Kopf bis hinter den Rücken führen und denselben Weg zurück. Rippen bleiben unten, kein Hohlkreuz. Mit der Zeit enger greifen. Mobilisiert die Schultern durch ihre volle Rotation. Tipp: Ohne Stab oder Band geht auch ein eingerolltes Handtuch — es sollte aber etwas länger sein.", "en": "Take a wide grip on a stick or band. With straight arms, bring it slowly overhead and behind your back, then return the same way. Keep your ribs down and avoid arching. Narrow your grip over time. Mobilises the shoulders through their full rotation. Tip: no stick or band? A rolled-up towel works too — it just needs to be on the longer side."}')
) as v(name, slug, intensity_score, descr)
join categories c on c.slug = 'mobility'
where not exists (select 1 from exercises e where e.slug = v.slug);

-- Die beiden dynamischen Übungen → Warm-up
insert into exercise_blocks (exercise_id, block_type_id)
select e.id, bt.id
from exercises e
join block_types bt on bt.slug = 'warmup'
where e.slug in ('shoulder_pass_through', 'prone_shoulder_lift_off')
  and not exists (
    select 1 from exercise_blocks eb where eb.exercise_id = e.id and eb.block_type_id = bt.id
  );

-- Freigaben wie bei den übrigen Loaded-Übungen
insert into exercise_blocks (exercise_id, block_type_id)
select e.id, bt.id
from exercises e
join block_types bt on bt.slug in ('primary', 'secondary', 'accessory')
where e.slug in ('kettlebell_arm_bar', 'kettlebell_windmill', 'kettlebell_halo',
                 'dumbbell_pullover_stretch', 'prone_weighted_shoulder_lift_off', 'weighted_thoracic_extension')
  and not exists (
    select 1 from exercise_blocks eb where eb.exercise_id = e.id and eb.block_type_id = bt.id
  );

-- Equipment (eines davon genügt)
insert into exercise_equipments (exercise_id, equipment_id)
select e.id, eq.id
from (values
  ('kettlebell_arm_bar', 'kettlebell'), ('kettlebell_arm_bar', 'dumbbell'),
  ('kettlebell_windmill', 'kettlebell'), ('kettlebell_windmill', 'dumbbell'),
  ('kettlebell_halo', 'kettlebell'), ('kettlebell_halo', 'plate'),
  ('dumbbell_pullover_stretch', 'dumbbell'), ('dumbbell_pullover_stretch', 'kettlebell'), ('dumbbell_pullover_stretch', 'plate'),
  ('prone_weighted_shoulder_lift_off', 'plate'), ('prone_weighted_shoulder_lift_off', 'dumbbell'),
  ('weighted_thoracic_extension', 'plate'), ('weighted_thoracic_extension', 'dumbbell'), ('weighted_thoracic_extension', 'kettlebell')
) as v(exercise_slug, equipment_slug)
join exercises e on e.slug = v.exercise_slug
join equipments eq on eq.slug = v.equipment_slug
where not exists (
  select 1 from exercise_equipments ee where ee.exercise_id = e.id and ee.equipment_id = eq.id
);

-- Environments: Übungen mit Bank nur im Gym, die übrigen auch zuhause
insert into exercise_environments (exercise_id, environment_id)
select e.id, env.id
from (values
  ('kettlebell_arm_bar', 'gym'), ('kettlebell_arm_bar', 'home'),
  ('kettlebell_windmill', 'gym'), ('kettlebell_windmill', 'home'),
  ('kettlebell_halo', 'gym'), ('kettlebell_halo', 'home'),
  ('shoulder_pass_through', 'gym'), ('shoulder_pass_through', 'home'), ('shoulder_pass_through', 'outdoor'),
  ('prone_shoulder_lift_off', 'gym'), ('prone_shoulder_lift_off', 'home'), ('prone_shoulder_lift_off', 'outdoor'),
  ('prone_weighted_shoulder_lift_off', 'gym'), ('prone_weighted_shoulder_lift_off', 'home'),
  ('dumbbell_pullover_stretch', 'gym'),
  ('weighted_thoracic_extension', 'gym')
) as v(exercise_slug, environment_slug)
join exercises e on e.slug = v.exercise_slug
join environments env on env.slug = v.environment_slug
where not exists (
  select 1 from exercise_environments xe where xe.exercise_id = e.id and xe.environment_id = env.id
);

insert into exercise_regions (exercise_id, region, role)
select e.id, v.region::body_region, v.role::exercise_region_role
from (values
  ('kettlebell_arm_bar', 'shoulder', 'primary'), ('kettlebell_arm_bar', 'thoracic', 'secondary'),
  ('kettlebell_windmill', 'shoulder', 'primary'), ('kettlebell_windmill', 'hip', 'secondary'), ('kettlebell_windmill', 'obliques', 'secondary'),
  ('kettlebell_halo', 'shoulder', 'primary'), ('kettlebell_halo', 'thoracic', 'secondary'),
  ('shoulder_pass_through', 'shoulder', 'primary'), ('shoulder_pass_through', 'chest', 'secondary'),
  ('dumbbell_pullover_stretch', 'upper_back', 'primary'), ('dumbbell_pullover_stretch', 'thoracic', 'secondary'),
  ('prone_shoulder_lift_off', 'shoulder', 'primary'), ('prone_shoulder_lift_off', 'upper_back', 'secondary'),
  ('prone_weighted_shoulder_lift_off', 'shoulder', 'primary'), ('prone_weighted_shoulder_lift_off', 'upper_back', 'secondary'),
  ('weighted_thoracic_extension', 'thoracic', 'primary'), ('weighted_thoracic_extension', 'shoulder', 'secondary')
) as v(exercise_slug, region, role)
join exercises e on e.slug = v.exercise_slug
where not exists (
  select 1 from exercise_regions xr where xr.exercise_id = e.id and xr.region = v.region::body_region
);

-- Sicherheits-Tag: bei Schulter-Einschränkungen dürfen sie nicht im Plan landen
insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select e.id, t.id
from exercises e
join contraindication_tags t on t.slug = 'shoulder_end_range'
where e.slug in ('kettlebell_arm_bar', 'kettlebell_windmill', 'kettlebell_halo', 'shoulder_pass_through',
                 'dumbbell_pullover_stretch', 'prone_weighted_shoulder_lift_off', 'weighted_thoracic_extension')
  and not exists (
    select 1 from exercise_contraindications xc where xc.exercise_id = e.id and xc.contraindication_tag_id = t.id
  );

-- Videos (YouTube, bis die eigenen gedreht sind)
update exercises e
set youtube_url = v.url, updated_at = now()
from (values
  ('kettlebell_arm_bar', 'https://www.youtube.com/watch?v=IAByZREjXp8'),
  ('kettlebell_windmill', 'https://www.youtube.com/watch?v=SzFNJhGz8YI'),
  ('dumbbell_pullover_stretch', 'https://www.youtube.com/shorts/jmPv_c1xZ2Q'),
  ('kettlebell_halo', 'https://www.youtube.com/watch?v=wJcmanVh5EE'),
  ('shoulder_pass_through', 'https://www.youtube.com/watch?v=Z3pNAuPvVPU'),
  ('prone_shoulder_lift_off', 'https://www.youtube.com/shorts/lCNcSFQ7oWk'),
  ('weighted_thoracic_extension', 'https://www.youtube.com/watch?v=jZ1WNCfmTLE')
) as v(slug, url)
where e.slug = v.slug and e.youtube_url is distinct from v.url;

commit;
