import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

/**
 * Fortschrittsring um das Übungs-Thumbnail: der Bogen wächst mit jedem
 * geloggten Satz und schließt sich, wenn die Übung fertig ist.
 */
export function ProgressRing({ size, strokeWidth = 2.5, progress, color, trackColor, children }: {
    size: number;
    strokeWidth?: number;
    /** 0–1 */
    progress: number;
    color: string;
    trackColor: string;
    children: ReactNode;
}) {
    const radius = (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;
    const clamped = Math.min(1, Math.max(0, progress));

    return (
        <View style={[styles.root, { width: size, height: size }]}>
            <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
                <Circle cx={size / 2} cy={size / 2} r={radius} stroke={trackColor} strokeWidth={strokeWidth} fill="none" />
                {clamped > 0 && (
                    <Circle
                        cx={size / 2} cy={size / 2} r={radius}
                        stroke={color} strokeWidth={strokeWidth} fill="none"
                        strokeLinecap="round"
                        strokeDasharray={`${circumference * clamped} ${circumference}`}
                        // Start oben statt rechts
                        transform={`rotate(-90 ${size / 2} ${size / 2})`}
                    />
                )}
            </Svg>
            {children}
        </View>
    );
}

const styles = StyleSheet.create({
    root: { alignItems: 'center', justifyContent: 'center' },
});
