// Rendert die App-Store-Screenshots aus app/store-shots/[slide] als JPG (1320×2868).
// Voraussetzung: `npm run dev` läuft (Standard http://localhost:3000).
// Aufruf: node scripts/render-store-shots.mjs [slide ...] [--locale=de,en] [--out=DIR] [--base=URL]
// Braucht puppeteer-core + lokales Chrome (PUPPETEER_CORE=Pfad zum Modul, CHROME=Pfad zu Chrome).
import { mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const puppeteer = require(process.env.PUPPETEER_CORE || "puppeteer-core");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const ALL = ["1-today", "2-chat", "3-session", "4-exercise", "5-score", "6-progress", "7-reviews"];
const args = process.argv.slice(2);
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.split("=")[1] ?? d;
const slides = args.filter((a) => !a.startsWith("--"));
const locales = opt("locale", "de,en").split(",");
const out = path.resolve(opt("out", "store-shots-out"));
const base = opt("base", "http://localhost:3000");
const devices = opt("device", "iphone,ipad,android,tablet").split(",");
// iPhone 6,9": 1320×2868 · iPad 13": 2064×2752 · Play-Handy 1080×1920 · Play-Tablet 1620×2880 (beide 9:16)
const VIEWPORT = { iphone: { width: 440, height: 956, deviceScaleFactor: 3 }, ipad: { width: 1032, height: 1376, deviceScaleFactor: 2 }, android: { width: 450, height: 800, deviceScaleFactor: 2.4 }, tablet: { width: 540, height: 960, deviceScaleFactor: 3 } };

mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
try {
  const page = await browser.newPage();
  // `feature` als einziger Slide: nur die Vorstellungsgrafik rendern
  const featureOnly = slides.length === 1 && slides[0] === "feature";
  for (const device of featureOnly ? [] : devices) {
  await page.setViewport(VIEWPORT[device]);
  for (const locale of locales) {
    // Bewertungen stammen aus dem App Store; Play-Richtlinien raten von Bewertungen in Screenshots ab
    for (const slide of (slides.length ? slides : ALL).filter((s) => !["android", "tablet"].includes(device) || s !== "7-reviews")) {
      const res = await page.goto(`${base}/store-shots/${slide}?locale=${locale}&device=${device}`, { waitUntil: "networkidle0" });
      if (!res?.ok()) throw new Error(`${slide} (${locale}): HTTP ${res?.status()}`);
      await page.evaluate(() => document.fonts.ready);
      // Next-Dev-Overlay ausblenden
      await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
      const el = await page.$("#shot");
      const file = path.join(out, device === "iphone" ? "iphone-6.9" : device, locale, `${slide}.jpg`);
      mkdirSync(path.dirname(file), { recursive: true });
      await el.screenshot({ path: file, type: "jpeg", quality: 95 });
      console.log(file);
      // 6,3"-Feld in App Store Connect verlangt 1206×2622 (gleiches Seitenverhältnis wie 6,9")
      if (device === "iphone") {
        const small = path.join(out, "iphone-6.3", locale, `${slide}.jpg`);
        mkdirSync(path.dirname(small), { recursive: true });
        execFileSync("sips", ["-z", "2622", "1206", file, "--out", small], { stdio: "ignore" });
        console.log(small);
      }
    }
  }
  }
  // Play-Vorstellungsgrafik 1024×500 (mit --feature-out=DIR, Standard: neben den Screenshots)
  const featureOut = path.resolve(opt("feature-out", path.join(out, "feature")));
  mkdirSync(featureOut, { recursive: true });
  await page.setViewport({ width: 1024, height: 500, deviceScaleFactor: 1 });
  for (const locale of locales) {
    const res = await page.goto(`${base}/store-shots/feature?locale=${locale}`, { waitUntil: "networkidle0" });
    if (!res?.ok()) throw new Error(`feature (${locale}): HTTP ${res?.status()}`);
    await page.evaluate(() => document.fonts.ready);
    await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
    const file = path.join(featureOut, `feature-graphic-${locale}.jpg`);
    await (await page.$("#shot")).screenshot({ path: file, type: "jpeg", quality: 95 });
    console.log(file);
  }
} finally {
  await browser.close();
}
