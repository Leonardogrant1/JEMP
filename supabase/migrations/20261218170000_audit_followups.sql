-- Nachkorrekturen zu den Prüfpunkten (18.12.):
--   schwerer Hinge nur Trap Bar, Kreuzheben, Langhantel-RDL (Sumo, Hip Thrust raus), Seated Cable Row und Zercher Squat nicht schwer
--   Bodenübungen im Warm-up: Merkmal is_floor (höchstens eine je Warm-up, v3)
--   Accessory-Fokus Knie: Spanish Squat (auch als Accessory), Tibialis Raise
--   Glute Bridges ohne Rolle kraft → role_max_level.kraft raus
--   DB Bulgarian Split Squat: nie unter 5 Wdh. (schwer 5–8 statt 3–5), neues Override-Feld min_reps
--   Star Jump: keine Plyo-Übung, sondern Puls im Warm-up
--   Trap Bar Intensität 9 (ähnlich viel Last wie Kreuzheben); Kreuzheben erst ab Level 20 (Einstieg über die Trap Bar); Langhantel-RDL Intensität 9
begin;

update exercises set heavy_ok = false, updated_at = now()
where slug in ('sumo_deadlift', 'seated_cable_row', 'hip_thrust', 'zercher_squat') and heavy_ok;

alter table exercises add column if not exists is_floor boolean not null default false;
comment on column exercises.is_floor is
  'Übung am Boden (Vierfüßler, Bauch-/Rückenlage, Stütz): im v3-Warm-up höchstens eine je Einheit.';

update exercises set is_floor = true, updated_at = now()
where slug in ('cat_cow_stretch', 'thread_the_needle', 'prone_ytw_raise', 'scap_push_up', 'prone_hip_internal_rotation', 'wrist_mobility_routine');

update exercises
set roles = case when 'accessory'::exercise_role = any(roles) then roles else array_append(roles, 'accessory'::exercise_role) end,
    focus = 'knie', updated_at = now()
where slug in ('spanish_squat', 'kettlebell_spanish_squat', 'tibialis_raise', 'kettlebell_tibialis_raise');

update exercises set role_max_level = role_max_level - 'kraft', updated_at = now()
where slug in ('glute_bridge', 'banded_glute_bridge', 'single_leg_glute_bridge') and role_max_level ? 'kraft';

update exercises set role_max_level = null, updated_at = now()
where slug in ('glute_bridge', 'banded_glute_bridge', 'single_leg_glute_bridge') and role_max_level = '{}'::jsonb;

alter table exercises drop constraint exercises_dosing_override_shape;
alter table exercises add constraint exercises_dosing_override_shape check (
  dosing_override is null or (
    jsonb_typeof(dosing_override) = 'object'
    and dosing_override - 'max_sets' - 'max_reps' - 'min_reps' = '{}'::jsonb
    and (not dosing_override ? 'max_sets' or jsonb_typeof(dosing_override -> 'max_sets') = 'number')
    and (not dosing_override ? 'max_reps' or jsonb_typeof(dosing_override -> 'max_reps') = 'number')
    and (not dosing_override ? 'min_reps' or jsonb_typeof(dosing_override -> 'min_reps') = 'number')
  )
);

update exercises
set dosing_override = coalesce(dosing_override, '{}'::jsonb) || '{"min_reps": 5}'::jsonb, updated_at = now()
where slug = 'dumbbell_bulgarian_split_squat';

update exercises
set roles = array_append(array_remove(roles, 'plyo'::exercise_role), 'puls'::exercise_role), updated_at = now()
where slug = 'star_jump' and not ('puls'::exercise_role = any(roles));

update exercises set intensity_score = 9, updated_at = now() where slug = 'trap_bar_deadlift';
update exercises set min_level = 20, updated_at = now() where slug = 'conventional_deadlift';
update exercises set intensity_score = 9, updated_at = now() where slug = 'romanian_deadlift';

commit;
