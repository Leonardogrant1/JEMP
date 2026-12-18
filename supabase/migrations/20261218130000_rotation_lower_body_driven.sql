-- Rotation im Plyo-Block (18.12.): Rotationsübungen aus Beinen/Hüfte im Stand
-- dürfen den Schwung-Platz im Unterkörper-Plyo-Block nehmen — markiert per Flag,
-- damit neue Übungen später nur das Flag brauchen. Würfe/Schläge aus dem
-- Oberkörper (Slams, Cable Press, Landmine Punch) bleiben Oberkörper-Plyo/Mini-Plyo.

alter table public.exercises
  add column if not exists rotation_lower_body_driven boolean not null default false;

comment on column public.exercises.rotation_lower_body_driven is
  'v3: Rotations-Plyo aus Beinen/Hüfte im Stand — darf den Schwung-Platz im Unterkörper-Plyo-Block nehmen.';

-- Plattenschwünge und Landmine-Rotation: bisher nur Core (Power) → zusätzlich Plyo, Schwung, Rotation.
update public.exercises set
  roles = array_append(roles, 'plyo'),
  power_type = 'ballistic',
  plyo_direction = 'rotational',
  plyo_slot = 'explosive',
  is_explosive = true
where slug in ('rotational_plate_swing', 'rotational_plate_swing_on_plate', 'switch_stance_plate_swing', 'switch_stance_landmine_rotation')
  and not ('plyo' = any(roles));

-- Explosive Cable Swing ist laut Beschreibung ein Rotationsschwung (seitlich zum Kabel).
update public.exercises set plyo_direction = 'rotational', movement_type = 'transverse'
where slug = 'explosive_cable_swing';

update public.exercises set rotation_lower_body_driven = true
where slug in ('rotational_med_ball_throw', 'rotational_plate_swing', 'rotational_plate_swing_on_plate',
  'switch_stance_plate_swing', 'switch_stance_landmine_rotation', 'explosive_cable_swing');
