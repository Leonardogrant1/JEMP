import { notFound } from "next/navigation";
import { ScoreScreen } from "@/components/app-screens";
import { PhoneFrame } from "@/components/phone-frame";
import { Paywall, type Variant } from "../paywall";

// Eine Paywall-Variante bildschirmfüllend: /paywall-lab/a?locale=de|en&device=iphone|se|android
// Ohne `device` (z. B. am echten Handy) ohne nachgebaute Statusleiste.
const SAFE = {
  iphone: { top: 59, bottom: 26, frame: "island" },
  se: { top: 20, bottom: 0, frame: "bar" },
  android: { top: 32, bottom: 8, frame: "punch" },
} as const;

export default async function PaywallPage({ params, searchParams }: { params: Promise<{ variant: string }>; searchParams: Promise<{ locale?: string; device?: string; photo?: string; trial?: string; promo?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { variant } = await params;
  if (!["a", "a2", "b", "c", "std"].includes(variant)) notFound();
  const { locale: l, device, photo, trial, promo } = await searchParams;
  const locale = l === "en" ? "en" : "de";
  const d = device && device in SAFE ? SAFE[device as keyof typeof SAFE] : null;
  return (
    <Paywall
      variant={variant as Variant}
      trial={trial !== "0"}
      promo={promo}
      image={photo === "ball" || photo === "ropes" ? photo : "box"}
      locale={locale}
      platform={device === "android" ? "android" : "ios"}
      safe={{ top: d?.top ?? 16, bottom: d?.bottom ?? 8 }}
      frame={d?.frame ?? null}
      screen={variant === "c" ? <PhoneFrame screen="score" alt="JEMP" android={device === "android"}><ScoreScreen locale={locale} /></PhoneFrame> : undefined}
    />
  );
}
