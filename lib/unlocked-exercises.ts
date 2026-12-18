import { supabase } from '@/services/supabase/client';

// Übungen, die durch einen Level-Anstieg in einer Kategorie neu verfügbar werden:
// Mindestlevel jetzt erreicht (vorher nicht) und mit dem Equipment des Users machbar
// (gleiche Regel wie der Generator-Filter: je Gerätegruppe mind. ein Gerät vorhanden —
// gleiche Gruppe = Alternativen, verschiedene Gruppen = alle nötig, 18.12.).
// Grenze: Kategorien wie Kraft fassen Ober- und Unterkörper zusammen — ein starkes
// Bankdrücken zählt auch Bein-Übungen mit (Leonardo 14.12., bewusst so gelassen).
export function countNewlyUnlocked(a: {
    exercises: { id: string; min_level: number }[];
    /** Gerätegruppen je Übung (exercise_equipments.requirement_group). */
    equipByExercise: Map<string, string[][]>;
    userEquipment: Set<string>;
    /** Geräte, die immer da sind (equipments.always_available, z. B. Erhöhung). */
    alwaysAvailable?: Set<string>;
    oldLevel: number;
    newLevel: number;
}): number {
    if (a.newLevel <= a.oldLevel) return 0;
    return a.exercises.filter((e) => {
        if (e.min_level <= a.oldLevel || e.min_level > a.newLevel) return false;
        const groups = a.equipByExercise.get(e.id) ?? [];
        return groups.every((group) => group.some((id) => a.userEquipment.has(id) || !!a.alwaysAvailable?.has(id)));
    }).length;
}

export async function fetchNewlyUnlockedCount(
    userId: string, categoryId: string, oldLevel: number, newLevel: number,
): Promise<number> {
    if (newLevel <= oldLevel) return 0;
    const { data: exercises, error } = await supabase
        .from('exercises')
        .select('id, min_level')
        .eq('category_id', categoryId)
        .gt('min_level', oldLevel)
        .lte('min_level', newLevel);
    if (error) throw error;
    if (!exercises || exercises.length === 0) return 0;

    const ids = exercises.map((e) => e.id);
    const [equipRes, userEquipRes, alwaysRes] = await Promise.all([
        supabase.from('exercise_equipments').select('exercise_id, equipment_id, requirement_group').in('exercise_id', ids),
        supabase.from('user_equipments').select('equipment_id').eq('user_id', userId),
        supabase.from('equipments').select('id').eq('always_available', true),
    ]);
    if (equipRes.error) throw equipRes.error;
    if (userEquipRes.error) throw userEquipRes.error;

    const byGroup = new Map<string, Map<number, string[]>>();
    for (const row of equipRes.data ?? []) {
        if (!row.exercise_id || !row.equipment_id) continue;
        const groups = byGroup.get(row.exercise_id) ?? new Map<number, string[]>();
        const g = row.requirement_group ?? 1;
        groups.set(g, [...(groups.get(g) ?? []), row.equipment_id]);
        byGroup.set(row.exercise_id, groups);
    }
    const equipByExercise = new Map([...byGroup].map(([id, groups]) => [id, [...groups.values()]]));
    return countNewlyUnlocked({
        exercises: exercises as { id: string; min_level: number }[],
        equipByExercise,
        userEquipment: new Set((userEquipRes.data ?? []).map((r) => r.equipment_id).filter((id): id is string => !!id)),
        alwaysAvailable: new Set((alwaysRes.data ?? []).map((r) => r.id)),
        oldLevel,
        newLevel,
    });
}
