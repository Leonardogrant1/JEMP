import { JempText } from '@/components/jemp-text';
import { Colors } from '@/constants/theme';
import * as Haptics from 'expo-haptics';
import { StyleSheet, TouchableOpacity } from 'react-native';

type Props = {
    label: string;
    onPress(): void;
};

// Zurückhaltende Alternativ-Antwort unter einem Widget, z. B. „Keine“
export function LinkButton({ label, onPress }: Props) {
    return (
        <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                onPress();
            }}
            hitSlop={8}
            style={styles.root}
        >
            <JempText type="body-sm" color={Colors.dark.textMuted} style={styles.text}>{label}</JempText>
        </TouchableOpacity>
    );
}

const styles = StyleSheet.create({
    root: { alignSelf: 'center', paddingVertical: 6 },
    text: { textDecorationLine: 'underline' },
});
