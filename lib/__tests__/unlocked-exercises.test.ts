import { countNewlyUnlocked } from '@/lib/unlocked-exercises';

jest.mock('@/services/supabase/client', () => ({ supabase: {} }));

const exercises = [
    { id: 'easy', min_level: 20 },
    { id: 'mid_bw', min_level: 40 },
    { id: 'mid_bar', min_level: 45 },
    { id: 'mid_kb', min_level: 50 },
    { id: 'hard', min_level: 80 },
];
// Gerätegruppen: je Gruppe reicht eins, alle Gruppen nötig.
const equipByExercise = new Map([
    ['mid_bar', [['barbell'], ['squat_rack']]],
    ['mid_kb', [['kettlebell', 'dumbbell']]],
]);

describe('countNewlyUnlocked', () => {
    it('counts exercises whose min level was crossed and that are doable with own equipment', () => {
        expect(countNewlyUnlocked({
            exercises, equipByExercise, userEquipment: new Set(['dumbbell']), oldLevel: 30, newLevel: 60,
        })).toBe(2); // mid_bw (ohne Equipment) + mid_kb (Kurzhantel reicht), nicht mid_bar
    });

    it('Langhantel ohne Rack reicht nicht für eine Übung mit beiden Gruppen', () => {
        expect(countNewlyUnlocked({
            exercises, equipByExercise, userEquipment: new Set(['barbell']), oldLevel: 40, newLevel: 46,
        })).toBe(0);
        expect(countNewlyUnlocked({
            exercises, equipByExercise, userEquipment: new Set(['barbell', 'squat_rack']), oldLevel: 40, newLevel: 46,
        })).toBe(1);
    });

    it('Gerät „immer verfügbar“ zählt ohne Auswahl', () => {
        expect(countNewlyUnlocked({
            exercises, equipByExercise: new Map([['mid_bar', [['barbell'], ['bench', 'elevation']]]]),
            userEquipment: new Set(['barbell']), alwaysAvailable: new Set(['elevation']), oldLevel: 40, newLevel: 46,
        })).toBe(1);
    });

    it('no increase → nothing unlocked', () => {
        expect(countNewlyUnlocked({
            exercises, equipByExercise, userEquipment: new Set(['barbell']), oldLevel: 60, newLevel: 55,
        })).toBe(0);
    });

    it('exercises already reachable before do not count', () => {
        expect(countNewlyUnlocked({
            exercises, equipByExercise, userEquipment: new Set(['barbell', 'dumbbell']), oldLevel: 45, newLevel: 50,
        })).toBe(1); // nur mid_kb
    });
});
