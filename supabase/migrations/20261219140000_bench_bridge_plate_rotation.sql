-- plate_pullover (Leonardo 19.12.): Der Clip zeigt keinen Pullover, sondern eine
-- Rotation in der Bankbrücke — Scheibe im Bogen zu einer Seite nach unten, Oberkörper
-- dreht mit, Seitenwechsel jede Wiederholung. Einstufung (core, transverse) war richtig.
-- Wichtig (Leonardo): Abstützen nur mit dem Kopf auf der Bank, nicht mit dem oberen Rücken.
-- → Name „Bench Bridge Plate Rotation“, neue Beschreibung + Schritte, laterality
--   alternating (Seitenwechsel, Vorgabe pro Seite). Slug bleibt (Pläne, Verläufe).
-- Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

update exercises set
  name = 'Bench Bridge Plate Rotation',
  laterality = 'alternating',
  description = 'Only your head rests on the bench, hips up in a bridge, a weight plate over your chest with long arms. Rotate the plate in an arc down to one side and let your torso turn, then bring it back over your chest and switch sides. Builds rotational core strength under load for throwing and striking. Your hips stay high and level. The target is per side.',
  description_i18n = '{"de": "Nur der Kopf liegt auf der Bank, Hüfte oben in der Brücke, eine Hantelscheibe mit langen Armen über der Brust. Die Scheibe im Bogen zu einer Seite nach unten führen, der Oberkörper dreht mit. Dann zurück über die Brust und zur anderen Seite. Trainiert Rotationskraft im Rumpf unter Last, für Wurf- und Schlagbewegungen. Die Hüfte bleibt hoch und gerade. Die Vorgabe gilt pro Seite.", "en": "Only your head rests on the bench, hips up in a bridge, a weight plate over your chest with long arms. Rotate the plate in an arc down to one side and let your torso turn, then bring it back over your chest and switch sides. Builds rotational core strength under load for throwing and striking. Your hips stay high and level. The target is per side."}',
  steps_i18n = '{"de": ["Nur den Kopf auf die Bank legen und dich damit abstützen, Füße flach am Boden.", "Die Hüfte in die Brücke hochdrücken, Gesäß angespannt.", "Die Hantelscheibe mit beiden Händen und langen Armen über der Brust halten.", "Die Scheibe im Bogen zu einer Seite nach unten führen und den Oberkörper mitdrehen.", "Kontrolliert zurück über die Brust ziehen und zur anderen Seite wechseln.", "Die Hüfte bleibt die ganze Zeit hoch und kippt nicht mit."], "en": ["Rest only your head on the bench and brace against it, feet flat on the floor.", "Drive your hips up into a bridge and squeeze your glutes.", "Hold the weight plate over your chest with both hands and long arms.", "Rotate the plate in an arc down to one side and turn your torso with it.", "Pull it back over your chest under control and switch to the other side.", "Keep your hips high the whole time, they don''t tip with the plate."]}',
  updated_at = now()
where slug = 'plate_pullover'
  and (name is distinct from 'Bench Bridge Plate Rotation'
    or laterality is distinct from 'alternating'
    or description not like 'Only your head rests on the bench%');

commit;
