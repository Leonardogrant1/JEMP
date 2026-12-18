import { describe, expect, it } from 'vitest'
import { PAGE_SIZE, selectAll } from '../select-all'

/** Tabelle mit n Zeilen hinter einer PostgREST-ähnlichen range-Abfrage. */
function table(n: number) {
  const rows = Array.from({ length: n }, (_, i) => ({ i }))
  const calls: Array<[number, number]> = []
  const page = async (from: number, to: number) => {
    calls.push([from, to])
    return { data: rows.slice(from, to + 1), error: null }
  }
  return { page, calls }
}

describe('selectAll', () => {
  it('lädt über das 1000er-Limit hinaus alle Zeilen (Prod: 1015 Ort-Zuordnungen)', async () => {
    const t = table(1015)
    const { data, error } = await selectAll(t.page)
    expect(error).toBeNull()
    expect(data).toHaveLength(1015)
    expect(data![1014]).toEqual({ i: 1014 })
    expect(t.calls).toEqual([[0, PAGE_SIZE - 1], [PAGE_SIZE, 2 * PAGE_SIZE - 1]])
  })

  it('genau eine volle Seite: eine leere Folgeseite beendet das Laden', async () => {
    const t = table(PAGE_SIZE)
    const { data } = await selectAll(t.page)
    expect(data).toHaveLength(PAGE_SIZE)
    expect(t.calls).toHaveLength(2)
  })

  it('kleine Tabelle: eine Abfrage', async () => {
    const t = table(3)
    const { data } = await selectAll(t.page)
    expect(data).toHaveLength(3)
    expect(t.calls).toHaveLength(1)
  })

  it('Fehler auf einer späteren Seite gibt keine Teilmenge zurück', async () => {
    let n = 0
    const { data, error } = await selectAll(async () => {
      n++
      return n === 1
        ? { data: Array.from({ length: PAGE_SIZE }, (_, i) => ({ i })), error: null }
        : { data: null, error: { message: 'timeout' } }
    })
    expect(data).toBeNull()
    expect(error).toEqual({ message: 'timeout' })
  })
})
