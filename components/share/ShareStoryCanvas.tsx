import { GRADIENT } from '@/constants/theme';
import { LinearGradient } from 'expo-linear-gradient';
import { forwardRef, type ComponentProps, type ReactNode } from 'react';
import { Image, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

// Story-Bild im 9:16-Format: Foto (oder Markenverlauf) als Hintergrund, unten
// abgedunkelt, darauf die Karte. Feste Größe, damit captureRef immer dasselbe
// Format liefert — die Vorschau skaliert per transform.

export const STORY_CANVAS_WIDTH = 360;
export const STORY_CANVAS_HEIGHT = 640;

/** Lage der Karte, vom User per Geste gesetzt; 0/0/1/0 = unten mittig, gerade. rotation in Radiant. */
export type CardPlacement = { x: number; y: number; scale: number; rotation: number };

type Props = {
    photoUri: string | null;
    /** Die Story-Karte (Workout, Assessment, …) */
    card: ReactNode;
    /** Statisch (fürs Abgreifen) oder animiert (Vorschau während der Geste) */
    cardStyle?: ComponentProps<typeof Animated.View>['style'];
    onPhotoLoad?: () => void;
};

export const placementStyle = (p: CardPlacement): ViewStyle => ({
    transform: [{ translateX: p.x }, { translateY: p.y }, { rotate: `${p.rotation}rad` }, { scale: p.scale }],
});

export const ShareStoryCanvas = forwardRef<View, Props>(({ photoUri, card, cardStyle, onPhotoLoad }, ref) => (
    <View ref={ref} collapsable={false} style={styles.canvas}>
        {photoUri ? (
            <>
                <Image source={{ uri: photoUri }} style={StyleSheet.absoluteFill} resizeMode="cover" onLoadEnd={onPhotoLoad} />
                <LinearGradient
                    colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.55)']}
                    locations={[0.45, 1]}
                    style={StyleSheet.absoluteFill}
                />
            </>
        ) : (
            <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />
        )}
        <View style={styles.cardWrap} pointerEvents="none">
            <Animated.View style={cardStyle}>
                {card}
            </Animated.View>
        </View>
    </View>
));

ShareStoryCanvas.displayName = 'ShareStoryCanvas';

const styles = StyleSheet.create({
    canvas: { width: STORY_CANVAS_WIDTH, height: STORY_CANVAS_HEIGHT, overflow: 'hidden', backgroundColor: '#0b0d12' },
    cardWrap: { position: 'absolute', left: 0, right: 0, bottom: 56, alignItems: 'center' },
});
