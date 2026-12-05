-- Butt Kicks: Beschreibung „auf der Stelle" (Leonardo, 02.12.).
--
-- Butt Kicks und High Knees stehen wieder als Aktivierung im Gym-Warm-up — sie
-- gehen auf der Stelle und brauchen keine Laufbahn (anders als A-/B-Skips).
-- High Knees sind bereits so beschrieben, Butt Kicks klangen nach Laufdrill.
--
-- Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

update exercises
set description_i18n = jsonb_build_object(
      'de', 'Auf der Stelle laufen und die Fersen schnell zum Gesäß ziehen. Oberkörper aufrecht, Arme schwingen mit, kurzer Bodenkontakt auf dem Vorfuß. Aktiviert die Hamstrings und bereitet auf schnelle Beinarbeit vor.',
      'en', 'Run in place and snap your heels quickly up to your glutes. Stay tall, swing your arms, keep ground contact short on the balls of your feet. Activates the hamstrings and prepares you for fast leg work.'),
    description = 'Run in place and snap your heels quickly up to your glutes. Stay tall, swing your arms, keep ground contact short on the balls of your feet. Activates the hamstrings and prepares you for fast leg work.',
    updated_at = now()
where slug = 'butt_kicks'
  and description_i18n ->> 'de' not like 'Auf der Stelle%';

commit;
