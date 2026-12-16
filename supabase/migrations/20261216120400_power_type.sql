-- Generator v3: Power-Typ im Block plyo (Spec §5.6, Änderung 16.12.).
-- Neue Spalte exercises.power_type (plyometric | ballistic), neue
-- Prioritäts-Dimension power_type samt Seed, Rolle plyo für Cleans, Snatch,
-- Jerk und Swings der Kategorie strength.
--
-- Wirkt nur auf v3: v2 liest weder power_type noch roles noch sport_priorities.
-- plyo_direction/plyo_slot an den Kraft-Übungen liest v2 zwar mit, aber nur im
-- Block plyo (Dosierungs-Slot), und dorthin kommen in v2 nur die Kategorien
-- jumps/lower_body_plyometrics/upper_body_plyometrics, nie strength.
--
-- Idempotent: aktualisiert nur Zeilen, die sich ändern, und setzt nur dort
-- updated_at = now().

begin;
set local lock_timeout = '5s';

do $$ begin
  create type power_type as enum ('plyometric', 'ballistic');
exception when duplicate_object then null; end $$;

alter table exercises add column if not exists power_type power_type;

comment on column exercises.power_type is
  'v3: Qualität im Block plyo (App: „Power“). plyometric = reaktiver Bodenkontakt, Dehnungs-Verkürzungs-Zyklus, meist Körpergewicht, inkl. Landungen; ballistic = Last oder Körper wird maximal beschleunigt und projiziert bzw. losgelassen (Cleans, Snatches, Jerks, Swings, Würfe). Pflicht bei Rolle plyo.';

-- Prioritäts-Dimension power_type
alter table sport_priorities drop constraint if exists sport_priorities_dimension_check;
alter table sport_priorities add constraint sport_priorities_dimension_check check (dimension in (
  'plyo_direction', 'accessory_focus', 'strength_plane', 'core_plane',
  'conditioning_format', 'sprint_type', 'power_type'
));
comment on column sport_priorities.dimension is 'v3: Art der Priorität (plyo_direction, accessory_focus, strength_plane, core_plane, conditioning_format, sprint_type, power_type).';

-- ── Rolle plyo für die Kraft-Übungen mit Projektion (zusätzlich zu kraft) ──
-- Sie bleiben kraft bzw. heavy_ok; die Dedupe über die Wochenvorlage
-- verhindert, dass sie in einer Woche doppelt vorkommen. plyo_direction und
-- plyo_slot sind Pflicht bei plyo (Datencheck): Cleans, Snatch und Jerk
-- vertical, Swings horizontal, Dosierungs-Slot explosive.
update exercises e
set roles = case when 'plyo' = any(e.roles) then e.roles else e.roles || '{plyo}'::exercise_role[] end,
    plyo_direction = coalesce(e.plyo_direction, f.direction::plyo_direction),
    plyo_slot = coalesce(e.plyo_slot, 'explosive'::plyo_slot),
    updated_at = now()
from (values
  ('power_clean', 'vertical'),
  ('power_snatch', 'vertical'),
  ('push_jerk', 'vertical'),
  ('barbell_clean_and_press', 'vertical'),
  ('kettlebell_swing', 'horizontal'),
  ('dumbbell_swing', 'horizontal'),
  ('double_dumbbell_swing', 'horizontal'),
  ('plate_swing', 'horizontal'),
  ('plate_swing_on_plate', 'horizontal')
) as f(slug, direction)
where e.slug = f.slug
  and (not ('plyo' = any(e.roles)) or e.plyo_direction is null or e.plyo_slot is null);

-- ── plyometric ─────────────────────────────────────────────────────────────
-- Alle Rolle-plyo-Übungen aus lower_body_plyometrics (inkl. Landungen) außer
-- den Cleans/Snatch mit Kurzhantel, Kettlebell, Landmine und dem Smith Jump Squat.
update exercises e
set power_type = 'plyometric', updated_at = now()
from categories c
where c.id = e.category_id
  and c.slug = 'lower_body_plyometrics'
  and 'plyo' = any(e.roles)
  and e.slug not in (
    'double_dumbbell_clean', 'double_dumbbell_clean_and_press', 'dumbbell_clean', 'dumbbell_snatch',
    'kettlebell_clean', 'landmine_clean_and_press', 'single_arm_dumbbell_clean_and_press',
    'smith_machine_jump_squat'
  )
  and e.power_type is distinct from 'plyometric';

-- Burpee Broad Jump (Kategorie-Wechsel nach lower_body_plyometrics in 120500)
-- und die Liegestütz-Sprünge aus upper_body_plyometrics.
update exercises
set power_type = 'plyometric', updated_at = now()
where slug in (
    'burpee_broad_jump',
    'clap_push_up', 'crossover_plyo_push_up', 'depth_push_up', 'incline_plyo_push_up',
    'kneeling_plyo_push_up', 'wall_plyo_push_up', 'plyo_push_up_taps',
    'plyo_push_up_to_single_arm_plank', 'plate_in_and_outs'
  )
  and power_type is distinct from 'plyometric';

-- ── ballistic ──────────────────────────────────────────────────────────────
-- Die 8 Ausnahmen aus lower_body_plyometrics: Last wird beschleunigt und gefangen/projiziert.
update exercises
set power_type = 'ballistic', updated_at = now()
where slug in (
    'double_dumbbell_clean', 'double_dumbbell_clean_and_press', 'dumbbell_clean', 'dumbbell_snatch',
    'kettlebell_clean', 'landmine_clean_and_press', 'single_arm_dumbbell_clean_and_press',
    'smith_machine_jump_squat'
  )
  and power_type is distinct from 'ballistic';

-- Übrige Rolle-plyo-Übungen aus upper_body_plyometrics: Würfe, Slams,
-- landmine_*, explosive_*cable*.
-- Hinweis: Die explosive_cable_*-Gruppe und landmine_switch_punch sind
-- „weiches“ ballistic (Schnellkraft ohne echte Projektion). Treibt power_type
-- später Geschwindigkeits- oder Lastvorgaben, muss diese Gruppe neu betrachtet
-- werden (Spec §5.6).
update exercises e
set power_type = 'ballistic', updated_at = now()
from categories c
where c.id = e.category_id
  and c.slug = 'upper_body_plyometrics'
  and 'plyo' = any(e.roles)
  and e.slug not in (
    'clap_push_up', 'crossover_plyo_push_up', 'depth_push_up', 'incline_plyo_push_up',
    'kneeling_plyo_push_up', 'wall_plyo_push_up', 'plyo_push_up_taps',
    'plyo_push_up_to_single_arm_plank', 'plate_in_and_outs'
  )
  and e.power_type is distinct from 'ballistic';

-- Kraft-Übungen mit Projektion (Rolle plyo oben ergänzt).
update exercises
set power_type = 'ballistic', updated_at = now()
where slug in (
    'power_clean', 'power_snatch', 'push_jerk', 'barbell_clean_and_press',
    'kettlebell_swing', 'dumbbell_swing', 'double_dumbbell_swing', 'plate_swing', 'plate_swing_on_plate'
  )
  and power_type is distinct from 'ballistic';

-- Jede Übung mit Rolle plyo hat einen Power-Typ.
do $$
declare missing text;
begin
  select string_agg(slug, ', ' order by slug) into missing
  from exercises where 'plyo' = any(roles) and power_type is null;
  if missing is not null then
    raise exception 'Rolle plyo ohne power_type: %', missing;
  end if;
end $$;

-- ── Seed sport_priorities power_type (plyometric : ballistic, Spec §5.6) ───
insert into sport_priorities (athletic_group, dimension, key, weight)
select g, 'power_type', k, w
from (values
  ('sprint_field','plyometric',2),('sprint_field','ballistic',2),
  ('jump_court','plyometric',2),('jump_court','ballistic',1),
  ('racket_throw','plyometric',1),('racket_throw','ballistic',2),
  ('combat_striking','plyometric',2),('combat_striking','ballistic',3),
  ('combat_grappling','plyometric',1),('combat_grappling','ballistic',2),
  ('combat_hybrid','plyometric',1),('combat_hybrid','ballistic',2),
  ('general','plyometric',2),('general','ballistic',2)
) as t(g, k, w)
on conflict do nothing;

commit;
