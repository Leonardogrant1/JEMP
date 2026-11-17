-- Maschinen-Starter-Set (10.11., Survey-Befund „Will mehr mit Gym-Geräten
-- trainieren" + Pattern-Lücke): Der Katalog hatte außer dem Kabelzug keine
-- einzige Maschine — insbesondere fehlte die geführte Regression für den
-- vertikalen Zug (wer keinen Klimmzug kann, hatte nur negative_pull_up/banded_row).
--
-- Rollen-Gate über Level statt Block (Konvention wie Activation-Deckel 11.10.):
--   - lat_pulldown / seated_cable_row: primary+secondary, volle Range —
--     progressiv ladbare Zug-Tools, auch für Starke legitimes Volumen
--   - leg_press / machine_chest_press: primary+secondary, max_level 60 —
--     Einstiegs-Hauptübungen; darüber übernehmen Squat-/Press-Varianten
--   - seated_leg_curl / leg_extension: accessory, bewusst OHNE strength_pattern
--     (Isolations-Konvention wie Arm-Übungen 12.09.)
--
-- Neues Equipment 'machines' (gym-only, erscheint via environment_equipments
-- automatisch als Onboarding-Chip); Latzug + Rudermaschine hängen am
-- bestehenden 'cable_machine', damit Bestands-User sie sofort bekommen.
-- Ohne Video/Thumbnail (Admin pflegt nach); Contraindication-Tags via
-- KI-Prefill nachziehen. Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

-- Equipment 'machines' + i18n + Gym-Zuordnung
insert into equipments (slug, name_i18n)
select 'machines', jsonb_build_object('en', 'Machines', 'de', 'Maschinen')
where not exists (select 1 from equipments where slug = 'machines');

update equipments
set name_i18n = jsonb_build_object('en', 'Machines', 'de', 'Maschinen')
where slug = 'machines' and name_i18n is null;

insert into environment_equipments (environment_id, equipment_id)
select env.id, eq.id
from environments env
join equipments eq on eq.slug = 'machines'
where env.slug = 'gym'
  and not exists (
    select 1 from environment_equipments ee
    where ee.environment_id = env.id and ee.equipment_id = eq.id
  );

-- Übungen
insert into exercises (name, slug, category_id, body_region, movement_pattern,
  strength_pattern, min_level, max_level, intensity_score, exercise_type,
  measurement_type, laterality, movement_type, is_explosive, image_group, description_i18n)
select v.name, v.slug, c.id, v.body_region::body_region, v.movement_pattern::movement_pattern,
  v.strength_pattern::strength_pattern, v.min_level, v.max_level, v.intensity_score, 'dynamic',
  'reps', 'bilateral'::laterality, 'sagittal'::movement_type, false,
  v.image_group::exercise_image_group, v.descr::jsonb
from (values
  ('Lat Pulldown', 'lat_pulldown', 'upper_back', 'pull', 'pull_vertical', 1, 100, 5, 'upper_pull',
   '{"de": "Breit greifen, die Stange kontrolliert zur oberen Brust ziehen, Ellbogen nach unten-hinten, langsam nachgeben. Der geführte Einstieg in den vertikalen Zug — baut die Kraft für den ersten Klimmzug und liefert sauber dosierbares Zugvolumen.", "en": "Take a wide grip and pull the bar to your upper chest under control, elbows driving down and back, yield slowly. The guided entry to vertical pulling — builds the strength for your first pull-up and delivers precisely dosed pulling volume."}'),
  ('Seated Cable Row', 'seated_cable_row', 'upper_back', 'pull', 'pull_horizontal', 1, 100, 5, 'upper_pull',
   '{"de": "Aufrecht sitzen, den Griff zum Bauch ziehen, Schulterblätter zusammenführen, langsam strecken lassen. Horizontaler Zug unter konstanter Kabelspannung — Rückenkraft für stabile Schultern beim Pressen, Werfen und im Zweikampf.", "en": "Sit tall, pull the handle to your stomach, squeeze the shoulder blades together, let the arms extend slowly. Horizontal pulling under constant cable tension — back strength for stable shoulders in pressing, throwing and physical duels."}'),
  ('Machine Chest Press', 'machine_chest_press', 'chest', 'push', 'push_horizontal', 1, 60, 5, 'upper_push',
   '{"de": "Griffe auf Brusthöhe, kraftvoll nach vorn drücken, ohne die Ellbogen hart durchzustrecken, langsam zurückführen. Horizontaler Druck auf geführter Bahn — sicher schwer trainieren ohne Spotter, ideal zum Kraftaufbau vor den Freihantel-Varianten.", "en": "Handles at chest height, press forward powerfully without slamming the elbows into lockout, return slowly. Horizontal pressing on a guided path — train heavy safely without a spotter, ideal for building strength before the free-weight variations."}'),
  ('Leg Press', 'leg_press', 'quad', 'legs', 'knee_dominant', 1, 60, 6, 'squat_patterns',
   '{"de": "Füße schulterbreit auf der Platte, tief beugen, ohne dass der untere Rücken vom Polster abrollt, kraftvoll strecken, Knie nicht ganz durchdrücken. Beinkraft unter hoher Last ohne Technik-Hürde — der geführte Weg zu starken Beinen neben der Kniebeuge.", "en": "Feet shoulder-width on the plate, bend deep without your lower back rolling off the pad, press out powerfully, don''t fully lock the knees. Leg strength under heavy load with no technique barrier — the guided route to strong legs alongside the squat."}'),
  ('Seated Leg Curl', 'seated_leg_curl', 'hamstring', 'legs', null, 1, 100, 4, 'posterior_chain_iso',
   '{"de": "Polster oberhalb der Ferse, die Beine kraftvoll Richtung Gesäß beugen und langsam zurückführen, die Hüfte bleibt im Sitz. Gezielte Beinbeuger-Arbeit unter steigerbarer Last — Hamstring-Kraft als Schutz für Sprints und harte Stopps.", "en": "Pad above the heel, curl the legs powerfully toward your glutes and return slowly, hips stay in the seat. Direct hamstring work under progressive load — hamstring strength that protects you in sprints and hard decelerations."}'),
  ('Leg Extension', 'leg_extension', 'quad', 'legs', null, 1, 100, 3, 'squat_patterns',
   '{"de": "Polster am Schienbein, die Beine kontrolliert strecken, oben kurz halten, langsam absenken. Isolierte Quadrizeps-Arbeit auf geführter Bahn — gezieltes Volumen für knie-dominante Kraft, auch nach Belastungspausen gut dosierbar.", "en": "Pad on the shin, extend the legs under control, pause briefly at the top, lower slowly. Isolated quad work on a guided path — targeted volume for knee-dominant strength, easy to dose even after time off."}')
) as v(name, slug, body_region, movement_pattern, strength_pattern, min_level, max_level, intensity_score, image_group, descr)
join categories c on c.slug = 'strength'
where not exists (select 1 from exercises e where e.slug = v.slug);

-- Block-Tags: Zug-Maschinen + Einstiegs-Hauptübungen primary/secondary,
-- Isolationen accessory
insert into exercise_blocks (exercise_id, block_type_id)
select e.id, bt.id
from exercises e
join block_types bt on (
     (e.slug in ('lat_pulldown', 'seated_cable_row', 'machine_chest_press', 'leg_press') and bt.slug in ('primary', 'secondary'))
  or (e.slug in ('seated_leg_curl', 'leg_extension') and bt.slug = 'accessory')
)
where not exists (
    select 1 from exercise_blocks eb
    where eb.exercise_id = e.id and eb.block_type_id = bt.id
  );

-- Equipment: Latzug + Rudermaschine am Kabelzug (Bestands-User profitieren
-- sofort), der Rest am neuen 'machines'
insert into exercise_equipments (exercise_id, equipment_id)
select e.id, eq.id
from exercises e
join equipments eq on (
     (e.slug in ('lat_pulldown', 'seated_cable_row') and eq.slug = 'cable_machine')
  or (e.slug in ('machine_chest_press', 'leg_press', 'seated_leg_curl', 'leg_extension') and eq.slug = 'machines')
)
where not exists (
    select 1 from exercise_equipments ee
    where ee.exercise_id = e.id and ee.equipment_id = eq.id
  );

-- Environments: Maschinen gibt es nur im Gym
insert into exercise_environments (exercise_id, environment_id)
select e.id, env.id
from exercises e
join environments env on env.slug = 'gym'
where e.slug in ('lat_pulldown', 'seated_cable_row', 'machine_chest_press', 'leg_press', 'seated_leg_curl', 'leg_extension')
  and not exists (
    select 1 from exercise_environments xe
    where xe.exercise_id = e.id and xe.environment_id = env.id
  );

insert into exercise_regions (exercise_id, region, role)
select e.id, e.body_region, 'primary'
from exercises e
where e.slug in ('lat_pulldown', 'seated_cable_row', 'machine_chest_press', 'leg_press', 'seated_leg_curl', 'leg_extension')
  and not exists (
    select 1 from exercise_regions xr where xr.exercise_id = e.id and xr.role = 'primary'
  );

commit;
