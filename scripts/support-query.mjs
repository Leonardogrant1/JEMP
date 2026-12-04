// Read-only Support-Abfrage gegen Prod/Staging (gleiches Muster wie pull-exercises-from-prod.mjs).
// Usage: node scripts/support-query.mjs "<sql>" [staging|prod]
import { execFileSync } from 'child_process'

const TARGETS = { staging: 'thagwhvfqybuoghpriyb', prod: 'laciueqbsljlmzqcdtpr' }
const PROD = TARGETS[process.argv[3] ?? 'prod']
if (!PROD) throw new Error('env muss staging oder prod sein')
const token = Buffer.from(
  execFileSync('security', ['find-generic-password', '-s', 'Supabase CLI', '-w'], { encoding: 'utf8' })
    .trim().replace(/^go-keyring-base64:/, ''), 'base64').toString('utf8')

const sql = process.argv[2]
if (!sql) throw new Error('usage: node scripts/support-query.mjs "<sql>"')
if (!/^\s*(select|with)\b/i.test(sql)) throw new Error('read-only: nur SELECT/WITH erlaubt')

const res = await fetch(`https://api.supabase.com/v1/projects/${PROD}/database/query`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ query: sql }),
})
if (!res.ok) throw new Error(`prod query: HTTP ${res.status} ${await res.text()}`)
console.log(JSON.stringify(await res.json(), null, 1))
