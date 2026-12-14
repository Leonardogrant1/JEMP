import type { EquipmentEnvironment } from '@/stores/onboarding-store';

/**
 * Standard-Zuordnung Equipment → Environment: jedes gewählte Gerät in jedem
 * gewählten Environment, mit dem es kompatibel ist. Bei ≤ 1 Environment gibt es
 * nichts zuzuordnen (der klassische Step wird dann übersprungen).
 */
export function defaultEquipmentEnvironments(
    rows: { environment_id: string; equipment_id: string }[],
    equipmentIds: string[],
    environmentIds: string[],
): EquipmentEnvironment[] {
    if (environmentIds.length <= 1) return [];
    const eqSet = new Set(equipmentIds);
    const envSet = new Set(environmentIds);
    const eqToEnvs = new Map<string, Set<string>>();
    for (const row of rows) {
        if (!eqSet.has(row.equipment_id) || !envSet.has(row.environment_id)) continue;
        if (!eqToEnvs.has(row.equipment_id)) eqToEnvs.set(row.equipment_id, new Set());
        eqToEnvs.get(row.equipment_id)!.add(row.environment_id);
    }
    const result: EquipmentEnvironment[] = [];
    for (const [eqId, envIds] of eqToEnvs) {
        for (const envId of envIds) result.push({ equipment_id: eqId, environment_id: envId });
    }
    return result;
}
