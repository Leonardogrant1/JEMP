import { describe, it, expect, vi } from 'vitest'

vi.mock('src/utils/supabase', () => ({ getSupabaseClient: () => ({}) }))

import { getScheduledDates, getScheduledDatesForWeek } from '../save-plan'

// Mittwoch, 16.12.2026: aktuelle Woche ab Mo 14.12., Planstart Mo 21.12.
const TODAY_DOW = 3
const currentMonday = new Date(Date.UTC(2026, 11, 14))
const nextMonday = new Date(Date.UTC(2026, 11, 21))
const iso = (dates: Date[]) => dates.map((d) => d.toISOString().split('T')[0])

describe('getScheduledDatesForWeek (v3, Wochen-Vorlagen)', () => {
  it('Mittwoch, Vorlage Mo Woche 1 → nur nextMonday', () => {
    expect(iso(getScheduledDatesForWeek(1, 1, TODAY_DOW, currentMonday, nextMonday))).toEqual(['2026-12-21'])
  })

  it('Vorlage Fr Woche 1 → Freitag dieser Woche und Freitag nach nextMonday', () => {
    expect(iso(getScheduledDatesForWeek(5, 1, TODAY_DOW, currentMonday, nextMonday))).toEqual(['2026-12-18', '2026-12-25'])
  })

  it('Vorlage Fr Woche 4 → nextMonday + 21 + 4 Tage', () => {
    expect(iso(getScheduledDatesForWeek(5, 4, TODAY_DOW, currentMonday, nextMonday))).toEqual(['2027-01-15'])
  })

  it('Wochen 2 und 3 → je ein Termin nextMonday + (w−1)·7', () => {
    expect(iso(getScheduledDatesForWeek(3, 2, TODAY_DOW, currentMonday, nextMonday))).toEqual(['2026-12-30'])
    expect(iso(getScheduledDatesForWeek(3, 3, TODAY_DOW, currentMonday, nextMonday))).toEqual(['2027-01-06'])
  })

  it('Altpfad ohne week_index: getScheduledDates unverändert, 5 Termine', () => {
    expect(iso(getScheduledDates(5, TODAY_DOW, currentMonday, nextMonday))).toEqual([
      '2026-12-18', '2026-12-25', '2027-01-01', '2027-01-08', '2027-01-15',
    ])
  })

  it('Summe über die Wochen 1–4 = Termine des Altpfads (alle Wochentage)', () => {
    for (let dow = 1; dow <= 7; dow++) {
      const v3 = ([1, 2, 3, 4] as const).flatMap((w) => getScheduledDatesForWeek(dow, w, TODAY_DOW, currentMonday, nextMonday))
      expect(iso(v3)).toEqual(iso(getScheduledDates(dow, TODAY_DOW, currentMonday, nextMonday)))
    }
  })
})
