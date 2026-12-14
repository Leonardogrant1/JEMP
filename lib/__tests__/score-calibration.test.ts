import { calculateAssessmentScore } from '@/lib/score-calculators/assessment-score';

// Kalibrierung der Normen (14.12.): realistische Athletenprofile müssen in
// plausiblen Score-Bändern landen — Einsteiger unten, Freizeitsportler um 50,
// starke Amateure 70–85, Spitze 90+. Werte relativ zum Körpergewicht/-größe.

type Profile = { gender: 'male' | 'female'; weight_kg: number; height_cm: number; birth_date: string };

// Alter relativ zu heute, damit der Test nicht mit dem Kalender altert
function bornYearsAgo(years: number): string {
    const d = new Date();
    d.setFullYear(d.getFullYear() - years);
    d.setMonth(d.getMonth() - 1);
    return d.toISOString().slice(0, 10);
}

const male25: Profile = { gender: 'male', weight_kg: 80, height_cm: 180, birth_date: bornYearsAgo(25) };
const female25: Profile = { gender: 'female', weight_kg: 62, height_cm: 168, birth_date: bornYearsAgo(25) };

const score = (slug: string, value: number, p: Profile) => calculateAssessmentScore(slug, value, p)!;

// Profilwerte: 1RM als Vielfaches des Körpergewichts, Sprünge in cm, Zeiten in s
const TIERS = {
    beginner:     { squat: 0.8, rdl: 0.7,  bench: 0.5,  vj: 30, broadRel: 0.95, s10: 2.10, s30: 5.0,  fly10: 1.60, a505: 2.85 },
    recreational: { squat: 1.4, rdl: 1.35, bench: 0.9,  vj: 45, broadRel: 1.25, s10: 1.85, s30: 4.35, fly10: 1.40, a505: 2.50 },
    strong:       { squat: 1.85, rdl: 1.8, bench: 1.25, vj: 56, broadRel: 1.42, s10: 1.72, s30: 4.05, fly10: 1.25, a505: 2.30 },
    elite:        { squat: 2.5, rdl: 2.4,  bench: 1.7,  vj: 72, broadRel: 1.65, s10: 1.60, s30: 3.75, fly10: 1.12, a505: 2.08 },
};

function tierScores(t: typeof TIERS[keyof typeof TIERS], p: Profile) {
    return {
        squat: score('back_squat_1rm', t.squat * p.weight_kg, p),
        rdl: score('romanian_deadlift_1rm', t.rdl * p.weight_kg, p),
        bench: score('bench_press_1rm', t.bench * p.weight_kg, p),
        vj: score('vertical_jump', t.vj, p),
        broad: score('broad_jump', t.broadRel * p.height_cm, p),
        s10: score('sprint_10m', t.s10, p),
        s30: score('sprint_30m', t.s30, p),
        fly10: score('sprint_10m_flying', t.fly10, p),
        a505: score('agility_505', t.a505, p),
    };
}

describe('score calibration (male, 25 y, 80 kg, 180 cm)', () => {
    const bands: Record<keyof typeof TIERS, [number, number]> = {
        beginner: [1, 30],
        recreational: [42, 58],
        strong: [68, 88],
        elite: [88, 100],
    };
    for (const [tier, [lo, hi]] of Object.entries(bands) as [keyof typeof TIERS, [number, number]][]) {
        it(`${tier}: every test lands in ${lo}–${hi}`, () => {
            const s = tierScores(TIERS[tier], male25);
            for (const [test, value] of Object.entries(s)) {
                expect({ test, value, inBand: value >= lo && value <= hi }).toEqual({ test, value, inBand: true });
            }
        });
    }
});

describe('score calibration (female, 25 y, 62 kg, 168 cm)', () => {
    it('recreational female (squat 1.0, RDL 0.95, bench 0.6, VJ 32 cm, 10 m 2.15 s) lands around 50', () => {
        const p = female25;
        const s = [
            score('back_squat_1rm', 1.0 * p.weight_kg, p),
            score('romanian_deadlift_1rm', 0.95 * p.weight_kg, p),
            score('bench_press_1rm', 0.6 * p.weight_kg, p),
            score('vertical_jump', 32, p),
            score('sprint_10m', 2.15, p),
            score('agility_505', 2.75, p),
        ];
        for (const v of s) {
            expect(v).toBeGreaterThanOrEqual(42);
            expect(v).toBeLessThanOrEqual(58);
        }
    });
});

describe('reported case: RDL 158 kg at 78 kg, 27 y', () => {
    it('is a strong result (was 69 with the old norm)', () => {
        const p: Profile = { gender: 'male', weight_kg: 78, height_cm: 178, birth_date: bornYearsAgo(27) };
        const v = score('romanian_deadlift_1rm', 158, p);
        expect(v).toBeGreaterThanOrEqual(85);
        // gleiche Last im Squat landet ähnlich hoch — RDL ist nicht mehr strenger als Squat
        expect(Math.abs(v - score('back_squat_1rm', 158, p))).toBeLessThanOrEqual(3);
    });
});

describe('body size and weight', () => {
    it('vertical jump: same height jumped scores the same for light/heavy and short/tall athletes', () => {
        const base = score('vertical_jump', 50, male25);
        expect(score('vertical_jump', 50, { ...male25, weight_kg: 60 })).toBe(base);
        expect(score('vertical_jump', 50, { ...male25, weight_kg: 105 })).toBe(base);
        expect(score('vertical_jump', 50, { ...male25, height_cm: 165 })).toBe(base);
        expect(score('vertical_jump', 50, { ...male25, height_cm: 198 })).toBe(base);
    });

    it('broad jump: same distance is worth more for a shorter athlete (leg length), never less', () => {
        expect(score('broad_jump', 230, { ...male25, height_cm: 168 }))
            .toBeGreaterThan(score('broad_jump', 230, { ...male25, height_cm: 192 }));
    });

    it('1RM is relative to bodyweight: same load scores higher for the lighter lifter', () => {
        expect(score('back_squat_1rm', 140, { ...male25, weight_kg: 65 }))
            .toBeGreaterThan(score('back_squat_1rm', 140, { ...male25, weight_kg: 100 }));
    });

    it('weighted pull-ups: +25 % bodyweight is about average', () => {
        const v = score('weighted_pullups_1rm', 0.25 * male25.weight_kg, male25);
        expect(v).toBeGreaterThanOrEqual(45);
        expect(v).toBeLessThanOrEqual(55);
    });
});

describe('new tests (14.12.)', () => {
    it('clap push-up ladder: single clap is a solid male result, every stage counts more for women', () => {
        expect(score('clap_pushup_ladder', 6, male25)).toBe(60);
        expect(score('clap_pushup_ladder', 2, male25)).toBeLessThan(score('clap_pushup_ladder', 10, male25));
        for (const r of [2, 4, 6, 8, 10]) {
            expect(score('clap_pushup_ladder', r, female25)).toBeGreaterThan(score('clap_pushup_ladder', r, male25));
        }
    });

    it('knee-to-wall: ~10 cm is average, 15+ cm is very mobile, under 6 cm restricted', () => {
        const at = (cm: number) => score('knee_to_wall', cm, male25);
        expect(at(10)).toBeGreaterThanOrEqual(45);
        expect(at(10)).toBeLessThanOrEqual(55);
        expect(at(15)).toBeGreaterThanOrEqual(75);
        expect(at(5)).toBeLessThanOrEqual(30);
    });
});

describe('youth (63 % of testers are ≤18)', () => {
    // Durchschnitt für das Alter soll um 50 landen, nicht bei 20 oder 75
    const boy13: Profile = { gender: 'male', weight_kg: 45, height_cm: 158, birth_date: bornYearsAgo(13) };
    it('an average 13-year-old boy lands around 50 in jumps and sprints', () => {
        const s = {
            vj: score('vertical_jump', 34, boy13),
            broad: score('broad_jump', 165, boy13),
            s10: score('sprint_10m', 2.10, boy13),
            s30: score('sprint_30m', 5.00, boy13),
            fly10: score('sprint_10m_flying', 1.55, boy13),
        };
        for (const [test, value] of Object.entries(s)) {
            expect({ test, value, inBand: value >= 35 && value <= 65 }).toEqual({ test, value, inBand: true });
        }
    });
});

describe('age', () => {
    it('the same lift scores higher for a 45-year-old and a 17-year-old than for a 25-year-old', () => {
        const at = (years: number) => score('romanian_deadlift_1rm', 110, { ...male25, birth_date: bornYearsAgo(years) });
        expect(at(45)).toBeGreaterThan(at(25));
        expect(at(17)).toBeGreaterThan(at(25));
    });

    it('the same sprint time scores higher for a 14-year-old and a 45-year-old than for a 25-year-old', () => {
        const at = (years: number) => score('sprint_10m', 1.9, { ...male25, birth_date: bornYearsAgo(years) });
        expect(at(14)).toBeGreaterThan(at(25));
        expect(at(45)).toBeGreaterThan(at(25));
    });

    it('age bonus on times stays moderate: an average 10 m time at 40 is good, not elite', () => {
        const v = score('sprint_10m', 1.85, { ...male25, birth_date: bornYearsAgo(40) });
        expect(v).toBeGreaterThan(55);
        expect(v).toBeLessThanOrEqual(72);
    });

    it('scores stay within 1–100 for extreme inputs', () => {
        for (const p of [male25, female25, { ...male25, birth_date: bornYearsAgo(13) }, { ...female25, birth_date: bornYearsAgo(60) }]) {
            for (const [slug, v] of [['back_squat_1rm', 400], ['vertical_jump', 5], ['sprint_10m', 1.1], ['agility_505', 4.5]] as const) {
                const s = score(slug, v, p);
                expect(s).toBeGreaterThanOrEqual(1);
                expect(s).toBeLessThanOrEqual(100);
            }
        }
    });
});
