-- Schalter pro Übung (Leonardo 15.12.): is_live = false nimmt eine Übung aus Generator und Swap,
-- ohne sie zu löschen (Historie, laufende Pläne und Detailansicht bleiben). Bisher wurde über
-- das Löschen der exercise_blocks „ausgemustert" — das greift im v2-Generator nicht: ohne Tags
-- gilt eine Übung dort als überall erlaubt. Deploy-Reihenfolge: erst diese Migration, dann
-- Worker + API (die filtern auf die Spalte).

begin;
set local lock_timeout = '5s';

alter table exercises add column if not exists is_live boolean not null default true;
comment on column exercises.is_live is 'false = Übung ist abgeschaltet: kein Generator, kein Swap. Historie bleibt.';

-- Bereits per Tag-Löschung „ausgemustert", jetzt wirklich aus
update exercises set is_live = false, updated_at = now()
where slug in ('yoga_sun_salutation', 'prowler_push_sprint');

commit;
