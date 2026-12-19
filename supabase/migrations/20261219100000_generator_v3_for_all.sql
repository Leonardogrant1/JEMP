-- Generator v3 für alle (19.12.): neue Nutzer per Standardwert, Bestandsnutzer
-- bekommen v3 beim nächsten neuen Plan (bestehende Pläne bleiben unverändert).
begin;

alter table user_profiles alter column generator_version set default 'v3';
update user_profiles set generator_version = 'v3' where generator_version is distinct from 'v3';

commit;
