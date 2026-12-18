-- Gemiedene Belastungs-Merkmale je Sportgruppe/Sportart (18.12.):
--   Neues Merkmal shoulder_anterior_loaded (vordere Schulter unter Last in Streckung)
--   an Dips, Weighted Dip, Chair Dip. Tabelle sport_avoided_tags (wie sport_priorities:
--   Sportgruppe ODER Sportart) — der Generator sperrt markierte Übungen wie bei einer
--   Verletzung, auch beim Übungstausch.
--   Gemieden bei: racket_throw (Wurf-/Schlagsport), Volleyball, Schwimmen.
-- Nur zusammen mit Worker und jemp-api deployen (alter Code liest die Tabelle nicht).
begin;

insert into contraindication_tags (slug) values ('shoulder_anterior_loaded')
on conflict (slug) do nothing;

insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select e.id, t.id
from exercises e, contraindication_tags t
where e.slug in ('dips', 'weighted_dip', 'chair_dip') and t.slug = 'shoulder_anterior_loaded'
  and not exists (select 1 from exercise_contraindications c where c.exercise_id = e.id and c.contraindication_tag_id = t.id);

create table if not exists sport_avoided_tags (
  id uuid primary key default gen_random_uuid(),
  athletic_group text,
  sport_id uuid references sports(id) on delete cascade,
  contraindication_tag_id uuid not null references contraindication_tags(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint sport_avoided_tags_target check ((athletic_group is null) <> (sport_id is null))
);
create unique index if not exists sport_avoided_tags_unique
  on sport_avoided_tags (coalesce(athletic_group, ''), coalesce(sport_id, '00000000-0000-0000-0000-000000000000'::uuid), contraindication_tag_id);
comment on table sport_avoided_tags is
  'Belastungs-Merkmale, die eine Sportgruppe oder Sportart meidet: markierte Übungen werden wie bei einer Verletzung gesperrt.';

alter table sport_avoided_tags enable row level security;
create policy "Authenticated users can view sport_avoided_tags" on sport_avoided_tags
  for select to authenticated using (true);

insert into sport_avoided_tags (athletic_group, sport_id, contraindication_tag_id)
select 'racket_throw', null, t.id from contraindication_tags t where t.slug = 'shoulder_anterior_loaded'
on conflict do nothing;

insert into sport_avoided_tags (athletic_group, sport_id, contraindication_tag_id)
select null, s.id, t.id from sports s, contraindication_tags t
where s.slug in ('volleyball', 'swimming') and t.slug = 'shoulder_anterior_loaded'
on conflict do nothing;

commit;
