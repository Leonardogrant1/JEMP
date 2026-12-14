import { StepScaffold } from '@/components/onboarding/step-scaffold';
import { SelectableChip } from '@/components/ui/selectable-chip';
import { Skeleton } from '@/components/ui/skeleton';
import { SKELETON_CHIP_WIDTHS, useEquipmentSelection } from '@/hooks/use-equipment-selection';
import { useOnboardingStore } from '@/stores/onboarding-store';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

export function EquipmentStep() {
    const environmentIds = useOnboardingStore((s) => s.environmentIds);
    const { t } = useTranslation();
    // Lade- und Abwahl-Logik aus useEquipmentSelection (Chat fragt pro Ort über useEnvironmentEquipment)
    const { equipments, deselected, loading, toggle, getLabel } = useEquipmentSelection(environmentIds);

    return (
        <StepScaffold title={t('onboarding.equipment_title')} subtitle={t('onboarding.equipment_subtitle')}>
            {loading ? (
                <View style={styles.chipGrid}>
                    {SKELETON_CHIP_WIDTHS.map((width, i) => (
                        <Skeleton key={i} width={width} height={38} borderRadius={100} />
                    ))}
                </View>
            ) : (
                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
                    <Animated.View entering={FadeInDown.duration(400)}>
                        <View style={styles.chipGrid}>
                            {equipments.map((eq) => (
                                <SelectableChip
                                    key={eq.id}
                                    label={getLabel(eq)}
                                    selected={!deselected.has(eq.id)}
                                    onPress={() => toggle(eq.id)}
                                />
                            ))}
                        </View>
                    </Animated.View>
                </ScrollView>
            )}
        </StepScaffold>
    );
}

const styles = StyleSheet.create({
    scrollContent: { paddingBottom: 24 },
    chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
