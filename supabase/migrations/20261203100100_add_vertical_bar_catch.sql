-- Vertical Bar Catch (Dreh 02.12., Clip im Medienpool): Langhantelstange ohne
-- Scheiben senkrecht mit einer Hand in der Mitte halten — frei in der Luft,
-- nicht aufgestellt —, kurz loslassen und mit der anderen Hand fangen.
-- Griffkraft, Unterarme, Reaktion, Schulterstabilität.
--
-- strength / forearm ohne strength_pattern, auf Zeit, alternating. Level
-- 20–100, Intensität 4: unter den Carries (farmers_walk 6), auf Höhe der
-- Arm-Isolationen (hammer_curl 4). grip_pulling_loaded wie die Carries.
-- Füller in accessory + optional: der Generator ordnet über die Region zu
-- (pool.ts), Dosierung über `default` / seconds (20261203100000).
-- Hinweistext für später — ein Feld gibt es dafür noch nicht:
--   "30 Sekunden · Stange kurz loslassen und mit der anderen Hand fangen.
--    Bleib locker in den Schultern, die Stange bleibt senkrecht.
--    Tipp: Fang auf Hüfthöhe an, damit nichts passiert, wenn sie fällt."
-- Kampfsport bevorzugt: Zeile in exercise_sport_groups bei
-- is_sport_specific = false → für combat_sports im Füller-Fenster gesetzt,
-- für alle anderen normal im Pool. Feiner als combat_sports (Griff / Hybrid)
-- kennt der Katalog die Gruppen nicht.
-- Ohne Video (Explainer-Upload folgt). Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

insert into exercises (name, slug, category_id, body_region, movement_pattern,
  min_level, max_level, intensity_score, exercise_type, measurement_type,
  laterality, movement_type, is_explosive, image_group,
  description, description_i18n)
select 'Vertical Bar Catch', 'vertical_bar_catch', c.id, 'forearm', 'other',
  20, 100, 4, 'dynamic', 'duration',
  'alternating', 'sagittal', false, 'loaded_carry',
  v.descr::jsonb ->> 'en', v.descr::jsonb
from categories c
cross join (values
  ('{"de": "Halte eine Langhantelstange senkrecht mit einer Hand in der Mitte. Lass sie kurz los und fang sie mit der anderen Hand, im Wechsel. Die Stange bleibt senkrecht und kontrolliert. Trainiert Griffkraft, Unterarme, Reaktion und Schulterstabilität.", "en": "Hold a barbell vertically in one hand at its midpoint. Release it briefly and catch it with the other hand, alternating sides. Keep the bar upright and controlled. Builds grip strength, forearm endurance, reaction and shoulder stability."}')
) as v(descr)
where c.slug = 'strength'
  and not exists (select 1 from exercises e where e.slug = 'vertical_bar_catch');

insert into exercise_blocks (exercise_id, block_type_id)
select e.id, bt.id
from exercises e
join block_types bt on bt.slug in ('accessory', 'optional')
where e.slug = 'vertical_bar_catch'
  and not exists (
    select 1 from exercise_blocks eb where eb.exercise_id = e.id and eb.block_type_id = bt.id
  );

insert into exercise_equipments (exercise_id, equipment_id)
select e.id, eq.id
from exercises e
join equipments eq on eq.slug = 'barbell'
where e.slug = 'vertical_bar_catch'
  and not exists (
    select 1 from exercise_equipments ee where ee.exercise_id = e.id and ee.equipment_id = eq.id
  );

insert into exercise_environments (exercise_id, environment_id)
select e.id, env.id
from exercises e
join environments env on env.slug = 'gym'
where e.slug = 'vertical_bar_catch'
  and not exists (
    select 1 from exercise_environments xe where xe.exercise_id = e.id and xe.environment_id = env.id
  );

insert into exercise_regions (exercise_id, region, role)
select e.id, v.region::body_region, v.role::exercise_region_role
from (values ('forearm', 'primary'), ('shoulder', 'secondary')) as v(region, role)
join exercises e on e.slug = 'vertical_bar_catch'
where not exists (
  select 1 from exercise_regions xr where xr.exercise_id = e.id and xr.region = v.region::body_region
);

insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select e.id, t.id
from exercises e
join contraindication_tags t on t.slug = 'grip_pulling_loaded'
where e.slug = 'vertical_bar_catch'
  and not exists (
    select 1 from exercise_contraindications xc where xc.exercise_id = e.id and xc.contraindication_tag_id = t.id
  );

insert into exercise_sport_groups (exercise_id, sport_group)
select e.id, 'combat_sports'
from exercises e
where e.slug = 'vertical_bar_catch'
  and not exists (
    select 1 from exercise_sport_groups g where g.exercise_id = e.id and g.sport_group = 'combat_sports'
  );

commit;
