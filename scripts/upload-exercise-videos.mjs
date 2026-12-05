// Lädt fertige Explainer-Videos in den LOKALEN exercises-Bucket und setzt
// exercises.video_storage_path — Gegenstück zum Admin-Tool-Upload, damit die
// Videos anschließend per `exercises:push` nach Staging/Prod wandern.
//
// Pfad-Konvention wie im Admin-Tool: videos/<exercise_id>-<timestamp>.mp4
// Komprimierung passiert VOR diesem Script (web/lib/transcode-video.ts macht
// es im Browser: H.264, Kurzseite ≤1080, ~2,5 Mbit/s). Hier nur noch die
// Limit-Prüfung, damit nichts hochgeht, was der Remote-Storage später ablehnt.
//
// Usage: node scripts/upload-exercise-videos.mjs <slug> [<slug> ...]

import { execFileSync } from 'child_process'
import { readFileSync, statSync } from 'fs'
import { homedir } from 'os'
import { join } from 'path'

const DB_CONTAINER = 'supabase_db_jemp'
const VIDEO_DIR = join(homedir(), 'content/jemp-exercises/explainer-videos')
const REMOTE_UPLOAD_LIMIT_BYTES = 50 * 1024 * 1024

const psql = (sql) =>
  execFileSync('docker', ['exec', DB_CONTAINER, 'psql', '-U', 'postgres', '-d', 'postgres',
    '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-c', sql], { encoding: 'utf8' }).trim()

// `supabase status` schreibt vor dem JSON noch Hinweiszeilen auf stdout.
const statusOut = execFileSync('npx', ['-y', 'supabase', 'status', '-o', 'json'],
  { encoding: 'utf8', cwd: process.cwd() })
const status = JSON.parse(statusOut.slice(statusOut.indexOf('{'), statusOut.lastIndexOf('}') + 1))
const { API_URL, SERVICE_ROLE_KEY } = status

const slugs = process.argv.slice(2)
if (!slugs.length) throw new Error('usage: node scripts/upload-exercise-videos.mjs <slug> ...')

for (const slug of slugs) {
  const file = join(VIDEO_DIR, `${slug}.mp4`)
  const size = statSync(file).size
  if (size > REMOTE_UPLOAD_LIMIT_BYTES) {
    throw new Error(`${slug}: ${Math.round(size / 1024 / 1024)} MB über dem 50-MB-Remote-Limit — erst komprimieren`)
  }
  const id = psql(`select id from exercises where slug = '${slug}'`)
  if (!id) throw new Error(`${slug}: keine Übung mit diesem Slug in der lokalen DB`)

  const path = `videos/${id}-${Date.now()}.mp4`
  const res = await fetch(`${API_URL}/storage/v1/object/exercises/${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      'Content-Type': 'video/mp4',
      'x-upsert': 'true',
    },
    body: readFileSync(file),
  })
  if (!res.ok) throw new Error(`${slug}: upload HTTP ${res.status} ${await res.text()}`)

  const old = psql(`select coalesce(video_storage_path, '') from exercises where id = '${id}'`)
  psql(`update exercises set video_storage_path = '${path}' where id = '${id}'`)
  // Alte Datei erst nach erfolgreichem Update entfernen, sonst steht die App
  // bei einem Abbruch auf einem toten Pfad.
  if (old && old !== path) {
    await fetch(`${API_URL}/storage/v1/object/exercises/${old}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${SERVICE_ROLE_KEY}` },
    })
  }
  console.log(`${slug}: ${(size / 1024 / 1024).toFixed(1)} MB → ${path}${old ? ` (ersetzt ${old})` : ''}`)
}
