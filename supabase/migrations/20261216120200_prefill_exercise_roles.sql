-- Generator v3: Rollen-Vorbelegung (Spec §8) aus den heutigen Feldern.
-- Setzt roles, heavy_ok, focus und role_max_level für ALLE Übungen neu
-- (idempotent: berechnet und ersetzt, hängt nichts an). max_level bleibt
-- unverändert, v2 liest es weiter. Nur geänderte Zeilen bekommen
-- updated_at = now(), damit push-exercises sie mitnimmt.
--
-- Begriffe:
-- - „Tag X“ = exercise_blocks mit block_types.slug = X; „ungetaggt“ = keine Zeile.
-- - „Region“ = exercises.body_region (primäre Region).
-- - „nicht explosiv“ = is_explosive = false.
-- - „dynamisch“ (mobility_main) = mobility_type = 'dynamic'.
-- - Intensität ohne Wert wie im Worker: Plyo/Kondition ?? 5, Mini-Dosis ?? 10
--   (aktuell hat jede Übung einen intensity_score). heavy_ok und mobility_main
--   haben kein Worker-Vorbild: ohne Intensität ?? 0, also nie schwer bzw.
--   nicht mobility_main (NULL-sicher, heavy_ok ist NOT NULL).
-- - focus nur bei Rolle accessory (Spec §4.1: „Accessory-Thema“).

with tags as (
  select eb.exercise_id, array_agg(distinct bt.slug) as slugs
  from exercise_blocks eb
  join block_types bt on bt.id = eb.block_type_id
  group by eb.exercise_id
),
base as (
  select
    e.id, e.slug, e.body_region::text as region, e.strength_pattern, e.core_type,
    e.mobility_type, e.movement_type, e.isometric_type, e.sprint_type, e.plyo_type,
    e.plyo_slot, e.is_explosive, e.measurement_type, e.max_level, e.intensity_score,
    c.slug as cat,
    coalesce(t.slugs, '{}') as tags,
    t.slugs is null as untagged
  from exercises e
  left join categories c on c.id = e.category_id
  left join tags t on t.exercise_id = e.id
),
derived as (
  select b.id, b.max_level,
    array_remove(array[
      -- kraft
      case when b.cat = 'strength' and b.strength_pattern is not null
        and b.mobility_type is distinct from 'loaded'
        and (b.untagged or b.tags && array['primary', 'secondary'])
        then 'kraft'::exercise_role end,
      -- accessory (+ wall_sit)
      case when (b.cat = 'strength' and b.strength_pattern is null and b.core_type is null
        and (b.untagged or 'accessory' = any(b.tags))
        and b.region in ('hamstring', 'groin', 'hip', 'calf', 'ankle', 'neck', 'forearm', 'shoulder'))
        or b.slug = 'wall_sit'
        then 'accessory'::exercise_role end,
      -- kuer
      case when b.cat = 'strength' and b.strength_pattern is null and b.core_type is null
        and b.region in ('bicep', 'tricep', 'forearm', 'shoulder')
        then 'kuer'::exercise_role end,
      -- aktivierung (+ band_pull_apart, banded_face_pull)
      case when (b.cat = 'strength' and 'warmup' = any(b.tags))
        or b.slug in ('band_pull_apart', 'banded_face_pull')
        then 'aktivierung'::exercise_role end,
      -- warmup_mobility: Mobility (nicht loaded, Tag warmup/ungetaggt) oder leichte Plyo
      case when (b.cat = 'mobility' and b.mobility_type is distinct from 'loaded'
          and (b.untagged or 'warmup' = any(b.tags)))
        or (b.cat in ('jumps', 'lower_body_plyometrics') and b.sprint_type is null
          and coalesce(b.intensity_score, 5) <= 3 and not b.is_explosive)
        then 'warmup_mobility'::exercise_role end,
      -- mini_dosis = isCnsMicroDoseExercise (worker v2/pool.ts):
      -- SPEED_FRAMING_SLUGS = easy_jog, build_up_run; RUNNING_LANE_DRILL_SLUGS =
      -- a_skip_drill, b_skip_drill; PLYO_CATEGORIES = jumps, lower_body_plyometrics.
      case when b.sprint_type is null and coalesce(b.intensity_score, 10) <= 4 and (
          (b.cat = 'sprints' and b.slug not in ('easy_jog', 'build_up_run', 'a_skip_drill', 'b_skip_drill'))
          or (b.cat = 'cod' and 'warmup' = any(b.tags))
          or (b.cat in ('jumps', 'lower_body_plyometrics') and b.is_explosive))
        then 'mini_dosis'::exercise_role end,
      -- cooldown
      case when b.cat = 'mobility' and b.mobility_type is distinct from 'loaded'
        and (b.untagged or 'cooldown' = any(b.tags))
        then 'cooldown'::exercise_role end,
      -- plyo
      case when b.plyo_slot is not null and b.sprint_type is null
        and coalesce(b.intensity_score, 5) >= 3
        and b.cat in ('jumps', 'lower_body_plyometrics', 'upper_body_plyometrics')
        then 'plyo'::exercise_role end,
      -- core
      case when b.core_type is not null then 'core'::exercise_role end,
      -- sprint
      case when b.sprint_type is not null then 'sprint'::exercise_role end,
      -- cod
      case when b.cat = 'cod' then 'cod'::exercise_role end,
      -- kondition = isConditioningExercise (worker v2/build-simple-sessions.ts):
      -- CONDITIONING_MIN_INTENSITY = 3, CONDITIONING_MAX_INTENSITY = 7.
      case when b.cat in ('lower_body_plyometrics', 'conditioning') and b.sprint_type is null
        and b.plyo_type is distinct from 'maximal'
        and coalesce(b.intensity_score, 5) between 3 and 7
        and b.measurement_type in ('duration', 'reps_or_duration')
        then 'kondition'::exercise_role end,
      -- mobility_main
      case when b.cat = 'mobility' and (b.mobility_type = 'loaded'
          or (b.mobility_type = 'dynamic' and coalesce(b.intensity_score, 0) >= 3))
        then 'mobility_main'::exercise_role end
    ], null) as roles,
    b.slug, b.region, b.movement_type, b.intensity_score, b.isometric_type, b.tags
  from base b
),
final as (
  select d.id, d.roles,
    -- heavy_ok: kraft, sagittal, Intensität ≥ 5, Tag primary, keine überwindende Isometrie
    ('kraft' = any(d.roles) and d.movement_type = 'sagittal' and coalesce(d.intensity_score, 0) >= 5
      and 'primary' = any(d.tags) and d.isometric_type is distinct from 'overcoming') as heavy_ok,
    case
      when not ('accessory' = any(d.roles)) then null
      when d.slug = 'wall_sit' then 'knie'
      else case d.region
        when 'hamstring' then 'hamstring' when 'groin' then 'leiste' when 'hip' then 'huefte'
        when 'calf' then 'wade' when 'ankle' then 'fuss' when 'neck' then 'nacken'
        when 'forearm' then 'griff' when 'shoulder' then 'schulter'
      end
    end::accessory_focus as focus,
    -- role_max_level: heutiger Deckel je Hauptrolle; Rahmen-Rollen bleiben ohne Höchstlevel.
    case when d.max_level < 100 then (
      select jsonb_object_agg(r::text, d.max_level)
      from unnest(d.roles) r
      where r not in ('warmup_mobility', 'aktivierung', 'mini_dosis', 'cooldown')
    ) end as role_max_level
  from derived d
)
update exercises e
set roles = f.roles,
    heavy_ok = f.heavy_ok,
    focus = f.focus,
    role_max_level = f.role_max_level,
    updated_at = now()
from final f
where f.id = e.id
  and (e.roles, e.heavy_ok, e.focus, e.role_max_level)
    is distinct from (f.roles, f.heavy_ok, f.focus, f.role_max_level);
