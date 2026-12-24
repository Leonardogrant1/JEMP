-- Dreh 19.12., Korrektur (Leonardo): zwei Karten waren falsch gelesen.
--   plate_reactive_split_squat_jump (Karte „Reactive Lunge Jumps“): kein Sprung nach oben, sondern
--     schneller Sprungschritt nach vorn in den Ausfallschritt, die Scheibe schwingt zur Seite.
--     → Name, Richtung horizontal, Ebene transversal, Tag Rotation unter Last, neue Texte.
--   knee_drive_lunge_jump (Karte „Knee Drive Lunge Jumps“): NEU. Der Clip lag fälschlich bei
--     bulgarian_split_squat_high_knee_jump (dort ist wieder das alte Video, per exercises:push).
-- Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

update exercises set
  name = 'Plate Reactive Lunge Jump',
  plyo_direction = 'horizontal',
  movement_type = 'transverse',
  description = 'Rear foot on the box, a weight plate at your chest. Your front foot hops quickly forward into a deep lunge while you swing the plate to the side of your front knee, then hops back. Builds reactive single-leg power forward and rotational control. Short ground contacts, keep the rhythm fast. The target is per leg.',
  description_i18n = '{"de": "Hinterer Fuß auf der Box, eine Hantelscheibe vor der Brust. Der vordere Fuß springt mit einem schnellen Schritt nach vorn in einen tiefen Ausfallschritt, dabei schwingst du die Scheibe zur Seite neben das vordere Knie. Dann springt der Fuß zurück. Trainiert reaktive Kraft auf einem Bein nach vorn und Kontrolle in der Drehung. Kurze Bodenkontakte, schneller Rhythmus. Die Vorgabe gilt pro Bein.", "en": "Rear foot on the box, a weight plate at your chest. Your front foot hops quickly forward into a deep lunge while you swing the plate to the side of your front knee, then hops back. Builds reactive single-leg power forward and rotational control. Short ground contacts, keep the rhythm fast. The target is per leg."}',
  steps_i18n = '{"de": ["Mit dem Rücken zur Box stehen und den hinteren Fuß mit dem Spann darauflegen.", "Die Hantelscheibe mit beiden Händen vor der Brust halten.", "Mit dem vorderen Fuß schnell einen Sprungschritt nach vorn in einen tiefen Ausfallschritt machen.", "Gleichzeitig die Scheibe zur Seite neben das vordere Knie schwingen.", "Sofort zurückspringen und die Scheibe wieder vor die Brust holen.", "Alle Wiederholungen auf einem Bein, dann wechseln."], "en": ["Stand with your back to the box and rest the top of your rear foot on it.", "Hold the weight plate at your chest with both hands.", "Hop your front foot quickly forward into a deep lunge.", "At the same time, swing the plate to the side of your front knee.", "Hop straight back and bring the plate back to your chest.", "Do all reps on one leg, then switch."]}',
  updated_at = now()
where slug = 'plate_reactive_split_squat_jump'
  and (name is distinct from 'Plate Reactive Lunge Jump'
    or plyo_direction is distinct from 'horizontal'
    or movement_type is distinct from 'transverse');

insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select e.id, t.id
from exercises e
join contraindication_tags t on t.slug = 'spinal_rotation_loaded'
where e.slug = 'plate_reactive_split_squat_jump'
and not exists (
  select 1 from exercise_contraindications x
  where x.exercise_id = e.id and x.contraindication_tag_id = t.id);

-- Neue Übung, Vorlage elevated_knee_drive_lunge_jump (Kategorie, dominant_region)
insert into exercises (name, slug, category_id, body_region, dominant_region, movement_pattern, strength_pattern,
  covered_patterns, core_type, min_level, max_level, intensity_score, exercise_type, mobility_type,
  measurement_type, laterality, movement_type, is_explosive, isometric_type, plyo_type, plyo_slot, plyo_direction,
  sprint_type, is_sport_specific, image_group, family, dosing_override, roles, heavy_ok, power_type,
  description, description_i18n, steps_i18n)
select 'Knee Drive Lunge Jump', 'knee_drive_lunge_jump', k.category_id, 'glute', k.dominant_region, 'legs',
  null, null, null, 65, 100, 8, 'dynamic', null,
  'reps', 'unilateral', 'sagittal', true, null, 'maximal', 'explosive', 'horizontal',
  null, false, 'squat_patterns', null, null, array['plyo']::exercise_role[], false, 'plyometric',
  'Rear foot on the box. Jump explosively off your front leg and drive the knee up, then land with your front foot one step further forward in a deep lunge. Builds explosive single-leg power up and forward, like a sprint start. Step back and go again. The target is per leg.',
  '{"de": "Hinterer Fuß auf der Box. Explosiv über das vordere Bein abspringen und das Knie hochziehen, dann mit dem vorderen Fuß einen Schritt weiter vorn in einem tiefen Ausfallschritt landen. Trainiert einbeinige Explosivkraft nach oben und nach vorn, wie beim Antritt. Zurück in die Ausgangsstellung und neu starten. Die Vorgabe gilt pro Bein.", "en": "Rear foot on the box. Jump explosively off your front leg and drive the knee up, then land with your front foot one step further forward in a deep lunge. Builds explosive single-leg power up and forward, like a sprint start. Step back and go again. The target is per leg."}',
  '{"de": ["Mit dem Rücken zur Box stehen und den hinteren Fuß mit dem Spann darauflegen.", "In den Split Squat sinken, Oberkörper leicht nach vorn.", "Explosiv über das vordere Bein abspringen und das Knie hochziehen, die Arme schwingen gegengleich.", "Mit dem vorderen Fuß einen Schritt weiter vorn landen und in einen tiefen Ausfallschritt abfangen.", "Zurück in die Ausgangsstellung gehen.", "Alle Wiederholungen auf einem Bein, dann wechseln."], "en": ["Stand with your back to the box and rest the top of your rear foot on it.", "Sink into the split squat, torso slightly forward.", "Jump explosively off your front leg and drive the knee up, arms swinging opposite.", "Land with your front foot one step further forward and absorb into a deep lunge.", "Step back to the start position.", "Do all reps on one leg, then switch."]}'
from exercises k
where k.slug = 'elevated_knee_drive_lunge_jump'
and not exists (select 1 from exercises e where e.slug = 'knee_drive_lunge_jump');

insert into exercise_equipments (exercise_id, equipment_id, requirement_group)
select e.id, q.id, 1
from exercises e
join equipments q on q.slug in ('bench', 'plyo_box', 'elevation')
where e.slug = 'knee_drive_lunge_jump'
and not exists (select 1 from exercise_equipments y where y.exercise_id = e.id and y.equipment_id = q.id);

insert into exercise_environments (exercise_id, environment_id)
select e.id, v.id
from exercises e
join environments v on v.slug in ('gym', 'home', 'outdoor')
where e.slug = 'knee_drive_lunge_jump'
and not exists (select 1 from exercise_environments y where y.exercise_id = e.id and y.environment_id = v.id);

insert into exercise_blocks (exercise_id, block_type_id)
select e.id, t.id
from exercises e
join block_types t on t.slug in ('primary', 'secondary')
where e.slug = 'knee_drive_lunge_jump'
and not exists (select 1 from exercise_blocks y where y.exercise_id = e.id and y.block_type_id = t.id);

insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select e.id, t.id
from exercises e
join contraindication_tags t on t.slug in ('jumping_landing', 'ankle_plantar_load_explosive')
where e.slug = 'knee_drive_lunge_jump'
and not exists (
  select 1 from exercise_contraindications x
  where x.exercise_id = e.id and x.contraindication_tag_id = t.id);

insert into exercise_regions (exercise_id, region, role)
select e.id, v.region::body_region, v.role::exercise_region_role
from (values ('glute', 'primary'), ('quad', 'secondary')) as v(region, role)
join exercises e on e.slug = 'knee_drive_lunge_jump'
where not exists (select 1 from exercise_regions x where x.exercise_id = e.id and x.region = v.region::body_region);

commit;
