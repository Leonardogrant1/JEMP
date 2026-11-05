import { Tables } from "@/database.types";
import { saveLanguageLocally, type AppLanguage } from "@/i18n";
import { supabase } from "@/services/supabase/client";
import { WeeklySchedule } from "@/types/database";
import i18n from "i18next";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useAuth } from "./auth-provider";

export type UserProfile = Omit<Tables<'user_profiles'>, "weekly_schedule"> & {
    sport: Tables<'sports'> | null,
    weekly_schedule: WeeklySchedule
}

type CurrentUserContextType = {
    profile: UserProfile | null;
    isLoading: boolean;
    isRefreshing: boolean;
    refreshProfile: () => Promise<void>;
};

const CurrentUserContext = createContext<CurrentUserContextType | null>(null);

export function CurrentUserProvider({ children }: { children: React.ReactNode }) {
    const { session, loading: authLoading } = useAuth();
    const user = session?.user;
    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [isLoading, setIsLoading] = useState(true); // only true until first fetch completes
    const [isRefreshing, setIsRefreshing] = useState(false);
    const hasLoadedOnce = useRef(false);

    const fetchProfile = useCallback(async () => {
        if (authLoading) return; // wait for auth to settle first

        if (!user) {
            setProfile(null);
            setIsLoading(false);
            setIsRefreshing(false);
            return;
        }

        if (hasLoadedOnce.current) {
            setIsRefreshing(true);
        }

        try {
            const { data } = await supabase
                .from('user_profiles')
                .select('*, sport:sports(id, slug, name_i18n, banner_storage_path, animation_storage_path, group_name)')
                .eq('id', user.id)
                .single();

            const profile = data as UserProfile ?? null;
            setProfile(profile);

            // DB language is authoritative for authenticated users — sync locally too
            if (profile?.preferred_language) {
                const lang = profile.preferred_language as AppLanguage;
                i18n.changeLanguage(lang);
                saveLanguageLocally(lang);
            }

            hasLoadedOnce.current = true;
        } catch {
            // Server nicht erreichbar: profile bleibt wie es war — bloß nicht im
            // Splash hängen bleiben (Freeze-Incident 04.11.); der nächste
            // fetchProfile-Lauf (Auth-Event / refreshProfile) holt es nach.
        } finally {
            setIsLoading(false);
            setIsRefreshing(false);
        }
    }, [user, authLoading]);

    useEffect(() => {
        fetchProfile();
    }, [fetchProfile]);

    return (
        <CurrentUserContext.Provider value={{ profile, isLoading, isRefreshing, refreshProfile: fetchProfile }}>
            {children}
        </CurrentUserContext.Provider>
    );
}

export const useCurrentUser = () => {
    const ctx = useContext(CurrentUserContext);
    if (!ctx) throw new Error("useCurrentUser must be used within CurrentUserProvider");
    return ctx;
};
