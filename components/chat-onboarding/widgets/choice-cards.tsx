import { JempText } from '@/components/jemp-text';
import { Colors, Cyan, Fonts } from '@/constants/theme';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

type Option = { id: string; title: string; subtitle?: string };

type Props = {
    options: Option[];
    value?: string;
    onSelect(id: string): void;
    /** Link-Antwort unter den Karten, z. B. „Weiß ich nicht“ */
    secondary?: { label: string; onPress(): void };
};

// Einzelauswahl — Tippen beantwortet direkt, kein extra Bestätigen
export function ChoiceCards({ options, value, onSelect, secondary }: Props) {
    return (
        <View style={styles.root}>
            {options.map((o, i) => {
                const selected = o.id === value;
                return (
                    <Animated.View key={o.id} entering={FadeInDown.delay(i * 40).duration(260)}>
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel={o.subtitle ? `${o.title}, ${o.subtitle}` : o.title}
                            accessibilityState={{ selected }}
                            activeOpacity={0.7}
                            onPress={() => {
                                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                                onSelect(o.id);
                            }}
                            style={[styles.card, selected && styles.cardSelected]}
                        >
                            <View style={styles.text}>
                                <JempText type="body-l" color={Colors.dark.text} style={styles.title}>{o.title}</JempText>
                                {o.subtitle ? (
                                    <JempText type="body-sm" color={Colors.dark.textMuted}>{o.subtitle}</JempText>
                                ) : null}
                            </View>
                            {selected
                                ? <Ionicons name="checkmark-circle" size={22} color={Cyan[500]} />
                                : <View style={styles.emptyCheck} />}
                        </TouchableOpacity>
                    </Animated.View>
                );
            })}
            {secondary ? (
                <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={secondary.label}
                    onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        secondary.onPress();
                    }}
                    hitSlop={8}
                    style={styles.secondary}
                >
                    <JempText type="body-sm" color={Colors.dark.textMuted} style={styles.secondaryText}>
                        {secondary.label}
                    </JempText>
                </TouchableOpacity>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    root: { gap: 8 },
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        paddingVertical: 14,
        paddingHorizontal: 16,
        borderRadius: 16,
        borderWidth: 1.5,
        borderColor: 'transparent',
        backgroundColor: Colors.dark.cardElevated,
    },
    cardSelected: {
        borderColor: Cyan[500],
    },
    text: { flex: 1, gap: 2 },
    title: { fontFamily: Fonts.satoshiMedium },
    emptyCheck: {
        width: 20,
        height: 20,
        borderRadius: 10,
        borderWidth: 1.5,
        borderColor: Colors.dark.borderStrong,
    },
    secondary: {
        alignSelf: 'center',
        paddingVertical: 8,
    },
    secondaryText: {
        textDecorationLine: 'underline',
    },
});
