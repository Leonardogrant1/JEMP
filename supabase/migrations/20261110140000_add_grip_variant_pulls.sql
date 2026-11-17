-- Griffvarianten am Kabel (10.11., Nachtrag zum Maschinen-Set 20261110120000/130000):
-- Katalog-Konvention: Griffvarianten sind eigene Übungen (pull_up vs. chin_up,
-- wide_grip_push_up vs. diamond_push_up). lat_pulldown ist die breite Variante
-- („Breit greifen" in der Beschreibung), seated_cable_row die enge (V-Griff) —
-- hier kommen die Gegenstücke: enger Latzug (Chin-up-Analogon, mehr Lat/Armzug)
-- und weites Rudern (oberer Rücken/hintere Schulter). Redundanz-Schutz
-- (kein lat_pulldown + close_grip im selben Block) übernimmt die bestehende
-- Paar-Regel im Prompt, wie bei pull_up/chin_up.
-- Equipment cable_machine (Bestands-User profitieren sofort), gym-only.
-- Ohne Video/Thumbnail (Admin pflegt nach); Contraindications via KI-Prefill.
-- Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

insert into exercises (name, slug, category_id, body_region, movement_pattern,
  strength_pattern, min_level, max_level, intensity_score, exercise_type,
  measurement_type, laterality, movement_type, is_explosive, image_group, description_i18n)
select v.name, v.slug, c.id, 'upper_back'::body_region, 'pull'::movement_pattern,
  v.strength_pattern::strength_pattern, 1, 100, 5, 'dynamic',
  'reps', 'bilateral'::laterality, 'sagittal'::movement_type, false,
  'upper_pull'::exercise_image_group, v.descr::jsonb
from (values
  ('Close-Grip Lat Pulldown', 'close_grip_lat_pulldown', 'pull_vertical',
   '{"de": "Engen oder neutralen Griff fassen, die Stange kontrolliert zur oberen Brust ziehen, Ellbogen eng vor dem Körper, langsam nachgeben. Vertikaler Zug mit mehr Lat- und Armbeteiligung — das geführte Gegenstück zum Chin-up.", "en": "Take a close or neutral grip and pull the bar to your upper chest under control, elbows tight in front of the body, yield slowly. Vertical pulling with more lat and arm involvement — the guided counterpart to the chin-up."}'),
  ('Wide-Grip Seated Cable Row', 'wide_grip_seated_cable_row', 'pull_horizontal',
   '{"de": "Breite Stange greifen, aufrecht sitzen, die Ellbogen weit und auf Brusthöhe nach hinten ziehen, Schulterblätter zusammenführen, langsam strecken lassen. Trifft oberen Rücken und hintere Schulter — die Haltungs-Variante des Ruderns.", "en": "Grip a wide bar, sit tall, pull the elbows back wide at chest height, squeeze the shoulder blades together, let the arms extend slowly. Hits the upper back and rear delts — the posture-building row variation."}')
) as v(name, slug, strength_pattern, descr)
join categories c on c.slug = 'strength'
where not exists (select 1 from exercises e where e.slug = v.slug);

insert into exercise_blocks (exercise_id, block_type_id)
select e.id, bt.id
from exercises e
join block_types bt on bt.slug in ('primary', 'secondary')
where e.slug in ('close_grip_lat_pulldown', 'wide_grip_seated_cable_row')
  and not exists (
    select 1 from exercise_blocks eb
    where eb.exercise_id = e.id and eb.block_type_id = bt.id
  );

insert into exercise_equipments (exercise_id, equipment_id)
select e.id, eq.id
from exercises e
join equipments eq on eq.slug = 'cable_machine'
where e.slug in ('close_grip_lat_pulldown', 'wide_grip_seated_cable_row')
  and not exists (
    select 1 from exercise_equipments ee
    where ee.exercise_id = e.id and ee.equipment_id = eq.id
  );

insert into exercise_environments (exercise_id, environment_id)
select e.id, env.id
from exercises e
join environments env on env.slug = 'gym'
where e.slug in ('close_grip_lat_pulldown', 'wide_grip_seated_cable_row')
  and not exists (
    select 1 from exercise_environments xe
    where xe.exercise_id = e.id and xe.environment_id = env.id
  );

insert into exercise_regions (exercise_id, region, role)
select e.id, e.body_region, 'primary'
from exercises e
where e.slug in ('close_grip_lat_pulldown', 'wide_grip_seated_cable_row')
  and not exists (
    select 1 from exercise_regions xr where xr.exercise_id = e.id and xr.role = 'primary'
  );

commit;
