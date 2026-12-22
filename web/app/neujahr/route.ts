import { NextRequest, NextResponse } from "next/server";

// Neujahrsaktion 2027: ein Link für alle Kampagnen-Mails.
// iOS → Apple-Angebotscode (Einlöse-Link), Android → Play Store (die Paywall
// zeigt dort das Play-Angebot), Desktop → Landingpage.
// Außerhalb des Aktionszeitraums gilt der Code nicht → normaler Download.
const OFFER_START = Date.parse("2026-12-28T00:00:00+01:00");
const OFFER_END = Date.parse("2027-01-11T00:00:00+01:00"); // bis 10.01. 23:59 Berlin

const IOS_OFFER_URL = "https://apps.apple.com/redeem?ctx=offercodes&id=6762546573&code=NEWYEARS2027";
const IOS_STORE_URL = "https://apps.apple.com/app/id6762546573";
const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=studio.northbyte.jemp";

export function GET(req: NextRequest) {
  const userAgent = req.headers.get("user-agent") ?? "";
  const now = Date.now();
  const offerActive = now >= OFFER_START && now < OFFER_END;

  let target: string;
  if (/android/i.test(userAgent)) {
    target = PLAY_STORE_URL;
  } else if (/iphone|ipad|ipod/i.test(userAgent)) {
    target = offerActive ? IOS_OFFER_URL : IOS_STORE_URL;
  } else {
    target = new URL("/", req.url).toString();
  }

  return NextResponse.redirect(target, 302);
}
