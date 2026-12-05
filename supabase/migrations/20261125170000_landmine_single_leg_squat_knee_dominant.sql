-- landmine_single_leg_squat: fehlendes strength_pattern nachtragen (Leonardo, 25.11.).
--
-- Die Übung stammt aus dem Ur-Datenbestand (18.05.) und hatte strength_pattern
-- NULL, obwohl sie eine geladene einbeinige Kniebeuge ist — dieselbe Gruppe wie
-- pistol_squat, assisted_pistol_squat, split_squat, bulgarian_split_squat,
-- leg_press, die alle knee_dominant tragen. Ohne das Muster fällt sie aus den
-- gewichteten Pattern-Fenstern des Generators heraus.
--
-- KEIN Duplikat von reverse_landmine_pistol_squat: dort zeigt das freie Bein
-- nach vorn (Pistol), hier wird das hintere Bein nachgeführt. Per Referenzbild
-- bestätigt — ein zuvor gebauter Merge wurde deshalb zurückgenommen.

begin;
set local lock_timeout = '5s';

update exercises
  set strength_pattern = 'knee_dominant', updated_at = now()
  where slug = 'landmine_single_leg_squat'
    and strength_pattern is null;

commit;
