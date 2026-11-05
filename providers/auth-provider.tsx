import { trackerManager } from "@/lib/tracking/tracker-manager";
import { persistUserCreatedAt } from "@/services/posthog/replay-eligibility-store";
import { supabase } from "@/services/supabase/client";
import { useOnboardingStore } from "@/stores/onboarding-store";
import { devLog } from "@/utils/dev-log";
import { GoogleSignin } from "@react-native-google-signin/google-signin";
import type { Session } from "@supabase/supabase-js";
import * as AppleAuthentication from "expo-apple-authentication";
import { createContext, useContext, useEffect, useState } from "react";


// iosClientId = reverse of iosUrlScheme set in app.json
GoogleSignin.configure({
    webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
    iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
});

type AuthContextType = {
    signInWithGoogle: () => Promise<void>;
    signInWithApple: () => Promise<void>;
    sendMagicLink: (email: string) => Promise<void>;
    signOut: () => Promise<void>;
    session: Session | null;
    loading: boolean;
};

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [session, setSession] = useState<Session | null>(null);
    const [loading, setLoading] = useState(true);
    const setOnboardingStore = useOnboardingStore((s) => s.set);

    useEffect(() => {
        // getSession() hängt bei abgelaufenem Token + nicht erreichbarem Server
        // unbegrenzt im auth-js-Retry-Loop (AuthRetryableFetchError) — ohne
        // Timeout bleibt der Splash für immer stehen (Freeze-Incident 04.11.).
        // Nach dem Timeout gilt "nicht eingeloggt"; sobald der Refresh doch
        // noch durchkommt, liefert onAuthStateChange die Session nach.
        const timeout = setTimeout(() => setLoading(false), 8000);
        supabase.auth.getSession().then(({ data: { session } }) => {
            setSession(session);
            if (session?.user?.id) {
                trackerManager.identify(session.user.id, { email: session.user.email });
            }
            if (session?.user?.created_at) {
                persistUserCreatedAt(session.user.created_at);
            }
        }).catch(() => {
            // Netzwerk-/Serverfehler: wie ausgeloggt behandeln statt hängen
        }).finally(() => {
            clearTimeout(timeout);
            setLoading(false);
        });

        const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
            setSession(session);
            if (session?.user?.created_at) {
                persistUserCreatedAt(session.user.created_at);
            }
            if (event === 'SIGNED_IN' && session?.user?.id) {
                trackerManager.identify(session.user.id, { email: session.user.email });
            }
            if (event === 'SIGNED_OUT') {
                trackerManager.logout();
            }
        });

        return () => subscription.unsubscribe();
    }, []);

    const signInWithGoogle = async () => {
        try {
            await GoogleSignin.hasPlayServices();
            const { data } = await GoogleSignin.signIn();
            devLog('[Google Auth] signIn data:', JSON.stringify(data));
            const idToken = data?.idToken;
            if (!idToken) throw new Error("No ID token from Google");
            const { data: supabaseData, error } = await supabase.auth.signInWithIdToken({
                provider: "google",
                token: idToken
            });
            devLog('[Google Auth] supabase signInWithIdToken data:', JSON.stringify(supabaseData), 'error:', JSON.stringify(error));
            if (error) throw error;

            const givenName = data?.user?.givenName;
            const familyName = data?.user?.familyName;
            if (givenName || familyName) {
                setOnboardingStore({
                    ...(givenName ? { first_name: givenName } : {}),
                    ...(familyName ? { last_name: familyName } : {}),
                    name_source: 'google',
                });
            }
        } catch (error: any) {
            devLog('[Google Auth] error:', error?.message, error?.code);
        }
    };

    const signInWithApple = async () => {
        const credential = await AppleAuthentication.signInAsync({
            requestedScopes: [
                AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
                AppleAuthentication.AppleAuthenticationScope.EMAIL,
            ],
        });
        if (!credential.identityToken) throw new Error("No identity token from Apple");

        const { error } = await supabase.auth.signInWithIdToken({
            provider: "apple",
            token: credential.identityToken,
        });
        if (error) throw error;

        // Apple only provides fullName on first sign-in
        const givenName = credential.fullName?.givenName;
        const familyName = credential.fullName?.familyName;

        if (givenName || familyName) {
            setOnboardingStore({
                ...(givenName ? { first_name: givenName } : {}),
                ...(familyName ? { last_name: familyName } : {}),
                name_source: 'apple',
            });
        }
    };

    const sendMagicLink = async (email: string) => {
        const { error } = await supabase.auth.signInWithOtp({ email });
        if (error) throw error;
    };

    const signOut = async () => {
        await GoogleSignin.signOut().catch(() => { });
        const { error } = await supabase.auth.signOut();
        if (error) throw error;
    };

    return (
        <AuthContext.Provider value={{ signInWithGoogle, signInWithApple, sendMagicLink, signOut, session, loading }}>
            {children}
        </AuthContext.Provider>
    );
}

export const useAuth = () => {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error("useAuth must be used within AuthProvider");
    return ctx;
};
