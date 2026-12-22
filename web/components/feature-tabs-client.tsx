"use client";

import { useEffect, useState } from "react";

const AUTO_ADVANCE_MS = 6000;

export function FeatureTabsClient({
  items,
  phones,
}: {
  items: { title: string; text: string }[];
  phones: React.ReactNode[];
}) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);

  // Wechselt automatisch weiter, bis jemand selbst klickt
  useEffect(() => {
    if (paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setTimeout(() => setActive((a) => (a + 1) % items.length), AUTO_ADVANCE_MS);
    return () => window.clearTimeout(id);
  }, [active, paused, items.length]);

  return (
    <div className="grid items-center gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-20">
      <div className="relative mx-auto h-[540px] w-[250px] sm:h-[600px] sm:w-[280px]">
        <div className="absolute inset-[-25%] rounded-full bg-brand-blue/15 blur-[100px]" aria-hidden="true" />
        {phones.map((phone, i) => (
          <div
            key={i}
            aria-hidden={i !== active}
            className={`absolute inset-0 transition-all duration-500 ease-out ${
              i === active ? "translate-y-0 scale-100 opacity-100" : "pointer-events-none translate-y-4 scale-[0.97] opacity-0"
            }`}
          >
            {phone}
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3" role="tablist">
        {items.map((item, i) => {
          const isActive = i === active;
          return (
            <button
              key={i}
              role="tab"
              aria-selected={isActive}
              onClick={() => {
                setActive(i);
                setPaused(true);
              }}
              className={`relative overflow-hidden rounded-2xl border p-5 text-left transition-colors sm:p-6 ${
                isActive
                  ? "border-[#289dce]/50 bg-[#289dce]/[0.08]"
                  : "border-white/8 bg-white/[0.02] hover:border-white/20"
              }`}
            >
              <p className={`text-lg font-bold tracking-tight ${isActive ? "text-white" : "text-white/70"}`}>
                {item.title}
              </p>
              <div
                className={`grid transition-all duration-300 ${isActive ? "mt-2 grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
              >
                <p className="overflow-hidden text-sm leading-relaxed text-white/60 sm:text-base">{item.text}</p>
              </div>
              {isActive && !paused && (
                <span
                  key={active}
                  className="absolute bottom-0 left-0 h-0.5 bg-brand-gradient"
                  style={{ animation: `tab-progress ${AUTO_ADVANCE_MS}ms linear forwards` }}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
