-- Yoga Sun Salutation raus aus der Rotation (Leonardo 15.12.: Sportler sind keine Yogis, es gibt
-- passendere Dehnübungen). Ohne Block-Freigabe wählen Generator und Swap sie nicht mehr; die Übung
-- selbst bleibt, damit bestehende Pläne und absolvierte Sessions nicht brechen.

begin;
set local lock_timeout = '5s';

delete from exercise_blocks eb
using exercises e
where eb.exercise_id = e.id
  and e.slug = 'yoga_sun_salutation';

update exercises set updated_at = now() where slug = 'yoga_sun_salutation';

commit;
