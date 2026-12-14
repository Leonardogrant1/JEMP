// Neuberechnung gespeicherter Assessment-Scores nach der Norm-Kalibrierung + Test-Aufräumen
// vom 14.12. (lib/score-recompute.ts plant, dieses Skript liest und schreibt).
//
// Was passiert:
//   1. Alle abgeschlossenen, bewerteten metric_entries laden (inkl. Profil)
//   2. Scores der Tests mit geänderter Formel neu rechnen (Alter am Testtag,
//      Gewicht/Größe = heutiges Profil — andere Werte sind nicht gespeichert)
//   3. Kategorie-Level der betroffenen User/Kategorien neu mitteln
//      (letzter Score pro aktivem Assessment, wie use-complete-assessment) —
//      betroffen = geänderte Scores oder Ergebnisse in ausgemusterten Tests
//   4. Heutigen Verlaufspunkt per fn_take_user_category_level_snapshot setzen
// Idempotent: ein zweiter Lauf findet nichts mehr.
//
// Safety: ohne --apply nur Bericht. prod schreibt nur nach getipptem 'prod'.
//
// Usage: npx -y tsx scripts/recompute-assessment-scores.ts <local|staging|prod> [--apply]

import { execFileSync } from 'child_process';
import { createInterface } from 'readline';
import { planLevelChanges, planScoreChanges, RECOMPUTED_SLUGS, type ScoreRow } from '../lib/score-recompute';

const TARGETS: Record<string, string | null> = { local: null, staging: 'thagwhvfqybuoghpriyb', prod: 'laciueqbsljlmzqcdtpr' };
const LOCAL_DB = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const CHUNK = 500;

const envArg = process.argv[2];
const apply = process.argv.includes('--apply');
if (!envArg || !(envArg in TARGETS)) {
    console.error('Usage: npx -y tsx scripts/recompute-assessment-scores.ts <local|staging|prod> [--apply]');
    process.exit(1);
}
const projectRef = TARGETS[envArg];

let accessToken: string | null = null;
function token(): string {
    if (!accessToken) {
        accessToken = Buffer.from(
            execFileSync('security', ['find-generic-password', '-s', 'Supabase CLI', '-w'], { encoding: 'utf8' })
                .trim().replace(/^go-keyring-base64:/, ''), 'base64').toString('utf8');
    }
    return accessToken;
}

/** SQL ausführen, Zeilen als JSON zurück (lokal per psql, remote per Management-API). */
async function query<T = Record<string, unknown>>(sql: string): Promise<T[]> {
    if (!projectRef) {
        const out = execFileSync('psql', [LOCAL_DB, '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-c',
            `select coalesce(json_agg(t), '[]'::json) from (${sql}) t`], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
        return JSON.parse(out.trim() || '[]');
    }
    const res = await fetch(`https://api.supabase.com/v1/projects/${projectRef}/database/query`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: sql }),
    });
    if (!res.ok) throw new Error(`query: HTTP ${res.status} ${await res.text()}`);
    return res.json() as Promise<T[]>;
}

/** Schreibendes SQL (kein Ergebnis nötig). */
async function exec(sql: string): Promise<void> {
    if (!projectRef) {
        execFileSync('psql', [LOCAL_DB, '-v', 'ON_ERROR_STOP=1', '-q', '-c', sql], { encoding: 'utf8' });
        return;
    }
    await query(sql);
}

const ROWS_SQL = `
select me.id as "entryId", me.user_id as "userId", a.category_id as "categoryId", a.id as "assessmentId",
       a.slug, a.is_active as "assessmentActive", me.value::float8 as value, me.score::int as "oldScore", me.source_type as "sourceType",
       ua.completed_at as "completedAt", rst.value::float8 as "rstMeanTime",
       p.gender, p.weight_in_kg::float8 as "weightKg", p.height_in_cm::float8 as "heightCm", p.birth_date as "birthDate"
from metric_entries me
join user_assessments ua on ua.id = me.user_assessment_id
join assessments a on a.id = ua.assessment_id
join user_profiles p on p.id = me.user_id
left join lateral (
    select m2.value from metric_entries m2 join metrics mt on mt.id = m2.metric_id
    where m2.user_assessment_id = ua.id and mt.slug = 'rst_mean_time' limit 1
) rst on true
where me.score is not null
  and me.source_type in ('assessment', 'derived')
  and ua.status = 'completed' and ua.completed_at is not null`;

const uuid = (v: string) => `'${v.replace(/'/g, "''")}'::uuid`;

function summarize(changes: { slug: string; oldScore: number; newScore: number }[]) {
    const bySlug = new Map<string, number[]>();
    for (const c of changes) bySlug.set(c.slug, [...(bySlug.get(c.slug) ?? []), c.newScore - c.oldScore]);
    return [...bySlug.entries()].sort().map(([slug, deltas]) => ({
        slug,
        count: deltas.length,
        avgDelta: Math.round((deltas.reduce((a, b) => a + b, 0) / deltas.length) * 10) / 10,
        min: Math.min(...deltas),
        max: Math.max(...deltas),
    }));
}

async function confirm(question: string): Promise<string> {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    return new Promise((resolve) => rl.question(question, (a) => { rl.close(); resolve(a.trim()); }));
}

async function main() {
    console.log(`\nZiel: ${envArg}${projectRef ? ` (${projectRef})` : ''} — ${apply ? 'APPLY' : 'Probelauf (nur Bericht)'}\n`);

    const rows = await query<ScoreRow>(ROWS_SQL);
    const levelsRaw = await query<{ user_id: string; category_id: string; level_score: number }>(
        'select user_id, category_id, level_score from user_category_levels');
    const currentLevels = new Map(levelsRaw.map((l) => [`${l.user_id}|${l.category_id}`, l.level_score]));

    const relevant = rows.filter((r) => RECOMPUTED_SLUGS.has(r.slug));
    const { changes, skipped } = planScoreChanges(rows);
    const levelChanges = planLevelChanges(rows, changes, currentLevels);
    const users = new Set(levelChanges.map((l) => l.userId));

    console.log(`Bewertete Ergebnisse gesamt: ${rows.length}, davon mit geänderter Formel: ${relevant.length}`);
    console.log(`Score ändert sich bei: ${changes.length} (übersprungen, Profil/RST unvollständig: ${skipped.length})`);
    console.table(summarize(changes));
    const levelDeltas = levelChanges.map((l) => l.newLevel - (l.oldLevel ?? l.newLevel));
    console.log(`Kategorie-Level ändern sich bei ${levelChanges.length} (User/Kategorie), ${users.size} User`);
    if (levelDeltas.length > 0) {
        console.log(`  Level-Delta: Ø ${(levelDeltas.reduce((a, b) => a + b, 0) / levelDeltas.length).toFixed(1)}, min ${Math.min(...levelDeltas)}, max ${Math.max(...levelDeltas)}`);
    }
    console.log('\nBeispiele:');
    console.table(changes.slice(0, 10));

    if (!apply) { console.log('\nProbelauf — nichts geschrieben. Mit --apply ausführen.'); return; }
    if (changes.length === 0) { console.log('Nichts zu tun.'); return; }
    if (envArg === 'prod') {
        if ((await confirm("\nAuf PROD schreiben? Zum Bestätigen 'prod' tippen: ")) !== 'prod') { console.log('Abgebrochen.'); return; }
    } else if ((await confirm(`\nAuf ${envArg} schreiben? [y/N] `)).toLowerCase() !== 'y') {
        console.log('Abgebrochen.'); return;
    }

    for (let i = 0; i < changes.length; i += CHUNK) {
        const values = changes.slice(i, i + CHUNK).map((c) => `(${uuid(c.entryId)}, ${c.newScore})`).join(',');
        await exec(`update metric_entries me set score = v.score from (values ${values}) v(id, score) where me.id = v.id`);
        console.log(`  Scores ${Math.min(i + CHUNK, changes.length)}/${changes.length}`);
    }
    for (let i = 0; i < levelChanges.length; i += CHUNK) {
        const values = levelChanges.slice(i, i + CHUNK)
            .map((l) => `(${uuid(l.userId)}, ${uuid(l.categoryId)}, ${l.newLevel})`).join(',');
        // Bestehende Zeilen: nur level_score (source/measured_at bleiben); fehlende: wie die App als 'measured'
        await exec(`insert into user_category_levels (user_id, category_id, level_score, source, measured_at)
            select v.uid, v.cid, v.level, 'measured', now() from (values ${values}) v(uid, cid, level)
            on conflict (user_id, category_id) do update set level_score = excluded.level_score`);
        console.log(`  Level ${Math.min(i + CHUNK, levelChanges.length)}/${levelChanges.length}`);
    }
    const userList = [...users];
    for (let i = 0; i < userList.length; i += CHUNK) {
        const ids = userList.slice(i, i + CHUNK).map(uuid).join(',');
        await exec(`select fn_take_user_category_level_snapshot(u) from unnest(array[${ids}]) u`);
    }
    console.log(`  Verlaufspunkte für ${userList.length} User gesetzt.`);

    const { changes: left } = planScoreChanges(await query<ScoreRow>(ROWS_SQL));
    console.log(`\nKontrolle: verbleibende Abweichungen ${left.length} (erwartet 0).`);
}

main().catch((err) => { console.error(err); process.exit(1); });
