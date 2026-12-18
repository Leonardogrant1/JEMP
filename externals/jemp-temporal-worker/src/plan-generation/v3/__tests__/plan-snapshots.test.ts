// Snapshot-Tests der 22 Review-Profile (18.12.): Jede Änderung am Generator, die
// einen Plan verändert, lässt den Test fehlschlagen; der Diff zeigt Profil, Woche,
// Tag und Übung. Gewollte Änderungen bewusst annehmen: `npx vitest run -u`.
// Die DB-Antworten stehen eingefroren in fixtures/v3-plans.fixture.json — nach
// bewussten Datenänderungen neu exportieren (supabase/test-scripts/export-v3-snapshot-fixture.ts).
import { existsSync, readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { prepareGenerationV3, type PlanGenerationInputV3 } from '../prepare-v3'
import { replayClient, type Recording } from './snapshot/recorded-client'
import { planSignature } from './snapshot/signature'

const FIXTURE = join(__dirname, 'fixtures', 'v3-plans.fixture.json')
type Fixture = { profiles: Array<{ id: string; input: PlanGenerationInputV3 }>; responses: Recording }
const fixture: Fixture | null = existsSync(FIXTURE) ? JSON.parse(readFileSync(FIXTURE, 'utf8')) : null

describe.skipIf(!fixture)('v3-Pläne (Snapshot der Review-Profile)', () => {
  beforeAll(() => { vi.spyOn(console, 'log').mockImplementation(() => {}) })
  afterAll(() => { vi.restoreAllMocks() })

  for (const profile of fixture?.profiles ?? []) {
    it(profile.id, async () => {
      const supabase = replayClient<SupabaseClient>(fixture!.responses)
      const prep = await prepareGenerationV3(profile.input, supabase)
      await expect(planSignature(prep.prebuiltSessions as any)).toMatchFileSnapshot(join(__dirname, '__snapshots__', 'plans', `${profile.id}.txt`))
    })
  }
})
