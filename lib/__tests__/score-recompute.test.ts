import { planLevelChanges, planScoreChanges, type ScoreRow } from '@/lib/score-recompute';

const base: ScoreRow = {
    entryId: 'e1', userId: 'u1', categoryId: 'strength', assessmentId: 'rdl',
    slug: 'romanian_deadlift_1rm', value: 158, oldScore: 69, sourceType: 'assessment', assessmentActive: true,
    completedAt: '2026-12-14T11:56:18Z', rstMeanTime: null,
    gender: 'male', weightKg: 78, heightCm: 178, birthDate: '1999-07-04',
};

describe('score recompute planning', () => {
    it('rescored the reported RDL case and leaves unchanged tests alone', () => {
        const squat: ScoreRow = { ...base, entryId: 'e2', assessmentId: 'squat', slug: 'back_squat_1rm', value: 120, oldScore: 58 };
        const { changes } = planScoreChanges([base, squat]);
        expect(changes).toEqual([{ entryId: 'e1', userId: 'u1', slug: 'romanian_deadlift_1rm', oldScore: 69, newScore: 91 }]);
    });

    it('skips rows with an incomplete profile and RST without mean time', () => {
        const noWeight = { ...base, entryId: 'e3', weightKg: null };
        const rst = { ...base, entryId: 'e4', slug: 'repeated_sprint_test', value: 6, rstMeanTime: null };
        const { changes, skipped } = planScoreChanges([noWeight, rst]);
        expect(changes).toEqual([]);
        expect(skipped.map((r) => r.entryId)).toEqual(['e3', 'e4']);
    });

    it('uses the age at the test date, not today', () => {
        // 2016 war der User 16 → Jugend-Bonus; heute 27
        const old = { ...base, entryId: 'e5', completedAt: '2016-03-01T10:00:00Z', oldScore: 0 };
        const now = { ...base, entryId: 'e6', oldScore: 0 };
        const { changes } = planScoreChanges([old, now]);
        const byId = new Map(changes.map((c) => [c.entryId, c.newScore]));
        expect(byId.get('e5')!).toBeGreaterThan(byId.get('e6')!);
    });

    it('level = average of the latest score per assessment, only for touched categories', () => {
        const olderRdl = { ...base, entryId: 'e0', completedAt: '2026-10-01T10:00:00Z', value: 120, oldScore: 40 };
        const squat: ScoreRow = { ...base, entryId: 'e2', assessmentId: 'squat', slug: 'back_squat_1rm', value: 120, oldScore: 59 };
        const derived: ScoreRow = { ...base, entryId: 'e7', categoryId: 'sprints', assessmentId: 's30', slug: 'sprint_30m', value: 4.35, oldScore: 40, sourceType: 'derived' };
        const rows = [olderRdl, base, squat, derived];
        const { changes } = planScoreChanges(rows);
        const levels = planLevelChanges(rows, changes, new Map([['u1|strength', 64], ['u1|sprints', 40]]));
        // Kraft: neues RDL 91 + Squat 59 → 75; Sprint: nur derived → kein Level-Update
        expect(levels).toEqual([{ userId: 'u1', categoryId: 'strength', oldLevel: 64, newLevel: 75 }]);
    });

    it('retired assessments do not count towards the level', () => {
        const retired: ScoreRow = { ...base, entryId: 'e8', assessmentId: 'old', slug: 'max_dips', value: 30, oldScore: 20, assessmentActive: false };
        const rows = [base, retired];
        const { changes } = planScoreChanges(rows);
        expect(planLevelChanges(rows, changes, new Map([['u1|strength', 45]])))
            .toEqual([{ userId: 'u1', categoryId: 'strength', oldLevel: 45, newLevel: 91 }]);
    });

    it('a category with a retired test is re-averaged even without score changes', () => {
        const mob = (id: string, slug: string, score: number, active: boolean): ScoreRow =>
            ({ ...base, entryId: id, categoryId: 'mobility', assessmentId: slug, slug, value: score / 10, oldScore: score, assessmentActive: active });
        const rows = [mob('m1', 'standing_toe_touch', 80, true), mob('m2', 'pigeon_pose', 20, false), mob('m3', 'thomas_test', 60, true)];
        const { changes } = planScoreChanges(rows);
        expect(changes).toEqual([]);
        expect(planLevelChanges(rows, changes, new Map([['u1|mobility', 53]])))
            .toEqual([{ userId: 'u1', categoryId: 'mobility', oldLevel: 53, newLevel: 70 }]);
    });

    it('a category with only retired results keeps its level', () => {
        const only: ScoreRow = { ...base, entryId: 'm9', categoryId: 'mobility', assessmentId: 'pigeon_pose', slug: 'pigeon_pose', value: 2, oldScore: 20, assessmentActive: false };
        expect(planLevelChanges([only], [], new Map([['u1|mobility', 20]]))).toEqual([]);
    });
});
