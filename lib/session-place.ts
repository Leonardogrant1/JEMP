// Ort einer Session (18.12.): der Worker speichert ihn seit diesem Stand je
// Session aus den Übungen. Angezeigt wird er, wenn er etwas aussagt: der User
// trainiert an mehreren Orten (nur v3-Pläne — ältere tragen überall den ersten
// Ort des Users) oder die Orte im Plan unterscheiden sich.

export const PLACE_ICONS: Record<string, string> = {
    gym: 'barbell-outline',
    outdoor: 'leaf-outline',
    home: 'home-outline',
};

export function showPlaces({ slugs, userPlaceCount, generatorVersion }: {
    slugs: (string | null | undefined)[];
    userPlaceCount: number;
    generatorVersion: string | null | undefined;
}): boolean {
    if (new Set(slugs.filter(Boolean)).size > 1) return true;
    return generatorVersion === 'v3' && userPlaceCount > 1;
}
