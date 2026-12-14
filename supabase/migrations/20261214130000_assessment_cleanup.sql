-- Assessment-Aufräumen (Leonardo 14.12.): Mobility 13 → 6 Tests (einer pro Bereich),
-- Oberkörper-Plyo: Klatsch-Liegestütze nach Wiederholungen (maß Kraftausdauer)
-- → Klatsch-Liegestütz-Leiter (schwerste saubere Variante, Stufen-Karten),
-- Überkopfwurf raus, Brust- und Rotationswurf bleiben (mit Ball). Deaktivierte Tests werden nicht mehr zugewiesen, offene
-- Zuweisungen ohne Messwert verschwinden; abgeschlossene Ergebnisse bleiben als
-- Historie, zählen aber nicht mehr in den Kategorie-Level (App-Mutation filtert
-- is_active). Knöchel-Dorsalflexion wird vom gemessenen Knie-zur-Wand-Test (cm)
-- abgelöst; die übrigen Mobility-Tests werden per Stufen-Karten statt Regler
-- eingeschätzt (App), ihre Beschreibung endet darum ohne „1 = … 10 = …“.

begin;
set local lock_timeout = '5s';

alter table assessments add column if not exists is_active boolean not null default true;

update assessments set is_active = false
where slug in (
    'seated_forward_fold', 'pigeon_pose', 'couch_stretch', 'cat_cow_range',
    'thread_the_needle', 'wall_slide', 'deep_squat_hold', 'ankle_dorsiflexion',
    'mb_overhead_throw', 'clap_pushups'
);

-- Offene Zuweisungen deaktivierter Tests entfernen (nur ohne Messwerte)
delete from user_assessments ua
using assessments a
where a.id = ua.assessment_id
  and not a.is_active
  and ua.status in ('pending', 'in_progress')
  and not exists (select 1 from metric_entries me where me.user_assessment_id = ua.id);

-- Knie-zur-Wand: gemessen in cm (Abstand Großzehe–Wand, kleinere Seite)
-- slug hat keinen Unique-Index → Idempotenz per not exists
insert into metrics (slug, unit, higher_is_better, name_i18n)
select 'knee_to_wall_cm', 'cm', true, '{"de": "Knie-zur-Wand-Abstand", "en": "Knee-to-wall distance"}'
where not exists (select 1 from metrics where slug = 'knee_to_wall_cm');

insert into assessments (slug, name, name_i18n, description, description_i18n, measured_metric_id, min_level, max_level, category_id)
select
    'knee_to_wall',
    'Knee-to-Wall Test',
    '{"de": "Knie-zur-Wand-Test", "en": "Knee-to-Wall Test"}',
    'Face a wall in a split stance, front toes pointing at the wall. Drive the front knee forward to touch the wall while the heel stays on the floor. Slide the foot back until the knee only just touches. Measure the distance from big toe to wall. Test both sides and log the smaller value.',
    jsonb_build_object(
        'de', 'Stell dich in Schrittstellung vor eine Wand, die vorderen Zehen zeigen zur Wand. Schieb das vordere Knie nach vorn an die Wand, die Ferse bleibt am Boden. Rutsch mit dem Fuß so weit zurück, bis das Knie die Wand gerade noch berührt. Miss den Abstand von der Großzehe zur Wand. Teste beide Seiten und trag den kleineren Wert ein.',
        'en', 'Face a wall in a split stance, front toes pointing at the wall. Drive the front knee forward to touch the wall while the heel stays on the floor. Slide the foot back until the knee only just touches. Measure the distance from big toe to wall. Test both sides and log the smaller value.'
    ),
    m.id, 1, 100, c.id
from metrics m, categories c
where m.slug = 'knee_to_wall_cm' and c.slug = 'mobility'
  and not exists (select 1 from assessments where slug = 'knee_to_wall');

-- Klatsch-Liegestütz-Leiter: Rating 2/4/6/8/10 = Stufe 1–5 (App zeigt Stufen-Karten)
insert into metrics (slug, unit, higher_is_better, name_i18n)
select 'clap_pushup_ladder', 'rating', true, '{"de": "Klatsch-Liegestütz-Stufe", "en": "Clap push-up level"}'
where not exists (select 1 from metrics where slug = 'clap_pushup_ladder');

insert into assessments (slug, name, name_i18n, description, description_i18n, measured_metric_id, min_level, max_level, category_id)
select
    'clap_pushup_ladder',
    'Clap Push-up Ladder',
    '{"de": "Klatsch-Liegestütz-Leiter", "en": "Clap Push-up Ladder"}',
    'Start with explosive push-ups and work up the variations: hands lift off, single clap, chest tap or double clap, clap behind your back. Rest briefly between attempts. Log the hardest variation you can do 3 times in a row with clean form.',
    jsonb_build_object(
        'de', 'Starte mit explosiven Liegestützen und arbeite dich durch die Varianten: Hände heben ab, einfacher Klatscher, Klatscher an die Brust oder Doppelklatscher, Klatscher hinter dem Rücken. Zwischen den Versuchen kurz pausieren. Trag die schwerste Variante ein, die du 3-mal hintereinander sauber schaffst.',
        'en', 'Start with explosive push-ups and work up the variations: hands lift off, single clap, chest tap or double clap, clap behind your back. Rest briefly between attempts. Log the hardest variation you can do 3 times in a row with clean form.'
    ),
    m.id, 1, 100, c.id
from metrics m, categories c
where m.slug = 'clap_pushup_ladder' and c.slug = 'upper_body_plyometrics'
  and not exists (select 1 from assessments where slug = 'clap_pushup_ladder');

-- Beschreibungen der Stufen-Tests: Ausführung bleibt, die 1–10-Skala entfällt
update assessments set description_i18n = jsonb_build_object(
    'de', 'Stehe aufrecht mit zusammengestellten Füßen und geraden Beinen. Beuge dich langsam nach vorne und greife so weit wie möglich nach unten, ohne die Knie zu beugen. Wähle danach die Stufe, die zu dir passt.',
    'en', 'Stand tall with your feet together and legs straight. Slowly bend forward and reach as far down as you can without bending your knees. Then pick the level that matches you.'
) where slug = 'standing_toe_touch';

update assessments set description_i18n = jsonb_build_object(
    'de', 'Sitze auf dem Boden mit beiden Knien im 90°-Winkel, eines vor dir, eines zur Seite. Wechsle 5-mal die Seite, indem du durch die Hüften rotierst – möglichst ohne Hände. Wähle danach die Stufe, die zu dir passt.',
    'en', 'Sit on the floor with both knees at 90°, one in front of you, one to the side. Switch sides 5 times by rotating through your hips – ideally without your hands. Then pick the level that matches you.'
) where slug = 'hip_90_90_switch';

update assessments set description_i18n = jsonb_build_object(
    'de', 'Lege dich auf die Kante eines Tisches oder einer Bank. Ziehe ein Knie zur Brust und halte es fest, das andere Bein hängt frei. Beide Seiten testen und die schwierigere Seite bewerten. Wähle danach die Stufe, die zu dir passt.',
    'en', 'Lie at the edge of a table or bench. Pull one knee to your chest and hold it, let the other leg hang freely. Test both sides and rate the harder one. Then pick the level that matches you.'
) where slug = 'thomas_test';

update assessments set description_i18n = jsonb_build_object(
    'de', 'Sitze im Schneidersitz oder auf einem Stuhl mit fixierten Hüften. Hände auf die Schultern legen und den Oberkörper so weit wie möglich zu beiden Seiten drehen. Bewerte die schwierigere Seite. Wähle danach die Stufe, die zu dir passt.',
    'en', 'Sit cross-legged or on a chair with your hips fixed. Place your hands on your shoulders and rotate your upper body as far as you can to both sides. Rate the harder side. Then pick the level that matches you.'
) where slug = 'thoracic_rotation';

update assessments set description_i18n = jsonb_build_object(
    'de', 'Einen Arm über den Kopf heben und den Ellenbogen beugen, sodass die Hand hinter den oberen Rücken kommt. Den anderen Arm hinter dem unteren Rücken nach oben führen und versuchen, die Finger zu verhaken. Beide Seiten testen und die schwierigere Seite bewerten. Wähle danach die Stufe, die zu dir passt.',
    'en', 'Raise one arm overhead and bend the elbow so your hand reaches behind your upper back. Bring the other arm up behind your lower back and try to hook your fingers. Test both sides and rate the harder one. Then pick the level that matches you.'
) where slug = 'behind_back_clasp';

-- Zuweisung: nur aktive Tests
create or replace function fn_create_user_assessments(p_user_id uuid)
returns void
language plpgsql
as $$
BEGIN
    INSERT INTO user_assessments (user_id, assessment_id, status)
    SELECT p_user_id, a.id, 'pending'
    FROM assessments a
    JOIN sport_category_relevance scr
        ON scr.category_id = a.category_id
    JOIN user_profiles up
        ON up.sport_id = scr.sport_id
        AND up.id = p_user_id
    WHERE
      a.is_active
      -- User has all required equipment (or assessment needs none)
      AND NOT EXISTS (
          SELECT 1 FROM assessment_equipments ae
          WHERE ae.assessment_id = a.id
            AND NOT EXISTS (
                SELECT 1 FROM user_equipments ue
                WHERE ue.user_id = p_user_id
                  AND ue.equipment_id = ae.equipment_id
            )
      )
      -- Not already pending or in progress
      AND NOT EXISTS (
          SELECT 1 FROM user_assessments ua
          WHERE ua.user_id = p_user_id
            AND ua.assessment_id = a.id
            AND ua.status IN ('pending', 'in_progress')
      )
      -- Not completed within the last 28 days
      AND NOT EXISTS (
          SELECT 1 FROM user_assessments ua
          WHERE ua.user_id = p_user_id
            AND ua.assessment_id = a.id
            AND ua.status = 'completed'
            AND ua.completed_at > NOW() - INTERVAL '28 days'
      );
END;
$$;

-- Die beiden neuen Tests sofort für alle, deren Sport die Kategorie enthält (gleiche
-- Regeln wie oben, aber nur diese Tests — ein voller fn_create-Lauf würde andere
-- Tests vorzeitig erneuern); beide brauchen kein Equipment
insert into user_assessments (user_id, assessment_id, status)
select up.id, a.id, 'pending'
from user_profiles up
join sport_category_relevance scr on scr.sport_id = up.sport_id
join assessments a on a.category_id = scr.category_id and a.slug in ('knee_to_wall', 'clap_pushup_ladder')
where up.has_onboarded
  and not exists (
      select 1 from user_assessments ua
      where ua.user_id = up.id and ua.assessment_id = a.id and ua.status in ('pending', 'in_progress')
  );

commit;
