"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

// 69,99 € Jahresabo − 19 % MwSt. − 30 % Store-Gebühr ≈ 41 € netto → 50 % ≈ 20,60 €; bewusst abgerundet (nur Motivation, Abrechnung erfolgt real)
const COMMISSION_PER_YEAR = 20;
const MIN = 5;
const MAX = 100;

export function CreatorCalculator() {
  const t = useTranslations("creatorLanding.calculator");
  const locale = useLocale();
  const [perMonth, setPerMonth] = useState(10);

  const fmt = (n: number) =>
    new Intl.NumberFormat(locale === "de" ? "de-DE" : "en-US", {
      style: "currency",
      currency: "EUR",
      maximumFractionDigits: 0,
    }).format(n);

  const firstYear = perMonth * 12 * COMMISSION_PER_YEAR;
  const pct = ((perMonth - MIN) / (MAX - MIN)) * 100;

  return (
    <div className="mx-auto max-w-4xl overflow-hidden rounded-[2rem] border border-white/10 bg-gradient-to-b from-white/[0.06] to-white/[0.02] shadow-2xl shadow-black/40">
      <div className="grid md:grid-cols-[1.1fr_1fr]">
        <div className="p-7 sm:p-9">
          <div className="flex items-end justify-between gap-4">
            <label htmlFor="subs-per-month" className="text-white/60">
              {t("sliderLabel")}
            </label>
            <span className="text-4xl font-black tabular-nums">{perMonth}</span>
          </div>
          <input
            id="subs-per-month"
            type="range"
            min={MIN}
            max={MAX}
            step={1}
            value={perMonth}
            onChange={(e) => setPerMonth(Number(e.target.value))}
            className="creator-range mt-6 w-full"
            style={{ ["--pct" as string]: `${pct}%` }}
          />
          <div className="mt-2 flex justify-between text-xs text-white/35">
            <span>{MIN}</span>
            <span>{MAX}</span>
          </div>
          <p className="mt-7 text-sm leading-relaxed text-white/45">{t("assumption")}</p>
        </div>

        <div className="relative border-t border-white/10 p-7 sm:p-9 md:border-l md:border-t-0">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_70%_30%,rgba(40,157,206,0.18),transparent_65%)]" />
          <div className="relative">
            <p className="text-white/60">{t("firstYear")}</p>
            <p className="mt-1 bg-brand-gradient bg-clip-text text-5xl font-black tabular-nums tracking-tight text-transparent sm:text-6xl">
              {fmt(firstYear)}
            </p>
            <div className="mt-7 rounded-2xl border border-brand-cyan/25 bg-brand-cyan/[0.07] p-4">
              <p className="text-sm text-white/60">{t("renewals")}</p>
              <p className="mt-0.5 text-2xl font-black tabular-nums">
                {t("upTo")} +{fmt(firstYear)}
                <span className="ml-1 text-base font-bold text-white/50">{t("perYear")}</span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
