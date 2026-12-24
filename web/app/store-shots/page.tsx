import { notFound } from "next/navigation";

// Übersicht aller Store-Screenshots (nur lokal). /store-shots?locale=de|en&device=iphone|ipad
const SLIDES = ["1-today", "2-chat", "3-session", "4-exercise", "5-score", "6-progress", "7-reviews"];
const SIZE = { iphone: { w: 440, h: 956, scale: 0.75 }, ipad: { w: 1032, h: 1376, scale: 0.4 }, android: { w: 450, h: 800, scale: 0.8 }, tablet: { w: 540, h: 960, scale: 0.7 } };

export default async function StoreShotsOverview({ searchParams }: { searchParams: Promise<{ locale?: string; device?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { locale: rawLocale, device: rawDevice } = await searchParams;
  const locale = rawLocale === "en" ? "en" : "de";
  const device = rawDevice === "ipad" ? "ipad" : rawDevice === "android" ? "android" : rawDevice === "tablet" ? "tablet" : "iphone";
  const { w, h, scale } = SIZE[device];
  const link = (l: string, d: string, label: string, active: boolean) => (
    <a href={`?locale=${l}&device=${d}`} style={{ fontWeight: active ? 700 : 400 }}>
      {label}
    </a>
  );
  return (
    <div style={{ minHeight: "100vh", background: "#e5e5ea", padding: 32, fontFamily: "Satoshi, sans-serif", color: "#0b0d12" }}>
      <style>{"nextjs-portal{display:none!important}"}</style>
      <div style={{ display: "flex", gap: 16, alignItems: "baseline", marginBottom: 24 }}>
        <h1 style={{ fontSize: 22, fontWeight: 900, margin: 0 }}>Store-Screenshots</h1>
        {link("de", device, "DE", locale === "de")}
        {link("en", device, "EN", locale === "en")}
        <span style={{ opacity: 0.3 }}>|</span>
        {link(locale, "iphone", "iPhone", device === "iphone")}
        {link(locale, "ipad", "iPad", device === "ipad")}
        {link(locale, "android", "Android", device === "android")}
        {link(locale, "tablet", "Android-Tablet", device === "tablet")}
      </div>
      <div style={{ display: "flex", gap: 20, overflowX: "auto", paddingBottom: 16 }}>
        {SLIDES.filter((s) => !["android", "tablet"].includes(device) || s !== "7-reviews").map((s) => {
          const src = `/store-shots/${s}?locale=${locale}&device=${device}`;
          return (
            <a key={s} href={src} style={{ flexShrink: 0, width: w * scale, height: h * scale, overflow: "hidden", borderRadius: 16, boxShadow: "0 6px 20px rgba(0,0,0,0.15)", display: "block" }}>
              <iframe src={src} title={s} style={{ width: w, height: h, border: 0, transform: `scale(${scale})`, transformOrigin: "0 0", pointerEvents: "none" }} />
            </a>
          );
        })}
      </div>
    </div>
  );
}
