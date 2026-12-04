-- Griff-Varianten eindeutig benennen (Leonardo, 02.12.).
--
-- „Lat Pulldown" und „Seated Cable Row" standen neben „Close-Grip Lat
-- Pulldown" und „Wide-Grip Seated Cable Row" — eine unspezifische neben einer
-- spezifischen Übung. Laut Beschreibung sind die unspezifischen die
-- Standard-Varianten mit festem Griff (Latzug breit, Rudern eng zum Bauch).
-- Sie bekommen den Griff in den Namen; der Slug bleibt, damit Pläne,
-- geloggte Sessions, Bestwerte und Videos unverändert weiter passen.
--
-- Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

update exercises set name = 'Wide-Grip Lat Pulldown', updated_at = now()
where slug = 'lat_pulldown' and name is distinct from 'Wide-Grip Lat Pulldown';

update exercises set name = 'Close-Grip Seated Cable Row', updated_at = now()
where slug = 'seated_cable_row' and name is distinct from 'Close-Grip Seated Cable Row';

commit;
