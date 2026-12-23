import { SvgIcon } from "@/components/ion-icon";
import de from "@/messages/de.json";
import en from "@/messages/en.json";

// Bewertungs-Screenshot: echte App-Store-Reviews aus den Website-Texten (messages/*.json),
// damit Store und Website dieselben Zitate zeigen. EN-Zitate sind als übersetzt gekennzeichnet.
type Locale = "de" | "en";

// Reihenfolge: kurze, konkrete Zitate zuerst; das lange von jasemin.asl passt nicht auf die Fläche
const PICK = ["Galli991", "John Brandon lee", "Azim.aro", "alexxxxxytdf"];

function Stars({ size }: { size: number }) {
  return <div style={{ fontSize: size, letterSpacing: size * 0.18, color: "#f5b301", lineHeight: 1 }}>★★★★★</div>;
}

export function ReviewsShot({ locale }: { locale: Locale }) {
  const t = (locale === "de" ? de : en).testimonials;
  const items = PICK.map((name) => t.items.find((i) => i.name === name)!);
  const laurel = (side: "left" | "right") => <SvgIcon src={`/images/icons/laurel_${side}.svg`} size="64px" color="#0b0d12" />;

  return (
    <div style={{ position: "relative", padding: "70px 26px 0", textAlign: "center" }}>
      <h1 style={{ margin: 0, fontSize: 44, fontWeight: 900, lineHeight: 1.04, letterSpacing: -1 }}>
        {t.headline1}
        <br />
        {t.headline2}
      </h1>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 14, margin: "30px 0 28px" }}>
        {laurel("left")}
        <div>
          <div style={{ fontSize: 52, fontWeight: 900, lineHeight: 1, letterSpacing: -1 }}>{locale === "de" ? "4,8" : "4.8"}</div>
          <div style={{ margin: "8px 0 6px" }}>
            <Stars size={18} />
          </div>
          <div style={{ fontSize: 13, color: "rgba(11,13,18,0.6)" }}>{locale === "de" ? "Bewertung im App Store" : "App Store rating"}</div>
        </div>
        {laurel("right")}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 14, textAlign: "left" }}>
        {items.map((r) => (
          <div
            key={r.name}
            style={{ background: "#fff", borderRadius: 22, padding: "18px 20px", boxShadow: "0 12px 30px -12px rgba(0,0,0,0.22), 0 0 0 1px rgba(0,0,0,0.05)" }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
              <span style={{ fontSize: 15, fontWeight: 700 }}>{r.name}</span>
              <Stars size={13} />
            </div>
            <div style={{ fontSize: 17, lineHeight: 1.4, color: "#1f2228" }}>{r.quote}</div>
          </div>
        ))}
      </div>
      {locale === "en" && (
        <div style={{ marginTop: 12, fontSize: 11, color: "rgba(11,13,18,0.5)" }}>App Store reviews, translated from German</div>
      )}
    </div>
  );
}
