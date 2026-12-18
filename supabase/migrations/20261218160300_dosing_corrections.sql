-- Dosierung (18.12., Prüfpunkt 3):
--   Turkish Get-up 3×3 je Seite statt Core-Standard 3×8–12
--   Sled Pull nur Sprint (als Accessory wurde aus „1 Lauf“ 2×1)
--   Power-Schwünge mit Plyo-Rolle nicht mehr im Core
--   Plyo Push-up to Single-Arm Plank höchstens 6, Kettlebell Arm Bar höchstens 5
begin;

update exercises
set dosing_override = coalesce(dosing_override, '{}'::jsonb) || '{"max_reps": 3}'::jsonb, updated_at = now()
where slug = 'turkish_get_up';

update exercises
set roles = array_remove(roles, 'accessory'::exercise_role), focus = null, updated_at = now()
where slug = 'sled_pull';

update exercises
set roles = array_remove(roles, 'core'::exercise_role), updated_at = now()
where slug in ('rotational_plate_swing_on_plate', 'switch_stance_plate_swing', 'switch_stance_landmine_rotation');

update exercises
set dosing_override = coalesce(dosing_override, '{}'::jsonb) || '{"max_reps": 6}'::jsonb, updated_at = now()
where slug = 'plyo_push_up_to_single_arm_plank';

update exercises
set dosing_override = coalesce(dosing_override, '{}'::jsonb) || '{"max_reps": 5}'::jsonb, updated_at = now()
where slug = 'kettlebell_arm_bar';

commit;
