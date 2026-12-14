import { JempText } from '@/components/jemp-text';
import { NumberWheel } from '@/components/ui/number-wheel';
import { Colors } from '@/constants/theme';
import { StyleSheet, View } from 'react-native';

// Kompaktes Rad fürs Antwort-Dock: 3 sichtbare Zeilen, damit Dock + Verlauf
// auch auf kleinen Geräten passen (das Dock scrollt bei Rad-Knoten nicht)
const DOCK_VISIBLE_ITEMS = 3;

type Props = {
    label?: string;
    initialValue: number;
    min: number;
    max: number;
    formatLabel?: (value: number) => string;
    onChange(value: number): void;
    /** Breiten-Gewicht in der Reihe (Jahr breiter als Tag) */
    flex?: number;
};

export function WheelColumn({ label, initialValue, min, max, formatLabel, onChange, flex = 1 }: Props) {
    return (
        <View style={[styles.col, { flex }]}>
            {label ? (
                <JempText type="caption" color={Colors.dark.textMuted} style={styles.label}>{label}</JempText>
            ) : null}
            <NumberWheel
                initialValue={initialValue}
                min={min}
                max={max}
                extendable={false}
                visibleItems={DOCK_VISIBLE_ITEMS}
                formatLabel={formatLabel}
                onChange={onChange}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    col: { gap: 6 },
    label: {
        textAlign: 'center',
        letterSpacing: 0.8,
        textTransform: 'uppercase',
    },
});
