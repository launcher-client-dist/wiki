/** What every social card shares: the wiki's dark colours, the footer with the logo and the page's address, chips. */
import { LANGS, type Lang } from "../i18n.ts";
import { SITE_URL } from "../routes.ts";
import { BODY, DISPLAY, box, img, picture, text, type Child, type Node, type Style } from "./render.ts";
import { fitText, missingCjk, textWidth, type FontKey } from "./text.ts";

/** The wiki's dark tokens (src/styles/tokens.css). */
export const C = {
  bg: "#0e1013", bgDeep: "#0a0b0d", surface: "#15181c", surface2: "#1b1f24", surface3: "#252a31",
  border: "#2a2f37", borderStrong: "#3b424d", text: "#e9eaee", muted: "#b2b7c2", faint: "#979ca8",
  accent: "#86d957", accentText: "#9be86d", sun: "#ffd34e",
};

export const FOOT = 64;
export const PAD = 56;

/** A card's address: /og/<section>/<en slug>.<ext> for English (the old item cards' address), /og/<lang>/... else. */
export function ogPath(section: "items" | "places", slugEn: string, lang: Lang, ext: "png" | "jpg"): string {
  return `/og/${lang === "en" ? "" : `${lang}/`}${section}/${slugEn}.${ext}`;
}

/** The languages whose cards live under /og/<lang>/ (every one but English). */
export const PREFIXED_LANGS = LANGS.filter((l) => l !== "en");

/** The page's address as the footer shows it ("wiki.opengea.tech/en/items/serpent-sword"). */
export function shownUrl(path: string): string {
  return `${new URL(SITE_URL).host}${path}`.replace(/\/$/, "");
}

export async function footer(path: string): Promise<Node> {
  const logo = await picture("/favicon.svg", 36, 36, "pixel");
  const url = fitText(shownUrl(path), "rubik-400", 760, 22, 16);
  return box({ position: "absolute", left: 0, right: 0, bottom: 0, height: FOOT, alignItems: "center", justifyContent: "space-between", padding: `0 ${PAD}px`, background: C.bgDeep, borderTop: `1px solid ${C.border}` },
    box({ alignItems: "center", gap: 14 },
      logo ? img(logo) : null,
      box({ fontFamily: DISPLAY, fontSize: 28, color: C.text },
        text({}, "Opengea "), text({ color: C.accent, marginLeft: 8 }, "Wiki"))),
    text({ fontFamily: BODY, fontSize: url.size, color: C.muted }, url.text));
}

/** The small capitals line above a name ("ITEM · REGULAR WEAPON"). */
export function kicker(value: string, width: number): Node {
  const upper = value.toLocaleUpperCase();
  const f = fitText(upper, "rubik-600", width, 22, 16, 0.14);
  return text({ fontFamily: BODY, fontSize: f.size, fontWeight: 600, letterSpacing: "0.14em", color: C.accentText }, f.text);
}

/** A name in the pixel font, as large as fits `width`. */
export function title(value: string, width: number, max: number, min: number, style: Style = {}): Node {
  const f = fitText(value, "pixelify-400", width, max, min, 0.01);
  return text({ fontFamily: DISPLAY, fontSize: f.size, lineHeight: 1, letterSpacing: "0.01em", color: C.text, ...style }, f.text);
}

/** A rounded tag; `parts`: plain text, or [text, style] for a highlighted piece. */
export function chip(parts: (string | [string, Style])[], style: Style = {}): Node {
  return box({ alignItems: "center", gap: 8, padding: "8px 16px", border: `1px solid ${C.borderStrong}`, borderRadius: 999, background: C.surface2, fontFamily: BODY, fontSize: 22, color: C.muted, ...style },
    parts.map((p) => (typeof p === "string" ? text({}, p) : text({ fontWeight: 600, color: C.text, ...p[1] }, p[0]))));
}

/** A chip's width, for laying out rows of chips before drawing them. */
export function chipWidth(parts: (string | [string, Style])[]): number {
  const t = parts.map((p) => (typeof p === "string" ? p : p[0]));
  return t.reduce((w, s, i) => w + textWidth(s, typeof parts[i] === "string" ? "rubik-400" : "rubik-600", 22), 0) + 8 * (parts.length - 1) + 34;
}

/** The chips that fit in `rows` rows of `width`, in order (a chip that doesn't fit is left out). */
export function chipRows(chips: (string | [string, Style])[][], width: number, rows: number, gap = 10): (string | [string, Style])[][] {
  const out: (string | [string, Style])[][] = [];
  let row = 0;
  let x = 0;
  for (const c of chips) {
    const w = Math.min(chipWidth(c), width);
    if (x > 0 && x + gap + w > width) {
      if (row + 1 >= rows) continue;
      row++;
      x = 0;
    }
    x += (x > 0 ? gap : 0) + w;
    out.push(c);
  }
  return out;
}

/** How many rows the chips take in `width` (at most `max`). */
export function rowsOf(chips: (string | [string, Style])[][], width: number, max: number, gap = 10): number {
  let rows = chips.length ? 1 : 0;
  let x = 0;
  for (const c of chips) {
    const w = Math.min(chipWidth(c), width);
    if (x > 0 && x + gap + w > width) {
      if (rows >= max) break;
      rows++;
      x = 0;
    }
    x += (x > 0 ? gap : 0) + w;
  }
  return rows;
}

/** A text fitted into a box, for a short label or a name in a tile. */
export function fitted(value: string, font: FontKey, width: number, max: number, min: number, style: Style = {}, spacing = 0): Node {
  const f = fitText(value, font, width, max, min, spacing);
  return text({ fontFamily: BODY, fontSize: f.size, fontWeight: font === "rubik-600" ? 600 : 400, ...style }, f.text);
}

/** The whole card: the page's colour, the content, the footer. */
export function frame(children: Child[], foot: Node): Node {
  return box({ position: "relative", width: 1200, height: 630, background: C.bg, color: C.text, fontFamily: BODY }, ...children, foot);
}

const reported = new Set<string>();
/** Name, once per build, the Chinese characters a card needs and its font lacks (the font files are made again with them). */
export function checkGlyphs(strings: string[]): void {
  const missing = missingCjk(strings.join("")).filter((c) => !reported.has(c));
  if (!missing.length) return;
  for (const c of missing) reported.add(c);
  console.warn(`[og cards] the Chinese font lacks ${missing.join("")}: make the font files again`);
}
