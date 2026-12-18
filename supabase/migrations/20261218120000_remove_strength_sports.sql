-- Kraftsport-Gruppe raus (18.12.): Powerlifting, Gewichtheben, CrossFit und
-- Bodybuilding gehören nicht in die App. Seit August ohnehin nicht mehr wählbar
-- (GROUP_ORDER ohne strength). Bestehende Nutzer wechseln auf „Andere“
-- (athletic_group general wie vorher → gleiche Pläne); der alte Name bleibt
-- als sport_free_text sichtbar. Relevanzen, Pflicht-Regionen und Prioritäten
-- hängen per on delete cascade an sports.

update public.user_profiles u
set sport_id = other.id,
    sport_free_text = coalesce(u.sport_free_text, old.name_i18n->>'de')
from public.sports old, public.sports other
where u.sport_id = old.id
  and old.slug in ('powerlifting', 'weightlifting', 'crossfit', 'bodybuilding')
  and other.slug = 'other';

delete from public.sports
where slug in ('powerlifting', 'weightlifting', 'crossfit', 'bodybuilding');
