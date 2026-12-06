-- Reverse Lunges einseitig statt abwechselnd (06.12.): in allen Explainer-Clips läuft erst
-- eine Seite komplett, dann die andere. Trainingseffekt gleich; die App loggt dadurch links
-- und rechts getrennt. Walking Lunge bleibt alternating.
--
-- Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

update exercises set laterality = 'unilateral'
where slug in (
  'reverse_lunge', 'kettlebell_reverse_lunge', 'dumbbell_goblet_reverse_lunge',
  'barbell_reverse_lunge', 'barbell_reverse_lunge_with_rotation', 'zercher_reverse_lunge_with_rotation')
  and laterality <> 'unilateral';

commit;
