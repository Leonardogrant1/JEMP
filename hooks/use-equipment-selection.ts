import { isPreselected, mergeTierRows, type EquipmentTier } from '@/lib/equipment-tiers';
import { supabase } from '@/services/supabase/client';
import { useOnboardingStore } from '@/stores/onboarding-store';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

export type EquipmentItem = {
    id: string; slug: string; name_i18n: Record<string, string> | null; hint_i18n?: Record<string, string> | null; tier?: EquipmentTier;
};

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
    mini_band: 'Miniband',
    long_band: 'Langes Band',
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
 * der Environments. Vorauswahl nach Stufe (18.12.): Standard-Geräte ohne Abwahl,
 * Extras (ask/optional) nur, wenn schon gewählt (`equipmentIds`). Die Abwahl-Liste
 * (`deselectedEquipmentIds`) bleibt Quelle der Wahrheit für Standard-Geräte.
 */
export function useEquipmentSelection(environmentIds: string[]) {
    const setStore = useOnboardingStore((s) => s.set);
    const storedDeselectedIds = useOnboardingStore((s) => s.deselectedEquipmentIds);
    const storedEquipmentIds = useOnboardingStore((s) => s.equipmentIds);
    const { i18n } = useTranslation();
    const locale = i18n.language;

    const [equipments, setEquipments] = useState<EquipmentItem[]>([]);
    const [deselected, setDeselected] = useState<Set<string>>(new Set());
    const [chosen, setChosen] = useState<Set<string>>(new Set());
    // Ohne Environments gibt es nichts zu laden — direkt fertig starten
    const [loading, setLoading] = useState(environmentIds.length > 0);

    useEffect(() => {
        async function load() {
            const { data } = await supabase
                .from('environment_equipments')
                .select('tier, equipment:equipments(id, slug, name_i18n, hint_i18n)')
                .in('environment_id', environmentIds);

            if (data) {
                const items: EquipmentItem[] = mergeTierRows(data as any);
                setEquipments(items);
                // Auswahl IMMER aus (Items der aktuellen Environments − explizite
                // Abwahlen) ableiten. Die Abwahl-Liste ist die Quelle der Wahrheit:
                // Items eines neu hinzugekommenen Environments starten dadurch
                // vorausgewählt. (Vorher wurde die Auswahl persistiert — nach einem
                // Environment-Wechsel waren damit ALLE Geräte des neuen Environments
                // deselektiert: Gym-User ohne Hanteln.)
                const initialDeselected = new Set(storedDeselectedIds);
                const initialChosen = new Set(storedEquipmentIds);
                setDeselected(initialDeselected);
                setChosen(initialChosen);
                setStore({ equipmentIds: items.filter((e) => isPreselected(e, initialDeselected, initialChosen)).map((e) => e.id) });
            }
            setLoading(false);
        }
        if (environmentIds.length > 0) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Side-Effects außerhalb des Updaters — React verbietet setState-Aufrufe
    // fremder Komponenten innerhalb der Updater-Funktion
    const isSelected = (id: string) => {
        const eq = equipments.find((e) => e.id === id);
        return !!eq && isPreselected(eq, deselected, chosen);
    };

    function toggle(id: string) {
        const nextDeselected = new Set(deselected);
        const nextChosen = new Set(chosen);
        if (isSelected(id)) { nextDeselected.add(id); nextChosen.delete(id); }
        else { nextDeselected.delete(id); nextChosen.add(id); }
        setDeselected(nextDeselected);
        setChosen(nextChosen);
        const active = equipments.filter((e) => isPreselected(e, nextDeselected, nextChosen)).map((e) => e.id);
        setStore({ equipmentIds: active, deselectedEquipmentIds: [...nextDeselected] });
    }

    function getLabel(eq: EquipmentItem) {
        return equipmentLabel(eq, locale);
    }

    const sorted = [...equipments].sort((a, b) => getLabel(a).localeCompare(getLabel(b), locale));

    return { equipments: sorted, isSelected, loading, toggle, getLabel };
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
                .select('tier, equipment:equipments(id, slug, name_i18n, hint_i18n)')
                .eq('environment_id', environmentId),
        ).then(({ data }) => {
            if (cancelled) return;
            if (!data) { setError(true); return; }
            setItems(mergeTierRows(data as any));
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
