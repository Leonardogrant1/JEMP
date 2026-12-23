import Image from "next/image";
import { existsSync } from "node:fs";
import path from "node:path";
import { getTranslations } from "next-intl/server";
import { Reveal } from "@/components/reveal";

// Fotos unter public/images/sports/<key>.jpg ablegen (große Karten quer ~1400×900,
// kleine hochkant ~800×1000). Keys = Sportgruppen des Generators:
// field, court, combat, athletics, racket, general. Bis dahin zeigt die Karte einen Platzhalter.
function photoSrc(key: string): string | null {
  const rel = `/images/sports/${key}.jpg`;
  return existsSync(path.join(process.cwd(), "public", rel)) ? rel : null;
}

type Item = { key: string; sport: string; sports: string; focus: string };

function Card({ item, big }: { item: Item; big: boolean }) {
  const src = photoSrc(item.key);
  return (
    <div
      className={`group relative overflow-hidden rounded-3xl border border-white/10 bg-[#14171d] ${
        big ? "aspect-[16/11]" : "aspect-[4/5]"
      }`}
    >
      {src ? (
        <Image
          src={src}
          alt={item.sport}
          fill
          sizes={big ? "(max-width: 640px) 100vw, 50vw" : "(max-width: 640px) 50vw, 25vw"}
          className="object-cover transition-transform duration-700 group-hover:scale-105"
        />
      ) : (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(40,157,206,0.25),transparent_60%),linear-gradient(160deg,#1a1e26,#0d0f14)]">
          <svg
            className={`absolute left-1/2 top-[38%] -translate-x-1/2 -translate-y-1/2 text-white/10 ${big ? "w-1/5" : "w-1/3"}`}
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <circle cx="12" cy="7" r="4" />
            <path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8z" />
          </svg>
          <span className="absolute right-3 top-3 rounded-full bg-white/10 px-2 py-0.5 text-[10px] uppercase tracking-wider text-white/40">
            Foto folgt
          </span>
        </div>
      )}
      {/* Ganzflächiger Verlauf: dunkelt die untere Bildhälfte ab, damit Fotos ruhiger wirken */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/50 to-black/10" />
      <div className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/85 to-transparent pt-32 ${big ? "p-5 sm:p-7" : "p-4 sm:p-5"}`}>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7fd0f0]">{item.sports}</p>
        <p className={`mt-1 font-black tracking-tight ${big ? "text-2xl sm:text-3xl" : "text-lg"}`}>{item.sport}</p>
        <p className={`mt-1 text-white/65 ${big ? "text-sm sm:text-base" : "text-sm"}`}>{item.focus}</p>
      </div>
    </div>
  );
}

export async function SportGrid() {
  const t = await getTranslations("sports");
  const items = t.raw("items") as Item[];
  const [big, small] = [items.slice(0, 2), items.slice(2)];

  return (
    <section className="px-6 py-28 sm:py-36">
      <div className="mx-auto max-w-6xl">
        <Reveal className="mb-14 text-center">
          <h2 className="text-3xl font-black tracking-tight sm:text-5xl">
            {t("headline1")} <span className="bg-brand-gradient bg-clip-text text-transparent">{t("headline2")}</span>
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-white/55 sm:text-lg">{t("subtitle")}</p>
        </Reveal>

        {/* Die zwei größten Gruppen groß, die übrigen vier darunter */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
          {big.map((item, i) => (
            <Reveal key={item.key} delay={i * 80}>
              <Card item={item} big />
            </Reveal>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4 sm:mt-5 sm:gap-5 lg:grid-cols-4">
          {small.map((item, i) => (
            <Reveal key={item.key} delay={(i + 2) * 80}>
              <Card item={item} big={false} />
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
