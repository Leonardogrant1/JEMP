-- Widerstandsband aufgeteilt (18.12.): mini_band (Schlaufe um Knie/Knöchel) und
-- long_band (Power Band / Tube mit Griffen). Die Stärke ist kein eigenes Gerät.
--   equipments.hint_i18n: eine Zeile unter dem Namen im Onboarding/auf der Equipment-Seite.
--   Übungen: Miniband, langes Band oder beides (gleiche Gruppe = eins reicht).
--   Orte: Gym beide „abfragen“, Zuhause/Outdoor beide Standard.
--   Bestandsnutzer mit Band bekommen beide Bänder (auch je Ort), niemand verliert Übungen.
--   Danach wird resistance_band gelöscht (Kaskade räumt alte Zeilen ab).
--   plate heißt auf Deutsch „Gewichtsscheibe“.
-- Nur zusammen mit Worker und jemp-api deployen (LOAD_EQUIPMENT_SLUGS kennt die neuen Slugs).
begin;

alter table equipments add column if not exists hint_i18n jsonb;
comment on column equipments.hint_i18n is
  'Kurze Erklärung unter dem Gerätenamen (Onboarding, Equipment-Seite), z. B. welches Band gemeint ist.';

insert into equipments (slug, name_i18n, hint_i18n, is_location_specific)
select v.slug, v.name::jsonb, v.hint::jsonb, false
from (values
  ('mini_band', '{"de": "Miniband", "en": "Mini band"}',
    '{"de": "Schlaufe um Knie/Knöchel", "en": "Loop around knees/ankles"}'),
  ('long_band', '{"de": "Langes Band", "en": "Long band"}',
    '{"de": "Power Band oder Tube mit Griffen", "en": "Power band or tube with handles"}')
) as v(slug, name, hint)
where not exists (select 1 from equipments q where q.slug = v.slug);

update equipments set name_i18n = jsonb_set(name_i18n, '{de}', '"Gewichtsscheibe"'), updated_at = now()
where slug = 'plate';

-- Übungen: Band-Zeile je Zuordnung durch das neue Gerät ersetzen (gleiche Gruppe).
insert into exercise_equipments (exercise_id, equipment_id, requirement_group)
select y.exercise_id, n.id, y.requirement_group
from exercise_equipments y
join equipments old on old.id = y.equipment_id and old.slug = 'resistance_band'
join exercises e on e.id = y.exercise_id
join (values
  ('banded_bicycle', 'mini_band'), ('banded_clamshell', 'mini_band'), ('banded_fire_hydrant', 'mini_band'),
  ('banded_glute_bridge', 'mini_band'), ('banded_hip_thrust', 'mini_band'), ('banded_squat', 'mini_band'),
  ('banded_hip_flexor_march', 'mini_band'), ('banded_monster_walk', 'mini_band'), ('lateral_band_walk', 'mini_band'),
  ('banded_side_lying_hip_abduction', 'mini_band'), ('banded_standing_hip_extension', 'mini_band'),
  ('standing_banded_hip_abduction', 'mini_band'), ('resisted_hip_cars', 'mini_band'),
  ('band_pull_apart', 'long_band'), ('banded_bent_over_row', 'long_band'), ('banded_row', 'long_band'),
  ('banded_biceps_curl', 'long_band'), ('banded_chest_press', 'long_band'), ('banded_chest_press_floor', 'long_band'),
  ('banded_external_rotation', 'long_band'), ('banded_face_pull', 'long_band'), ('banded_lat_pulldown', 'long_band'),
  ('banded_straight_arm_pulldown', 'long_band'), ('banded_lateral_raise', 'long_band'),
  ('banded_overhead_press', 'long_band'), ('banded_overhead_triceps_extension', 'long_band'),
  ('banded_triceps_extension', 'long_band'), ('banded_pallof_press', 'long_band'),
  ('standing_oscillatory_pallof_hold', 'long_band'), ('kneeling_oscillatory_pallof_hold', 'long_band'),
  ('banded_good_morning', 'long_band'), ('banded_romanian_deadlift', 'long_band'), ('spanish_squat', 'long_band'),
  ('kettlebell_spanish_squat', 'long_band'), ('standing_banded_hip_adduction', 'long_band'),
  ('banded_ankle_distraction', 'long_band'), ('banded_sprint_resistance_run', 'long_band'),
  ('banded_kickback', 'mini_band'), ('banded_kickback', 'long_band'),
  ('banded_standing_hip_flexion', 'mini_band'), ('banded_standing_hip_flexion', 'long_band')
) as m(exercise, band) on m.exercise = e.slug
join equipments n on n.slug = m.band
where not exists (select 1 from exercise_equipments z where z.exercise_id = y.exercise_id and z.equipment_id = n.id);

-- Abbruch, falls eine Band-Übung keine Zuordnung bekommen hat (neue Übung seit der Liste).
do $$
declare missing text;
begin
  select string_agg(e.slug, ', ') into missing
  from exercise_equipments y
  join equipments old on old.id = y.equipment_id and old.slug = 'resistance_band'
  join exercises e on e.id = y.exercise_id
  where not exists (select 1 from exercise_equipments z join equipments n on n.id = z.equipment_id
                    where z.exercise_id = y.exercise_id and n.slug in ('mini_band', 'long_band'));
  if missing is not null then raise exception 'Band-Übungen ohne Zuordnung: %', missing; end if;
end $$;

-- Orte: dort, wo es das Band gab; Gym abfragen, sonst Standard.
insert into environment_equipments (environment_id, equipment_id, tier)
select x.environment_id, n.id, case when v.slug = 'gym' then 'ask' else 'standard' end
from environment_equipments x
join equipments old on old.id = x.equipment_id and old.slug = 'resistance_band'
join environments v on v.id = x.environment_id
cross join equipments n
where n.slug in ('mini_band', 'long_band')
  and not exists (select 1 from environment_equipments z where z.environment_id = x.environment_id and z.equipment_id = n.id);

-- Bestandsnutzer: beide Bänder, auch je Ort.
insert into user_equipments (user_id, equipment_id)
select u.user_id, n.id
from user_equipments u
join equipments old on old.id = u.equipment_id and old.slug = 'resistance_band'
cross join equipments n
where n.slug in ('mini_band', 'long_band')
on conflict (user_id, equipment_id) do nothing;

insert into user_equipment_environments (user_id, equipment_id, environment_id)
select u.user_id, n.id, u.environment_id
from user_equipment_environments u
join equipments old on old.id = u.equipment_id and old.slug = 'resistance_band'
cross join equipments n
where n.slug in ('mini_band', 'long_band')
on conflict do nothing;

delete from equipments where slug = 'resistance_band';

commit;
