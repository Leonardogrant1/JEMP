-- Generator v3, Task 21: Fehlkategorien rund um den Power-Block (Spec §5.6).
-- Eigene Datei für eine getrennte Freigabe: Diese Migration ändert v2 mit,
-- weil v2 Pools über die Kategorie bildet. v3 liest die Kategorie nur für die
-- Plyo-Säule (unten/oben); die Rollen bleiben, wie sie sind.
--
-- Wirkung auf v2 (geprüft 16.12. an v2/pool.ts, build-simple-sessions.ts,
-- build-speed-session.ts):
-- - leg_swing_front_to_back, leg_swing_side_to_side (lower_body_plyometrics →
--   mobility): Workout-Warm-up und Speed-Warm-up unverändert (Tag warmup, beide
--   Wege lassen sie zu). Neu: Kandidaten für den Einstieg der v2-Mobility-
--   Session (dynamisch, Intensität 2, Bereich Hüfte) — gewollt, es sind
--   Mobility-Übungen. Nie im Cool-down (nur Tag warmup). Ab jetzt nicht mehr im
--   v2-Plyo-/Konditions-Pool — dort waren sie schon über Intensität < 3 raus.
-- - band_pull_apart, scapular_pull_up (upper_body_plyometrics → strength):
--   Region upper_back ist weder Accessory- noch Kür-Region, Muster fehlt → kein
--   v2-Kraft-, Accessory- oder Kür-Pool. Plyo vorher schon ausgeschlossen
--   (plyo_slot null). Keine Wirkung.
-- - reverse_lunge_knee_drive (lower_body_plyometrics → strength): Region glute,
--   kein Muster → weder Kraft-, Accessory- noch Kür-Pool; vorher wegen
--   plyo_slot null nicht im Plyo-Pool, wegen Intensität 5 nicht im Warm-up.
--   Keine Wirkung.
-- - burpee_broad_jump (conditioning → lower_body_plyometrics): neu im
--   v2-Plyo-Pool (Säule unten, plyo_slot explosive). Konditions-Pool vorher
--   wie nachher draußen (Intensität 8 > 7). Gewollt.
-- - Level-Gate (v2 und v3): min_level/max_level gelten gegen das Nutzer-Level
--   der Kategorie. Leg Swings, Band Pull Apart, Scapular Pull-up haben 1–100
--   (praktisch ohne Wirkung), reverse_lunge_knee_drive 5–70 jetzt gegen das
--   Kraft-Level, burpee_broad_jump 30–100 jetzt gegen das Unterkörper-Plyo-Level.
--
-- Idempotent: ändert nur Zeilen mit anderer Kategorie (updated_at per Trigger).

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

commit;
