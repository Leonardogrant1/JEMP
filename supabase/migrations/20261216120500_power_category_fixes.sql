-- Generator v3, Task 21: Fehlkategorien rund um den Power-Block (Spec §5.6).
-- Eigene Datei für eine getrennte Freigabe: Diese Migration ändert v2 mit,
-- weil v2 Pools über die Kategorie bildet. v3 liest die Kategorie nur für die
-- Plyo-Säule (unten/oben); die Rollen bleiben, wie sie sind.
--
-- Wirkung auf v2, geprüft 16.12. mit exerciseMatchesBlock über alle v2-Blocktypen
-- (Kraft je Muster, Legacy push/pull/lower_body, Core, Plyo, Accessory, Kür,
-- Warm-up, Cool-down) plus CNS-Mikrodosis und die Pools der Konditions-,
-- Mobility- und Speed-Session, vorher gegen nachher:
-- - leg_swing_front_to_back, leg_swing_side_to_side (lower_body_plyometrics →
--   mobility): Workout- und Speed-Warm-up unverändert (Tag warmup). Neu im Pool
--   der v2-Mobility-Session (Einstieg: dynamisch, Intensität 2, Hüfte) und als
--   Warm-up-Kandidat der Konditions-Session (dort nimmt v2 die zwei leichtesten,
--   davor stehen genug Intensität-1-Übungen). Gewollt, es sind Mobility-Übungen.
-- - band_pull_apart, scapular_pull_up (upper_body_plyometrics → strength):
--   keine Wirkung. Über die Region (upper_back) bekämen sie im Kraftblock das
--   Grobmuster pull, aber ihre Tags {warmup,accessory} erfüllen primary/secondary
--   nicht; upper_back ist weder Accessory- noch Kür-Region.
-- - reverse_lunge_knee_drive (lower_body_plyometrics → strength): die Aktivierung
--   bekäme in v2 über die Region (glute) das Grobmuster hinge und mit ihren Tags
--   {primary,secondary} den Kraftblock (lower_strength/lower_body hinge). Darum
--   setzt diese Migration ihre Tags auf {warmup} (nicht leer: leere Tags erlauben
--   alles). Mit Kategorie strength und Intensität 5 erreicht sie das v2-Warm-up
--   trotzdem nicht — wie vorher: keine Wirkung. v3 wählt über roles (aktivierung).
-- - burpee_broad_jump (conditioning → lower_body_plyometrics): neu im
--   v2-Plyo-Pool (Säule unten bzw. gemischt, plyo_slot explosive). Konditions-Pool
--   vorher wie nachher draußen (Intensität 8 > 7). Gewollt.
-- - Level-Gate (v2 und v3): min_level/max_level gelten gegen das Nutzer-Level
--   der Kategorie. Leg Swings, Band Pull Apart, Scapular Pull-up haben 1–100
--   (praktisch ohne Wirkung), reverse_lunge_knee_drive 5–70 jetzt gegen das
--   Kraft-Level, burpee_broad_jump 30–100 jetzt gegen das Unterkörper-Plyo-Level.
--
-- Idempotent: ändert nur Zeilen mit anderer Kategorie (updated_at per Trigger)
-- bzw. Tags, die noch abweichen.

begin;
set local lock_timeout = '5s';

update exercises e
set category_id = c.id
from (values
  ('leg_swing_front_to_back', 'mobility'),
  ('leg_swing_side_to_side', 'mobility'),
  ('band_pull_apart', 'strength'),
  ('scapular_pull_up', 'strength'),
  ('reverse_lunge_knee_drive', 'strength'),
  ('burpee_broad_jump', 'lower_body_plyometrics')
) as f(slug, category_slug)
join categories c on c.slug = f.category_slug
where e.slug = f.slug
  and e.category_id is distinct from c.id;

-- reverse_lunge_knee_drive: Kraftblock-Tags weg, nur warmup (siehe oben).
delete from exercise_blocks xb
using exercises e, block_types b
where xb.exercise_id = e.id and xb.block_type_id = b.id
  and e.slug = 'reverse_lunge_knee_drive'
  and b.slug <> 'warmup';

insert into exercise_blocks (exercise_id, block_type_id)
select e.id, b.id
from exercises e, block_types b
where e.slug = 'reverse_lunge_knee_drive' and b.slug = 'warmup'
  and not exists (
    select 1 from exercise_blocks xb where xb.exercise_id = e.id and xb.block_type_id = b.id
  );

commit;
