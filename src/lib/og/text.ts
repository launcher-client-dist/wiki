/**
 * Text widths for the social cards, from the fonts' own advance widths (src/og/fonts/metrics.json, made with the
 * font files): a long name is fitted before it is drawn (a smaller size first, then an ellipsis).
 */
import metrics from "../../og/fonts/metrics.json" with { type: "json" };

export type FontKey = "pixelify-400" | "rubik-400" | "rubik-600";

const M = metrics as unknown as Record<FontKey, Record<string, number>> & { cjk: string; cjkWidths: Record<string, number> };
const CJK = new Set(M.cjk);

/** Whether the Chinese font holds this character (the card would draw nothing for it otherwise). */
export function isCjk(c: string): boolean {
  return (c.codePointAt(0) ?? 0) >= 0x2e80;
}

/** The Chinese characters of a text the cards' Chinese font lacks (the font files are made again with them). */
export function missingCjk(text: string): string[] {
  return [...text].filter((c) => isCjk(c) && !CJK.has(c));
}

/** A text's width in px at `size`, with `spacing` (em) after each character, as satori lays it out. */
export function textWidth(text: string, font: FontKey, size: number, spacing = 0): number {
  const table = M[font];
  let em = 0;
  for (const c of text) {
    // the Chinese font stands in for any character the font lacks (one em for a Chinese character)
    em += table[c] ?? (isCjk(c) ? 1 : M.cjkWidths[c] ?? M["rubik-400"][c] ?? 0.6);
    em += spacing;
  }
  return em * size;
}

export interface Fitted {
  text: string;
  size: number;
}

/** The largest size from `max` down to `min` at which the text fits `width`; past `min`, the text cut with "…". */
export function fitText(text: string, font: FontKey, width: number, max: number, min: number, spacing = 0): Fitted {
  for (let size = max; size >= min; size -= 2) if (textWidth(text, font, size, spacing) <= width) return { text, size };
  const chars = [...text];
  while (chars.length > 1 && textWidth(`${chars.join("").trimEnd()}…`, font, min, spacing) > width) chars.pop();
  return { text: `${chars.join("").trimEnd()}…`, size: min };
}
