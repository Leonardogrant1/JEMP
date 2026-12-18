-- Klettern: Oberkörper-Plyo-Säule auf 0 (18.12., Datenwert). 0 = ausgeblendet;
-- gilt als Voreinstellung — schon gespeicherte Nutzer-Level (user_pillar_levels) bleiben.
update public.sport_category_relevance r
set relevance = 0
from public.sports s, public.categories c
where r.sport_id = s.id and r.category_id = c.id
  and s.slug = 'climbing' and c.slug = 'upper_body_plyometrics';
