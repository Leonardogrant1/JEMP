import { describe, expect, it } from 'vitest'
import { v3SportFields } from '../prepare-plan-generation'

describe('v3SportFields', () => {
  it('ohne sport_id: keine Abfrage, Gruppe und Sport null (Prioritäten fallen auf general/1)', async () => {
    let called = false
    const load = async () => { called = true; return { data: null, error: null } }
    expect(await v3SportFields(null, load)).toEqual({ athletic_group: null, sport_id: null })
    expect(await v3SportFields(undefined, load)).toEqual({ athletic_group: null, sport_id: null })
    expect(called).toBe(false)
  })

  it('mit sport_id: Gruppe und ID aus der Abfrage', async () => {
    const load = async (id: string) => ({ data: { id, athletic_group: 'combat' }, error: null })
    expect(await v3SportFields('s-1', load)).toEqual({ athletic_group: 'combat', sport_id: 's-1' })
  })

  it('Sport nicht gefunden → null, Ladefehler → wirft', async () => {
    expect(await v3SportFields('s-1', async () => ({ data: null, error: null }))).toEqual({ athletic_group: null, sport_id: null })
    await expect(v3SportFields('s-1', async () => ({ data: null, error: { message: 'kaputt' } }))).rejects.toThrow('kaputt')
  })
})
