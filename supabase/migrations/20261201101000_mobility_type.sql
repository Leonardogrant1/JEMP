-- mobility_type: Art jeder Mobility-Übung (Leonardo, 02.12.).
--
-- dynamic = Bewegung durch den vollen Umfang ohne lange Holds → Warm-up
-- static  = gehaltene Dehnung, Foam Roll, Atmung             → Cooldown
-- loaded  = Mobility unter Last (Gewicht oder Band)          → nur Mobility-Session
--
-- Die Art liefert die Standard-Freigabe für Warm-up und Cooldown; einzelne
-- Übungen sind zusätzlich freigegeben (exercise_blocks bleibt die Liste, aus
-- der der Generator liest). Strikt: loaded steht nie in Warm-up oder Cooldown.
--
-- Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

alter table exercises add column if not exists mobility_type text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'exercises_mobility_type_check') then
    alter table exercises add constraint exercises_mobility_type_check
      check (mobility_type is null or mobility_type in ('dynamic', 'static', 'loaded'));
  end if;
end $$;

-- 1. Art je Übung --------------------------------------------------------
update exercises set mobility_type = 'loaded' where slug in (
  'jefferson_curl', 'loaded_atg_split_squat', 'loaded_cossack_squat',
  'loaded_deep_lunge_rotation', 'loaded_deep_squat_hold', 'loaded_good_morning',
  'overhead_squat_loaded', 'sots_press', 'resisted_hip_cars'
);

update exercises set mobility_type = 'dynamic' where slug in (
  'ankle_cars', 'hip_cars', 'shoulder_cars', 'tempo_hip_cars', 'arm_circle',
  'neck_circles', 'wrist_mobility_circles', 'dynamic_arm_swings',
  'standing_spinal_rotation', 'segmental_spinal_roll', 'wall_slide',
  'prone_ytw_raise', 'scap_push_up', 'worlds_greatest_stretch',
  'deep_lunge_rotation', 'cossack_squat', 'atg_split_squat',
  'bodyweight_good_morning', 'hip_flexion_lift_off', 'dowel_overhead_squat',
  'deep_squat_hold', 'cat_cow_stretch', 'thread_the_needle',
  'yoga_sun_salutation', 'prone_hip_internal_rotation', 'banded_ankle_distraction'
);

update exercises set mobility_type = 'static' where slug in (
  'childs_pose', 'cobra_stretch', 'cross_body_shoulder_stretch',
  'doorway_chest_stretch', 'kneeling_lat_stretch', 'overhead_triceps_stretch',
  'seated_forward_fold', 'seated_piriformis_stretch', 'standing_calf_stretch',
  'standing_quad_stretch', 'supine_twist', 'upper_trap_stretch',
  'hip_90_90_stretch', 'hip_flexor_lunge_stretch', 'kneeling_adductor_stretch',
  'thoracic_extension_chair', 'dead_hang',
  'glute_foam_roll', 'hamstring_foam_roll', 'it_band_foam_roll',
  'lat_foam_roll', 'quad_foam_roll', 'thoracic_foam_roll',
  'box_breathing', 'diaphragmatic_breathing'
);

-- 2. Freigaben für Warm-up und Cooldown neu aus der Art ableiten ----------
delete from exercise_blocks eb
using exercises e, block_types bt
where eb.exercise_id = e.id
  and eb.block_type_id = bt.id
  and e.mobility_type is not null
  and bt.slug in ('warmup', 'cooldown');

-- Standard: dynamic → Warm-up, static → Cooldown.
insert into exercise_blocks (exercise_id, block_type_id)
select e.id, bt.id
from exercises e
join block_types bt on bt.slug = case e.mobility_type when 'dynamic' then 'warmup' when 'static' then 'cooldown' end
where e.mobility_type in ('dynamic', 'static');

-- Zusätzlich im Cooldown: die CARs und Kreise sowie drei ruhige dynamische
-- Übungen. Der Generator lässt im Cooldown höchstens eine davon zu, am Anfang.
insert into exercise_blocks (exercise_id, block_type_id)
select e.id, bt.id
from exercises e
join block_types bt on bt.slug = 'cooldown'
where e.slug in (
  'ankle_cars', 'hip_cars', 'shoulder_cars', 'worlds_greatest_stretch',
  'standing_spinal_rotation', 'wrist_mobility_circles', 'neck_circles',
  'deep_squat_hold', 'yoga_sun_salutation', 'prone_hip_internal_rotation'
);

-- Zusätzlich im Warm-up: dead_hang (dort höchstens 30 s, nie als erste Übung).
insert into exercise_blocks (exercise_id, block_type_id)
select e.id, bt.id
from exercises e
join block_types bt on bt.slug = 'warmup'
where e.slug = 'dead_hang';

-- resisted_hip_cars war fürs Warm-up freigegeben und hätte jetzt keine
-- Freigabe mehr — ohne Freigabe gilt eine Übung als überall erlaubt. Sie
-- bekommt dieselben Freigaben wie die übrigen Loaded-Übungen.
insert into exercise_blocks (exercise_id, block_type_id)
select e.id, eb.block_type_id
from exercises e
join exercises ref on ref.slug = 'jefferson_curl'
join exercise_blocks eb on eb.exercise_id = ref.id
where e.slug = 'resisted_hip_cars'
  and not exists (
    select 1 from exercise_blocks x where x.exercise_id = e.id and x.block_type_id = eb.block_type_id
  );

-- 3. Absicherung ----------------------------------------------------------
do $$
declare
  v_slugs text;
begin
  select string_agg(e.slug, ', ') into v_slugs
  from exercises e
  join categories c on c.id = e.category_id
  where c.slug = 'mobility' and e.mobility_type is null;
  if v_slugs is not null then
    raise exception 'Mobility-Übungen ohne mobility_type: %', v_slugs;
  end if;

  select string_agg(distinct e.slug, ', ') into v_slugs
  from exercises e
  join exercise_blocks eb on eb.exercise_id = e.id
  join block_types bt on bt.id = eb.block_type_id
  where e.mobility_type = 'loaded' and bt.slug in ('warmup', 'cooldown');
  if v_slugs is not null then
    raise exception 'Loaded Mobility in Warm-up/Cooldown freigegeben: %', v_slugs;
  end if;

  select string_agg(e.slug, ', ') into v_slugs
  from exercises e
  where e.mobility_type = 'loaded'
    and not exists (select 1 from exercise_blocks eb where eb.exercise_id = e.id);
  if v_slugs is not null then
    raise exception 'Loaded Mobility ohne jede Freigabe (gälte als überall erlaubt): %', v_slugs;
  end if;
end $$;

-- Die Übungs-Synchronisation (exercises:pull/push) läuft über updated_at.
update exercises set updated_at = now() where mobility_type is not null;

commit;
