import { JempText } from '@/components/jemp-text';
import { JempInput } from '@/components/ui/jemp-input';
import { NoCapture } from '@/components/ui/no-capture';
import { Colors, Fonts, GRADIENT } from '@/constants/theme';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

const SEND_SIZE = 44;

type Props = {
    placeholder: string;
    /** Vorschlags-Chips über dem Eingabefeld */
    suggestions?: { id: string; label: string }[];
    onSubmit(text: string): void;
    onSuggestion(id: string): void;
    /** Default: nicht leer (nach trim) */
    validate?(t: string): boolean;
    multiline?: boolean;
};

export function TextAnswer({ placeholder, suggestions, onSubmit, onSuggestion, validate, multiline = false }: Props) {
    const { t } = useTranslation();
    const [text, setText] = useState('');
    const trimmed = text.trim();
    const valid = trimmed.length > 0 && (validate ? validate(trimmed) : true);

    function submit() {
        if (!valid) return;
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onSubmit(trimmed);
        setText('');
    }

    return (
        <View style={styles.root}>
            {suggestions && suggestions.length > 0 ? (
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={styles.suggestions}
                >
                    {suggestions.map((s, i) => (
                        <Animated.View key={s.id} entering={FadeInDown.delay(i * 30).duration(240)}>
                            <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel={s.label}
                                activeOpacity={0.7}
                                onPress={() => {
                                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                                    onSuggestion(s.id);
                                }}
                                style={styles.chip}
                            >
                                <JempText type="body-sm" color={Colors.dark.text} style={styles.chipLabel}>{s.label}</JempText>
                            </TouchableOpacity>
                        </Animated.View>
                    ))}
                </ScrollView>
            ) : null}

            <View style={styles.inputRow}>
                {/* Freitext kann PII (Name) oder Gesundheitsdaten (Beschwerden) enthalten */}
                <NoCapture style={styles.inputWrap}>
                    <JempInput
                        value={text}
                        onChangeText={setText}
                        placeholder={placeholder}
                        multiline={multiline}
                        autoCorrect={multiline}
                        returnKeyType={multiline ? 'default' : 'send'}
                        submitBehavior={multiline ? 'newline' : 'submit'}
                        onSubmitEditing={multiline ? undefined : submit}
                        style={[styles.input, multiline && styles.inputMultiline]}
                    />
                </NoCapture>
                <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={t('chat_onboarding.send')}
                    accessibilityState={{ disabled: !valid }}
                    disabled={!valid}
                    activeOpacity={0.8}
                    onPress={submit}
                    style={[styles.send, !valid && styles.sendDisabled]}
                >
                    <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
                    <Ionicons name="arrow-up" size={22} color="#fff" />
                </TouchableOpacity>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    root: { gap: 12 },
    suggestions: { gap: 8, paddingRight: 4 },
    chip: {
        paddingVertical: 9,
        paddingHorizontal: 14,
        borderRadius: 100,
        backgroundColor: Colors.dark.cardElevated,
    },
    chipLabel: { fontFamily: Fonts.satoshiMedium },
    inputRow: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: 10,
    },
    inputWrap: { flex: 1 },
    input: {
        paddingVertical: 12,
        fontSize: 16,
    },
    inputMultiline: {
        minHeight: 88,
        maxHeight: 160,
        textAlignVertical: 'top',
    },
    send: {
        width: SEND_SIZE,
        height: SEND_SIZE,
        borderRadius: SEND_SIZE / 2,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
    },
    sendDisabled: { opacity: 0.35 },
});
