-- Gerätegruppen je Übung (18.12.): exercise_equipments.requirement_group.
--   Gleiche Gruppe = Alternativen (eins davon reicht: Kurzhantel oder Kettlebell,
--   Bank oder Box), verschiedene Gruppen = alle nötig (Langhantel UND Rack).
--   Standard 1 = bisheriges Verhalten (alle Geräte einer Übung sind Alternativen).
-- Nur zusammen mit Worker und jemp-api deployen: alter Code liest die Gruppe nicht
-- und würde die neue Gewichtsscheibe beim Pallof Hold als Alternative zum Band werten.
begin;

alter table exercise_equipments add column if not exists requirement_group smallint not null default 1;
comment on column exercise_equipments.requirement_group is
  'Gleiche Gruppe = Alternativen (eins davon reicht), verschiedene Gruppen = alle nötig.';

-- Zweites (bzw. drittes) Gerät, das zusätzlich nötig ist.
update exercise_equipments y set requirement_group = v.g, updated_at = now()
from (values
  ('bulgarian_split_squat', 'bench', 2),
  ('hip_thrust', 'bench', 2),
  ('bench_press', 'bench', 2), ('bench_press', 'squat_rack', 3),
  ('incline_bench_press', 'incline_bench', 2), ('incline_bench_press', 'squat_rack', 3),
  ('back_squat', 'squat_rack', 2),
  ('front_squat', 'squat_rack', 2),
  ('zercher_squat', 'squat_rack', 2),
  ('overhead_press', 'squat_rack', 2),
  ('barbell_inverted_row', 'squat_rack', 2),
  ('barbell_reverse_lunge', 'squat_rack', 2),
  ('barbell_reverse_lunge_with_rotation', 'squat_rack', 2),
  ('zercher_reverse_lunge_with_rotation', 'squat_rack', 2),
  ('barbell_standing_calf_raise', 'squat_rack', 2),
  ('overcoming_isometric_split_squat', 'squat_rack', 2),
  ('dumbbell_single_leg_hip_thrust', 'bench', 2),
  ('dumbbell_single_leg_sit_to_stand', 'bench', 2),
  ('single_arm_dumbbell_row_rotation', 'bench', 2),
  ('dumbbell_bulgarian_split_squat', 'bench', 2),
  ('kettlebell_tibialis_raise', 'bench', 2),
  ('loaded_prone_neck_extension', 'bench', 2),
  ('loaded_supine_neck_flexion', 'bench', 2),
  ('plate_pullover', 'bench', 2),
  ('decline_weighted_push_up', 'bench', 2),
  ('weighted_dip', 'weight_belt', 2),
  ('chest_supported_dumbbell_row', 'incline_bench', 2),
  ('kettlebell_spanish_squat', 'resistance_band', 2)
) as v(exercise, equipment, g)
join exercises e on e.slug = v.exercise
join equipments q on q.slug = v.equipment
where y.exercise_id = e.id and y.equipment_id = q.id;

-- Neue Geräte: Box als Alternative, wo die Bank nur Erhöhung oder Sitz ist;
-- Gewichtsscheibe zusätzlich zum Band beim Oscillatory Pallof Hold.
insert into exercise_equipments (exercise_id, equipment_id, requirement_group)
select e.id, q.id, v.g
from (values
  ('bulgarian_split_squat', 'plyo_box', 2),
  ('hip_thrust', 'plyo_box', 2),
  ('dumbbell_single_leg_hip_thrust', 'plyo_box', 2),
  ('dumbbell_single_leg_sit_to_stand', 'plyo_box', 2),
  ('dumbbell_bulgarian_split_squat', 'plyo_box', 2),
  ('kettlebell_tibialis_raise', 'plyo_box', 2),
  ('decline_weighted_push_up', 'plyo_box', 2),
  ('elevated_knee_drive_lunge_jump', 'plyo_box', 1),
  ('standing_oscillatory_pallof_hold', 'plate', 2),
  ('kneeling_oscillatory_pallof_hold', 'plate', 2)
) as v(exercise, equipment, g)
join exercises e on e.slug = v.exercise
join equipments q on q.slug = v.equipment
where not exists (select 1 from exercise_equipments y where y.exercise_id = e.id and y.equipment_id = q.id);

-- Dips und Chin-ups gehen ohne Gürtel: der Gürtel war Alternative zur Stange
-- (wer nur einen Gürtel hatte, bekam Klimmzüge).
delete from exercise_equipments y
using exercises e, equipments q
where y.exercise_id = e.id and y.equipment_id = q.id
  and q.slug = 'weight_belt' and e.slug in ('dips', 'chin_up');

commit;
