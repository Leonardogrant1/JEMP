-- Landeübungen für den plyo_slot 'landing' (Leonardo, 01.12.).
--
-- Der Slot hatte nur zwei Übungen (squat_jump_to_stick,
-- dumbbell_split_drop_catches) — zu wenig für Abwechslung und ohne
-- horizontale, laterale oder rotatorische Richtung. Neun neue Übungen decken
-- alle vier Richtungen ein- und beidbeinig ab. Richtung, Seitigkeit und Level
-- stammen aus Leonardos Liste. Ausnahme skater_jump_to_stick: ab 10 statt 30,
-- weil der fortlaufende skater_jump schon ab 5 frei ist und die Lande-Variante
-- nie über dem Sprung liegen soll.
--
-- Eigene Festlegungen (bitte prüfen):
--   - measurement_type 'reps': jede Landung wird einzeln gesetzt und gehalten.
--   - intensity_score ≥ 4 und snap_down nicht explosiv: hält die Übungen aus
--     Warmup-Pool und CNS-Mikro-Dosis heraus — sie gehören in den Plyo-Block.
--   - plyo_type bleibt leer (weder maximal noch submaximal passt; das Feld
--     filtert nur Conditioning, wo reps-Übungen ohnehin nicht landen).
--   - Kontraindikation jumping_landing wie bei squat_jump_to_stick.
--
-- Ohne Video/Thumbnail. Idempotent, prod-portierbar. Setzt
-- 20261201100000_dosing_schema.sql voraus.

begin;
set local lock_timeout = '5s';

insert into exercises (name, slug, category_id, body_region, movement_pattern,
  min_level, max_level, intensity_score, exercise_type, measurement_type,
  laterality, movement_type, is_explosive, plyo_slot, plyo_direction,
  image_group, description, description_i18n)
select v.name, v.slug, c.id, v.body_region::body_region, 'plyometric',
  v.min_level, v.max_level, v.intensity_score, 'dynamic', 'reps',
  v.laterality::laterality, v.movement_type::movement_type, v.is_explosive,
  'landing', v.direction::plyo_direction,
  v.image_group::exercise_image_group, v.descr::jsonb ->> 'en', v.descr::jsonb
from (values
  ('Snap Down', 'snap_down', 'quad', 1, 50, 4, 'bilateral', 'sagittal', false, 'vertical', 'vertical_jumps',
   '{"de": "Aufrecht auf den Fußballen stehen, Arme über dem Kopf. Arme schnell nach unten reißen und in die Landeposition fallen: Füße flach, Hüfte nach hinten, Knie über den Füßen. Position 2 Sekunden halten. Lernt die Landeposition ohne Sprung — Grundlage für jede Landung.", "en": "Stand tall on the balls of your feet, arms overhead. Snap your arms down and drop fast into the landing position: feet flat, hips back, knees over your feet. Hold for 2 seconds. Teaches the landing position without a jump — the base for every landing."}'),
  ('Depth Drop to Stick', 'depth_drop_to_stick', 'quad', 30, 100, 6, 'bilateral', 'sagittal', true, 'vertical', 'vertical_jumps',
   '{"de": "Von der Box nach vorn absteigen, nicht abspringen. Beidbeinig leise landen und die Landung sofort einfrieren: Hüfte nach hinten, Knie über den Füßen. 2 Sekunden halten. Trainiert, hohe Landekräfte sauber abzufangen.", "en": "Step off the box, do not jump. Land quietly on both feet and freeze the landing at once: hips back, knees over your feet. Hold for 2 seconds. Trains absorbing high landing forces cleanly."}'),
  ('Single Leg Hop to Stick', 'single_leg_hop_to_stick', 'quad', 30, 100, 6, 'unilateral', 'sagittal', true, 'vertical', 'vertical_jumps',
   '{"de": "Auf einem Bein stehen, nach oben abspringen und auf demselben Bein landen. Die Landung einfrieren: Knie stabil über dem Fuß, Becken waagerecht. 2 Sekunden halten. Einbeinige Landekontrolle für Sprung und Richtungswechsel.", "en": "Stand on one leg, hop up and land on the same leg. Freeze the landing: knee stable over the foot, pelvis level. Hold for 2 seconds. Single-leg landing control for jumping and cutting."}'),
  ('Broad Jump to Stick', 'broad_jump_to_stick', 'quad', 1, 100, 5, 'bilateral', 'sagittal', true, 'horizontal', 'horizontal_jumps',
   '{"de": "Beidbeinig nach vorn springen und die Landung einfrieren, ohne nachzutippeln: Hüfte nach hinten, Knie über den Füßen, Oberkörper leicht vorgeneigt. 2 Sekunden halten. Bremst horizontale Kräfte — Grundlage für Abstoppen und Antritt.", "en": "Jump forward off both feet and freeze the landing without extra steps: hips back, knees over your feet, chest slightly forward. Hold for 2 seconds. Brakes horizontal forces — the base for stopping and accelerating."}'),
  ('Single Leg Broad Jump to Stick', 'single_leg_broad_jump_to_stick', 'quad', 45, 100, 7, 'unilateral', 'sagittal', true, 'horizontal', 'horizontal_jumps',
   '{"de": "Auf einem Bein nach vorn springen und auf demselben Bein landen. Die Landung einfrieren, ohne nachzuhüpfen: Knie stabil über dem Fuß. 2 Sekunden halten. Einbeiniges Abbremsen aus der Vorwärtsbewegung — wie beim Abstoppen im Spiel.", "en": "Jump forward off one leg and land on the same leg. Freeze the landing without an extra hop: knee stable over the foot. Hold for 2 seconds. Single-leg braking out of forward motion — like stopping in a game."}'),
  ('Lateral Hop and Stick', 'lateral_hop_and_stick', 'glute', 1, 100, 5, 'bilateral', 'frontal', true, 'lateral', 'horizontal_jumps',
   '{"de": "Beidbeinig zur Seite springen und die Landung einfrieren: Füße hüftbreit, Knie über den Füßen, kein Nachkippen zur Seite. 2 Sekunden halten, dann zur anderen Seite. Seitliche Landekontrolle für Richtungswechsel.", "en": "Hop sideways off both feet and freeze the landing: feet hip-width, knees over your feet, no tipping to the side. Hold for 2 seconds, then hop back. Lateral landing control for changes of direction."}'),
  ('Skater Jump to Stick', 'skater_jump_to_stick', 'glute', 10, 100, 6, 'unilateral', 'frontal', true, 'lateral', 'horizontal_jumps',
   '{"de": "Von einem Bein seitlich abspringen und auf dem anderen Bein landen. Die Landung einfrieren: Knie stabil über dem Fuß, Becken waagerecht, das freie Bein bleibt in der Luft. 2 Sekunden halten. Einbeiniges seitliches Abbremsen — der Kern jedes Cuts.", "en": "Push off sideways from one leg and land on the other. Freeze the landing: knee stable over the foot, pelvis level, free leg stays off the ground. Hold for 2 seconds. Single-leg lateral braking — the core of every cut."}'),
  ('90° Jump to Stick', 'jump_90_to_stick', 'quad', 1, 100, 5, 'bilateral', 'transverse', true, 'rotational', 'vertical_jumps',
   '{"de": "Beidbeinig abspringen, in der Luft eine Vierteldrehung machen und die Landung einfrieren: Füße parallel, Knie über den Füßen, Oberkörper ruhig. 2 Sekunden halten, Seiten abwechseln. Landekontrolle unter Rotation.", "en": "Jump off both feet, make a quarter turn in the air and freeze the landing: feet parallel, knees over your feet, torso quiet. Hold for 2 seconds, alternate sides. Landing control under rotation."}'),
  ('180° Jump to Stick', 'jump_180_to_stick', 'quad', 30, 100, 6, 'bilateral', 'transverse', true, 'rotational', 'vertical_jumps',
   '{"de": "Beidbeinig abspringen, in der Luft eine halbe Drehung machen und die Landung einfrieren: Füße parallel, Knie über den Füßen, kein Nachdrehen. 2 Sekunden halten, Seiten abwechseln. Landekontrolle unter hoher Rotation.", "en": "Jump off both feet, make a half turn in the air and freeze the landing: feet parallel, knees over your feet, no extra rotation. Hold for 2 seconds, alternate sides. Landing control under high rotation."}')
) as v(name, slug, body_region, min_level, max_level, intensity_score, laterality, movement_type,
       is_explosive, direction, image_group, descr)
join categories c on c.slug = 'lower_body_plyometrics'
where not exists (select 1 from exercises e where e.slug = v.slug);

-- Blocks: legacy primary/secondary wie squat_jump_to_stick
insert into exercise_blocks (exercise_id, block_type_id)
select e.id, bt.id
from exercises e
join block_types bt on bt.slug in ('primary', 'secondary')
where e.slug in ('snap_down', 'depth_drop_to_stick', 'single_leg_hop_to_stick', 'broad_jump_to_stick',
                 'single_leg_broad_jump_to_stick', 'lateral_hop_and_stick', 'skater_jump_to_stick',
                 'jump_90_to_stick', 'jump_180_to_stick')
  and not exists (
    select 1 from exercise_blocks eb where eb.exercise_id = e.id and eb.block_type_id = bt.id
  );

-- Equipment: nur der Depth Drop braucht eine Box
insert into exercise_equipments (exercise_id, equipment_id)
select e.id, eq.id
from exercises e
join equipments eq on eq.slug = 'plyo_box'
where e.slug = 'depth_drop_to_stick'
  and not exists (
    select 1 from exercise_equipments ee where ee.exercise_id = e.id and ee.equipment_id = eq.id
  );

-- Environments: alles ohne Gerät überall, der Depth Drop wie depth_jump/box_jump
insert into exercise_environments (exercise_id, environment_id)
select e.id, env.id
from exercises e
join environments env on env.slug in ('gym', 'home', 'outdoor')
where e.slug in ('snap_down', 'depth_drop_to_stick', 'single_leg_hop_to_stick', 'broad_jump_to_stick',
                 'single_leg_broad_jump_to_stick', 'lateral_hop_and_stick', 'skater_jump_to_stick',
                 'jump_90_to_stick', 'jump_180_to_stick')
  and not exists (
    select 1 from exercise_environments xe where xe.exercise_id = e.id and xe.environment_id = env.id
  );

insert into exercise_regions (exercise_id, region, role)
select e.id, e.body_region, 'primary'
from exercises e
where e.slug in ('snap_down', 'depth_drop_to_stick', 'single_leg_hop_to_stick', 'broad_jump_to_stick',
                 'single_leg_broad_jump_to_stick', 'lateral_hop_and_stick', 'skater_jump_to_stick',
                 'jump_90_to_stick', 'jump_180_to_stick')
  and not exists (
    select 1 from exercise_regions xr where xr.exercise_id = e.id and xr.role = 'primary'
  );

-- Sicherheits-Tag: bei Sprung-/Lande-Verboten dürfen sie nicht im Plan landen
insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select e.id, t.id
from exercises e
join contraindication_tags t on t.slug = 'jumping_landing'
where e.slug in ('snap_down', 'depth_drop_to_stick', 'single_leg_hop_to_stick', 'broad_jump_to_stick',
                 'single_leg_broad_jump_to_stick', 'lateral_hop_and_stick', 'skater_jump_to_stick',
                 'jump_90_to_stick', 'jump_180_to_stick')
  and not exists (
    select 1 from exercise_contraindications xc where xc.exercise_id = e.id and xc.contraindication_tag_id = t.id
  );

commit;
