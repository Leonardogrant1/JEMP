import i18n, { AppLanguage } from '@/i18n';
import { isPaidEntitlement } from '@/lib/replay-eligibility';
import { trackerManager } from '@/lib/tracking/tracker-manager';
import { useAuth } from '@/providers/auth-provider';
import { persistHasPaidEntitlement } from '@/services/posthog/replay-eligibility-store';
import { scheduleTrialEndReminder } from '@/services/notifications';
import { devError, devLog } from '@/utils/dev-log';
import { wait } from '@/utils/wait';
import { AppSprint } from "appsprint-react-native";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import Purchases, { type CustomerInfo, PurchasesPackage } from "react-native-purchases";
import RevenueCatUI, { PAYWALL_RESULT } from "react-native-purchases-ui";
import { PREMIUM_IDENTIFIER, REVENUECAT_API_KEYS } from "../constants";

interface RevenueCatContextType {
    packages: PurchasesPackage[];
    customerInfo: CustomerInfo | null;
    presentPaywall: () => Promise<PAYWALL_RESULT>;
    refreshUserInfo: () => Promise<void>;
    hasEntitlement: (entitlement: string) => boolean;
    refreshUserInfoWithRetry: (entitlement: string) => Promise<boolean>;
}

const RevenueCatContext = createContext<RevenueCatContextType | null>(null);
// Höchstens ein syncPurchasesForResult alle 10 s beim Zurückkommen in die App
const SYNC_THROTTLE_MS = 10_000;

interface RevenueCatProviderProps {
    children: React.ReactNode;
}

export function RevenueCatProvider({ children }: RevenueCatProviderProps) {
    const [packages, setPackages] = useState<PurchasesPackage[]>([]);
    const [customerInfo, setCustomerInfo] = useState<CustomerInfo | null>(null);
    const { session } = useAuth();
    const userId = session?.user?.id;
    const hasLoggedInRef = useRef(false);
    const appsprintLinkedRef = useRef(false);
    const lastSyncRef = useRef(0);

    // Replay-Gating: Paid-Status fuer den naechsten App-Start persistieren.
    // null heisst "unbekannt" (z. B. nach Logout) und darf einen zuvor
    // persistierten Paid-Status nicht ueberschreiben.
    useEffect(() => {
        if (customerInfo == null) return;
        const entitlement = customerInfo.entitlements.active[PREMIUM_IDENTIFIER];
        persistHasPaidEntitlement(isPaidEntitlement(entitlement !== undefined, entitlement?.periodType));
    }, [customerInfo]);

    // AppSprint-Install-ID als Subscriber-Attribut an RevenueCat hängen, damit
    // der AppSprint-Webhook Revenue-Events dem Install zuordnen kann. Die ID
    // existiert erst nach der Install-Registrierung — bis dahin nichts setzen
    // (kein Platzhalter), Retry passiert über den Foreground-Listener.
    const linkAppsprintId = async () => {
        if (appsprintLinkedRef.current) return;
        try {
            const appsprintId = await AppSprint.getAppSprintId();
            if (appsprintId) {
                await Purchases.setAttributes({ appsprintId });
                appsprintLinkedRef.current = true;
            }
        } catch (err) {
            devError('[AppSprint] linking appsprintId to RevenueCat failed', err);
        }
    };

    // Zustandsbasiert statt Vorher/Nachher-Flanke: die frische CustomerInfo ist
    // die Quelle der Wahrheit ("Trial aktiv bis X"), der Reminder ist über den
    // festen Notification-Identifier idempotent. KEIN trial_started-Tracking
    // hier — das liefert die RevenueCat→PostHog-Server-Integration genau einmal;
    // die alte In-Memory-Flanke feuerte per Stale-Closure bei jedem Foreground
    // (3.321 Client- vs. 111 Server-Events in 30 Tagen).
    const ensureTrialReminder = (info: CustomerInfo) => {
        const entitlement = info.entitlements.active[PREMIUM_IDENTIFIER];
        if (entitlement?.periodType !== 'TRIAL') return;

        const trialEndISO = entitlement.expirationDate
            ?? (entitlement.latestPurchaseDate
                ? new Date(new Date(entitlement.latestPurchaseDate).getTime() + 3 * 24 * 60 * 60 * 1000).toISOString()
                : null);

        if (trialEndISO) {
            const language = (i18n.language || 'en') as AppLanguage;
            scheduleTrialEndReminder(trialEndISO, language).catch(() => { });
        }
    };

    // Configure RC once on mount
    useEffect(() => {
        const apiKey = Platform.OS === 'ios'
            ? REVENUECAT_API_KEYS.ios
            : REVENUECAT_API_KEYS.android;
        Purchases.configure({ apiKey });
        if (Platform.OS === 'ios') {
            // Apple Search Ads attribution (AdServices token, privacy-preserving — no ATT prompt needed)
            Purchases.enableAdServicesAttributionTokenCollection();
        }
        Purchases.setLogLevel(__DEV__ ? Purchases.LOG_LEVEL.DEBUG : Purchases.LOG_LEVEL.INFO);

        const appsprintKey = process.env.EXPO_PUBLIC_APPSPRINT_API_KEY;
        if (appsprintKey) {
            AppSprint.configure({ apiKey: appsprintKey })
                .then(linkAppsprintId)
                .catch(err => devError('[AppSprint] configure failed', err));
        } else {
            devError('[AppSprint] EXPO_PUBLIC_APPSPRINT_API_KEY missing — attribution disabled');
        }
    }, []);

    // Log in/out whenever the Supabase user changes
    useEffect(() => {
        if (!userId) {
            // Only call logOut if we previously called logIn — RC warns when logging out an anonymous user
            if (hasLoggedInRef.current) {
                Purchases.logOut().catch(() => { });
                hasLoggedInRef.current = false;
            }
            setCustomerInfo(null);
            setPackages([]);
            return;
        }
        const init = async () => {
            await Purchases.logIn(userId);
            hasLoggedInRef.current = true;
            // Nach dem Login erneut linken: ein vor dem logIn gesetztes Attribut
            // kann am anonymen User hängen, wenn der Login einen bereits
            // existierenden RC-User trifft (Re-Install, Zweitgerät)
            appsprintLinkedRef.current = false;
            linkAppsprintId();
            trackerManager.identify(userId);
            const info = await Purchases.getCustomerInfo();
            setCustomerInfo(info);
            ensureTrialReminder(info);
            loadOfferings();
        };
        init();
    }, [userId]);

    // Refresh customer info when app comes back to foreground
    useEffect(() => {
        const sub = AppState.addEventListener('change', (state) => {
            if (state === 'active') {
                linkAppsprintId();
                if (userId) refreshUserInfo();
            }
        });
        return () => sub.remove();
    }, [userId]);

    // Das SDK meldet selbst erkannte Store-Transaktionen (z. B. ein außerhalb der App
    // eingelöster Angebotscode) über diesen Listener — ohne ihn sah die App das Abo
    // erst nach einem Kaltstart.
    useEffect(() => {
        if (!userId) return;
        const listener = (info: CustomerInfo) => {
            setCustomerInfo(info);
            ensureTrialReminder(info);
        };
        Purchases.addCustomerInfoUpdateListener(listener);
        return () => { Purchases.removeCustomerInfoUpdateListener(listener); };
    }, [userId]);

    const loadOfferings = async () => {
        const offerings = await Purchases.getOfferings();
        setPackages(offerings.current?.availablePackages ?? []);
    };

    const hasEntitlement = (entitlement: string) => {
        return customerInfo?.entitlements.active[entitlement] !== undefined;
    };

    const refreshUserInfo = async () => {
        // Außerhalb der App eingelöste Codes (App-Store-Angebotscode, Play-Promo-Code)
        // erreichen RevenueCat nicht von selbst — beim Zurückkommen in die App
        // Store-Käufe an RevenueCat melden. Gedrosselt, da jeder Vordergrund-Wechsel triggert.
        const now = Date.now();
        let info: CustomerInfo | null = null;
        if (now - lastSyncRef.current > SYNC_THROTTLE_MS) {
            lastSyncRef.current = now;
            try {
                info = (await Purchases.syncPurchasesForResult()).customerInfo;
            } catch (err) {
                devError('[RevenueCat] syncPurchasesForResult failed', err);
            }
        }
        if (!info) {
            await Purchases.invalidateCustomerInfoCache();
            info = await Purchases.getCustomerInfo();
        }
        setCustomerInfo(info);
        ensureTrialReminder(info);
    };


    const refreshUserInfoWithRetry = async (entitlement: string) => {
        for (let attempt = 1; attempt <= 5; attempt++) {
            try {
                await Purchases.invalidateCustomerInfoCache();
                const info = await Purchases.getCustomerInfo();

                const hasActiveEntitlement =
                    info != null &&
                    info.entitlements != null &&
                    info.entitlements.active[entitlement] !== undefined;

                devLog(`Refresh attempt ${attempt}: active entitlement =`, hasActiveEntitlement);

                if (hasActiveEntitlement) {
                    setCustomerInfo(info);
                    // Kauf-Pfad: Trial beginnt meist genau hier — Reminder direkt
                    // setzen statt auf den nächsten Foreground-Refresh zu warten
                    ensureTrialReminder(info);
                    return true;
                }
            } catch (error) {
                devError(`Refresh attempt ${attempt} failed:`, error);
            }

            if (attempt < 5) {
                await wait(2000);
            }
        }

        return false;
    };

    const presentPaywall = async () => {
        const paywallResult: PAYWALL_RESULT = await RevenueCatUI.presentPaywallIfNeeded({
            requiredEntitlementIdentifier: PREMIUM_IDENTIFIER
        });
        return paywallResult;
    };

    return (
        <RevenueCatContext.Provider value={{ packages, customerInfo, presentPaywall, refreshUserInfo, hasEntitlement, refreshUserInfoWithRetry }}>
            {children}
        </RevenueCatContext.Provider>
    );
}

export const useRevenueCat = () => {
    const ctx = useContext(RevenueCatContext);
    if (!ctx) throw new Error("useRevenueCat must be used within RevenueCatProvider");
    return ctx;
};
