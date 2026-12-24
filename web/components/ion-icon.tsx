import type { CSSProperties } from "react";
import glyphs from "@/lib/ionicons-glyphmap.json";

// Echte Ionicons aus der App (@expo/vector-icons): Font unter /fonts/Ionicons.ttf,
// Glyph-Codes aus dem Glyphmap der App. Größe als CSS-Länge (z. B. "4.1cqw").
const MAP = glyphs as Record<string, number>;

export function Ion({ name, size, color, style }: { name: string; size: string; color: string; style?: CSSProperties }) {
  const code = MAP[name];
  if (code === undefined) throw new Error(`Ionicon fehlt: ${name}`);
  return (
    <span
      aria-hidden="true"
      style={{
        fontFamily: "Ionicons",
        fontSize: size,
        lineHeight: 1,
        width: size,
        height: size,
        color,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        fontStyle: "normal",
        fontWeight: "normal",
        ...style,
      }}
    >
      {String.fromCodePoint(code)}
    </span>
  );
}

/** Weiße App-SVG (assets/icons/*_white.svg) per CSS-Maske einfärben, wie currentColor in der App. */
export function SvgIcon({ src, size, color }: { src: string; size: string; color: string }) {
  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        flexShrink: 0,
        display: "inline-block",
        background: color,
        WebkitMask: `url(${src}) center / contain no-repeat`,
        mask: `url(${src}) center / contain no-repeat`,
      }}
    />
  );
}
