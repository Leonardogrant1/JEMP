// Session-/Plan-Titel und feste Beschreibungen kommen vom Worker immer auf Deutsch
// (session-title.ts, build-simple-sessions.ts, build-speed-session.ts, prepare-v2.ts) — der
// Worker kennt die App-Sprache nicht. Hier werden sie für die englische App
// übersetzt; unbekannte Texte (alte LLM-Namen) bleiben, wie sie sind. Pure.
// Neue Titel im Worker → hier ergänzen.

const PARTS_EN: Record<string, string> = {
    'Explosiv-Tag': 'Explosive Day',
    'Kraft-Tag': 'Strength Day',
    'alles schwer': 'All Heavy',
    'Beintag': 'Leg Day',
    'Oberkörper': 'Upper Body',
    'Unterkörper': 'Lower Body',
    'Ganzkörper': 'Full Body',
    'Oberkörper-Tag': 'Upper Body Day',
    'Kniebeuge': 'Squat',
    'Hüftzug': 'Hinge',
    'Zug': 'Pull',
    'Drücken': 'Push',
    'Mobility-Einheit': 'Mobility Session',
    'Sprint-Einheit': 'Sprint Session',
    'Conditioning': 'Conditioning',
    'Basis': 'Base',
    'Rounds': 'Rounds',
    'Intervalle': 'Intervals',
    // Plan-Name (prepare-v2.ts)
    'Athletik-Woche': 'Athletic Week',
};

const DESCRIPTIONS_EN: Record<string, string> = {
    'Beweglichkeit und Regeneration — ruhiger Reiz am Ruhetag.':
        'Mobility and recovery — a light stimulus on your rest day.',
    'Antritt, Richtungswechsel und Laufmechanik — draußen, ohne Equipment.':
        'Acceleration, change of direction and running mechanics — outdoors, no equipment.',
    'Lockere Dauerarbeit für die aerobe Basis — du solltest dich nebenbei unterhalten können.':
        'Easy steady work for your aerobic base — you should be able to hold a conversation.',
    'Lockere Dauerarbeit für die aerobe Basis — bewusst kürzer als dein Zeitfenster: mehr Umfang bringt heute nichts, er würde nur ermüden.':
        'Easy steady work for your aerobic base — deliberately shorter than your time slot: more volume adds nothing today, it would only tire you.',
    'Rundenformat wie im Wettkampf — 3 Minuten Arbeit, 1 Minute Pause. Teile dir die Runde ein.':
        'Round format like in competition — 3 minutes of work, 1 minute of rest. Pace your round.',
    'Intervall-Arbeit für die Ausdauer-Basis — Format vor Übung.':
        'Interval work for your endurance base — format over exercise.',
};

const isGerman = (language: string) => language.toLowerCase().startsWith('de');

/** „Beintag — Hüftzug" → „Leg Day — Hinge"; nur wenn JEDER Teil bekannt ist. */
export function localizeSessionName(name: string, language: string): string {
    if (isGerman(language)) return name;
    const parts = name.split(' — ');
    const translated = parts.map(p => PARTS_EN[p]);
    return translated.every(Boolean) ? translated.join(' — ') : name;
}

/** Feste Worker-Beschreibungen übersetzen; freie Texte bleiben. */
export function localizeSessionDescription(description: string, language: string): string {
    if (isGerman(language)) return description;
    return DESCRIPTIONS_EN[description] ?? description;
}
