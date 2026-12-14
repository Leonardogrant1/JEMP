import { test } from 'node:test'
import assert from 'node:assert/strict'
import type OpenAI from 'openai'
import { mapSport, reconcile } from './extract'

// Test-Fixture: Auszug aus sports (ohne Fallback-Zeilen und 'other').
const SPORTS = [
  { slug: 'muay_thai', athletic_group: 'combat_striking' },
  { slug: 'bjj', athletic_group: 'combat_grappling' },
  { slug: 'basketball', athletic_group: 'jump_court' },
]

function mockOpenAI(content: string | null) {
  const paramsSeen: unknown[] = []
  const optionsSeen: unknown[] = []
  const client = {
    chat: { completions: { create: async (params: unknown, options?: unknown) => {
      paramsSeen.push(params); optionsSeen.push(options)
      return { choices: [{ message: { content } }] }
    } } },
  } as unknown as OpenAI
  return { client, paramsSeen, optionsSeen }
}

test('reconcile: gültiger Slug → Gruppe kommt vom Slug', () => {
  assert.deepEqual(
    reconcile({ sport_slug: 'muay_thai', athletic_group: 'general' }, SPORTS),
    { sport_slug: 'muay_thai', athletic_group: 'combat_striking' },
  )
})

test('reconcile: unbekannter Slug → Slug null, gültige Gruppe bleibt', () => {
  assert.deepEqual(
    reconcile({ sport_slug: 'xyz', athletic_group: 'jump_court' }, SPORTS),
    { sport_slug: null, athletic_group: 'jump_court' },
  )
})

test('reconcile: ungültige Gruppe → null', () => {
  assert.deepEqual(
    reconcile({ sport_slug: null, athletic_group: 'foo' }, SPORTS),
    { sport_slug: null, athletic_group: null },
  )
})

test('reconcile: Fallback-Slug und other nie als sport_slug', () => {
  assert.deepEqual(
    reconcile({ sport_slug: 'group_jump_court', athletic_group: 'jump_court' }, SPORTS),
    { sport_slug: null, athletic_group: 'jump_court' },
  )
  assert.deepEqual(
    reconcile({ sport_slug: 'other', athletic_group: 'general' }, SPORTS),
    { sport_slug: null, athletic_group: 'general' },
  )
})

test('reconcile: beides null bleibt null', () => {
  assert.deepEqual(
    reconcile({ sport_slug: null, athletic_group: null }, SPORTS),
    { sport_slug: null, athletic_group: null },
  )
})

test('mapSport: Schema, Modell, reasoning_effort, Signal, Ergebnis', async () => {
  const { client, paramsSeen, optionsSeen } = mockOpenAI(JSON.stringify({ sport_slug: 'bjj', athletic_group: 'combat_grappling' }))
  const signal = AbortSignal.timeout(1000)
  const r = await mapSport(client, 'BJJ', 'de', SPORTS, signal)
  assert.deepEqual(r, { sport_slug: 'bjj', athletic_group: 'combat_grappling' })
  const p = paramsSeen[0] as any
  assert.equal(p.model, 'gpt-5.4-mini')
  assert.equal(p.reasoning_effort, 'low')
  assert.equal(p.response_format.json_schema.strict, true)
  const props = p.response_format.json_schema.schema.properties
  assert.deepEqual(props.sport_slug.enum, ['muay_thai', 'bjj', 'basketball', null])
  assert.equal(props.athletic_group.enum.length, 8)
  assert.equal((optionsSeen[0] as any).signal, signal)
})

test('mapSport: leere Modellantwort wirft', async () => {
  const { client } = mockOpenAI(null)
  await assert.rejects(() => mapSport(client, 'x', 'en', SPORTS))
})
