import { StepScaffold } from '@/components/onboarding/step-scaffold';
import { EquipmentTierChips } from '@/components/equipment/EquipmentTierChips';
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
    const { equipments, isSelected, loading, toggle, getLabel } = useEquipmentSelection(environmentIds);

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
                        {/* Standard vorausgewählt, Extras darunter mit Hinweis (18.12.) */}
                        <EquipmentTierChips items={equipments} isSelected={isSelected} onToggle={toggle} getLabel={getLabel} />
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
