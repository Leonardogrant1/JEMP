-- Standardize the medicine ball weight for the throw assessments.
-- The score norms (web/lib/score-calculators/upper-body-plyometrics.ts) compare
-- throw distance in cm against fixed means, but distance depends heavily on ball
-- weight — so the weight must be stated or the scores are not comparable.
-- Decision: a single 3 kg ball for all three throws (available at home and in the
-- gym, power-dominant not strength-dominant, consistent with the existing norms).

UPDATE assessments SET
    description_i18n = '{"en": "Standing chest pass throw with a 3 kg medicine ball. Record distance in cm.", "de": "Medizinball-Brustpass (3 kg) aus dem Stand. Notiere die Weite in cm."}'
WHERE slug = 'mb_chest_throw';

UPDATE assessments SET
    description_i18n = '{"en": "Rotational side throw with a 3 kg medicine ball against a wall or open space. Record distance in cm.", "de": "Rotationswurf zur Seite mit einem 3-kg-Medizinball gegen eine Wand oder in den freien Raum. Notiere die Weite in cm."}'
WHERE slug = 'mb_rotational_throw';

UPDATE assessments SET
    description_i18n = '{"en": "Two-hand overhead throw for distance with a 3 kg medicine ball. Record distance in cm.", "de": "Beidhändiger Überkopfwurf für Weite mit einem 3-kg-Medizinball. Notiere die Weite in cm."}'
WHERE slug = 'mb_overhead_throw';
