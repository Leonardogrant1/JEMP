// Streak: abgeschlossene Trainingstage in Folge. Ruhetage unterbrechen nicht,
// ein verpasster Trainingstag schon. Gerechnet wird über das geplante Datum
// (scheduled_at) der Sessions des aktuellen Plans. Pure.

type StreakSession = { scheduled_at: string | null; status: string };

const dayKey = (d: Date) => d.toISOString().split('T')[0];

function byDate(sessions: StreakSession[]): Map<string, StreakSession[]> {
    const map = new Map<string, StreakSession[]>();
    for (const s of sessions) {
        const key = s.scheduled_at?.split('T')[0];
        if (!key) continue;
        if (!map.has(key)) map.set(key, []);
        map.get(key)!.push(s);
    }
    return map;
}

export function computeStreak(sessions: StreakSession[], now: Date = new Date()): number {
    const days = byDate(sessions);
    const todayStr = dayKey(now);
    let streak = 0;
    const d = new Date(now);
    d.setUTCHours(0, 0, 0, 0);

    for (let i = 0; i < 365; i++) {
        const dateStr = dayKey(d);
        const day = days.get(dateStr);

        if (!day || day.length === 0) {
            d.setUTCDate(d.getUTCDate() - 1);
            continue;
        }

        const hasCompleted = day.some(s => s.status === 'completed');

        if (hasCompleted) {
            streak++;
        } else if (dateStr !== todayStr) {
            break;
        }

        d.setUTCDate(d.getUTCDate() - 1);
    }

    return streak;
}

export type StreakDay = {
    /** YYYY-MM-DD */
    date: string;
    state: 'done' | 'planned' | 'missed' | 'rest';
    isToday: boolean;
};

/** Montag bis Sonntag der laufenden Woche — für die Wochenzeile des Streak-Screens. */
export function streakWeek(sessions: StreakSession[], now: Date = new Date()): StreakDay[] {
    const days = byDate(sessions);
    const todayStr = dayKey(now);
    const monday = new Date(now);
    monday.setUTCHours(0, 0, 0, 0);
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));

    return Array.from({ length: 7 }, (_, i) => {
        const d = new Date(monday);
        d.setUTCDate(monday.getUTCDate() + i);
        const date = dayKey(d);
        const day = days.get(date) ?? [];
        const state: StreakDay['state'] = day.length === 0
            ? 'rest'
            : day.some(s => s.status === 'completed')
                ? 'done'
                : date < todayStr ? 'missed' : 'planned';
        return { date, state, isToday: date === todayStr };
    });
}
