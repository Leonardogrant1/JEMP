import { templatesForWeek, weekIndexFor } from '@/lib/plan-week-index';

const day = (s: string) => {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d, 12);
};

describe('weekIndexFor', () => {
    const start = '2026-12-16'; // Mittwoch
    it('Restwoche und die Woche danach sind Woche 1', () => {
        expect(weekIndexFor(day('2026-12-16'), start)).toBe(1);
        expect(weekIndexFor(day('2026-12-20'), start)).toBe(1);
        expect(weekIndexFor(day('2026-12-21'), start)).toBe(1);
        expect(weekIndexFor(day('2026-12-27'), start)).toBe(1);
    });
    it('danach je Montag eine Woche weiter, begrenzt auf 4', () => {
        expect(weekIndexFor(day('2026-12-28'), start)).toBe(2);
        expect(weekIndexFor(day('2027-01-04'), start)).toBe(3);
        expect(weekIndexFor(day('2027-01-11'), start)).toBe(4);
        expect(weekIndexFor(day('2027-01-20'), start)).toBe(4);
    });
    it('vor dem Planstart → 1', () => {
        expect(weekIndexFor(day('2026-12-01'), start)).toBe(1);
    });
    it('Planstart am Montag: dessen Woche ist Restwoche, Woche 2 erst zwei Montage später', () => {
        expect(weekIndexFor(day('2026-12-14'), '2026-12-14')).toBe(1);
        expect(weekIndexFor(day('2026-12-21'), '2026-12-14')).toBe(1);
        expect(weekIndexFor(day('2026-12-28'), '2026-12-14')).toBe(2);
    });
});

describe('templatesForWeek', () => {
    const t = (id: string, week_index: number | null) => ({ id, week_index });
    it('Altplan nur mit Woche 1 → Woche-1-Vorlagen auch für Woche 3', () => {
        const templates = [t('a', 1), t('b', 1)];
        expect(templatesForWeek(templates, 3).map((x) => x.id)).toEqual(['a', 'b']);
    });
    it('Altplan ohne week_index → alle', () => {
        const templates = [t('a', null), t('b', null)];
        expect(templatesForWeek(templates, 2).map((x) => x.id)).toEqual(['a', 'b']);
    });
    it('gemischt 1–4, Woche 2 → nur Woche 2', () => {
        const templates = [t('a1', 1), t('a2', 2), t('b2', 2), t('a3', 3), t('a4', 4)];
        expect(templatesForWeek(templates, 2).map((x) => x.id)).toEqual(['a2', 'b2']);
    });
});
