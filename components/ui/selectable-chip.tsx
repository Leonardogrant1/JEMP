import { JempText } from '@/components/jemp-text';
import { Colors, GradientMid } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import * as Haptics from 'expo-haptics';
import { StyleSheet, TouchableOpacity } from 'react-native';

interface Props {
    label: string;
    /** Zweite, kleinere Zeile unter dem Label (z. B. Geräte-Erklärung). */
    hint?: string;
    selected: boolean;
    onPress: () => void;
    color?: string;
    size?: 'sm' | 'md';
    style?: object;
}

export function SelectableChip({ label, hint, selected, onPress, color, size = 'md', style }: Props) {
    const colorScheme = useColorScheme();
    const theme = Colors[(colorScheme ?? 'dark') as 'light' | 'dark'];
    const activeColor = color ?? GradientMid;

    return (
        <TouchableOpacity
            onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                onPress();
            }}
            activeOpacity={0.7}
            style={[
                styles.chip,
                size === 'sm' && styles.chipSm,
                hint ? styles.chipWithHint : null,
                selected
                    ? { backgroundColor: `${activeColor}18`, borderColor: activeColor }
                    : { backgroundColor: theme.surface, borderColor: theme.surface },
                style,
            ]}
        >
            <JempText
                type="caption"
                color={selected ? activeColor : theme.textMuted}
                style={size === 'sm' ? styles.chipTextSm : styles.chipText}
            >
                {label}
            </JempText>
            {hint ? (
                <JempText type="caption" color={theme.textMuted} style={styles.hintText}>{hint}</JempText>
            ) : null}
        </TouchableOpacity>
    );
}

const styles = StyleSheet.create({
    chip: { borderRadius: 20, paddingVertical: 9, paddingHorizontal: 16, borderWidth: 1 },
    chipSm: { paddingVertical: 7, paddingHorizontal: 12 },
    chipWithHint: { borderRadius: 14, paddingVertical: 7 },
    chipText: { fontSize: 14, fontWeight: '500' },
    chipTextSm: { fontSize: 12, fontWeight: '500' },
    hintText: { fontSize: 11, marginTop: 1 },
});
