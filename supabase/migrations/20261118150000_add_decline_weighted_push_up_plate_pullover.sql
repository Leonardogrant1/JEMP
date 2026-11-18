-- Decline Weighted Push-Up + Plate Pullover (18.11., Content-Dreh):
-- beide Übungen existieren als Social-Clips im Medienpool und fehlen im Katalog.
--
--   - decline_weighted_push_up: schwere Progression über decline_push_up (min 30)
--     und push_up — Zusatzlast am Gurt, daher min_level 45 und primary/secondary
--     wie bench_press/dips (ladbares Haupt-Druckmuster).
--   - plate_pullover: rotationale Core-Übung (movement_type transverse), wie
--     cable_chop als accessory mit image_group conditioning und ohne
--     strength_pattern. Ausführung: Brücke, nur der Kopf liegt auf der Bank.

begin;
set local lock_timeout = '5s';

insert into exercises (name, slug, category_id, body_region, movement_pattern,
  strength_pattern, min_level, max_level, intensity_score, exercise_type,
  measurement_type, laterality, movement_type, is_explosive, image_group, description_i18n)
select v.name, v.slug, c.id, v.body_region::body_region, v.movement_pattern::movement_pattern,
  v.strength_pattern::strength_pattern, v.min_level, v.max_level, v.intensity_score, 'dynamic',
  'reps', 'bilateral'::laterality, v.movement_type::movement_type, false,
  v.image_group::exercise_image_group, v.descr::jsonb
from (values
  ('Decline Weighted Push-Up', 'decline_weighted_push_up', 'chest', 'push', 'push_horizontal', 45, 100, 7, 'sagittal', 'upper_push',
   '{"de": "Füße erhöht auf der Bank, Gewichtsscheibe am Dip-Gurt unter der Hüfte, den Körper in einer Linie kraftvoll hochdrücken und langsam ablassen. Schwerer horizontaler Druck mit frei beweglichem Schulterblatt — Drückkraft, die sich auf Bankdrücken und das ganze Push-Muster überträgt.", "en": "Feet elevated on a bench, plate hanging from a dip belt under your hips, press up powerfully with your body in one line and lower slowly. Heavy horizontal pressing with free-moving shoulder blades — pressing strength that carries over to the bench press and your entire pushing pattern."}'),
  ('Plate Pullover', 'plate_pullover', 'core', 'core', null, 15, 100, 5, 'transverse', 'conditioning',
   '{"de": "In der Brücke, nur der Kopf liegt auf der Bank, Blick gerade nach oben. Die Scheibe mit gestreckten Armen über der Brust halten, langsam hinter den Kopf absenken und kontrolliert zurückziehen — dabei rotiert nur der Oberkörper, die Hüfte bleibt oben. Rotations-Core-Arbeit unter Last plus Lat-Dehnung — Rumpfkontrolle für Überkopf- und Wurfbewegungen.", "en": "Bridge position with only your head resting on the bench, eyes straight up. Hold the plate over your chest with straight arms, lower it slowly behind your head and pull it back under control — only your upper body rotates while your hips stay up. Rotational core work under load plus a loaded lat stretch — trunk control for overhead and throwing movements."}')
) as v(name, slug, body_region, movement_pattern, strength_pattern, min_level, max_level, intensity_score, movement_type, image_group, descr)
join categories c on c.slug = 'strength'
where not exists (select 1 from exercises e where e.slug = v.slug);

-- Blocks: ladbares Haupt-Druckmuster primary/secondary, Core-Übung accessory
insert into exercise_blocks (exercise_id, block_type_id)
select e.id, bt.id
from exercises e
join block_types bt on (
     (e.slug = 'decline_weighted_push_up' and bt.slug in ('primary', 'secondary'))
  or (e.slug = 'plate_pullover' and bt.slug = 'accessory')
)
where not exists (
    select 1 from exercise_blocks eb
    where eb.exercise_id = e.id and eb.block_type_id = bt.id
  );

-- Equipment: Gurt + Bank bzw. Scheibe + Bank (Scheiben-Link beim Gurt wie bei
-- dips nicht nötig — wer einen weight_belt hat, hat Scheiben)
insert into exercise_equipments (exercise_id, equipment_id)
select e.id, eq.id
from exercises e
join equipments eq on (
     (e.slug = 'decline_weighted_push_up' and eq.slug in ('weight_belt', 'bench'))
  or (e.slug = 'plate_pullover' and eq.slug in ('plate', 'bench'))
)
where not exists (
    select 1 from exercise_equipments ee
    where ee.exercise_id = e.id and ee.equipment_id = eq.id
  );

-- Environments: Bank + Last → Gym und Home
insert into exercise_environments (exercise_id, environment_id)
select e.id, env.id
from exercises e
join environments env on env.slug in ('gym', 'home')
where e.slug in ('decline_weighted_push_up', 'plate_pullover')
  and not exists (
    select 1 from exercise_environments xe
    where xe.exercise_id = e.id and xe.environment_id = env.id
  );

insert into exercise_regions (exercise_id, region, role)
select e.id, e.body_region, 'primary'
from exercises e
where e.slug in ('decline_weighted_push_up', 'plate_pullover')
  and not exists (
    select 1 from exercise_regions xr where xr.exercise_id = e.id and xr.role = 'primary'
  );

commit;
