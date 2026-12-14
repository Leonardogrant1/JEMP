import { JempText } from '@/components/jemp-text';
import { Colors, Fonts, GRADIENT } from '@/constants/theme';
import type { UnitSystem } from '@/lib/body-units';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import { StyleSheet, TouchableOpacity, View } from 'react-native';

type Props = {
    value: UnitSystem;
    onChange(system: UnitSystem): void;
};

const SYSTEMS: UnitSystem[] = ['metric', 'imperial'];

// Segment-Umschalter Metrisch ⇄ Imperial (Größe + Gewicht im Chat)
export function UnitToggle({ value, onChange }: Props) {
    const { t } = useTranslation();
    return (
        <View style={styles.root} accessibilityRole="radiogroup">
            {SYSTEMS.map((system) => {
                const isOn = system === value;
                const label = t(system === 'metric' ? 'onboarding.body_unit_metric' : 'onboarding.body_unit_imperial');
                return (
                    <TouchableOpacity
                        key={system}
                        accessibilityRole="radio"
                        accessibilityLabel={label}
                        accessibilityState={{ checked: isOn }}
                        activeOpacity={0.7}
                        onPress={() => {
                            if (isOn) return;
                            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                            onChange(system);
                        }}
                        style={styles.segment}
                    >
                        {isOn ? (
                            <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
                        ) : null}
                        <JempText type="body-sm" color={isOn ? '#fff' : Colors.dark.textMuted} style={styles.label}>
                            {label}
                        </JempText>
                    </TouchableOpacity>
                );
            })}
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        flexDirection: 'row',
        alignSelf: 'center',
        padding: 3,
        borderRadius: 12,
        backgroundColor: Colors.dark.cardElevated,
    },
    segment: {
        minWidth: 104,
        paddingVertical: 8,
        paddingHorizontal: 16,
        borderRadius: 10,
        overflow: 'hidden',
        alignItems: 'center',
    },
    label: { fontFamily: Fonts.satoshiBold },
});
