import { DownloadLink } from "@/components/download-link";

function AppleIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" />
    </svg>
  );
}

function PlayIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#00d7fe"
        d="M3.6 1.8c-.3.3-.5.8-.5 1.4v17.6c0 .6.2 1.1.5 1.4l.1.1 9.9-9.9v-.2L3.7 1.7z"
      />
      <path
        fill="#ffce00"
        d="m16.9 15.7-3.3-3.3v-.2l3.3-3.3.1.1 3.9 2.2c1.1.6 1.1 1.7 0 2.3l-3.9 2.2z"
      />
      <path
        fill="#ff3a44"
        d="M17 15.6 13.6 12.2 3.6 22.2c.4.4 1 .4 1.7.1l11.7-6.7"
      />
      <path fill="#00f076" d="M17 8.8 5.3 2.1c-.7-.4-1.3-.3-1.7.1l10 10z" />
    </svg>
  );
}

type Size = "sm" | "lg";

function Badge({
  store,
  source,
  size,
  top,
  bottom,
  icon,
}: {
  store: "ios" | "android";
  source: string;
  size: Size;
  top: string;
  bottom: string;
  icon: React.ReactNode;
}) {
  const pad =
    size === "lg"
      ? "h-14 px-5 gap-3 rounded-2xl"
      : "h-10 px-3.5 gap-2 rounded-xl";
  return (
    <DownloadLink
      source={source}
      store={store}
      ariaLabel={`${top} ${bottom}`}
      className={`group inline-flex items-center ${pad} bg-black border border-white/20 text-white hover:border-white/50 hover:bg-white/[0.04] transition-colors`}
    >
      {icon}
      <span className="flex flex-col items-start leading-none">
        <span
          className={
            size === "lg"
              ? "text-[10px] text-white/70"
              : "text-[8px] text-white/70"
          }
        >
          {top}
        </span>
        <span
          className={
            size === "lg"
              ? "text-xl font-bold tracking-tight mt-0.5"
              : "text-[15px] font-bold tracking-tight mt-px"
          }
        >
          {bottom}
        </span>
      </span>
    </DownloadLink>
  );
}

export function StoreBadges({
  source,
  locale,
  size = "lg",
  className = "",
  only,
}: {
  source: string;
  locale: string;
  size?: Size;
  className?: string;
  /** Nur einen Store zeigen (für die geräteabhängige Hero-Variante) */
  only?: "ios" | "android";
}) {
  const de = locale === "de";
  const iconCls = size === "lg" ? "w-7 h-7" : "w-5 h-5";
  return (
    <div className={`flex flex-wrap items-center gap-3 ${className}`}>
      {only !== "android" && (
        <Badge
          store="ios"
          source={`${source}-ios`}
          size={size}
          top={de ? "Laden im" : "Download on the"}
          bottom="App Store"
          icon={<AppleIcon className={iconCls} />}
        />
      )}
      {only !== "ios" && (
        <Badge
          store="android"
          source={`${source}-android`}
          size={size}
          top={de ? "Jetzt bei" : "Get it on"}
          bottom="Google Play"
          icon={<PlayIcon className={iconCls} />}
        />
      )}
    </div>
  );
}
