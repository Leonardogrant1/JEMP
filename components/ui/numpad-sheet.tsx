import { JempText } from '@/components/jemp-text';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { numpadHasDecimals, numpadInit, numpadPress, numpadText, numpadValue, type NumpadKey, type NumpadMode, type NumpadState } from '@/lib/numpad';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Reanimated, { Easing, FadeIn, FadeOut, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const ROWS: (NumpadKey | null)[][] = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['7', '8', '9'],
    ['.', '0', 'back'],
];

/**
 * Ziffernfeld-Sheet (Spec 2026-12-01 §4.6), geteilt von Session-Logger und
 * Assessment. Ersetzt die System-Tastatur: der Inhalt dahinter springt nie.
 * Schließen übernimmt den Wert — es gibt keinen Bestätigen-Knopf.
 * In-Screen-Overlay statt RN-Modal; der Aufrufer rendert es nur, solange es
 * offen ist, und gibt pro Öffnen einen eigenen `key` (frischer Eingabe-Zustand).
 */
export function NumpadSheetView({ mode, initial, unit, onClose }: {
    mode: NumpadMode;
    initial: number | null;
    unit: string;
    onClose: (value: number | null) => void;
}) {
    const colorScheme = useColorScheme();
    const theme = Colors[(colorScheme ?? 'dark') as 'light' | 'dark'];
    const insets = useSafeAreaInsets();

    const [state, setState] = useState<NumpadState>(() => numpadInit(initial));

    function press(key: NumpadKey) {
        Haptics.selectionAsync();
        setState(prev => numpadPress(prev, key, mode));
    }

    function close() {
        onClose(numpadValue(state));
    }

    const text = numpadText(state);

    return (
        <View style={styles.overlay} pointerEvents="box-none">
            <Reanimated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(140)} style={StyleSheet.absoluteFill}>
                <Pressable style={styles.backdrop} onPress={close} />
            </Reanimated.View>

            <Reanimated.View
                entering={SlideInDown.duration(260).easing(Easing.out(Easing.cubic))}
                exiting={SlideOutDown.duration(200).easing(Easing.in(Easing.cubic))}
                style={[styles.sheet, { backgroundColor: theme.surface, paddingBottom: insets.bottom + 12 }]}
            >
                <Pressable onPress={close} hitSlop={12} style={styles.handleWrap}>
                    <View style={[styles.handle, { backgroundColor: theme.borderStrong }]} />
                </Pressable>

                <View style={styles.valueRow}>
                    <Pressable style={[styles.stepBtn, { backgroundColor: theme.cardElevated }]} onPress={() => press('minus')}>
                        <Ionicons name="remove" size={26} color={theme.text} />
                    </Pressable>
                    <View style={[styles.valueBox, { backgroundColor: theme.cardElevated }]}>
                        <JempText type="h1" color={text === '' ? theme.textPlaceholder : theme.text} style={styles.valueText}>
                            {text === '' ? '0' : text.replace('.', ',')}
                        </JempText>
                        <JempText type="body-l" color={theme.textMuted} style={styles.unit}>{unit}</JempText>
                    </View>
                    <Pressable style={[styles.stepBtn, { backgroundColor: theme.cardElevated }]} onPress={() => press('plus')}>
                        <Ionicons name="add" size={26} color={theme.text} />
                    </Pressable>
                </View>

                <View style={styles.keys}>
                    {ROWS.map((row, i) => (
                        <View key={i} style={styles.keyRow}>
                            {row.map((key, j) => {
                                // Ganzzahlige Modi — der Punkt-Platz bleibt leer
                                if (key === '.' && !numpadHasDecimals(mode)) return <View key={j} style={styles.key} />;
                                return (
                                    <Pressable
                                        key={j}
                                        style={({ pressed }) => [styles.key, { backgroundColor: theme.cardElevated, opacity: pressed ? 0.6 : 1 }]}
                                        onPress={() => press(key!)}
                                    >
                                        {key === 'back'
                                            ? <Ionicons name="backspace-outline" size={24} color={theme.text} />
                                            : <JempText type="h2" color={theme.text}>{key === '.' ? ',' : key}</JempText>}
                                    </Pressable>
                                );
                            })}
                        </View>
                    ))}
                </View>
            </Reanimated.View>
        </View>
    );
}

const styles = StyleSheet.create({
    overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'flex-end', zIndex: 10 },
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
    sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, gap: 18 },
    handleWrap: { alignItems: 'center', paddingTop: 12, paddingBottom: 4 },
    handle: { width: 36, height: 4, borderRadius: 2 },
    valueRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    stepBtn: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
    valueBox: {
        flex: 1, height: 68, borderRadius: 34, flexDirection: 'row',
        alignItems: 'baseline', justifyContent: 'center', gap: 6, paddingTop: 14,
    },
    valueText: { fontVariant: ['tabular-nums'] },
    unit: { marginBottom: 2 },
    keys: { gap: 10 },
    keyRow: { flexDirection: 'row', gap: 10 },
    key: { flex: 1, height: 58, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
