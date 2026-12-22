// Neujahrsaktion 2027: gemeinsame Werte für Weiterleitung und Desktop-Seite.
export const OFFER_START = Date.parse("2026-12-28T00:00:00+01:00");
export const OFFER_END = Date.parse("2027-01-11T00:00:00+01:00"); // bis 10.01. 23:59 Berlin

export const IOS_OFFER_URL = "https://apps.apple.com/redeem?ctx=offercodes&id=6762546573&code=NEWYEARS2027";
export const IOS_STORE_URL = "https://apps.apple.com/app/id6762546573";
export const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=studio.northbyte.jemp";

/**
 * Nur im Dev-Modus: `?offer=on` erzwingt den Aktionszeitraum, `?offer=off`
 * simuliert „vorbei". In Produktion wird der Parameter ignoriert.
 */
export function readOfferOverride(value: string | null | undefined): "on" | "off" | null {
  if (process.env.NODE_ENV === "production") return null;
  return value === "on" || value === "off" ? value : null;
}

export function isOfferActive(override: "on" | "off" | null = null, now = Date.now()) {
  if (override) return override === "on";
  return now >= OFFER_START && now < OFFER_END;
}

/** Desktop-Seite zeigen, solange die Aktion nicht vorbei ist (auch schon vor dem Start). */
export function isOfferOver(override: "on" | "off" | null = null, now = Date.now()) {
  if (override) return override === "off";
  return now >= OFFER_END;
}
