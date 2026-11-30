/**
 * Where a sprite's drawn art sits in its picture. Many game sprites are not centred in their own canvas (the generic
 * class helmet is drawn in columns 2-8 of 9; the Small Skull sits a pixel up and left), so a sprite centred in a well
 * shows its art off centre. `artNudge` measures the opaque box once per file (sharp's trim on the transparent edge) and
 * says how many whole source pixels to move the art so it sits in the middle. A half-pixel offset (a sprite's 1 px drop
 * shadow on one side) is left alone: moving it would put the shadow's other half out of the grid.
 */
import path from "node:path";

const cache = new Map<string, Promise<[number, number]>>();
// sharp comes with Astro as an optional dependency: without it the art is left where it is, never a failed build
const sharpLib = import("sharp").then((m) => m.default).catch(() => null);

/** Source pixels `[dx, dy]` to move the art of `/public` file `src` ("/ui/class.png") so it is centred. */
export function artNudge(src: string): Promise<[number, number]> {
  let hit = cache.get(src);
  if (!hit) {
    hit = measure(src);
    cache.set(src, hit);
  }
  return hit;
}

async function measure(src: string): Promise<[number, number]> {
  const sharp = await sharpLib;
  if (!sharp) return [0, 0];
  const file = path.join(process.cwd(), "public", src);
  const meta = await sharp(file).metadata();
  const { info } = await sharp(file).trim({ threshold: 0 }).toBuffer({ resolveWithObject: true });
  const w = meta.width ?? info.width;
  const h = meta.height ?? info.height;
  // sharp reports the trimmed box's offset as a negative number
  const left = -(info.trimOffsetLeft ?? 0);
  const top = -(info.trimOffsetTop ?? 0);
  const off = (start: number, size: number, full: number) => start + size / 2 - full / 2;
  const nx = -Math.trunc(off(left, info.width, w));
  const ny = -Math.trunc(off(top, info.height, h));
  return [nx === 0 ? 0 : nx, ny === 0 ? 0 : ny]; // (no -0)
}
