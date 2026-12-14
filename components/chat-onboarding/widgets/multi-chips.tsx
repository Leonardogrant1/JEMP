import { GradientButton } from '@/components/chat-onboarding/widgets/gradient-button';
import { JempText } from '@/components/jemp-text';
import { Colors, Cyan, Fonts } from '@/constants/theme';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

type Option = { id: string; label: string; icon?: ReactNode };

type Props = {
    options: Option[];
    value: string[];
    onChange(ids: string[]): void;
    confirmLabel: string;
    onConfirm(): void;
    /** Mindestanzahl für den Bestätigen-Button (Default 1). */
    minSelected?: number;
};

export function MultiChips({ options, value, onChange, confirmLabel, onConfirm, minSelected = 1 }: Props) {
    const selected = new Set(value);

    function toggle(id: string) {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        // Reihenfolge der Optionen beibehalten, nicht die Tipp-Reihenfolge
        const next = new Set(selected);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        onChange(options.filter(o => next.has(o.id)).map(o => o.id));
    }

    return (
        <View style={styles.root}>
            <View style={styles.wrap}>
                {options.map((o, i) => {
                    const isOn = selected.has(o.id);
                    return (
                        <Animated.View key={o.id} entering={FadeInDown.delay(i * 30).duration(240)}>
                            <TouchableOpacity
                                accessibilityRole="checkbox"
                                accessibilityLabel={o.label}
                                accessibilityState={{ checked: isOn }}
                                activeOpacity={0.7}
                                onPress={() => toggle(o.id)}
                                style={[styles.chip, isOn && styles.chipSelected]}
                            >
                                {o.icon ? <View style={styles.icon}>{o.icon}</View> : null}
                                <JempText type="body-sm" color={isOn ? Colors.dark.text : Colors.dark.textMuted} style={styles.label}>
                                    {o.label}
                                </JempText>
                                {isOn ? <Ionicons name="checkmark" size={16} color={Cyan[500]} /> : null}
                            </TouchableOpacity>
                        </Animated.View>
                    );
                })}
            </View>
            <GradientButton label={confirmLabel} onPress={onConfirm} disabled={value.length < minSelected} />
        </View>
    );
}

const styles = StyleSheet.create({
    root: { gap: 16 },
    wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: 100,
        borderWidth: 1.5,
        borderColor: 'transparent',
        backgroundColor: Colors.dark.cardElevated,
    },
    chipSelected: {
        borderColor: Cyan[500],
    },
    icon: { alignItems: 'center', justifyContent: 'center' },
    label: { fontFamily: Fonts.satoshiMedium, fontSize: 15 },
});
