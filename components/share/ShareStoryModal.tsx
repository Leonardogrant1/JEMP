import { JempText } from '@/components/jemp-text';
import { trackerManager } from '@/lib/tracking/tracker-manager';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Linking, Modal, Platform, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Share from 'react-native-share';
import { captureRef } from 'react-native-view-shot';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { placementStyle, ShareStoryCanvas, STORY_CANVAS_HEIGHT, STORY_CANVAS_WIDTH, type CardPlacement } from './ShareStoryCanvas';

// Meta-App für Instagram-Stories (source_application) — öffentlich, kein Geheimnis
const FACEBOOK_APP_ID = '2608428459582174';

const MIN_SCALE = 0.5;
const MAX_SCALE = 1.6;
const HOME: CardPlacement = { x: 0, y: 0, scale: 1, rotation: 0 };
// Nahe der Geraden rastet die Karte ein (~4°)
const SNAP_RAD = 0.07;

const clamp = (v: number, min: number, max: number) => {
    'worklet';
    return Math.min(max, Math.max(min, v));
};

/**
 * Teilen wie bei Strava: Foto aufnehmen oder aus der Galerie wählen, Karte in
 * der Vorschau verschieben, pinchen und drehen (Doppeltipp = zurück), dann
 * geht das fertige Bild als Story-Hintergrund an Instagram bzw. ans System-
 * Teilen. Abgegriffen wird eine unsichtbare Kopie in fester Größe.
 */
export function ShareStoryModal({ visible, onClose, title, card, kind, trackProps }: {
    visible: boolean;
    onClose: () => void;
    title: string;
    card: ReactNode;
    /** Für die Events: instagram_story_<kind>_shared bzw. <kind>_shared */
    kind: 'session' | 'assessment' | 'progress';
    trackProps?: Record<string, string | number | boolean>;
}) {
    const { t } = useTranslation();
    const insets = useSafeAreaInsets();

    const [hasInstagram, setHasInstagram] = useState(false);
    useEffect(() => {
        const check = Platform.OS === 'ios'
            ? Linking.canOpenURL('instagram://')
            : Share.isPackageInstalled('com.instagram.android').then(r => r.isInstalled);
        check.then(setHasInstagram).catch(() => setHasInstagram(false));
    }, []);

    const [photoUri, setPhotoUri] = useState<string | null>(null);
    // Das unsichtbare Bild muss das Foto geladen haben, bevor captureRef läuft
    const [photoLoaded, setPhotoLoaded] = useState(false);
    const photoReady = !photoUri || photoLoaded;
    const [sharing, setSharing] = useState(false);
    const canvasRef = useRef<View>(null);

    function applyPhoto(uri: string | null, source?: 'camera' | 'library') {
        setPhotoLoaded(false);
        setPhotoUri(uri);
        if (source) trackerManager.track('share_photo_added', { ...trackProps, kind, source });
    }

    // Jedes Öffnen der Vorschau zählt — Teilen-Rate = *_shared / share_opened
    function handleShow() {
        trackerManager.track('share_opened', { ...trackProps, kind, has_instagram: hasInstagram });
    }

    // Lage der Karte in Leinwand-Punkten: Shared Values für die Vorschau,
    // State für die unsichtbare Kopie (wird am Ende jeder Geste übernommen)
    const [placement, setPlacement] = useState<CardPlacement>(HOME);
    const x = useSharedValue(0);
    const y = useSharedValue(0);
    const s = useSharedValue(1);
    const r = useSharedValue(0);
    const start = useSharedValue<CardPlacement>(HOME);
    const [scale, setScale] = useState(0);
    const previewScale = useSharedValue(1);

    const commit = () => {
        'worklet';
        scheduleOnRN(setPlacement, { x: x.value, y: y.value, scale: s.value, rotation: r.value });
    };
    const pan = Gesture.Pan()
        .averageTouches(true)
        .onStart(() => { start.value = { x: x.value, y: y.value, scale: s.value, rotation: r.value }; })
        .onUpdate(e => {
            // Gesten kommen in Bildschirm-Punkten, die Leinwand ist skaliert
            x.value = clamp(start.value.x + e.translationX / previewScale.value, -STORY_CANVAS_WIDTH / 2, STORY_CANVAS_WIDTH / 2);
            y.value = clamp(start.value.y + e.translationY / previewScale.value, -STORY_CANVAS_HEIGHT + 120, 80);
        })
        .onEnd(commit);
    const pinch = Gesture.Pinch()
        .onStart(() => { start.value = { ...start.value, scale: s.value }; })
        .onUpdate(e => { s.value = clamp(start.value.scale * e.scale, MIN_SCALE, MAX_SCALE); })
        .onEnd(commit);
    const rotate = Gesture.Rotation()
        .onStart(() => { start.value = { ...start.value, rotation: r.value }; })
        .onUpdate(e => {
            const next = start.value.rotation + e.rotation;
            r.value = Math.abs(next) < SNAP_RAD ? 0 : next;
        })
        .onEnd(commit);
    const reset = Gesture.Tap()
        .numberOfTaps(2)
        .onEnd(() => {
            x.value = withTiming(0);
            y.value = withTiming(0);
            s.value = withTiming(1);
            r.value = withTiming(0);
            scheduleOnRN(setPlacement, HOME);
        });
    const gesture = Gesture.Race(reset, Gesture.Simultaneous(pan, pinch, rotate));
    const cardStyle = useAnimatedStyle(() => ({
        transform: [{ translateX: x.value }, { translateY: y.value }, { rotate: `${r.value}rad` }, { scale: s.value }],
    }));

    async function takePhoto() {
        const { granted } = await ImagePicker.requestCameraPermissionsAsync();
        if (!granted) return;
        const result = await ImagePicker.launchCameraAsync({ quality: 0.8, cameraType: ImagePicker.CameraType.front });
        if (!result.canceled && result.assets?.[0]) applyPhoto(result.assets[0].uri, 'camera');
    }

    async function pickPhoto() {
        const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
        if (!result.canceled && result.assets?.[0]) applyPhoto(result.assets[0].uri, 'library');
    }

    async function share() {
        if (sharing || !photoReady) return;
        Haptics.selectionAsync();
        setSharing(true);
        try {
            // Die Karte liegt schon so im Bild, wie der User sie platziert hat
            const uri = await captureRef(canvasRef, { format: 'jpg', quality: 0.9 });
            const props = { ...trackProps, has_photo: !!photoUri, card_moved: placement !== HOME };
            if (hasInstagram) {
                await Share.shareSingle({
                    appId: FACEBOOK_APP_ID,
                    backgroundImage: uri,
                    // @ts-ignore — Social.INSTAGRAM_STORIES fehlt im Typ von shareSingle
                    social: Share.Social.INSTAGRAM_STORIES,
                });
                trackerManager.track(`instagram_story_${kind}_shared`, props);
            } else {
                const result = await Share.open({ url: uri, filename: 'jemp-workout.jpg', failOnCancel: false });
                // Abbruch im System-Teilen zählt nicht als geteilt
                trackerManager.track(!result.dismissedAction ? `${kind}_shared` : 'share_dismissed', { ...props, kind });
            }
        } catch (e) {
            // Abbruch im Teilen-Dialog landet ebenfalls hier
            console.warn('[share] story failed', e);
            trackerManager.track('share_failed', { ...trackProps, kind, message: e instanceof Error ? e.message : String(e) });
        } finally {
            setSharing(false);
        }
    }

    // Vorschau: das feste 360×640-Bild auf den verfügbaren Platz skaliert
    function onPreviewLayout(e: LayoutChangeEvent) {
        const { width, height } = e.nativeEvent.layout;
        const next = Math.min(width / STORY_CANVAS_WIDTH, height / STORY_CANVAS_HEIGHT);
        setScale(next);
        previewScale.value = next;
    }

    return (
        <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onShow={handleShow} onRequestClose={onClose}>
            {/* Im Modal braucht der Gesture-Handler eine eigene Wurzel */}
            <GestureHandlerRootView style={[styles.root, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }]}>
                <View style={styles.offScreen} pointerEvents="none">
                    <ShareStoryCanvas
                        ref={canvasRef}
                        photoUri={photoUri}
                        card={card}
                        cardStyle={placementStyle(placement)}
                        onPhotoLoad={() => setPhotoLoaded(true)}
                    />
                </View>

                <View style={styles.topBar}>
                    <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('ui.close')} style={styles.closeBtn}>
                        <Ionicons name="close" size={22} color="#ffffff" />
                    </Pressable>
                    <JempText type="h2" color="#ffffff" style={styles.topTitle}>{title}</JempText>
                    <View style={styles.closeBtn} />
                </View>

                <View style={styles.preview} onLayout={onPreviewLayout}>
                    {scale > 0 && (
                        <GestureDetector gesture={gesture}>
                            <Animated.View style={[styles.previewFrame, { width: STORY_CANVAS_WIDTH * scale, height: STORY_CANVAS_HEIGHT * scale }]}>
                                <View style={{
                                    position: 'absolute',
                                    left: (STORY_CANVAS_WIDTH * scale - STORY_CANVAS_WIDTH) / 2,
                                    top: (STORY_CANVAS_HEIGHT * scale - STORY_CANVAS_HEIGHT) / 2,
                                    transform: [{ scale }],
                                }}>
                                    <ShareStoryCanvas photoUri={photoUri} card={card} cardStyle={cardStyle} />
                                </View>
                            </Animated.View>
                        </GestureDetector>
                    )}
                </View>
                <JempText type="caption" color="rgba(255,255,255,0.5)" style={styles.hint}>{t('summary.share_move_hint' as any)}</JempText>

                <View style={styles.photoRow}>
                    <PhotoButton icon="camera-outline" label={t('summary.share_take_photo' as any)} onPress={takePhoto} />
                    <PhotoButton icon="images-outline" label={t('summary.share_pick_photo' as any)} onPress={pickPhoto} />
                    {photoUri && <PhotoButton icon="trash-outline" label={t('summary.share_remove_photo' as any)} onPress={() => applyPhoto(null)} />}
                </View>

                <Pressable
                    onPress={share}
                    disabled={sharing || !photoReady}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.shareBtn, (pressed || sharing) && styles.shareBtnPressed]}
                >
                    {sharing ? <ActivityIndicator color="#000000" /> : (
                        <>
                            <Ionicons name={hasInstagram ? 'logo-instagram' : 'share-social-outline'} size={20} color="#000000" />
                            <JempText type="button" color="#000000">
                                {hasInstagram ? t('summary.share_instagram' as any) : title}
                            </JempText>
                        </>
                    )}
                </Pressable>
            </GestureHandlerRootView>
        </Modal>
    );
}

function PhotoButton({ icon, label, onPress }: {
    icon: ComponentProps<typeof Ionicons>['name'];
    label: string;
    onPress: () => void;
}) {
    return (
        <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.photoBtn, pressed && styles.photoBtnPressed]}>
            <Ionicons name={icon} size={20} color="#ffffff" />
            <JempText type="caption" color="#ffffff" numberOfLines={1}>{label}</JempText>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: '#000000', paddingHorizontal: 16, gap: 16 },
    offScreen: { position: 'absolute', top: -9999, left: -9999 },

    topBar: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    closeBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
    topTitle: { flex: 1, textAlign: 'center' },

    preview: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    previewFrame: { borderRadius: 20, overflow: 'hidden' },
    hint: { textAlign: 'center', marginTop: -8 },

    photoRow: { flexDirection: 'row', gap: 10 },
    photoBtn: {
        flex: 1, height: 64, borderRadius: 16, gap: 4,
        alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)',
    },
    photoBtnPressed: { backgroundColor: 'rgba(255,255,255,0.18)' },

    shareBtn: {
        height: 56, borderRadius: 28, backgroundColor: '#ffffff',
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    },
    shareBtnPressed: { opacity: 0.8 },
});
