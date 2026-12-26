import assert from 'node:assert/strict'
import { test } from 'node:test'
import { serviceClient } from './service-client'

test('serviceClient liefert immer denselben Client und startet keinen Login-Timer', async () => {
  process.env.SUPABASE_URL = 'http://127.0.0.1:1'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test'
  const first = serviceClient()
  assert.equal(serviceClient(), first)
  await new Promise((r) => setTimeout(r, 50))
  assert.equal((first.auth as any).autoRefreshTicker ?? null, null)
})
