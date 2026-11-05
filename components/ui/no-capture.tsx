import { View, type ViewProps } from 'react-native';

/**
 * Versteckt seine Kinder vor Session-Replay-Aufnahmen und PostHog-Touch-
 * Autocapture (für Gesundheitsdaten wie Verletzungs-Infos und PII wie E-Mail).
 * `accessibilityLabel="ph-no-capture"` maskiert die View im Replay,
 * `importantForAccessibility="no"` verhindert, dass das Label auf Android
 * echte Accessibility-Inhalte verschluckt.
 */
export function NoCapture({ children, ...props }: ViewProps) {
    return (
        <View
            {...props}
            {...{ 'ph-no-capture': true }}
            accessibilityLabel="ph-no-capture"
            importantForAccessibility="no"
            // Androids View-Flattening darf den Wrapper nicht wegoptimieren,
            // sonst sieht das native Replay-SDK das Label nie (wie PostHogMaskView)
            collapsable={false}
        >
            {children}
        </View>
    );
}
