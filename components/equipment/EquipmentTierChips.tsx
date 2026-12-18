import { JempText } from '@/components/jemp-text';
import { SelectableChip } from '@/components/ui/selectable-chip';
import { Colors, GradientMid } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { groupByTier, type EquipmentTier } from '@/lib/equipment-tiers';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

type Item = { id: string; slug: string; name_i18n: Record<string, string> | null; hint_i18n?: Record<string, string> | null; tier?: EquipmentTier };

type Props<T extends Item> = {
    items: T[];
    isSelected(id: string): boolean;
    onToggle(id: string): void;
    getLabel(eq: T): string;
};

// Geräte-Chips nach Stufe (18.12.): Standard ohne Überschrift, darunter „Für
// Athletiktraining wichtig“ mit Hinweis und „Weitere Geräte“. Hat ein Ort nur
// Standard-Geräte (Zuhause, Outdoor), sieht es aus wie bisher. hint_i18n steht als
// zweite Zeile im Chip (z. B. welches Band gemeint ist).
export function EquipmentTierChips<T extends Item>({ items, isSelected, onToggle, getLabel }: Props<T>) {
    const { t, i18n } = useTranslation();
    const colorScheme = useColorScheme();
    const theme = Colors[(colorScheme ?? 'dark') as 'light' | 'dark'];
    const groups = groupByTier(items);

    return (
        <View style={styles.groups}>
            {groups.map((group) => (
                <View key={group.tier} style={styles.group}>
                    {group.tier === 'ask' && (
                        <View style={[styles.hint, { backgroundColor: `${GradientMid}18`, borderColor: `${GradientMid}55` }]}>
                            <Ionicons name="flash-outline" size={16} color={GradientMid} />
                            <View style={styles.hintText}>
                                <JempText type="caption" color={GradientMid}>{t('equipment.tier_ask_title')}</JempText>
                                <JempText type="caption" color={theme.textMuted}>{t('equipment.tier_ask_hint')}</JempText>
                            </View>
                        </View>
                    )}
                    {group.tier === 'optional' && (
                        <JempText type="caption" color={theme.textMuted}>{t('equipment.tier_optional_title').toUpperCase()}</JempText>
                    )}
                    <View style={styles.chipGrid}>
                        {group.items.map((eq) => (
                            <SelectableChip key={eq.id} label={getLabel(eq)} hint={eq.hint_i18n?.[i18n.language] ?? eq.hint_i18n?.en}
                                selected={isSelected(eq.id)} onPress={() => onToggle(eq.id)} />
                        ))}
                    </View>
                </View>
            ))}
        </View>
    );
}

const styles = StyleSheet.create({
    groups: { gap: 20 },
    group: { gap: 10 },
    chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    hint: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, borderWidth: 1 },
    hintText: { flex: 1, gap: 2 },
});
