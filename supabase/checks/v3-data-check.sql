-- Generator v3: Datencheck, Struktur-Teil (Spec 4.4). Read-only, ein SELECT.
-- Vor jedem Prod-Push (support-query will SQL ohne Kommentar-Kopf):
--   node scripts/support-query.mjs "$(grep -v '^--' supabase/checks/v3-data-check.sql)" prod
-- Lokal: psql -f supabase/checks/v3-data-check.sql
-- Erwartet: 0 Zeilen. Geprüft je aktiver Übung (is_live):
--   mindestens eine Rolle · kraft ⇒ strength_pattern · accessory ⇒ focus ·
--   plyo ⇒ plyo_direction, plyo_slot und power_type · heavy_ok ⇒ kraft
-- Die Dosierungs-Vollständigkeit prüft nur das lokale Skript
-- (supabase/test-scripts/check-v3-data.ts): die Regeln kommen über Migrationen,
-- lokal und Prod sind gleich.
select e.slug, g.fehler
from exercises e
cross join lateral (values
  ('keine Rolle', cardinality(e.roles) = 0),
  ('kraft ⇒ strength_pattern', 'kraft' = any(e.roles) and e.strength_pattern is null),
  ('accessory ⇒ focus', 'accessory' = any(e.roles) and e.focus is null),
  ('plyo ⇒ plyo_direction', 'plyo' = any(e.roles) and e.plyo_direction is null),
  ('plyo ⇒ plyo_slot', 'plyo' = any(e.roles) and e.plyo_slot is null),
  ('plyo ⇒ power_type', 'plyo' = any(e.roles) and e.power_type is null),
  ('heavy_ok ⇒ kraft', e.heavy_ok and not ('kraft' = any(e.roles)))
) as g(fehler, trifft)
where e.is_live and g.trifft
order by g.fehler, e.slug;
