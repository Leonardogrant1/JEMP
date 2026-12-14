import * as StoreReview from 'expo-store-review';
import { useEffect } from 'react';

// Nativer Review-Prompt, kurz verzögert, damit die Kulisse (RatingStep bzw.
// Coach-Blase im Chat) erst sichtbar aufbaut
export const STORE_REVIEW_DELAY_MS = 900;

export function useDelayedStoreReview(delayMs: number = STORE_REVIEW_DELAY_MS): void {
    useEffect(() => {
        const timer = setTimeout(async () => {
            if (await StoreReview.isAvailableAsync()) {
                await StoreReview.requestReview();
            }
        }, delayMs);
        return () => clearTimeout(timer);
    }, [delayMs]);
}
