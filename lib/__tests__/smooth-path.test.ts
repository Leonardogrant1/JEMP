import { bucketPoints, smoothLinePath } from '@/lib/smooth-path';

// Kontrollpunkte (y-Werte der C-Segmente) aus dem Pfad lesen
function controlYs(d: string): number[] {
    return [...d.matchAll(/C ([^,]+), ([^,]+), ([^ ]+) ([^ ]+)/g)].flatMap((m) => [
        Number(m[1].split(' ')[1]),
        Number(m[2].split(' ')[1]),
    ]);
}

describe('smoothLinePath', () => {
    it('passes through every point', () => {
        const pts = [{ x: 0, y: 50 }, { x: 10, y: 40 }, { x: 20, y: 20 }, { x: 30, y: 25 }];
        const d = smoothLinePath(pts);
        expect(d.startsWith('M 0 50')).toBe(true);
        for (const p of pts.slice(1)) expect(d).toContain(`${p.x} ${p.y}`);
    });

    it('a steady rise has no flat kink at the middle points', () => {
        const d = smoothLinePath([{ x: 0, y: 30 }, { x: 10, y: 20 }, { x: 20, y: 10 }]);
        // Tangente in der Mitte = Steigung der Geraden → Kontrollpunkte liegen auf der Linie
        const [, c2, c3] = controlYs(d);
        expect(c2).toBeCloseTo(20 + 10 / 3);
        expect(c3).toBeCloseTo(20 - 10 / 3);
    });

    it('never overshoots the data range (plateau stays flat, peak is not exceeded)', () => {
        const pts = [{ x: 0, y: 80 }, { x: 10, y: 80 }, { x: 20, y: 10 }, { x: 30, y: 10 }, { x: 40, y: 50 }];
        const ys = controlYs(smoothLinePath(pts));
        for (const y of ys) {
            expect(y).toBeGreaterThanOrEqual(10);
            expect(y).toBeLessThanOrEqual(80);
        }
    });

    it('handles 0, 1 and 2 points', () => {
        expect(smoothLinePath([])).toBe('');
        expect(smoothLinePath([{ x: 5, y: 5 }])).toBe('M 5 5');
        expect(smoothLinePath([{ x: 0, y: 1 }, { x: 4, y: 3 }])).toBe('M 0 1 L 4 3');
    });
});

describe('bucketPoints', () => {
    // 90 Tagespunkte: 60 Tage Level 50, dann Sprung auf 70
    const days = Array.from({ length: 90 }, (_, i) => ({ x: i, y: i < 60 ? 50 : 70 }));

    it('reduces daily points to the requested count and keeps first and last exactly', () => {
        const out = bucketPoints(days, 14);
        expect(out.length).toBeLessThanOrEqual(14);
        expect(out[0]).toEqual({ x: 0, y: 50 });
        expect(out[out.length - 1]).toEqual({ x: 89, y: 70 });
    });

    it('spreads a one-day jump over a whole bucket width instead of one day', () => {
        const out = bucketPoints(days, 14);
        const i = out.findIndex((p) => p.y > 50);
        expect(out[i].x - out[i - 1].x).toBeGreaterThanOrEqual(89 / 12 - 0.01);
        expect(Math.min(...out.map((p) => p.y))).toBeGreaterThanOrEqual(50);
        expect(Math.max(...out.map((p) => p.y))).toBeLessThanOrEqual(70);
    });

    it('leaves short series untouched', () => {
        const few = [{ x: 0, y: 1 }, { x: 1, y: 2 }, { x: 2, y: 3 }];
        expect(bucketPoints(few, 14)).toBe(few);
    });
});
