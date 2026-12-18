-- Erhöhung als Haushalts-Gerät (18.12.):
--   equipments.always_available: Gerät ist immer da, ohne Auswahl im Onboarding
--   (nicht in environment_equipments, erscheint also nie als Auswahl-Chip).
--   Neues Gerät elevation „Erhöhung (Stuhl, Sofa, Stufe)“ als Alternative zu Bank/Box,
--   wo die Bank nur Erhöhung, Sitz oder Stütze ist.
--   banded_ankle_distraction ohne Faszienrolle; Kettlebell Tibialis Raise auch zu Hause.
--   Oscillatory Pallof Hold: Beschreibung und Schritte mit der Scheibe im Band (wie Notion).
-- Nur zusammen mit Worker und jemp-api deployen (alter Code kennt always_available nicht
-- und würde die Erhöhung wie ein nicht vorhandenes Gerät behandeln).
begin;

alter table equipments add column if not exists always_available boolean not null default false;
comment on column equipments.always_available is
  'Immer verfügbar (Haushaltsgegenstand), muss nicht ausgewählt werden — z. B. Erhöhung: Stuhl, Sofa, Stufe.';

insert into equipments (slug, name_i18n, is_location_specific, always_available)
select 'elevation', '{"de": "Erhöhung (Stuhl, Sofa, Stufe)", "en": "Elevation (chair, sofa, step)"}'::jsonb, false, true
where not exists (select 1 from equipments where slug = 'elevation');

insert into exercise_equipments (exercise_id, equipment_id, requirement_group)
select e.id, q.id, v.g
from (values
  ('dumbbell_bulgarian_split_squat', 2),
  ('single_arm_dumbbell_row_rotation', 2),
  ('dumbbell_single_leg_hip_thrust', 2),
  ('dumbbell_single_leg_sit_to_stand', 2),
  ('decline_weighted_push_up', 2),
  ('kettlebell_tibialis_raise', 2),
  ('lateral_step_up', 1),
  ('elevated_knee_drive_lunge_jump', 1),
  ('thoracic_extension', 1),
  ('copenhagen_plank', 1),
  ('copenhagen_hip_adduction', 1)
) as v(exercise, g)
join exercises e on e.slug = v.exercise
join equipments q on q.slug = 'elevation'
where not exists (select 1 from exercise_equipments y where y.exercise_id = e.id and y.equipment_id = q.id);

delete from exercise_equipments y
using exercises e, equipments q
where y.exercise_id = e.id and y.equipment_id = q.id
  and e.slug = 'banded_ankle_distraction' and q.slug = 'foam_roller';

insert into exercise_environments (exercise_id, environment_id)
select e.id, v.id from exercises e, environments v
where e.slug = 'kettlebell_tibialis_raise' and v.slug = 'home'
on conflict do nothing;

update exercises set
  description = 'Pallof hold with a band and a weight plate: the plate hangs in the band while your straight arms oscillate in small, fast movements. The swinging plate pulls in changing directions, and your trunk resists and stays completely still. Trains anti-rotation against changing forces. The time is per side.',
  description_i18n = jsonb_build_object(
    'de', 'Pallof Hold mit Band und Gewichtsscheibe: Die Scheibe hängt im Band, die gestreckten Arme pendeln in kleinen, schnellen Bewegungen hin und her. Die schwingende Scheibe zieht in wechselnde Richtungen, der Rumpf hält dagegen und bleibt völlig ruhig. Trainiert Anti-Rotation gegen wechselnde Kräfte. Die Zeit gilt pro Seite.',
    'en', 'Pallof hold with a band and a weight plate: the plate hangs in the band while your straight arms oscillate in small, fast movements. The swinging plate pulls in changing directions, and your trunk resists and stays completely still. Trains anti-rotation against changing forces. The time is per side.'),
  steps_i18n = jsonb_build_object(
    'de', jsonb_build_array(
      'Band auf Brusthöhe verankern und durch das Loch einer Gewichtsscheibe fädeln, sodass die Scheibe im Band hängt.',
      'Seitlich zum Anker stehen, das Bandende mit beiden Händen vor der Brust halten und so weit weggehen, dass Spannung entsteht.',
      'Füße schulterbreit, Knie leicht gebeugt, Rumpf fest.',
      'Die Arme vor die Brust strecken.',
      'Die Hände in kleinen, schnellen Bewegungen nach links und rechts pendeln lassen, sodass die Scheibe im Band mitschwingt. Der Rumpf dreht nicht mit.',
      'Nach der Zeit umdrehen und die Seite wechseln.'),
    'en', jsonb_build_array(
      'Anchor a band at chest height and thread it through the hole of a weight plate so the plate hangs in the band.',
      'Stand side-on to the anchor, hold the end of the band at your chest with both hands and step away until there''s tension.',
      'Feet shoulder-width, knees slightly bent, core tight.',
      'Press your arms straight out in front of your chest.',
      'Oscillate your hands left and right in small, fast movements so the plate swings in the band. Your trunk doesn''t rotate.',
      'When the time is up, turn around and switch sides.')),
  updated_at = now()
where slug = 'standing_oscillatory_pallof_hold';

update exercises set
  description = 'Kneeling side-on to an anchored band with a weight plate hanging in it, hold your arms straight out from your chest and make small, fast side-to-side oscillations. The swinging plate pulls in changing directions, and your trunk resists and stays still. Kneeling takes the legs out and isolates the core. The time is per side.',
  description_i18n = jsonb_build_object(
    'de', 'Auf beiden Knien seitlich zu einem verankerten Band, in dem eine Gewichtsscheibe hängt. Die Arme gestreckt vor der Brust halten und die Hände in kleinen, schnellen Bewegungen hin und her pendeln. Die schwingende Scheibe zieht in wechselnde Richtungen, der Rumpf hält dagegen und bleibt ruhig. Die kniende Position nimmt die Beine raus und isoliert den Rumpf. Die Zeit gilt pro Seite.',
    'en', 'Kneeling side-on to an anchored band with a weight plate hanging in it, hold your arms straight out from your chest and make small, fast side-to-side oscillations. The swinging plate pulls in changing directions, and your trunk resists and stays still. Kneeling takes the legs out and isolates the core. The time is per side.'),
  steps_i18n = jsonb_build_object(
    'de', jsonb_build_array(
      'Band auf Brusthöhe verankern und durch das Loch einer Gewichtsscheibe fädeln, sodass die Scheibe im Band hängt.',
      'Seitlich zum Anker auf beide Knie gehen, Oberkörper aufrecht, Gesäß angespannt.',
      'Das Bandende mit beiden Händen an die Brust nehmen und die Arme gerade nach vorn strecken.',
      'Die Hände in kleinen, schnellen Bewegungen nach links und rechts pendeln lassen, sodass die Scheibe im Band mitschwingt.',
      'Rumpf und Hüfte bleiben ruhig und geben dem Zug der Scheibe nicht nach.',
      'Nach der Zeit die Seite wechseln.'),
    'en', jsonb_build_array(
      'Anchor the band at chest height and thread it through the hole of a weight plate so the plate hangs in the band.',
      'Kneel on both knees side-on to the anchor, torso upright, glutes squeezed.',
      'Bring the end of the band to your chest with both hands and press your arms straight out.',
      'Make small, fast oscillations left and right with your hands so the plate swings in the band.',
      'Your trunk and hips stay still and don''t give in to the pull of the plate.',
      'When the time is up, switch sides.')),
  updated_at = now()
where slug = 'kneeling_oscillatory_pallof_hold';

commit;
