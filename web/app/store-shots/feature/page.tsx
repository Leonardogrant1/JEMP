/* eslint-disable @next/next/no-img-element -- Store-Grafiken werden nur lokal gerendert */
import { notFound } from "next/navigation";
import { ScoreScreen, TodayScreen } from "@/components/app-screens";
import { PhoneFrame } from "@/components/phone-frame";

// Play-Vorstellungsgrafik 1024×500 (nur lokal). /store-shots/feature?locale=de|en
// Keine Bewertungen oder Nutzerzahlen: Google lehnt Store-Leistungsangaben in Grafiken ab.
// Hintergrund wie die Screenshots (backgrounds.ts), der Schein liegt hier hinter dem Handy rechts.
const BG =
  "radial-gradient(ellipse 45% 85% at 80% 60%, rgba(61,158,203,0.6) 0%, rgba(61,158,203,0.15) 60%, rgba(61,158,203,0) 100%), #f4f9fc";
const TEXT = {
  de: ["Dein Athletik-Plan.", "Für deinen Sport."],
  en: ["Your athletic plan.", "For your sport."],
};

export default async function FeatureGraphic({ searchParams }: { searchParams: Promise<{ locale?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { locale: raw } = await searchParams;
  const locale = raw === "en" ? "en" : "de";
  const [l1, l2] = TEXT[locale];

  return (
    <div
      id="shot"
      lang={locale}
      style={{ position: "relative", width: 1024, height: 500, overflow: "hidden", background: BG, color: "#0b0d12", fontFamily: "Satoshi, sans-serif" }}
    >
      <style>{`@font-face{font-family:"Ionicons";src:url("/fonts/Ionicons.ttf") format("truetype");font-display:block}nextjs-portal{display:none!important}`}</style>

      <div style={{ position: "absolute", left: 72, top: 0, bottom: 0, display: "flex", flexDirection: "column", justifyContent: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 26 }}>
          <img src="/images/icons/logo.svg" alt="" style={{ height: 46 }} />
          <span style={{ fontSize: 46, fontWeight: 900, letterSpacing: -1, lineHeight: 1 }}>JEMP</span>
        </div>
        <div style={{ fontSize: 50, fontWeight: 900, lineHeight: 1.06, letterSpacing: -1.2 }}>
          {l1}
          <br />
          {l2}
        </div>
      </div>

      {/* Zweites Handy dahinter, leicht versetzt und gekippt */}
      <div style={{ position: "absolute", left: 572, top: 104, width: 226, transform: "rotate(-7deg)", transformOrigin: "50% 100%" }}>
        <PhoneFrame android screen="store-feature-back" alt="" style={{ background: "#111214", boxShadow: "0 24px 50px -18px rgba(0,0,0,0.35), 0 0 0 1px rgba(0,0,0,0.08)" }}>
          <ScoreScreen locale={locale} />
        </PhoneFrame>
      </div>

      {/* Handy rechts, unten angeschnitten */}
      <div style={{ position: "absolute", left: 726, top: 56, width: 250 }}>
        <PhoneFrame android screen="store-feature" alt="" style={{ background: "#111214", boxShadow: "0 30px 60px -18px rgba(0,0,0,0.35), 0 0 0 1px rgba(0,0,0,0.08)" }}>
          <TodayScreen locale={locale} />
        </PhoneFrame>
      </div>
    </div>
  );
}
