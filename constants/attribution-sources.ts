import { Ionicons } from '@expo/vector-icons';
import { Platform } from 'react-native';

// Kanäle mit Marken-Icons; labelKey nur wo übersetzt werden muss
export const ATTRIBUTION_SOURCES: { value: string; icon: keyof typeof Ionicons.glyphMap; label?: string; labelKey?: string }[] = [
    { value: 'tiktok', icon: 'logo-tiktok', label: 'TikTok' },
    { value: 'instagram', icon: 'logo-instagram', label: 'Instagram' },
    { value: 'youtube', icon: 'logo-youtube', label: 'YouTube' },
    Platform.OS === 'android'
        ? { value: 'play_store', icon: 'logo-google-playstore', label: 'Play Store' }
        : { value: 'app_store', icon: 'logo-apple-appstore', label: 'App Store' },
    { value: 'friends', icon: 'people-outline', labelKey: 'onboarding.attribution_friends' },
    { value: 'x', icon: 'logo-x', label: 'X' },
];
