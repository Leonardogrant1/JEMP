import { LegacyActiveSessionScreen } from '@/components/active-session/LegacyActiveSessionScreen';
import { SessionLoggerScreen } from '@/components/session-logger/SessionLoggerScreen';
import { useSessionLoggerEnabled } from '@/hooks/use-session-logger-enabled';
import { useState } from 'react';

// Weiche alt/neu (Spec 2026-12-01 §6): beide Screens bleiben nebeneinander,
// bis das Experiment entschieden ist.
export default function ActiveSessionRoute() {
    const enabled = useSessionLoggerEnabled();
    // Variante beim ersten Render festhalten — ein nachladendes Flag darf den
    // Screen nicht mitten im Training austauschen
    const [variant] = useState(enabled);
    return variant ? <SessionLoggerScreen /> : <LegacyActiveSessionScreen />;
}
