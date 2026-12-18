import { GradientButton } from '@/components/chat-onboarding/widgets/gradient-button';
import { EquipmentTierChips } from '@/components/equipment/EquipmentTierChips';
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
    // Alle gewählten Geräte des Orts — im Extras-Schritt sind die Standard-Geräte nicht sichtbar, zählen aber mit.
    const activeCount = selected.size;

    return (
        <View style={styles.root}>
            <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false} nestedScrollEnabled>
                <Animated.View entering={FadeInDown.duration(300)}>
                    {/* Gruppen nach Stufe (18.12.): Standard, „Für Athletiktraining wichtig“, „Weitere Geräte“ */}
                    <EquipmentTierChips items={items} isSelected={(id) => selected.has(id)} onToggle={onToggle} getLabel={getLabel} />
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
});
