import { computePlanDates, scheduledDatesByTemplate } from '@/lib/plan-schedule';

// Mittwoch, 16.12.2026 → Restwoche ab Mittwoch, Planstart Montag 21.12.
const dates = computePlanDates(new Date(Date.UTC(2026, 11, 16, 10)));
const day = (d: Date) => d.toISOString().slice(0, 10);

describe('computePlanDates', () => {
    it('Montage und Ende wie save-plan', () => {
        expect(dates.todayDow).toBe(3);
        expect(day(dates.currentMonday)).toBe('2026-12-14');
        expect(day(dates.nextMonday)).toBe('2026-12-21');
        expect(day(dates.endDate)).toBe('2027-01-17');
    });
});

describe('scheduledDatesByTemplate (Creator-Reset, Final-Review I3)', () => {
    it('v3: jede Wochen-Vorlage nur auf ihrem Termin, W1 auch in der Restwoche', () => {
        const templates = [1, 2, 3, 4].map((w) => ({ id: `do${w}`, day_of_week: 4, week_index: w }));
        const out = scheduledDatesByTemplate(templates, dates).map(({ template, date }) => `${template.id}@${day(date)}`);
        expect(out).toEqual(['do1@2026-12-17', 'do1@2026-12-24', 'do2@2026-12-31', 'do3@2027-01-07', 'do4@2027-01-14']);
    });

    it('v3: ein Termin pro Tag, nie vier Sessions am selben Datum', () => {
        const templates = [1, 2, 3, 4].flatMap((w) => [
            { id: `mo${w}`, day_of_week: 1, week_index: w },
            { id: `fr${w}`, day_of_week: 5, week_index: w },
        ]);
        const out = scheduledDatesByTemplate(templates, dates).map(({ date }) => day(date));
        expect(new Set(out).size).toBe(out.length);
        // Montag liegt vor heute (Mittwoch) → keine Restwoche; Freitag schon
        expect(out.length).toBe(4 + 5);
    });

    it('v2/Altplan (nur Woche 1 bzw. ohne week_index): eine Vorlage trägt Restwoche + 4 Wochen', () => {
        const out = scheduledDatesByTemplate([{ id: 'do', day_of_week: 4, week_index: 1 }, { id: 'mo', day_of_week: 1, week_index: null }], dates)
            .map(({ template, date }) => `${template.id}@${day(date)}`);
        expect(out).toEqual([
            'do@2026-12-17', 'do@2026-12-24', 'do@2026-12-31', 'do@2027-01-07', 'do@2027-01-14',
            'mo@2026-12-21', 'mo@2026-12-28', 'mo@2027-01-04', 'mo@2027-01-11',
        ]);
    });
});
