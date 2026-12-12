-- Kennzeichnungs-Check Dreh 12.12.:
--   v_up            + hip_flexion_loaded_deep (volle Hüftbeugung gegen Beinhebel, wie hanging_leg_raise)
--   spiderman_plank − wrist_extension_loaded (im Video auf den Unterarmen, Handgelenk unbelastet),
--                     Beschreibung nennt jetzt den Unterarmstütz
--
-- Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select e.id, t.id
from exercises e
join contraindication_tags t on t.slug = 'hip_flexion_loaded_deep'
where e.slug = 'v_up'
on conflict do nothing;

delete from exercise_contraindications x
using exercises e, contraindication_tags t
where x.exercise_id = e.id and x.contraindication_tag_id = t.id
  and e.slug = 'spiderman_plank' and t.slug = 'wrist_extension_loaded';

update exercises
set description = d.descr ->> 'en', description_i18n = d.descr
from (values (
  '{"de": "Unterarmstütz, Ellbogen unter den Schultern, Körper in einer Linie. Ein Knie seitlich außen Richtung Ellbogen ziehen, die Hüfte bleibt tief und ruhig. Kontrolliert zurück und die Seite wechseln. Kräftigt den seitlichen Rumpf und mobilisiert die Hüfte.", "en": "Forearm plank, elbows under your shoulders, body in one line. Draw one knee out to the side toward your elbow while your hips stay low and still. Return under control and switch sides. Strengthens the lateral core and mobilizes the hip."}'::jsonb
)) as d(descr)
where exercises.slug = 'spiderman_plank'
  and exercises.description_i18n is distinct from d.descr;

update exercises set updated_at = now() where slug in ('v_up', 'spiderman_plank');

commit;
