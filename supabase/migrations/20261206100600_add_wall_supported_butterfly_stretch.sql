-- Wall-Supported Butterfly Stretch (Clip 06.12.): Butterfly Stretch mit dem Rücken an der Wand,
-- die Wand hält die Wirbelsäule gerade, die Dehnung landet in Adduktoren und Hüfte.
-- Übernimmt alles von kneeling_adductor_stretch (statisch, beidseitig, Dauer, Cooldown, ohne Gerät);
-- zusätzlich Hüfte als sekundäre Region.
--
-- Ohne Video/Thumbnail. Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

insert into exercises (name, slug, category_id, body_region, dominant_region, movement_pattern, strength_pattern,
  covered_patterns, core_type, min_level, max_level, intensity_score, exercise_type, mobility_type,
  measurement_type, laterality, movement_type, is_explosive, isometric_type, plyo_type, is_sport_specific,
  image_group, family, description, description_i18n)
select 'Wall-Supported Butterfly Stretch', 'wall_supported_butterfly_stretch', k.category_id, k.body_region,
  k.dominant_region, k.movement_pattern, k.strength_pattern, k.covered_patterns, k.core_type, k.min_level,
  k.max_level, k.intensity_score, k.exercise_type, k.mobility_type, k.measurement_type, k.laterality,
  k.movement_type, k.is_explosive, k.isometric_type, k.plyo_type, k.is_sport_specific, k.image_group, k.family,
  v.descr ->> 'en', v.descr
from exercises k
cross join (select '{"de": "Mit dem Rücken flach an der Wand sitzen, Brust aufrecht. Fußsohlen aneinander, Knie zur Seite fallen lassen. Je näher die Füße an der Hüfte, desto stärker die Dehnung in den Adduktoren. Knie mit Händen oder Ellbogen langsam Richtung Boden drücken, nicht wippen. Halten und ruhig ausatmen, mit jeder Ausatmung etwas tiefer sinken. Bei Knieschmerz nicht weiter drücken.", "en": "Sit with your back flat against a wall, chest tall. Bring the soles of your feet together and let your knees fall out to the sides. The closer your feet are to your hips, the deeper the stretch in the adductors. Slowly press your knees toward the floor with your hands or elbows, no bouncing. Hold and breathe out slowly, sinking a little deeper with every exhale. Stop pushing if you feel it in your knees."}'::jsonb as descr) v
where k.slug = 'kneeling_adductor_stretch'
  and not exists (select 1 from exercises e where e.slug = 'wall_supported_butterfly_stretch');

-- Blöcke, Umgebungen, Regionen, Kontraindikationen und Sportgruppen von kneeling_adductor_stretch
insert into exercise_blocks (exercise_id, block_type_id)
select n.id, b.block_type_id
from exercises n
join exercises k on k.slug = 'kneeling_adductor_stretch'
join exercise_blocks b on b.exercise_id = k.id
where n.slug = 'wall_supported_butterfly_stretch'
  and not exists (select 1 from exercise_blocks y where y.exercise_id = n.id and y.block_type_id = b.block_type_id);

insert into exercise_environments (exercise_id, environment_id)
select n.id, x.environment_id
from exercises n
join exercises k on k.slug = 'kneeling_adductor_stretch'
join exercise_environments x on x.exercise_id = k.id
where n.slug = 'wall_supported_butterfly_stretch'
  and not exists (
    select 1 from exercise_environments y where y.exercise_id = n.id and y.environment_id = x.environment_id);

insert into exercise_regions (exercise_id, region, role)
select n.id, r.region, r.role
from exercises n
join exercises k on k.slug = 'kneeling_adductor_stretch'
join exercise_regions r on r.exercise_id = k.id
where n.slug = 'wall_supported_butterfly_stretch'
  and not exists (select 1 from exercise_regions x where x.exercise_id = n.id and x.region = r.region);

insert into exercise_regions (exercise_id, region, role)
select n.id, 'hip', 'secondary'
from exercises n
where n.slug = 'wall_supported_butterfly_stretch'
  and not exists (select 1 from exercise_regions x where x.exercise_id = n.id and x.region = 'hip');

insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select n.id, c.contraindication_tag_id
from exercises n
join exercises k on k.slug = 'kneeling_adductor_stretch'
join exercise_contraindications c on c.exercise_id = k.id
where n.slug = 'wall_supported_butterfly_stretch'
  and not exists (
    select 1 from exercise_contraindications x
    where x.exercise_id = n.id and x.contraindication_tag_id = c.contraindication_tag_id);

insert into exercise_sport_groups (exercise_id, sport_group)
select n.id, g.sport_group
from exercises n
join exercises k on k.slug = 'kneeling_adductor_stretch'
join exercise_sport_groups g on g.exercise_id = k.id
where n.slug = 'wall_supported_butterfly_stretch'
  and not exists (
    select 1 from exercise_sport_groups x where x.exercise_id = n.id and x.sport_group = g.sport_group);

commit;
