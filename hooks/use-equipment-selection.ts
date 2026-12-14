import { supabase } from '@/services/supabase/client';
import { useOnboardingStore } from '@/stores/onboarding-store';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

export type EquipmentItem = { id: string; slug: string; name_i18n: Record<string, string> | null };

const EQUIPMENT_LABELS: Record<string, string> = {
    barbell: 'Langhantel',
    dumbbell: 'Kurzhantel',
    kettlebell: 'Kettlebell',
    weight_belt: 'Gewichtsgürtel',
    squat_rack: 'Squat Rack',
    bench: 'Flachbank',
    incline_bench: 'Schrägbank',
    pull_up_bar: 'Klimmzugstange',
    dip_bar: 'Dip Station',
    cable_machine: 'Kabelzug',
    machines: 'Maschinen',
    plyo_box: 'Plyo Box',
    medicine_ball: 'Medizinball',
    agility_cones: 'Hütchen',
    resistance_band: 'Widerstandsband',
    foam_roller: 'Schaumstoffrolle',
    sled: 'Schlitten',
    agility_ladder: 'Koordinationsleiter',
};

/** Anzeigename eines Geräts: DB-Übersetzung, sonst deutsches Fallback-Label, sonst Slug. */
export function equipmentLabel(eq: EquipmentItem, locale: string): string {
    return eq.name_i18n?.[locale] ?? EQUIPMENT_LABELS[eq.slug] ?? eq.slug;
}

/**
 * Lade- und Abwahl-Logik des klassischen `EquipmentStep`. Lädt einmal beim Mount die Geräte
 * der Environments, schreibt `equipmentIds` (Items − Abwahlen) in den Store
 * und hält die Abwahl-Liste (`deselectedEquipmentIds`) als Quelle der Wahrheit.
 */
export function useEquipmentSelection(environmentIds: string[]) {
    const setStore = useOnboardingStore((s) => s.set);
    const storedDeselectedIds = useOnboardingStore((s) => s.deselectedEquipmentIds);
    const { i18n } = useTranslation();
    const locale = i18n.language;

    const [equipments, setEquipments] = useState<EquipmentItem[]>([]);
    const [deselected, setDeselected] = useState<Set<string>>(new Set());
    // Ohne Environments gibt es nichts zu laden — direkt fertig starten
    const [loading, setLoading] = useState(environmentIds.length > 0);

    useEffect(() => {
        async function load() {
            const { data } = await supabase
                .from('environment_equipments')
                .select('equipment:equipments(id, slug, name_i18n)')
                .in('environment_id', environmentIds);

            if (data) {
                const map = new Map<string, EquipmentItem>();
                data.forEach((row: any) => {
                    const eq = row.equipment;
                    if (eq && !map.has(eq.id)) {
                        map.set(eq.id, {
                            id: eq.id,
                            slug: eq.slug,
                            name_i18n: eq.name_i18n as Record<string, string> | null,
                        });
                    }
                });
                const items = Array.from(map.values());
                setEquipments(items);
                // Auswahl IMMER aus (Items der aktuellen Environments − explizite
                // Abwahlen) ableiten. Die Abwahl-Liste ist die Quelle der Wahrheit:
                // Items eines neu hinzugekommenen Environments starten dadurch
                // vorausgewählt. (Vorher wurde die Auswahl persistiert — nach einem
                // Environment-Wechsel waren damit ALLE Geräte des neuen Environments
                // deselektiert: Gym-User ohne Hanteln.)
                const initialDeselected = new Set(storedDeselectedIds);
                setDeselected(initialDeselected);
                setStore({ equipmentIds: items.filter((e) => !initialDeselected.has(e.id)).map((e) => e.id) });
            }
            setLoading(false);
        }
        if (environmentIds.length > 0) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Side-Effects außerhalb des Updaters — React verbietet setState-Aufrufe
    // fremder Komponenten innerhalb der Updater-Funktion
    function toggle(id: string) {
        const next = new Set(deselected);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        setDeselected(next);
        const active = equipments.filter((e) => !next.has(e.id)).map((e) => e.id);
        setStore({ equipmentIds: active, deselectedEquipmentIds: [...next] });
    }

    function getLabel(eq: EquipmentItem) {
        return equipmentLabel(eq, locale);
    }

    const sorted = [...equipments].sort((a, b) => getLabel(a).localeCompare(getLabel(b), locale));

    return { equipments: sorted, deselected, loading, toggle, getLabel };
}

/**
 * Geräte genau eines Orts (environment_equipments), alphabetisch wie im
 * klassischen Step — fürs Chat-Onboarding, das pro Ort fragt. Ohne Store-Writes:
 * die Auswahl schreibt der Chat-Knoten über writeEnvEquipment.
 */
export function useEnvironmentEquipment(environmentId: string | null) {
    const { i18n } = useTranslation();
    const locale = i18n.language;
    const [items, setItems] = useState<EquipmentItem[] | null>(null);
    const [error, setError] = useState(false);
    const [nonce, setNonce] = useState(0);

    useEffect(() => {
        if (!environmentId) return;
        let cancelled = false;
        Promise.resolve(
            supabase
                .from('environment_equipments')
                .select('equipment:equipments(id, slug, name_i18n)')
                .eq('environment_id', environmentId),
        ).then(({ data }) => {
            if (cancelled) return;
            if (!data) { setError(true); return; }
            const map = new Map<string, EquipmentItem>();
            data.forEach((row: any) => {
                const eq = row.equipment;
                if (eq && !map.has(eq.id)) map.set(eq.id, { id: eq.id, slug: eq.slug, name_i18n: eq.name_i18n });
            });
            setItems(Array.from(map.values()));
        }).catch(() => { if (!cancelled) setError(true); });
        return () => { cancelled = true; };
    }, [environmentId, nonce]);

    const getLabel = (eq: EquipmentItem) => equipmentLabel(eq, locale);
    const sorted = items ? [...items].sort((a, b) => getLabel(a).localeCompare(getLabel(b), locale)) : null;

    return {
        items: sorted,
        error,
        retry: () => { setError(false); setNonce((n) => n + 1); },
        getLabel,
    };
}

// Variierende Breiten, damit das Skeleton wie eine echte Chip-Wolke wirkt
export const SKELETON_CHIP_WIDTHS = [96, 120, 84, 132, 104, 90, 116, 100, 88, 124, 96, 110];
