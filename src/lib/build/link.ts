/**
 * The build builder's link (/pt/talentos/?lv=30&n=Name&c=knight&b=<traits>&p=<points>&i=<items>). Pure: no page, no DOM.
 *   lv  level; n  the build's name; c  the class; b  the trait points in the order they were spent, by the trait's own
 *       id, "*N" for N in a row, "." between (the link every shared trait build already has: it still opens);
 *   p  the stat points: "<stat>*N" joined by "."  (health*10.magic*4);
 *   i  the equipment: "<slot>_<item>*<rarity>" joined by "." (head_1042*2.hand1_353); the item is its game number
 *       (an item's own id, the slug-like name, is read too); no "*" is rarity 0.
 * Anything a link names that the builder doesn't know is skipped, never an error.
 */

export const CLASSES = ["squire", "mage", "rogue", "knight"] as const;
export type ClassKey = (typeof CLASSES)[number];
/** The ten places an item is worn; the two hands each take any item the game puts in the hands. */
export const SLOTS = ["head", "neck", "body", "hand1", "hand2", "legs", "feet", "back", "ring", "ammo"] as const;
export type Slot = (typeof SLOTS)[number];
/** The seven stats a point goes into, in the game's order. */
export const POINTED = ["health", "mana", "hpRegen", "mpRegen", "skill", "magic", "capacity"] as const;
export type Pointed = (typeof POINTED)[number];

export interface Worn { item: string; rarity: number }
export interface BuildLink {
  level: number;
  name: string;
  cls: ClassKey | "";
  /** Trait ids, one per point, in the order spent. */
  traits: string[];
  points: Partial<Record<Pointed, number>>;
  items: Partial<Record<Slot, Worn>>;
}

const MAX_RUN = 20;
const clampInt = (v: unknown, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.trunc(Number(v)) || lo));

/** The trait points as the link writes them: ids, a run of the same as id*N. */
export function encodeTraits(ids: readonly string[]): string {
  const out: string[] = [];
  for (let k = 0; k < ids.length;) {
    let n = 1;
    while (ids[k + n] === ids[k]) n++;
    out.push(n > 1 ? `${ids[k]}*${n}` : ids[k]!);
    k += n;
  }
  return out.join(".");
}

export function decodeTraits(b: string): string[] {
  return b.split(".").flatMap((part) => {
    const [id, n] = part.split("*");
    if (!id) return [];
    return new Array<string>(clampInt(n ?? 1, 1, MAX_RUN)).fill(id.toLowerCase());
  });
}

export function encodePoints(p: Partial<Record<Pointed, number>>): string {
  return POINTED.filter((k) => (p[k] ?? 0) > 0).map((k) => `${k}*${p[k]}`).join(".");
}

export function decodePoints(s: string): Partial<Record<Pointed, number>> {
  const out: Partial<Record<Pointed, number>> = {};
  for (const part of s.split(".")) {
    const [k, n] = part.split("*");
    if ((POINTED as readonly string[]).includes(k!)) out[k as Pointed] = clampInt(n, 0, 100000);
  }
  return out;
}

export function encodeItems(items: Partial<Record<Slot, Worn>>): string {
  return SLOTS.filter((s) => items[s]).map((s) => `${s}_${items[s]!.item}${items[s]!.rarity ? `*${items[s]!.rarity}` : ""}`).join(".");
}

export function decodeItems(s: string): Partial<Record<Slot, Worn>> {
  const out: Partial<Record<Slot, Worn>> = {};
  for (const part of s.split(".")) {
    const m = /^([a-z0-9]+)_([^*]+)(?:\*(\d+))?$/i.exec(part);
    if (m && (SLOTS as readonly string[]).includes(m[1]!.toLowerCase())) out[m[1]!.toLowerCase() as Slot] = { item: m[2]!, rarity: clampInt(m[3] ?? 0, 0, 9) };
  }
  return out;
}

/** The query string of a build (what "Copy link" holds); the old keys first, in the order the trait builder wrote them. */
export function buildQuery(s: BuildLink): string {
  const q = new URLSearchParams({ lv: String(s.level) });
  if (s.name) q.set("n", s.name);
  if (s.cls) q.set("c", s.cls);
  if (s.traits.length) q.set("b", encodeTraits(s.traits));
  const p = encodePoints(s.points); if (p) q.set("p", p);
  const i = encodeItems(s.items); if (i) q.set("i", i);
  return q.toString();
}

export function parseQuery(search: string | URLSearchParams, maxLevel = 200): BuildLink {
  const q = typeof search === "string" ? new URLSearchParams(search) : search;
  const c = (q.get("c") ?? "").toLowerCase();
  return {
    level: q.get("lv") ? clampInt(q.get("lv"), 1, maxLevel) : 30,
    name: (q.get("n") ?? "").slice(0, 60),
    cls: (CLASSES as readonly string[]).includes(c) ? (c as ClassKey) : "",
    traits: decodeTraits(q.get("b") ?? ""),
    points: decodePoints(q.get("p") ?? ""),
    items: decodeItems(q.get("i") ?? ""),
  };
}
