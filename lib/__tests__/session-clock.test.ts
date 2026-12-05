import { durationMinutes, elapsedSeconds, pausedSeconds } from '@/lib/session-clock';

const T0 = '2026-12-01T10:00:00.000Z';
const at = (minutes: number) => new Date(T0).getTime() + minutes * 60_000;
const iso = (minutes: number) => new Date(at(minutes)).toISOString();

describe('pausedSeconds', () => {
    it('ohne Pause: 0', () => {
        expect(pausedSeconds({ pausedMs: 0, pausedAt: null }, at(10))).toBe(0);
    });
    it('zählt abgeschlossene Pausen und die gerade laufende zusammen', () => {
        expect(pausedSeconds({ pausedMs: 90_000, pausedAt: null }, at(10))).toBe(90);
        expect(pausedSeconds({ pausedMs: 90_000, pausedAt: iso(8) }, at(10))).toBe(210);
    });
});

describe('elapsedSeconds', () => {
    it('ohne Start: 0', () => {
        expect(elapsedSeconds(null, { pausedMs: 0, pausedAt: null }, at(10))).toBe(0);
    });
    it('zieht pausierte Zeit ab', () => {
        expect(elapsedSeconds(T0, { pausedMs: 120_000, pausedAt: null }, at(10))).toBe(480);
    });
    it('steht während einer Pause still', () => {
        const clock = { pausedMs: 0, pausedAt: iso(4) };
        expect(elapsedSeconds(T0, clock, at(5))).toBe(240);
        expect(elapsedSeconds(T0, clock, at(9))).toBe(240);
    });
    it('wird nie negativ', () => {
        expect(elapsedSeconds(T0, { pausedMs: 3_600_000, pausedAt: null }, at(10))).toBe(0);
    });
});

describe('durationMinutes', () => {
    it('Start bis Ende minus Pause', () => {
        expect(durationMinutes(T0, iso(60), 600)).toBe(50);
        expect(durationMinutes(T0, iso(60), 0)).toBe(60);
    });
    it('null ohne Start oder Ende, nie negativ', () => {
        expect(durationMinutes(null, iso(60), 0)).toBeNull();
        expect(durationMinutes(T0, null, 0)).toBeNull();
        expect(durationMinutes(T0, iso(5), 900)).toBe(0);
    });
});
