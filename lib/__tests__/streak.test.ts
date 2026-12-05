import { computeStreak, streakWeek } from '@/lib/streak';

type S = { scheduled_at: string | null; status: string };
const s = (date: string, status = 'completed'): S => ({ scheduled_at: `${date}T00:00:00+00:00`, status });
// Dienstag, 1. Dezember 2026
const NOW = new Date('2026-12-01T15:00:00Z');

describe('computeStreak', () => {
    it('zählt abgeschlossene Trainingstage rückwärts; Ruhetage unterbrechen nicht', () => {
        expect(computeStreak([s('2026-12-01'), s('2026-11-29'), s('2026-11-26')], NOW)).toBe(3);
    });
    it('ein verpasster Trainingstag beendet die Serie', () => {
        expect(computeStreak([s('2026-12-01'), s('2026-11-29', 'scheduled'), s('2026-11-26')], NOW)).toBe(1);
    });
    it('heute noch offen: die Serie bleibt stehen', () => {
        expect(computeStreak([s('2026-12-01', 'scheduled'), s('2026-11-29')], NOW)).toBe(1);
    });
    it('ohne Sessions: 0', () => {
        expect(computeStreak([], NOW)).toBe(0);
    });
});

describe('streakWeek', () => {
    it('liefert Montag bis Sonntag der laufenden Woche mit Zustand je Tag', () => {
        const week = streakWeek([
            s('2026-11-30'),              // Mo erledigt
            s('2026-12-01'),              // Di (heute) erledigt
            s('2026-12-03', 'scheduled'), // Do geplant
            s('2026-11-27'),              // Vorwoche — zählt nicht
        ], NOW);
        expect(week.map(d => d.date)).toEqual([
            '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06',
        ]);
        expect(week.map(d => d.state)).toEqual(['done', 'done', 'rest', 'planned', 'rest', 'rest', 'rest']);
        expect(week.map(d => d.isToday)).toEqual([false, true, false, false, false, false, false]);
    });
    it('vergangener, nicht abgeschlossener Trainingstag ist verpasst; heute offen bleibt geplant', () => {
        const week = streakWeek([s('2026-11-30', 'scheduled'), s('2026-12-01', 'in_progress')], NOW);
        expect(week[0].state).toBe('missed');
        expect(week[1].state).toBe('planned');
    });
    it('Sonntag gehört zur Woche, die am Montag davor begann', () => {
        const week = streakWeek([], new Date('2026-12-06T10:00:00Z'));
        expect(week[0].date).toBe('2026-11-30');
        expect(week[6]).toMatchObject({ date: '2026-12-06', isToday: true });
    });
});
