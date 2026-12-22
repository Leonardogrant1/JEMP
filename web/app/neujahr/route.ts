import { NextRequest, NextResponse } from "next/server";
import { IOS_OFFER_URL, IOS_STORE_URL, PLAY_STORE_URL, isOfferActive, isOfferOver, readOfferOverride } from "./offer";

// Neujahrsaktion 2027: ein Link für alle Kampagnen-Mails.
// iOS → Apple-Angebotscode (Einlöse-Link), Android → Play Store (die Paywall
// zeigt dort das Play-Angebot), Desktop → Angebotsseite mit QR-Code.
// Außerhalb des Aktionszeitraums gilt der Code nicht → normaler Download bzw. Startseite.
// Dev: ?offer=on|off schaltet den Zeitraum um (siehe offer.ts).
export function GET(req: NextRequest) {
  const userAgent = req.headers.get("user-agent") ?? "";
  const override = readOfferOverride(req.nextUrl.searchParams.get("offer"));

  let target: string;
  if (/android/i.test(userAgent)) {
    target = PLAY_STORE_URL;
  } else if (/iphone|ipad|ipod/i.test(userAgent)) {
    target = isOfferActive(override) ? IOS_OFFER_URL : IOS_STORE_URL;
  } else if (isOfferOver(override)) {
    target = new URL("/", req.url).toString();
  } else {
    const page = new URL("/neujahr/desktop", req.url);
    if (override) page.searchParams.set("offer", override);
    target = page.toString();
  }

  return NextResponse.redirect(target, 302);
}
