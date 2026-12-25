import { notFound } from "next/navigation";

// Paywall-Entwürfe nebeneinander (nur lokal). /paywall-lab?locale=de|en&device=iphone|se|android
const VARIANTS = [["std", "", "Standard (B im A/B-Test)"], ["std", "&promo=MAKSYM10", "Creator-Code"], ["std", "&promo=MAKSYM10&trial=0", "Creator-Code · Testphase schon genutzt"], ["std", "&trial=0", "Standard · Testphase schon genutzt"], ["a2", "", "Neujahr (in Superwall)"]] as const;
const SIZE = { iphone: [393, 852, 48, "iPhone"], se: [375, 667, 20, "iPhone SE"], android: [412, 892, 36, "Android"] } as const;
type Device = keyof typeof SIZE;

export default async function PaywallLab({ searchParams }: { searchParams: Promise<{ locale?: string; device?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const q = await searchParams;
  const locale = q.locale === "en" ? "en" : "de";
  const device: Device = q.device && q.device in SIZE ? (q.device as Device) : "iphone";
  const [w, h, radius] = SIZE[device];
  const link = (l: string, d: string, label: string, active: boolean) => (
    <a key={label} href={`?locale=${l}&device=${d}`} style={{ fontWeight: active ? 700 : 400, padding: "8px 0" }}>{label}</a>
  );
  return (
    <div style={{ minHeight: "100vh", background: "#e5e5ea", padding: 32, color: "#0b0d12", fontFamily: "Satoshi, sans-serif" }}>
      <style>{"nextjs-portal{display:none!important}"}</style>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "baseline", marginBottom: 20 }}>
        <h1 style={{ fontSize: 22, fontWeight: 900, margin: 0 }}>Paywall-Lab</h1>
        {link("de", device, "DE", locale === "de")}
        {link("en", device, "EN", locale === "en")}
        <span style={{ opacity: 0.3 }}>|</span>
        {(Object.keys(SIZE) as Device[]).map((d) => link(locale, d, SIZE[d][3], d === device))}
      </div>
      <div style={{ display: "flex", gap: 32, overflowX: "auto", paddingBottom: 24 }}>
        {VARIANTS.map(([v, query, label]) => {
          const src = `/paywall-lab/${v}?locale=${locale}&device=${device}${query}`;
          return (
            <div key={label} style={{ flexShrink: 0 }}>
              <a href={src} style={{ display: "block", marginBottom: 10, fontWeight: 700 }}>{label}</a>
              <iframe src={src} title={label} width={w} height={h} style={{ display: "block", border: 0, borderRadius: radius, boxShadow: "0 0 0 8px #1c1f26, 0 20px 50px rgba(0,0,0,.3)", margin: 8 }} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
