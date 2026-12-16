-- Dreh 16.12. (Gym: Lücken für Generator v3):
--   neu: cable_external_rotation   — Kabel auf Ellbogenhöhe, einarmig (Kopie von banded_lateral_raise)
--   neu: banded_external_rotation  — gleiche Bewegung mit Band (Kopie von banded_lateral_raise)
--   neu: plate_prone_ytw_raise     — Bauchlage am Boden mit leichten Scheiben (Kopie von prone_ytw_raise)
--   neu: spanish_squat             — Band hinter den Knien, Halteposition (Kopie von wall_sit)
--   neu: kettlebell_spanish_squat  — wie Spanish Squat, KB mit gestreckten Armen vorn (Kopie von wall_sit)
--   neu: lateral_box_jump          — seitlich auf die Box (Kopie von box_jump)
--   neu: banded_straight_arm_pulldown — im Stand, Arme gestreckt (Kopie von banded_lat_pulldown);
--        Karte sagte „Banded Lat Pulldown“, gedreht wurde aber die Straight-Arm-Variante
-- Karte „Lateral Hop To Stick“ = skater_jump_to_stick (Beinwechsel, gleiche Übung) → nur neuer Clip.
-- Karte „Loaded Spanish Squat“ wurde mit Kettlebell gedreht → Name nach Gerät (wie 06.12.).
--
-- Ohne Video/Thumbnail. Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

create temp table new_ex (slug text, src text, name text, min_level int, intensity int, equipment text[],
  environments text[], blocks text[], descr jsonb) on commit drop;

insert into new_ex values
  ('cable_external_rotation', 'banded_lateral_raise', 'Cable External Rotation', 1, 3,
   array['cable_machine'], array['gym'], array['warmup', 'accessory'],
   '{"de": "Seitlich zum Kabelzug stehen, Griff auf Ellbogenhöhe in der äußeren Hand. Ellbogen 90° gebeugt fest am Körper, den Unterarm langsam nach außen drehen, kurz halten, kontrolliert zurück. Der Ellbogen bleibt am Körper. Kräftigt die Außenrotatoren der Schulter — Prophylaxe für Wurf-, Schlag- und Überkopfsportarten.", "en": "Stand side-on to the cable with the handle at elbow height in your outside hand. Elbow bent 90° and pinned to your side, slowly rotate the forearm outward, pause, return under control. The elbow stays at your side. Strengthens the shoulder external rotators — injury prevention for throwing, striking and overhead sports."}'),
  ('banded_external_rotation', 'banded_lateral_raise', 'Banded External Rotation', 1, 2,
   array['resistance_band'], array['gym', 'home', 'outdoor'], array['warmup', 'accessory'],
   '{"de": "Band auf Ellbogenhöhe verankern, seitlich dazu stehen, Band in der äußeren Hand. Ellbogen 90° gebeugt fest am Körper, den Unterarm gegen den Bandwiderstand nach außen drehen, kurz halten, kontrolliert zurück. Kräftigt die Außenrotatoren der Schulter — ideal im Warm-up vor Wurf- und Überkopfbewegungen.", "en": "Anchor a band at elbow height and stand side-on to it, band in your outside hand. Elbow bent 90° and pinned to your side, rotate the forearm outward against the band, pause, return under control. Strengthens the shoulder external rotators — ideal in the warm-up before throwing and overhead work."}'),
  ('plate_prone_ytw_raise', 'prone_ytw_raise', 'Prone Y-T-W Raise with Plates', 10, 4,
   array['plate'], array['gym', 'home'], array['accessory'],
   '{"de": "Bauchlage, in jeder Hand eine leichte Hantelscheibe, Stirn knapp über dem Boden. Arme nacheinander in Y-, T- und W-Form vom Boden heben, Schulterblätter nach hinten unten ziehen, kurz halten, kontrolliert absenken. Nacken lang, kein Schwung. Kräftigt oberen Rücken und hintere Schulter.", "en": "Lie face down with a light weight plate in each hand, forehead just off the floor. Lift your arms in a Y, then T, then W shape, drawing the shoulder blades back and down, pause, lower under control. Keep the neck long and avoid swinging. Strengthens the upper back and rear shoulder."}'),
  ('spanish_squat', 'wall_sit', 'Spanish Squat', 1, 5,
   array['resistance_band'], array['gym', 'home'], null,
   '{"de": "Ein dickes Band fest auf Kniehöhe verankern und hinter beide Knie legen. Zurücklehnen, bis das Band trägt, dann tief absetzen: Schienbeine senkrecht, Oberkörper aufrecht, Arme nach vorn. Position halten und ruhig atmen. Reicht die Spannung nicht, das Band doppelt legen. Belastet die Oberschenkel stark, schont aber das Knie — bewährt bei Patellasehnen-Beschwerden.", "en": "Anchor a heavy band firmly at knee height and loop it behind both knees. Lean back until the band takes your weight, then sit down deep: shins vertical, torso upright, arms forward. Hold the position and breathe calmly. If the band is too light, fold it double. Loads the quads hard while sparing the knee — a proven tool for patellar tendon pain."}'),
  ('kettlebell_spanish_squat', 'wall_sit', 'Kettlebell Spanish Squat', 10, 6,
   array['resistance_band', 'kettlebell'], array['gym', 'home'], null,
   '{"de": "Spanish Squat mit Zusatzlast: Band fest auf Kniehöhe verankert und hinter beiden Knien, eine Kettlebell mit gestreckten Armen vor dem Körper. Tief absetzen, Schienbeine senkrecht, Oberkörper aufrecht, Position halten. Die Last verstärkt den Reiz auf Oberschenkel und Patellasehne.", "en": "Spanish squat with added load: band anchored firmly at knee height and behind both knees, a kettlebell held out in front with straight arms. Sit down deep, shins vertical, torso upright, and hold. The load increases the stimulus on the quads and patellar tendon."}'),
  ('lateral_box_jump', 'box_jump', 'Lateral Box Jump', 30, 7,
   array['plyo_box'], array['gym', 'home', 'outdoor'], null,
   '{"de": "Seitlich neben der Box stehen. Mit Armschwung explosiv seitlich auf die Box springen und leise mit beiden Füßen landen, Knie über den Zehen. Aufrichten, heruntersteigen und wiederholen, dann Seite wechseln. Trainiert seitliche Sprungkraft für Richtungswechsel.", "en": "Stand side-on next to the box. Swing your arms and jump explosively sideways onto the box, landing softly on both feet with the knees over the toes. Stand tall, step down and repeat, then switch sides. Builds lateral power for changes of direction."}'),
  ('banded_straight_arm_pulldown', 'banded_lat_pulldown', 'Banded Straight-Arm Pulldown', 1, 4,
   array['resistance_band'], null, array['secondary', 'accessory'],
   '{"de": "Band hoch verankern, leicht nach vorn gebeugt stehen, Enden mit gestreckten Armen auf Kopfhöhe greifen. Die Arme gestreckt in einem Bogen bis zu den Oberschenkeln ziehen, Schulterblätter nach unten, kurz halten, kontrolliert zurück. Kein Schwung aus dem Oberkörper. Isoliert den breiten Rückenmuskel.", "en": "Anchor a band high, stand with a slight forward lean and hold the ends with straight arms at head height. Sweep your straight arms down in an arc to your thighs, shoulder blades down, pause, return under control. No swinging from the torso. Isolates the lats."}');

insert into exercises (name, slug, category_id, body_region, dominant_region, movement_pattern, strength_pattern,
  covered_patterns, core_type, min_level, max_level, intensity_score, exercise_type, mobility_type,
  measurement_type, laterality, movement_type, is_explosive, isometric_type, plyo_type, plyo_slot, plyo_direction,
  sprint_type, is_sport_specific, image_group, family, dosing_override, description, description_i18n)
select n.name, n.slug, k.category_id, k.body_region, k.dominant_region, k.movement_pattern, k.strength_pattern,
  k.covered_patterns, k.core_type, n.min_level, k.max_level, n.intensity, k.exercise_type, k.mobility_type,
  k.measurement_type, k.laterality, k.movement_type, k.is_explosive, k.isometric_type, k.plyo_type, k.plyo_slot,
  k.plyo_direction, k.sprint_type, k.is_sport_specific, k.image_group, k.family, k.dosing_override,
  n.descr ->> 'en', n.descr
from new_ex n
join exercises k on k.slug = n.src
where not exists (select 1 from exercises e where e.slug = n.slug);

-- Abweichungen von der Vorlage
update exercises set movement_pattern = 'pull', laterality = 'unilateral', updated_at = now()
where slug in ('cable_external_rotation', 'banded_external_rotation')
  and (movement_pattern is distinct from 'pull' or laterality is distinct from 'unilateral');

update exercises set mobility_type = 'loaded', updated_at = now()
where slug = 'plate_prone_ytw_raise' and mobility_type is distinct from 'loaded';

-- wall_sit ist auf Level 30 gedeckelt (zu leicht); der Spanish Squat bleibt für alle Level sinnvoll
update exercises set max_level = 100, updated_at = now()
where slug in ('spanish_squat', 'kettlebell_spanish_squat') and max_level is distinct from 100;

update exercises set plyo_direction = 'lateral', updated_at = now()
where slug = 'lateral_box_jump' and plyo_direction is distinct from 'lateral';

-- Equipment: immer explizit (leeres Array = ohne Gerät)
insert into exercise_equipments (exercise_id, equipment_id)
select e.id, q.id
from new_ex n
join exercises e on e.slug = n.slug
join equipments q on q.slug = any(n.equipment)
where not exists (select 1 from exercise_equipments y where y.exercise_id = e.id and y.equipment_id = q.id);

-- Umgebungen: eigene, sonst die der Vorlage
insert into exercise_environments (exercise_id, environment_id)
select e.id, v.id
from new_ex n
join exercises e on e.slug = n.slug
join environments v on v.slug = any(n.environments)
where n.environments is not null
  and not exists (select 1 from exercise_environments y where y.exercise_id = e.id and y.environment_id = v.id);

insert into exercise_environments (exercise_id, environment_id)
select e.id, x.environment_id
from new_ex n
join exercises e on e.slug = n.slug
join exercises k on k.slug = n.src
join exercise_environments x on x.exercise_id = k.id
where n.environments is null
  and not exists (
    select 1 from exercise_environments y where y.exercise_id = e.id and y.environment_id = x.environment_id);

-- Blöcke: eigene, sonst die der Vorlage
insert into exercise_blocks (exercise_id, block_type_id)
select e.id, t.id
from new_ex n
join exercises e on e.slug = n.slug
join block_types t on t.slug = any(n.blocks)
where n.blocks is not null
  and not exists (select 1 from exercise_blocks y where y.exercise_id = e.id and y.block_type_id = t.id);

insert into exercise_blocks (exercise_id, block_type_id)
select e.id, b.block_type_id
from new_ex n
join exercises e on e.slug = n.slug
join exercises k on k.slug = n.src
join exercise_blocks b on b.exercise_id = k.id
where n.blocks is null
  and not exists (select 1 from exercise_blocks y where y.exercise_id = e.id and y.block_type_id = b.block_type_id);

-- Regionen, Kontraindikationen und Sportgruppen der Vorlage
insert into exercise_regions (exercise_id, region, role)
select e.id, r.region, r.role
from new_ex n
join exercises e on e.slug = n.slug
join exercises k on k.slug = n.src
join exercise_regions r on r.exercise_id = k.id
where not exists (select 1 from exercise_regions x where x.exercise_id = e.id and x.region = r.region);

insert into exercise_regions (exercise_id, region, role)
select e.id, 'glute', 'secondary'
from exercises e
where e.slug = 'lateral_box_jump'
  and not exists (select 1 from exercise_regions x where x.exercise_id = e.id and x.region = 'glute');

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

commit;
