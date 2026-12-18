-- Geräte-Stufen je Ort (18.12.): environment_equipments.tier
--   standard = vorausgesetzt (im Onboarding vorausgewählt, abwählbar)
--   ask      = für Athletiktraining wichtig, wird aktiv abgefragt (nicht vorausgewählt)
--   optional = nur wenn angegeben (unter „Weitere Geräte“, nicht vorausgewählt)
-- Gym: bisher galten alle 32 Geräte als vorausgewählt. Zuhause/Outdoor bleiben standard.
-- Bestandsnutzer: ihre gespeicherte Auswahl bleibt unverändert (nur Vorauswahl neuer Auswahlen).
begin;

alter table environment_equipments add column if not exists tier text not null default 'standard';
alter table environment_equipments drop constraint if exists environment_equipments_tier_check;
alter table environment_equipments add constraint environment_equipments_tier_check
  check (tier in ('standard', 'ask', 'optional'));
comment on column environment_equipments.tier is
  'standard = vorausgesetzt, ask = aktiv abfragen, optional = nur wenn angegeben (Onboarding-Vorauswahl).';

update environment_equipments x set tier = v.tier
from (values
  ('medicine_ball', 'ask'), ('plyo_box', 'ask'), ('landmine', 'ask'), ('trap_bar', 'ask'), ('ab_wheel', 'ask'), ('air_bike', 'ask'),
  ('resistance_band', 'ask'),
  ('sled', 'optional'), ('curved_treadmill', 'optional'), ('heavy_bag', 'optional'), ('agility_ladder', 'optional'),
  ('agility_cones', 'optional'), ('mini_hurdles', 'optional'), ('sprint_parachute', 'optional'), ('jump_rope', 'optional'),
  ('weight_belt', 'optional')
) as v(equipment, tier)
join equipments q on q.slug = v.equipment
join environments e on e.slug = 'gym'
where x.equipment_id = q.id and x.environment_id = e.id;

commit;
