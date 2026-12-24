import Image from "next/image";
import { existsSync } from "node:fs";
import path from "node:path";

// App-Screens liegen als Hochkant-PNG (z. B. 1206×2622) unter public/images/screens/<name>.png.
// Fehlt eine Datei, zeigt der Rahmen einen Platzhalter mit dem Namen des Screens.
export const SCREEN_DIR = "/images/screens";

export function screenSrc(name: string): string | null {
  const rel = `${SCREEN_DIR}/${name}.png`;
  return existsSync(path.join(process.cwd(), "public", rel)) ? rel : null;
}

function Placeholder({ label }: { label: string }) {
  return (
    <div className="absolute inset-0 flex flex-col bg-[#0b0d12] px-[7%] pt-[16%]">
      <div className="h-[3.2%] w-[40%] rounded-full bg-white/15" />
      <div className="mt-[3%] h-[2%] w-[25%] rounded-full bg-white/8" />
      <div className="mt-[7%] aspect-[16/10] w-full rounded-[10%/16%] bg-gradient-to-br from-brand-cyan/30 to-brand-blue/30" />
      <div className="mt-[6%] space-y-[5%]">
        {[70, 55, 62].map((w) => (
          <div key={w} className="flex items-center gap-[6%] rounded-xl bg-white/[0.05] p-[5%]">
            <div className="aspect-square w-[16%] rounded-lg bg-white/10" />
            <div className="h-[0.55rem] rounded-full bg-white/12" style={{ width: `${w}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-auto mb-[10%] text-center text-[10px] font-medium uppercase tracking-[0.2em] text-white/35">
        {label}
      </div>
    </div>
  );
}

/** iPhone-Rahmen in CSS. Breite über className steuern; Höhe folgt dem Seitenverhältnis. */
export function PhoneFrame({
  screen,
  alt,
  className = "",
  priority = false,
  sizes = "320px",
  children,
  style,
  android = false,
}: {
  screen: string;
  style?: React.CSSProperties;
  /** Kamera-Loch statt Dynamic Island (Play-Store-Screenshots) */
  android?: boolean;
  alt: string;
  className?: string;
  priority?: boolean;
  sizes?: string;
  /** Nachgebauter Screen; wird gezeigt, solange kein PNG für `screen` existiert */
  children?: React.ReactNode;
}) {
  const src = screenSrc(screen);
  return (
    <div
      className={`relative aspect-[1206/2622] rounded-[14%/6.5%] bg-[#1c1f26] p-[3.2%] shadow-[0_40px_80px_-20px_rgba(0,0,0,0.8),0_0_0_1px_rgba(255,255,255,0.12),inset_0_0_0_1px_rgba(255,255,255,0.06)] ${className}`}
      style={style}
    >
      <div className="relative h-full w-full overflow-hidden rounded-[11.5%/5.3%] bg-black">
        {src ? (
          <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className="object-cover object-top" />
        ) : (
          (children ?? <Placeholder label={alt} />)
        )}
        {android ? (
          /* Kamera-Loch */
          <div style={{ position: "absolute", left: "50%", top: "1.9%", width: "3.6%", aspectRatio: "1", transform: "translateX(-50%)", borderRadius: "50%", background: "#000", boxShadow: "0 0 0 2px #111" }} />
        ) : (
          /* Dynamic Island */
          <div className="absolute left-1/2 top-[1.6%] h-[3.4%] w-[30%] -translate-x-1/2 rounded-full bg-black" />
        )}
      </div>
    </div>
  );
}
