import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

export const COLLAPSE_MS = 220;

/**
 * Klappt seinen Inhalt animiert auf und zu, statt die Liste springen zu
 * lassen. Der Inhalt liegt absolut im Rahmen und wird dort gemessen — die
 * Höhe des Rahmens folgt allein der Animation. Zugeklappt wird der Inhalt
 * nicht gerendert.
 */
export function Collapsible({ open, children }: { open: boolean; children: ReactNode }) {
    // Bleibt über das Zuklappen hinaus gerendert, bis die Animation fertig ist
    const [rendered, setRendered] = useState(open);
    if (open && !rendered) setRendered(true);

    const progress = useSharedValue(open ? 1 : 0);
    const contentHeight = useSharedValue(0);

    useEffect(() => {
        progress.value = withTiming(open ? 1 : 0, { duration: COLLAPSE_MS, easing: Easing.out(Easing.cubic) }, finished => {
            if (finished && !open) runOnJS(setRendered)(false);
        });
    }, [open, progress]);

    const frameStyle = useAnimatedStyle(() => ({
        height: contentHeight.value * progress.value,
        opacity: progress.value,
    }));

    if (!rendered) return null;

    return (
        <Animated.View style={[styles.frame, frameStyle]}>
            <View
                style={styles.content}
                onLayout={e => { contentHeight.value = e.nativeEvent.layout.height; }}
            >
                {children}
            </View>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    frame: { overflow: 'hidden' },
    content: { position: 'absolute', top: 0, left: 0, right: 0 },
});
