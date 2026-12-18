// Snapshot-Tests v3 (18.12.): Supabase-Antworten einmal aufzeichnen, im Test
// abspielen — der Generator läuft so ohne Datenbank und deterministisch.
// Schlüssel = Kette der Aufrufe (from/select/eq/rpc …) mit Argumenten; Zeitstempel
// (z. B. „Sprint-Messung der letzten 90 Tage“) werden neutralisiert.

export type RecordedResponse = { data: unknown; error: unknown; count: number | null }
export type Recording = Record<string, RecordedResponse>

type Call = [string, unknown[]]

const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/

export function callKey(calls: Call[]): string {
  return JSON.stringify(calls, (_k, v) => (typeof v === 'string' && ISO_TIMESTAMP.test(v) ? '<timestamp>' : v))
}

/** Aufzeichnender Client: reicht alles an `real` durch und merkt sich jede Antwort. */
export function recordingClient<T extends object>(real: T, out: Recording): T {
  const wrap = (target: any, calls: Call[]): any => new Proxy(target, {
    get(t, prop) {
      if (prop === 'then') {
        return (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
          Promise.resolve(t).then((res: any) => {
            out[callKey(calls)] = { data: res?.data ?? null, error: res?.error ?? null, count: res?.count ?? null }
            return res
          }).then(resolve, reject)
      }
      const value = t[prop]
      if (typeof value !== 'function') return value
      return (...args: unknown[]) => wrap(value.apply(t, args), [...calls, [String(prop), args]])
    },
  })
  return wrap(real, [])
}

/** Abspielender Client: liefert die aufgezeichnete Antwort; eine unbekannte Abfrage ist ein Fehler. */
export function replayClient<T>(recording: Recording): T {
  const wrap = (calls: Call[]): any => new Proxy(function () {}, {
    get(_t, prop) {
      if (prop === 'then') {
        const key = callKey(calls)
        const hit = recording[key]
        return (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
          (hit ? Promise.resolve(hit) : Promise.reject(new Error(`Snapshot-Fixture: Abfrage fehlt — ${key.slice(0, 200)}`))).then(resolve, reject)
      }
      return (...args: unknown[]) => wrap([...calls, [String(prop), args]])
    },
  })
  return wrap([]) as T
}
