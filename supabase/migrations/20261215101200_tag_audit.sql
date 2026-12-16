-- Tag-Audit Kraftübungen (Leonardo 15.12.). Seit dem Worker-Update entscheiden Block-Tags auch im
-- Kraft- und Accessory-Block: Kraftblock nur mit primary/secondary, Accessory nur mit accessory
-- (Übungen ohne Tags bleiben überall erlaubt). Damit das nichts kaputt macht, hier die Daten dazu.
-- Deploy-Reihenfolge: diese Migration VOR dem Worker/API mit blockTagsAllow.
--
-- 1) Echte Kraftübungen ohne primary/secondary → secondary (liefen auf Prod im Kraftblock).
-- 2) Bodyweight-Squats/-Lunges sind für Einsteiger zu Hause die Kraftübung → secondary, aber mit
--    Höchstlevel: zweibeinig 30, einbeinig 40. Darüber nur Warm-up/Cool-down (max_level gilt dort nicht).
-- 3) Reine Aktivierung → nur Warm-up (accessory raus): Hüft-Aktivierungen, Banded Good Morning, Face Pull.
-- 4) Bisher ungetaggte Übungen nach ihrer Prod-Nutzung taggen.
-- 5) Copenhagen Plank ohne Core-Typ → Accessory statt Core (für Fortgeschrittene ab Level 30).
-- 6) Nackenübungen nur für Kampfsport (Sport-Gate); Accessory-Region 'neck' kommt mit dem Worker.

begin;
set local lock_timeout = '5s';

create temp table _add_tag (slug text, tag text) on commit drop;
insert into _add_tag values
  -- 1)
  ('dumbbell_floor_press', 'secondary'), ('dumbbell_lateral_lunge', 'secondary'),
  ('dumbbell_goblet_reverse_lunge', 'secondary'), ('banded_overhead_press', 'secondary'),
  ('dumbbell_hip_hinge_row', 'secondary'), ('dumbbell_step_up_to_press', 'secondary'),
  ('dumbbell_curl_to_press', 'secondary'), ('banded_romanian_deadlift', 'secondary'),
  ('single_arm_dumbbell_curl_to_press', 'secondary'), ('back_extension_45deg', 'secondary'),
  ('banded_chest_press_floor', 'secondary'), ('banded_chest_press', 'secondary'),
  ('kettlebell_reverse_lunge', 'secondary'), ('reverse_lunge', 'secondary'), ('wall_sit', 'secondary'),
  -- 2)
  ('bodyweight_squat', 'secondary'), ('sumo_squat', 'secondary'), ('banded_squat', 'secondary'),
  ('split_squat', 'secondary'), ('walking_lunge', 'secondary'), ('lateral_lunge', 'secondary'),
  -- 4) Kraftblock
  ('cross_body_kettlebell_deadlift', 'secondary'), ('curtsy_lunge', 'secondary'),
  ('dumbbell_curtsy_lunge', 'secondary'), ('kettlebell_curtsy_lunge', 'secondary'),
  ('landmine_curtsy_lunge', 'secondary'), ('half_kneeling_single_arm_cable_row_rotation', 'secondary'),
  ('kb_split_squat_rotation', 'secondary'), ('lateral_step_up', 'secondary'),
  ('loaded_lateral_lunge', 'secondary'), ('rotational_cable_row', 'secondary'),
  ('rotational_single_leg_rdl', 'secondary'), ('single_arm_cable_press_rotation', 'secondary'),
  ('single_arm_dumbbell_row_rotation', 'secondary'), ('single_leg_rdl_lateral_reach', 'secondary'),
  ('split_squat_rotation', 'secondary'), ('weighted_dip', 'secondary'),
  ('split_stance_landmine_press', 'primary'), ('split_stance_landmine_press', 'secondary'),
  -- 4) Accessory
  ('banded_standing_hip_flexion', 'accessory'), ('barbell_standing_calf_raise', 'accessory'),
  ('cable_hip_abduction', 'accessory'), ('cable_hip_adduction', 'accessory'),
  ('dumbbell_single_leg_calf_raise', 'accessory'), ('heel_walk', 'accessory'),
  ('kettlebell_single_leg_calf_raise', 'accessory'), ('seated_calf_raise', 'accessory'),
  ('short_foot_hold', 'accessory'), ('standing_banded_hip_adduction', 'accessory'),
  ('standing_knee_raise_hold', 'accessory'), ('toe_walk', 'accessory'),
  -- 4) Core-Rotationen (Core-Block prüft keine Tags — nur damit nichts ungetaggt bleibt)
  ('landmine_rotation', 'accessory'), ('rotational_plate_swing', 'accessory'),
  ('rotational_plate_swing_on_plate', 'accessory'), ('standing_cable_rotation', 'accessory'),
  ('switch_stance_landmine_rotation', 'accessory'), ('switch_stance_plate_swing', 'accessory');

insert into exercise_blocks (exercise_id, block_type_id)
select e.id, bt.id
from _add_tag a
join exercises e on e.slug = a.slug
join block_types bt on bt.slug = a.tag
where not exists (select 1 from exercise_blocks y where y.exercise_id = e.id and y.block_type_id = bt.id);

-- 3) nur Warm-up
delete from exercise_blocks eb
using exercises e, block_types bt
where eb.exercise_id = e.id and eb.block_type_id = bt.id
  and bt.slug in ('accessory', 'primary', 'secondary')
  and e.slug in ('banded_monster_walk', 'lateral_band_walk', 'banded_clamshell', 'donkey_kick',
                 'banded_kickback', 'banded_standing_hip_extension', 'banded_good_morning', 'banded_face_pull');

-- 2) Höchstlevel
update exercises set max_level = 30
where slug in ('bodyweight_squat', 'sumo_squat', 'banded_squat', 'glute_bridge', 'banded_glute_bridge')
  and max_level > 30;
update exercises set max_level = 40
where slug in ('split_squat', 'walking_lunge', 'lateral_lunge', 'single_leg_glute_bridge')
  and max_level > 40;

-- 5) Copenhagen Plank → Accessory
update exercises set core_type = null where slug = 'copenhagen_plank' and core_type is not null;

-- 6) Nacken nur Kampfsport (exercise_sport_groups = combat_sports ist schon gesetzt)
update exercises set is_sport_specific = true
where body_region = 'neck' and category_id = (select id from categories where slug = 'strength')
  and is_sport_specific is distinct from true;

update exercises set updated_at = now()
where slug in (select slug from _add_tag)
   or slug in ('banded_monster_walk', 'lateral_band_walk', 'banded_clamshell', 'donkey_kick', 'banded_kickback',
               'banded_standing_hip_extension', 'banded_good_morning', 'banded_face_pull', 'glute_bridge',
               'banded_glute_bridge', 'single_leg_glute_bridge', 'copenhagen_plank')
   or (body_region = 'neck' and category_id = (select id from categories where slug = 'strength'));

commit;
