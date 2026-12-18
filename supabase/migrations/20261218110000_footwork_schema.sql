-- Fußarbeit (Leiter) und Stil-Flags (18.12.). Eigene Datei: der neue Enum-Wert
-- darf in derselben Transaktion noch nicht benutzt werden (Daten in 20261218110100).

-- Unterart Fußarbeit: Leiter-Muster mit eigener Dosierung (Durchgänge statt Kontakte).
alter type public.plyo_slot add value if not exists 'footwork';

-- Leiter-Drills nach Sportstil (Generator v3):
-- crosses_feet  = Füße überkreuzen oder Hüfte rotiert (Crossover, Carioca in der Leiter) → nie für Kampfsport.
-- fight_stance  = im Kampfstand (Step-Drag, Pivot-Steps) → nur für Kampfsport.
alter table public.exercises
  add column if not exists crosses_feet boolean not null default false,
  add column if not exists fight_stance boolean not null default false;

-- Gewicht der Leiter je Sport (Dimension footwork, Schlüssel ladder): 0 = keine Leiter-Drills.
alter table public.sport_priorities drop constraint if exists sport_priorities_dimension_check;
alter table public.sport_priorities add constraint sport_priorities_dimension_check check (dimension = any (array[
  'plyo_direction', 'accessory_focus', 'strength_plane', 'core_plane', 'conditioning_format', 'sprint_type', 'power_type', 'footwork'
]));
