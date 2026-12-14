import { GradientButton } from '@/components/chat-onboarding/widgets/gradient-button';
import { SelectableChip } from '@/components/ui/selectable-chip';
import type { EquipmentItem } from '@/hooks/use-equipment-selection';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

type Props = {
    items: EquipmentItem[];
    selected: Set<string>;
    onToggle(id: string): void;
    getLabel(eq: EquipmentItem): string;
    onConfirm(): void;
};

// Geräte-Raster wie im klassischen equipment-step (gleiche Chips, gleiche
// Sortierung), aber für genau einen Ort und ohne eigene Store-Writes — der
// Knoten hält die Auswahl und schreibt sie beim Bestätigen.
export function EquipmentGrid({ items, selected, onToggle, getLabel, onConfirm }: Props) {
    const { t } = useTranslation();
    const activeCount = items.filter((e) => selected.has(e.id)).length;

    return (
        <View style={styles.root}>
            <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false} nestedScrollEnabled>
                <Animated.View entering={FadeInDown.duration(300)} style={styles.chipGrid}>
                    {items.map((eq) => (
                        <SelectableChip
                            key={eq.id}
                            label={getLabel(eq)}
                            selected={selected.has(eq.id)}
                            onPress={() => onToggle(eq.id)}
                        />
                    ))}
                </Animated.View>
            </ScrollView>
            <GradientButton label={t('chat_onboarding.equipment_confirm', { n: activeCount })} onPress={onConfirm} />
        </View>
    );
}

const styles = StyleSheet.create({
    root: { gap: 16 },
    // Dock bleibt kompakt — der Chat-Verlauf darüber soll sichtbar bleiben
    scroll: { maxHeight: 280 },
    chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
