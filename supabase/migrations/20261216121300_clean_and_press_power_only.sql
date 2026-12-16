-- Generator v3, Task 26 Nachtrag: barbell_clean_and_press nur noch Power
-- (Leonardo 16.12.: "nur Power").
--
-- Nach 20261216121200 (strength_pattern null) leitete v2 das Muster weiter über
-- die Region (glute → hinge) ab und nahm die Übung über die Tags {primary,
-- secondary} in die Kraft-Pools. Darum setzt diese Migration die Tags auf
-- {plyo} (nicht leer: leere Tags erlauben alles), wie bei
-- reverse_lunge_knee_drive in 20261216120500. In v2-Plyo landet sie wegen der
-- Kategorie strength ohnehin nicht, also gar nicht mehr in v2. v3 ändert sich
-- nicht (liest roles).
-- push_jerk bleibt unverändert: sein v2-Pool optional hängt an Region/Kategorie,
-- nicht an Tags.
--
-- Idempotent.

begin;
set local lock_timeout = '5s';

delete from exercise_blocks xb
using exercises e, block_types b
where xb.exercise_id = e.id and xb.block_type_id = b.id
  and e.slug = 'barbell_clean_and_press'
  and b.slug <> 'plyo';

insert into exercise_blocks (exercise_id, block_type_id)
select e.id, b.id
from exercises e, block_types b
where e.slug = 'barbell_clean_and_press' and b.slug = 'plyo'
  and not exists (select 1 from exercise_blocks xb where xb.exercise_id = e.id and xb.block_type_id = b.id);

commit;
