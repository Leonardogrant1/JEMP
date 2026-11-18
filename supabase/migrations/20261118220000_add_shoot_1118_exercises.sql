-- Dreh-Chop 18.11. (zweites Rohvideo 1118.mp4): vier Übungen existieren als
-- Clips im Medienpool (+ fertige Explainer-Videos) und fehlen im Katalog.
--
--   - dumbbell_single_leg_sit_to_stand: einbeinig kontrolliert auf die Bank
--     setzen, explosiv einbeinig aufstehen; Kurzhanteln STATISCH an den
--     Schultern (reiner Widerstand, kein Press). Wie bulgarian_split_squat/
--     pistol_squat knee_dominant primary/secondary; min 35 (leichter als
--     Pistol 60, schwerer als Bulgarian 25).
--   - machine_hip_thrust: Hip-Thrust-Maschine — geführte Variante von
--     hip_thrust (hinge, primary/secondary, image_group hip_thrust), Equipment
--     'machines' wie das Maschinen-Set vom 10.11., gym-only. Volle Level-Range
--     wie lat_pulldown (progressiv ladbar, auch für Starke legitim).
--   - rapid_single_leg_side_plate_taps: schnelles einbeiniges Tippen auf eine
--     Scheibe, seitlich wieder runter — submaximal-Plyo (Leonardo 18.11.:
--     bewusst KEIN Warmup), frontal, duration, primary/secondary wie die
--     anderen Plyo-Drills.
--   - elevated_knee_drive_lunge_jump: tiefer Lunge, Vorderfuß auf Erhöhung
--     (Scheibe), hinterer Fuß auf der Bank, explosiver Knie-Drive — Spiegel
--     von bulgarian_split_squat_high_knee_jump (maximal-plyo, 60–100,
--     intensity 8), nur mit vergrößerter Amplitude.
--
-- Ohne Video/Thumbnail (Explainer-Upload folgt via exercises:push nach
-- pull-Fix); Contraindication-Tags via KI-Prefill nachziehen. Idempotent,
-- prod-portierbar.

begin;
set local lock_timeout = '5s';

insert into exercises (name, slug, category_id, body_region, movement_pattern,
  strength_pattern, min_level, max_level, intensity_score, exercise_type,
  measurement_type, laterality, movement_type, is_explosive, plyo_type,
  image_group, description_i18n)
select v.name, v.slug, c.id, v.body_region::body_region, v.movement_pattern::movement_pattern,
  v.strength_pattern::strength_pattern, v.min_level, v.max_level, v.intensity_score, 'dynamic',
  v.measurement_type, v.laterality::laterality, v.movement_type::movement_type, v.is_explosive,
  v.plyo_type::plyo_type, v.image_group::exercise_image_group, v.descr::jsonb
from (values
  ('Dumbbell Single-Leg Sit-to-Stand', 'dumbbell_single_leg_sit_to_stand', 'strength', 'quad', 'legs', 'knee_dominant',
   35, 100, 7, 'reps', 'unilateral', 'sagittal', false, null, 'squat_patterns',
   '{"de": "Mit Kurzhanteln an den Schultern vor der Bank auf einem Bein stehen, langsam und kontrolliert hinsetzen, dann explosiv einbeinig wieder aufstehen. Die Hanteln bleiben statisch — reiner Widerstand, gedrückt wird nichts. Einbeinige Kraft mit explosiver Konzentrik — Kontrolle und Antritt für Sprint und Absprung.", "en": "Stand on one leg in front of the bench with dumbbells racked at your shoulders, sit down slowly and under control, then stand back up explosively off that single leg. The dumbbells stay put — pure resistance, nothing gets pressed. Single-leg strength with an explosive concentric — control and drive for sprinting and take-offs."}'),
  ('Machine Hip Thrust', 'machine_hip_thrust', 'strength', 'glute', 'push', 'hinge',
   1, 100, 7, 'reps', 'bilateral', 'sagittal', false, null, 'hip_thrust',
   '{"de": "Rücken ans Polster, Füße flach auf der Plattform, das Polster über der Hüfte verriegeln; über die Fersen kraftvoll in die volle Hüftstreckung drücken, oben das Gesäß fest anspannen, langsam ablassen. Schwere Glute-Arbeit auf geführter Bahn ohne Langhantel-Aufbau — Hüftstreckkraft für Sprint und Absprung.", "en": "Back on the pad, feet flat on the platform, the pad locked over your hips; drive through your heels into full hip extension, squeeze your glutes hard at the top, lower slowly. Heavy glute work on a guided path with zero barbell setup — hip extension strength for sprinting and jumping."}'),
  ('Rapid Single-Leg Side Plate Taps', 'rapid_single_leg_side_plate_taps', 'lower_body_plyometrics', 'calf', 'plyometric', null,
   10, 100, 5, 'duration', 'unilateral', 'frontal', true, 'submaximal', 'agility',
   '{"de": "Neben einer Gewichtsscheibe stehen, ein Fuß tippt schnell oben auf die Scheibe und setzt seitlich wieder ab — leichte, schnelle Kontakte auf dem Fußballen, die Arme laufen im Sprintrhythmus mit. Schnelle Füße und reaktive Unterschenkel — Fußarbeit für Richtungswechsel und erste Schritte.", "en": "Stand next to a weight plate, one foot tapping quickly on top and stepping down to the side — light, fast contacts on the ball of the foot, arms moving in sprint rhythm. Fast feet and springy lower legs — footwork for direction changes and first steps."}'),
  ('Elevated Knee Drive Lunge Jump', 'elevated_knee_drive_lunge_jump', 'lower_body_plyometrics', 'glute', 'legs', null,
   60, 100, 8, 'reps_or_duration', 'unilateral', 'sagittal', true, 'maximal', 'squat_patterns',
   '{"de": "Tiefer Ausfallschritt mit dem Vorderfuß auf einer Erhöhung und dem hinteren Fuß auf der Bank; aus der tiefen Position explosiv über das vordere Bein abdrücken und das Knie kraftvoll nach oben treiben, weich zurück in den Ausfallschritt landen. Einbeinige Explosivkraft aus vergrößerter Bewegungsamplitude — Antritt und Absprung aus der Tiefe.", "en": "Deep lunge with your front foot on a riser and your rear foot on the bench; from the deep position, explode up off the front leg and drive the knee up hard, landing softly back into the lunge. Single-leg explosive power through an extended range of motion — acceleration and take-off strength from the deep position."}')
) as v(name, slug, category, body_region, movement_pattern, strength_pattern, min_level, max_level,
       intensity_score, measurement_type, laterality, movement_type, is_explosive, plyo_type, image_group, descr)
join categories c on c.slug = v.category
where not exists (select 1 from exercises e where e.slug = v.slug);

-- Blocks: alle vier primary/secondary (Taps als submaximal-Plyo, kein Warmup)
insert into exercise_blocks (exercise_id, block_type_id)
select e.id, bt.id
from exercises e
join block_types bt on (
     e.slug in ('dumbbell_single_leg_sit_to_stand', 'machine_hip_thrust', 'elevated_knee_drive_lunge_jump', 'rapid_single_leg_side_plate_taps') and bt.slug in ('primary', 'secondary')
)
where not exists (
    select 1 from exercise_blocks eb
    where eb.exercise_id = e.id and eb.block_type_id = bt.id
  );

-- Equipment: Hanteln+Bank, Maschine, Scheibe bzw. Bank+Scheibe
insert into exercise_equipments (exercise_id, equipment_id)
select e.id, eq.id
from exercises e
join equipments eq on (
     (e.slug = 'dumbbell_single_leg_sit_to_stand' and eq.slug in ('dumbbell', 'bench'))
  or (e.slug = 'machine_hip_thrust' and eq.slug = 'machines')
  or (e.slug = 'rapid_single_leg_side_plate_taps' and eq.slug = 'plate')
  or (e.slug = 'elevated_knee_drive_lunge_jump' and eq.slug in ('bench', 'plate'))
)
where not exists (
    select 1 from exercise_equipments ee
    where ee.exercise_id = e.id and ee.equipment_id = eq.id
  );

-- Environments: Maschine nur Gym, der Rest Gym + Home
insert into exercise_environments (exercise_id, environment_id)
select e.id, env.id
from exercises e
join environments env on (
     (e.slug = 'machine_hip_thrust' and env.slug = 'gym')
  or (e.slug in ('dumbbell_single_leg_sit_to_stand', 'rapid_single_leg_side_plate_taps', 'elevated_knee_drive_lunge_jump') and env.slug in ('gym', 'home'))
)
where not exists (
    select 1 from exercise_environments xe
    where xe.exercise_id = e.id and xe.environment_id = env.id
  );

insert into exercise_regions (exercise_id, region, role)
select e.id, e.body_region, 'primary'
from exercises e
where e.slug in ('dumbbell_single_leg_sit_to_stand', 'machine_hip_thrust', 'rapid_single_leg_side_plate_taps', 'elevated_knee_drive_lunge_jump')
  and not exists (
    select 1 from exercise_regions xr where xr.exercise_id = e.id and xr.role = 'primary'
  );

commit;
