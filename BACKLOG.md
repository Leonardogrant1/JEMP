# Backlog

Auffälligkeiten aus dem Generator-Umbau (Stand 03.12.2026). Eine Zeile pro Punkt, nichts davon ist gebaut.

- Tausch in der App (jemp-api swap-pool) kennt die neuen Regeln nicht: `exercises.family`, für schwere Slots reservierte Übungen, überwindende Isometrie nur an Position 1.
- Lasten in Warm-up, Cooldown, Plyo, Sprint und Conditioning kommen weiter vom Modell; der Code setzt sie nur in Kraft-, Accessory-, Optional- und Core-Blöcken.
- Band-Übungen bekommen ein kg-Feld und ein „letztes Gewicht", obwohl sich ein Band nicht in kg angeben lässt.
- Umrechnung des letzten Gewichts nimmt an, dass der geloggte Satz ans Limit ging; liegt er in der Spanne, bleibt das Gewicht unverändert — an der Spannengrenze springt der Wert.
- 1RM aus dem Assessment: genommen wird der jüngste Eintrag, nicht der höchste.
- Mid-Thigh Pull kommt in Sessions unter 75 min nicht mehr vor (er belegt den Platz der leichten Ergänzung).
- Eine zweite Übung desselben Musters wird leicht dosiert, behält in der Zeile aber `pattern_emphasis = heavy`.
- Haltungs-Varianten (Cable Chop / Half-Kneeling KB Chops) zählen über die Woche als verschiedene Übungen, nur innerhalb eines Blocks als dieselbe.
- 5 Tage à 75 min: der Accessory-Pool ist am fünften Tag verbraucht, eine Übung wiederholt sich.
- Katalog-Drift: 10 Übungen gibt es nur in der Dev-/Prod-Datenbank (z. B. `sumo_squat`, `sl_romanian_deadlift`), 4 nur aus den Migrationen (z. B. `sumo_squat_body_weight`, `hang_power_clean`).
- Lokale Tabelle `supabase_migrations.schema_migrations` endet bei 20261201100900; die späteren Migrationen wurden per psql eingespielt und sind dort nicht verzeichnet.
- `database.types.ts` ist nicht neu generiert: von den neuen Spalten ist nur `resolved_load` von Hand ergänzt.
- Wurzel-Typprüfung der App meldet Altfehler in `i18n/index.ts` (initImmediate) und `components/ui/icon-symbol.tsx`.
- Kontroll-Lauf 75 min (Testuser): Donnerstag (Plyo + Unterkörper-Kraft) hat im Warm-up keine High Knees/Carioca, letzte Übung ist `banded_hip_flexor_march` — prüfen, ob das als Aktivierung zählt.
- Kontroll-Lauf 75 min (Testuser): `copenhagen_hip_adduction` steht Montag und Samstag, `dumbbell_single_leg_calf_raise` Donnerstag und Samstag im Accessory — ohne Hinweis im Log, dass der Pool verbraucht war.
- `chin_up` hat im Katalog `weight_belt` als Equipment eingetragen (neben `pull_up_bar`) — vermutlich falsch, die Übung fällt dadurch für User ohne Gürtel raus.
