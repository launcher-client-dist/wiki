/**
 * The social cards' renderer: a card is a tree of boxes (src/lib/og/item-card.ts, place-card.ts) laid out and turned
 * into an SVG by satori (text as outlines, fonts from src/og/fonts), drawn by resvg, encoded by sharp (a palette PNG,
 * or a JPEG for a card over a picture).
 * Pictures are scaled with sharp before they go in (pixel art with nearest-neighbour, renders smooth).
 *
 * Each card is cached on disk by what it shows and the checksums of its pictures (node_modules/.cache/og-cards): a
 * rebuild draws only the cards whose data changed. Cards render a few at a time (resvg works off the main thread).
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import satori from "satori";
import { renderAsync } from "@resvg/resvg-js";
import sharp from "sharp";

/** Bump to redraw every card (a change in how cards look). */
const LOOK = 1;

const ROOT = pathToFileURL(`${process.cwd()}/`);
const PUBLIC = new URL("public/", ROOT);
const FONTS = new URL("src/og/fonts/", ROOT);
const CACHE = new URL("node_modules/.cache/og-cards/", ROOT);

export const W = 1200;
export const H = 630;

// --- boxes -------------------------------------------------------------------------------------------------------

export type Style = Record<string, string | number | undefined>;
export interface Node {
  type: string;
  props: { style?: Style; children?: Child | Child[]; src?: string; width?: number; height?: number };
}
export type Child = Node | string | null | undefined | false;

/** A box: a flex container (satori lays out flex only). */
export function box(style: Style, ...children: (Child | Child[])[]): Node {
  const kids = children.flat().filter((c): c is Node | string => c !== null && c !== undefined && c !== false && c !== "");
  return { type: "div", props: { style: { display: "flex", boxSizing: "border-box", ...style }, children: kids } };
}

/** A line of text. */
export function text(style: Style, value: string): Node {
  return { type: "div", props: { style: { display: "flex", whiteSpace: "nowrap", ...style }, children: value } };
}

/** A picture (a data URL from `picture`). */
export function img(pic: Picture, style: Style = {}): Node {
  return { type: "img", props: { src: pic.src, width: pic.width, height: pic.height, style: { width: pic.width, height: pic.height, ...style } } };
}

// --- fonts -------------------------------------------------------------------------------------------------------

type FontDef = { name: string; data: Buffer; weight: 400 | 600 | 700; style: "normal" };
let fontsP: Promise<FontDef[]> | undefined;
function fonts(): Promise<FontDef[]> {
  fontsP ??= (async () => {
    const f = async (file: string, name: string, weight: 400 | 600 | 700): Promise<FontDef> => ({ name, data: await readFile(new URL(file, FONTS)), weight, style: "normal" });
    return Promise.all([
      f("pixelify-sans-latin-400.ttf", "Pixelify Sans", 400),
      f("pixelify-sans-latin-ext-400.ttf", "Pixelify Sans Ext", 400),
      f("rubik-latin-400.ttf", "Rubik", 400),
      f("rubik-latin-600.ttf", "Rubik", 600),
      f("rubik-latin-ext-400.ttf", "Rubik Ext", 400),
      f("rubik-latin-ext-600.ttf", "Rubik Ext", 600),
      f("noto-sans-sc-400.ttf", "Noto Sans SC", 400),
      f("noto-sans-sc-700.ttf", "Noto Sans SC", 700),
    ]);
  })();
  return fontsP;
}

/** The font stacks: Latin, then its extended set, then Chinese. */
export const DISPLAY = "'Pixelify Sans', 'Pixelify Sans Ext', 'Noto Sans SC'";
export const BODY = "Rubik, 'Rubik Ext', 'Noto Sans SC'";

// --- pictures ----------------------------------------------------------------------------------------------------

export interface Picture {
  src: string;
  width: number;
  height: number;
}

const pictures = new Map<string, Promise<Picture | null>>();

/**
 * A picture from public/ (a site path such as "/icons/items/248.png"), fitted inside `w` x `h`:
 * - pixel: scaled by a whole number with nearest-neighbour (item and NPC sprites, the UI's icons);
 * - smooth: scaled to fit (monster renders); `glow` puts a light halo around its outline, so a dark monster reads on
 *   a dark card;
 * - cover: cropped to fill `w` x `h` (a place's picture).
 * null when the file is missing.
 */
export function picture(path: string, w: number, h: number, mode: "pixel" | "smooth" | "cover", glow = false): Promise<Picture | null> {
  const key = `${path}|${w}|${h}|${mode}|${glow}`;
  let p = pictures.get(key);
  if (!p) {
    p = makePicture(path, w, h, mode, glow).catch((e) => { if (process.env.OG_DEBUG) console.error(e); return null; });
    pictures.set(key, p);
  }
  return p;
}

async function makePicture(path: string, w: number, h: number, mode: "pixel" | "smooth" | "cover", glow: boolean): Promise<Picture> {
  const input = await readFile(new URL(path.replace(/^\//, ""), PUBLIC));
  let out: Buffer;
  let width: number;
  let height: number;
  if (mode === "pixel") {
    const meta = await sharp(input).metadata();
    const scale = Math.max(1, Math.floor(Math.min(w / meta.width!, h / meta.height!)));
    width = meta.width! * scale;
    height = meta.height! * scale;
    out = await sharp(input).resize(width, height, { kernel: "nearest" }).png().toBuffer();
  } else if (mode === "cover") {
    width = w;
    height = h;
    out = await sharp(input).resize(w, h, { fit: "cover", position: "centre" }).jpeg({ quality: 88 }).toBuffer();
  } else {
    const pad = glow ? Math.round(Math.min(w, h) * 0.08) : 0;
    const fitted = await sharp(input).resize(w - pad * 2, h - pad * 2, { fit: "inside" }).ensureAlpha().png().toBuffer({ resolveWithObject: true });
    width = fitted.info.width + pad * 2;
    height = fitted.info.height + pad * 2;
    if (glow) {
      // the outline's halo: the alpha, blurred, as a light grey; stronger behind a dark monster
      const raw = await sharp(fitted.data).raw().toBuffer({ resolveWithObject: true });
      let lum = 0;
      let n = 0;
      for (let i = 0; i < raw.data.length; i += 4) {
        if (raw.data[i + 3]! > 128) {
          lum += 0.2126 * raw.data[i]! + 0.7152 * raw.data[i + 1]! + 0.0722 * raw.data[i + 2]!;
          n++;
        }
      }
      const dark = n > 0 && lum / n < 80;
      const padded = await sharp(raw.data, { raw: { width: raw.info.width, height: raw.info.height, channels: 4 } })
        .extend({ top: pad, bottom: pad, left: pad, right: pad, background: { r: 0, g: 0, b: 0, alpha: 0 } }).raw().toBuffer();
      const blurred = await sharp(padded, { raw: { width, height, channels: 4 } }).blur(Math.max(1, pad / 2.5)).raw().toBuffer();
      const halo = Buffer.alloc(width * height * 4);
      const tint = dark ? 215 : 190;
      const gain = dark ? 1.5 : 0.8;
      for (let i = 0; i < width * height; i++) {
        halo[i * 4] = tint;
        halo[i * 4 + 1] = tint;
        halo[i * 4 + 2] = tint + 12;
        halo[i * 4 + 3] = Math.min(255, Math.round(blurred[i * 4 + 3]! * gain));
      }
      out = await sharp(halo, { raw: { width, height, channels: 4 } }).composite([{ input: fitted.data, left: pad, top: pad }]).png().toBuffer();
    } else {
      out = fitted.data;
    }
  }
  const mime = mode === "cover" ? "image/jpeg" : "image/png";
  return { src: `data:${mime};base64,${out.toString("base64")}`, width, height };
}

// --- drawing -----------------------------------------------------------------------------------------------------

/** At most this many cards drawing at once (resvg and sharp run off the main thread). */
const PARALLEL = 4;
let running = 0;
const waiting: (() => void)[] = [];
async function slot<T>(f: () => Promise<T>): Promise<T> {
  if (running >= PARALLEL) await new Promise<void>((r) => waiting.push(r));
  running++;
  try {
    return await f();
  } finally {
    running--;
    waiting.shift()?.();
  }
}

let cacheReady: Promise<unknown> | undefined;
const drawn = new Map<string, Promise<Buffer>>();

/**
 * A card's PNG. `key` is what the card shows (its data, as JSON): the same key gives the same picture, from the cache
 * when it was drawn before. `files`: the public files it shows. `build` makes the card's boxes.
 */
export async function card(key: string, files: string[], format: "png" | "jpeg", build: () => Promise<Node>): Promise<Buffer> {
  const sums = await Promise.all(files.map(fileSum));
  const hash = createHash("sha256").update(`${LOOK}\n${format}\n${key}\n${sums.join(",")}`).digest("hex").slice(0, 24);
  let p = drawn.get(hash);
  if (!p) {
    p = draw(hash, format, build);
    drawn.set(hash, p);
  }
  return p;
}

const fileSums = new Map<string, Promise<string>>();
/** A public file's checksum (a new render under the same name redraws its cards). */
function fileSum(path: string): Promise<string> {
  let p = fileSums.get(path);
  if (!p) {
    p = readFile(new URL(path.replace(/^\//, ""), PUBLIC)).then((b) => createHash("sha1").update(b).digest("hex").slice(0, 12), () => "-");
    fileSums.set(path, p);
  }
  return p;
}

async function draw(hash: string, format: "png" | "jpeg", build: () => Promise<Node>): Promise<Buffer> {
  const file = new URL(`${hash}.${format === "jpeg" ? "jpg" : "png"}`, CACHE);
  try {
    return await readFile(file);
  } catch {
    // not drawn yet
  }
  const png = await slot(async () => {
    const svg = await satori(await build() as never, { width: W, height: H, fonts: await fonts() });
    const rendered = await renderAsync(svg, { fitTo: { mode: "original" }, font: { loadSystemFonts: false } });
    const raw = sharp(rendered.pixels, { raw: { width: rendered.width, height: rendered.height, channels: 4 } });
    return format === "jpeg" ? raw.flatten({ background: "#0e1013" }).jpeg({ quality: 84, mozjpeg: true }).toBuffer()
      : raw.png({ palette: true, quality: 90, effort: 4, compressionLevel: 9 }).toBuffer();
  });
  cacheReady ??= mkdir(CACHE, { recursive: true });
  await cacheReady;
  await writeFile(file, png).catch(() => {});
  return png;
}
