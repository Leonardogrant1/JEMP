import type { Metadata } from "next";
import { headers } from "next/headers";
import { networkInterfaces } from "node:os";
import Image from "next/image";
import QRCode from "qrcode";
import { IOS_OFFER_URL, IOS_STORE_URL, PLAY_STORE_URL, isOfferActive, readOfferOverride } from "../offer";

// Neujahrsaktion 2027: Desktop-Ziel von jemp.app/neujahr. Der QR-Code führt
// wieder auf /neujahr – dort leitet das Handy je nach Plattform weiter.

export const metadata: Metadata = {
  title: "JEMP – Neujahrsangebot",
  robots: { index: false, follow: false },
};

const COPY = {
  de: {
    eyebrow: "Neujahrsangebot",
    title1: "Dein 2027.",
    title2: "Halber Preis.",
    subtitle: "−50 % auf das JEMP Jahresabo im ersten Jahr. Nur bis 10. Januar 2027.",
    fine: "Danach regulärer Preis · jederzeit kündbar",
    scan: "Scann den Code mit deinem Handy",
    iphone: "iPhone: Der Rabatt wird direkt im App Store eingelöst.",
    android: "Android: JEMP laden und öffnen – das Angebot siehst du in der App.",
    or: "Oder direkt öffnen:",
  },
  en: {
    eyebrow: "New Year offer",
    title1: "Your 2027.",
    title2: "Half price.",
    subtitle: "50% off JEMP yearly for your first year. Only until January 10, 2027.",
    fine: "Regular price after · cancel anytime",
    scan: "Scan the code with your phone",
    iphone: "iPhone: the discount is redeemed right in the App Store.",
    android: "Android: download and open JEMP – you'll see the offer in the app.",
    or: "Or open directly:",
  },
};

/** Dev: localhost durch die LAN-IP dieses Rechners ersetzen, damit das Handy den QR-Code öffnen kann. */
function devReachableHost(host: string) {
  const [name, port] = host.split(":");
  if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(name)) return host;
  const lanIp = Object.values(networkInterfaces())
    .flat()
    .find((iface) => iface && iface.family === "IPv4" && !iface.internal)?.address;
  return lanIp ? `${lanIp}${port ? `:${port}` : ""}` : host;
}

export default async function NewYearDesktopPage({
  searchParams,
}: {
  searchParams: Promise<{ offer?: string }>;
}) {
  const requestHeaders = await headers();
  const override = readOfferOverride((await searchParams).offer);
  const acceptLanguage = requestHeaders.get("accept-language") ?? "";
  // Dev: QR-Code zeigt auf denselben Server (fürs Handy die LAN-IP statt localhost öffnen).
  const qrTarget = new URL("https://jemp.app/neujahr");
  if (process.env.NODE_ENV !== "production") {
    const host = requestHeaders.get("host");
    if (host) qrTarget.href = `http://${devReachableHost(host)}/neujahr`;
    if (override) qrTarget.searchParams.set("offer", override);
  }
  const t = /^de\b/i.test(acceptLanguage.trim()) ? COPY.de : COPY.en;
  const qrSvg = await QRCode.toString(qrTarget.toString(), {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
    color: { dark: "#0b0d12", light: "#ffffff" },
  });

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#0b0d12] px-6 py-16 flex items-center justify-center">
      <div className="pointer-events-none absolute -left-64 -top-64 h-[720px] w-[720px] rounded-full bg-[radial-gradient(circle,rgba(40,157,206,.22)_0%,transparent_62%)]" />
      <div className="pointer-events-none absolute -right-64 -bottom-80 h-[720px] w-[720px] rounded-full bg-[radial-gradient(circle,rgba(59,130,246,.22)_0%,transparent_62%)]" />

      <div className="relative z-10 grid w-full max-w-5xl items-center gap-14 md:grid-cols-[1.15fr_1fr]">
        <div>
          <div className="mb-12 flex items-center gap-3 text-2xl font-black tracking-wider">
            <Image src="/logo.svg" alt="" width={36} height={36} />
            JEMP
          </div>
          <p className="mb-4 text-sm font-bold uppercase tracking-[.14em] text-[#289dce]">{t.eyebrow}</p>
          <h1 className="mb-6 text-5xl font-black leading-[1.05] tracking-tight sm:text-6xl">
            {t.title1}
            <br />
            <span className="bg-brand-gradient bg-clip-text text-transparent">{t.title2}</span>
          </h1>
          <p className="mb-3 max-w-md text-lg leading-relaxed text-white/70">{t.subtitle}</p>
          <p className="text-sm text-white/40">{t.fine}</p>
        </div>

        <div className="rounded-3xl border border-white/10 bg-white/[.04] p-8 text-center">
          <div className="relative mx-auto mb-6 w-fit rounded-2xl bg-white p-5">
            <div className="h-52 w-52 [&_svg]:h-full [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: qrSvg }} />
            <div className="absolute -right-3 -top-3 rounded-full bg-[#289dce] px-3 py-1 text-sm font-black text-white shadow-lg">
              −50%
            </div>
          </div>
          <p className="mb-5 text-lg font-bold">{t.scan}</p>
          <div className="space-y-2 text-left text-sm leading-relaxed text-white/60">
            <p>{t.iphone}</p>
            <p>{t.android}</p>
          </div>
          <p className="mb-3 mt-6 text-xs text-white/40">{t.or}</p>
          <div className="flex justify-center gap-3 text-sm font-bold">
            <a href={isOfferActive(override) ? IOS_OFFER_URL : IOS_STORE_URL} className="rounded-full bg-[#289dce] px-5 py-2.5 hover:opacity-90">App Store</a>
            <a href={PLAY_STORE_URL} className="rounded-full border border-white/20 px-5 py-2.5 hover:bg-white/5">Google Play</a>
          </div>
        </div>
      </div>
    </main>
  );
}
