-- Single Leg Reactive Box Jump korrigieren (Dreh 07.12., Leonardo): Man wechselt dabei schnell
-- die Beine — einbeinig auf die Box springen, zurück auf den Boden fallen und nach kurzem
-- Bodenkontakt auf dem anderen Bein wieder hoch. Daher alternating statt unilateral und eine
-- Beschreibung, die den Ablauf nennt. Idempotent.

begin;
set local lock_timeout = '5s';

update exercises
set laterality = 'alternating',
    description = 'Stand in front of the box with your weight on one leg. Jump onto the box on that leg, land softly with the knee stable over the foot, then drop straight back down. Keep the floor contact short and rebound straight onto the box on the other leg. Keep switching legs quickly.',
    description_i18n = jsonb_build_object(
      'de', 'Vor der Box stehen, Gewicht auf einem Bein. Mit diesem Bein auf die Box springen, weich landen, Knie stabil über dem Fuß, dann direkt wieder auf den Boden zurück. Den Bodenkontakt kurz halten und sofort auf dem anderen Bein wieder auf die Box springen. Die Beine zügig abwechseln.',
      'en', 'Stand in front of the box with your weight on one leg. Jump onto the box on that leg, land softly with the knee stable over the foot, then drop straight back down. Keep the floor contact short and rebound straight onto the box on the other leg. Keep switching legs quickly.'),
    updated_at = now()
where slug = 'single_leg_reactive_box_jump';

commit;
