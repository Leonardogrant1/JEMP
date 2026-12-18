-- Isolationsübungen raus aus den Haupt-Musterplätzen (18.12.): sie standen als
-- kraft mit strength_pattern in Hinge-/Push-vertikal-Slots. Jetzt nur noch
-- Accessory (und Warm-up-Aktivierung), ohne Kraft-Muster und ohne die
-- Legacy-Blocktags primary/secondary — gilt für alle Generator-Pfade.
--   Gesäßbrücken  → Accessory Hüfte + Aktivierung
--   Nordic Curl   → Accessory Hamstring (Prophylaxe), nicht mehr heavy_ok
--   Wall Handstand Hold → Accessory Schulter (Wall Handstand Push-up bleibt push_vertical)
--   Back Extension 45° bleibt Hinge, aber nicht heavy_ok
begin;

update exercises
set roles = array['accessory', 'aktivierung']::exercise_role[],
    strength_pattern = null, focus = 'huefte', heavy_ok = false, updated_at = now()
where slug in ('glute_bridge', 'banded_glute_bridge', 'single_leg_glute_bridge');

update exercises
set roles = array['accessory']::exercise_role[],
    strength_pattern = null, focus = 'hamstring', heavy_ok = false, updated_at = now()
where slug = 'nordic_hamstring_curl';

update exercises
set roles = array['accessory']::exercise_role[],
    strength_pattern = null, focus = 'schulter', heavy_ok = false, updated_at = now()
where slug = 'wall_handstand_hold';

update exercises
set heavy_ok = false, updated_at = now()
where slug = 'back_extension_45deg';

delete from exercise_blocks eb
using exercises e, block_types bt
where eb.exercise_id = e.id and eb.block_type_id = bt.id
  and bt.slug in ('primary', 'secondary')
  and e.slug in ('glute_bridge', 'banded_glute_bridge', 'single_leg_glute_bridge', 'nordic_hamstring_curl', 'wall_handstand_hold');

insert into exercise_blocks (exercise_id, block_type_id)
select e.id, bt.id
from exercises e
join block_types bt on bt.slug = 'accessory'
where e.slug = 'wall_handstand_hold'
  and not exists (select 1 from exercise_blocks y where y.exercise_id = e.id and y.block_type_id = bt.id);

commit;
