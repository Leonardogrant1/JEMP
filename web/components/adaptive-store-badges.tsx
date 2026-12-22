"use client";

import { useSyncExternalStore } from "react";
import { DownloadLink } from "@/components/download-link";
import { StoreBadges } from "@/components/store-badges";

type Platform = "ios" | "android" | "other";

function detect(): Platform {
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) return "android";
  // iPadOS meldet sich als Mac mit Touch
  if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  return "other";
}

const subscribe = () => () => {};

/**
 * Am Handy: nur der passende Store-Badge groß, der andere als kleiner Link darunter.
 * Desktop und Server-Render: beide Badges nebeneinander.
 */
export function AdaptiveStoreBadges({
  source,
  locale,
  className = "",
}: {
  source: string;
  locale: string;
  className?: string;
}) {
  const platform = useSyncExternalStore<Platform>(subscribe, detect, () => "other");

  if (platform === "other") return <StoreBadges source={source} locale={locale} className={className} />;

  const de = locale === "de";
  const other = platform === "ios" ? "android" : "ios";
  return (
    <div className="flex flex-col items-center gap-3 lg:items-start">
      <StoreBadges source={source} locale={locale} only={platform} className={className} />
      <DownloadLink
        source={`${source}-${other}`}
        store={other}
        className="text-sm text-white/45 underline-offset-4 hover:text-white hover:underline"
      >
        {other === "android"
          ? de ? "Auch für Android bei Google Play" : "Also on Google Play for Android"
          : de ? "Auch für iPhone im App Store" : "Also on the App Store for iPhone"}
      </DownloadLink>
    </div>
  );
}
