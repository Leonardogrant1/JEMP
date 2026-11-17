-- Maschinen-Press-Varianten (10.11., Nachtrag zum Starter-Set 20261110120000):
-- Schulterpresse (geführter vertikaler Druck — Regression zum Overhead Press,
-- gleiches Level-Gate 60 wie machine_chest_press/leg_press) und Decline-
-- Brustpresse. Decline bewusst NUR secondary: zweite horizontale Druck-
-- Maschine neben der geraden Brustpresse, soll nicht als redundanter
-- Haupt-Druck neben ihr gezogen werden. Equipment 'machines' (gym-only).
-- Ohne Video/Thumbnail (Admin pflegt nach); Contraindications via KI-Prefill.
-- Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

insert into exercises (name, slug, category_id, body_region, movement_pattern,
  strength_pattern, min_level, max_level, intensity_score, exercise_type,
  measurement_type, laterality, movement_type, is_explosive, image_group, description_i18n)
select v.name, v.slug, c.id, v.body_region::body_region, 'push'::movement_pattern,
  v.strength_pattern::strength_pattern, 1, 60, 5, 'dynamic',
  'reps', 'bilateral'::laterality, 'sagittal'::movement_type, false,
  'upper_push'::exercise_image_group, v.descr::jsonb
from (values
  ('Machine Shoulder Press', 'machine_shoulder_press', 'shoulder', 'push_vertical',
   '{"de": "Griffe auf Schulterhöhe, kraftvoll nach oben drücken, ohne die Ellbogen hart durchzustrecken, langsam zurückführen. Vertikaler Druck auf geführter Bahn — baut sicher die Kraft für den freien Overhead Press auf, ohne Balance-Anspruch.", "en": "Handles at shoulder height, press up powerfully without slamming the elbows into lockout, return slowly. Vertical pressing on a guided path — safely builds the strength for the free overhead press without the balance demand."}'),
  ('Machine Decline Chest Press', 'machine_decline_chest_press', 'chest', 'push_horizontal',
   '{"de": "Griffe unterhalb der Brust, leicht nach unten-vorn drücken und langsam zurückführen, die Schultern bleiben hinten. Druck-Variante für die untere Brust auf geführter Bahn — Volumen-Ergänzung zur geraden Brustpresse.", "en": "Handles below chest height, press slightly down and forward, return slowly, shoulders stay back. A guided pressing variation for the lower chest — volume work to complement the flat chest press."}')
) as v(name, slug, body_region, strength_pattern, descr)
join categories c on c.slug = 'strength'
where not exists (select 1 from exercises e where e.slug = v.slug);

-- Block-Tags: Schulterpresse primary+secondary (Einstiegs-Hauptübung wie
-- machine_chest_press), Decline nur secondary
insert into exercise_blocks (exercise_id, block_type_id)
select e.id, bt.id
from exercises e
join block_types bt on (
     (e.slug = 'machine_shoulder_press' and bt.slug in ('primary', 'secondary'))
  or (e.slug = 'machine_decline_chest_press' and bt.slug = 'secondary')
)
where not exists (
    select 1 from exercise_blocks eb
    where eb.exercise_id = e.id and eb.block_type_id = bt.id
  );

insert into exercise_equipments (exercise_id, equipment_id)
select e.id, eq.id
from exercises e
join equipments eq on eq.slug = 'machines'
where e.slug in ('machine_shoulder_press', 'machine_decline_chest_press')
  and not exists (
    select 1 from exercise_equipments ee
    where ee.exercise_id = e.id and ee.equipment_id = eq.id
  );

insert into exercise_environments (exercise_id, environment_id)
select e.id, env.id
from exercises e
join environments env on env.slug = 'gym'
where e.slug in ('machine_shoulder_press', 'machine_decline_chest_press')
  and not exists (
    select 1 from exercise_environments xe
    where xe.exercise_id = e.id and xe.environment_id = env.id
  );

insert into exercise_regions (exercise_id, region, role)
select e.id, e.body_region, 'primary'
from exercises e
where e.slug in ('machine_shoulder_press', 'machine_decline_chest_press')
  and not exists (
    select 1 from exercise_regions xr where xr.exercise_id = e.id and xr.role = 'primary'
  );

commit;
