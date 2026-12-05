// Session-Uhr mit Pause: die Dauer ist Start bis jetzt (bzw. Ende) minus der
// pausierten Zeit. Pure — der Stand liegt im active-session-store und beim
// Beenden als paused_seconds an der Session.

export type ClockPause = {
    /** Summe der abgeschlossenen Pausen */
    pausedMs: number;
    /** Beginn der gerade laufenden Pause, sonst null */
    pausedAt: string | null;
};

export function pausedSeconds(clock: ClockPause, nowMs: number): number {
    const running = clock.pausedAt ? Math.max(0, nowMs - new Date(clock.pausedAt).getTime()) : 0;
    return Math.floor((clock.pausedMs + running) / 1000);
}

export function elapsedSeconds(startedAt: string | null, clock: ClockPause, nowMs: number): number {
    if (!startedAt) return 0;
    const total = Math.floor((nowMs - new Date(startedAt).getTime()) / 1000);
    return Math.max(0, total - pausedSeconds(clock, nowMs));
}

export function durationMinutes(start: string | null, end: string | null, pausedSecs: number): number | null {
    if (!start || !end) return null;
    const ms = new Date(end).getTime() - new Date(start).getTime() - pausedSecs * 1000;
    return Math.max(0, Math.round(ms / 60000));
}
