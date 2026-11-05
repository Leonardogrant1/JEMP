import PostHog from "posthog-react-native";

import { isReplayEligible } from "./replay-eligibility-store";

if (!process.env.EXPO_PUBLIC_POSTHOG_EU_API_KEY) {
    throw new Error("Missing EXPO_PUBLIC_POSTHOG_EU_API_KEY in environment variables");
}

let posthogInstance: PostHog | null = null;

/**
 * Initialize PostHog SDK
 * Should be called after ATT consent (if trackingAllowed is true)
 */
export function initPosthog(options?: { trackingAllowed?: boolean }) {
    if (posthogInstance) {
        return posthogInstance; // Already initialized
    }

    // Initialize PostHog with tracking configuration
    posthogInstance = new PostHog(process.env.EXPO_PUBLIC_POSTHOG_EU_API_KEY!, {
        host: process.env.EXPO_PUBLIC_POSTHOG_URL,
        // Aufnahme nur fuer Trial-/Neu-User (kein Bezahl-Abo, Account <= 30 Tage);
        // Entscheidung gilt pro App-Start aus persistierten MMKV-Inputs.
        enableSessionReplay: options?.trackingAllowed !== false && isReplayEligible(),
        sessionReplayConfig: {
            maskAllTextInputs: true,
            maskAllImages: true,
            maskAllSandboxedViews: true,
            // false: App-Code loggt rohe console.error mit Error-Objekten
            // (Supabase-/Support-Fehler) auch in Production — nicht mitschneiden.
            captureLog: false,
            captureNetworkTelemetry: true,
            throttleDelayMs: 1000,
        },
    });

    return posthogInstance;
}

/**
 * Get PostHog instance (may be null if not initialized)
 */
export function getPosthog(): PostHog | null {
    return posthogInstance;
}
