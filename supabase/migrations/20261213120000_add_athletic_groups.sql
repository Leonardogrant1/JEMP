-- Chat-Onboarding V1, Task 1: Sportgruppen (Spec §6)
--   sports.athletic_group (7 Gruppen), sports.is_group_fallback
--   10 neue Sportarten (Relevanzen von der nächsten bestehenden Sportart kopiert)
--   6 Gruppen-Fallback-Zeilen (group_*), erscheinen nie in Sport-Listen
-- sports.group_name bleibt unverändert (Generator). Idempotent.

begin;
set local lock_timeout = '5s';

alter table sports add column if not exists athletic_group text;
alter table sports add column if not exists is_group_fallback boolean not null default false;

-- Neue Sportarten + Fallback-Zeilen (athletic_group direkt gesetzt)
create temp table new_sports (slug text, de text, en text, group_name text, src text, athletic_group text,
  is_fallback boolean) on commit drop;

insert into new_sports values
  ('muay_thai',    'Muay Thai',   'Muay Thai',   'combat_sports', 'kickboxing', 'combat_striking',  false),
  ('combat_sambo', 'Combat Sambo','Combat Sambo','combat_sports', 'mma',        'combat_hybrid',    false),
  ('pankration',   'Pankration',  'Pankration',  'combat_sports', 'mma',        'combat_hybrid',    false),
  ('kudo',         'Kudo',        'Kudo',        'combat_sports', 'mma',        'combat_hybrid',    false),
  ('sambo',        'Sambo',       'Sambo',       'combat_sports', 'judo',       'combat_grappling', false),
  ('ice_hockey',   'Eishockey',   'Ice Hockey',  'team_sports',   'hockey',     'sprint_field',     false),
  ('padel',        'Padel',       'Padel',       'racket_sports', 'tennis',     'racket_throw',     false),
  ('table_tennis', 'Tischtennis', 'Table Tennis','racket_sports', 'badminton',  'racket_throw',     false),
  ('baseball',     'Baseball',    'Baseball',    'other',         'throwing',   'racket_throw',     false),
  ('golf',         'Golf',        'Golf',        'other',         'throwing',   'racket_throw',     false),
  ('group_combat_striking',  'Kampfsport Stand',        'Striking combat sports', 'combat_sports', 'kickboxing', 'combat_striking',  true),
  ('group_combat_hybrid',    'Kampfsport Hybrid',       'Hybrid combat sports',   'combat_sports', 'mma',        'combat_hybrid',    true),
  ('group_combat_grappling', 'Kampfsport Griff',        'Grappling sports',       'combat_sports', 'judo',       'combat_grappling', true),
  ('group_sprint_field',     'Sprint- & Feldsport',     'Sprint & field sports',  'team_sports',   'soccer',     'sprint_field',     true),
  ('group_jump_court',       'Sprung- & Hallensport',   'Jump & court sports',    'team_sports',   'basketball', 'jump_court',       true),
  ('group_racket_throw',     'Rückschlag- & Wurfsport', 'Racket & throwing sports','racket_sports','tennis',     'racket_throw',     true);

insert into sports (slug, group_name, name_i18n, athletic_group, is_group_fallback)
select n.slug, n.group_name, jsonb_build_object('de', n.de, 'en', n.en), n.athletic_group, n.is_fallback
from new_sports n
on conflict (slug) do nothing;

-- Relevanzen von der Quell-Sportart kopieren (nur wenn die neue Sportart noch keine hat)
insert into sport_category_relevance (sport_id, category_id, relevance, score_weight)
select s.id, r.category_id, r.relevance, r.score_weight
from new_sports n
join sports s on s.slug = n.slug
join sports src on src.slug = n.src
join sport_category_relevance r on r.sport_id = src.id
where not exists (select 1 from sport_category_relevance x where x.sport_id = s.id);

-- Pflicht-Körperregionen ebenfalls von der Quell-Sportart kopieren (gleiche Guard-Logik)
insert into sport_required_regions (sport_id, body_region)
select s.id, r.body_region
from new_sports n
join sports s on s.slug = n.slug
join sports src on src.slug = n.src
join sport_required_regions r on r.sport_id = src.id
where not exists (select 1 from sport_required_regions x where x.sport_id = s.id)
on conflict (sport_id, body_region) do nothing;

-- Backfill der bestehenden Sportarten (Spec §6)
update sports set athletic_group = case slug
  when 'boxing' then 'combat_striking'
  when 'kickboxing' then 'combat_striking'
  when 'karate' then 'combat_striking'
  when 'taekwondo' then 'combat_striking'
  when 'mma' then 'combat_hybrid'
  when 'wrestling' then 'combat_grappling'
  when 'judo' then 'combat_grappling'
  when 'bjj' then 'combat_grappling'
  when 'soccer' then 'sprint_field'
  when 'football' then 'sprint_field'
  when 'rugby' then 'sprint_field'
  when 'hockey' then 'sprint_field'
  when 'sprinting' then 'sprint_field'
  when 'basketball' then 'jump_court'
  when 'volleyball' then 'jump_court'
  when 'handball' then 'jump_court'
  when 'gymnastics' then 'jump_court'
  when 'jumping' then 'jump_court'
  when 'tennis' then 'racket_throw'
  when 'badminton' then 'racket_throw'
  when 'squash' then 'racket_throw'
  when 'throwing' then 'racket_throw'
  else 'general'
end
where athletic_group is null;

alter table sports alter column athletic_group set not null;
alter table sports drop constraint if exists sports_athletic_group_check;
alter table sports add constraint sports_athletic_group_check check (athletic_group in (
  'combat_striking', 'combat_hybrid', 'combat_grappling', 'sprint_field', 'jump_court', 'racket_throw', 'general'));

commit;
