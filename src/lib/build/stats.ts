/**
 * The build builder's numbers (pure): a class's base, what the spent points add, and what each worn item adds, per stat,
 * with where every part comes from. The points' gains are the finished table of src/data/build.json; an item's numbers
 * are the class's own numbers the item pages show. Weapon damage is never here; traits that change numbers stay text.
 */
import data from "../../data/build.json" with { type: "json" };
import type { ClassKey, Pointed, Slot, Worn } from "./link.ts";
import { POINTED } from "./link.ts";

/** The panel's rows, in the order shown. */
export const ROWS = ["health", "mana", "armor", "defense", "attackSpeed", "hpRegen", "mpRegen", "skill", "magic", "capacity"] as const;
export type Row = (typeof ROWS)[number];
/** What an item carries for the panel, in this order (capacity: none does). */
export const ITEM_ROWS = ["health", "mana", "armor", "defense", "attackSpeed", "hpRegen", "mpRegen", "skill", "magic"] as const;
export const CLASS_INDEX: Record<ClassKey, number> = { squire: 0, mage: 1, rogue: 2, knight: 3 };

/** An item as the page ships it: only what the panel needs. `v[rarity]` is one vector, or one per class (CLASS_INDEX). */
export interface SlimItem {
  /** The game's item number (what links name). */
  k: number;
  id: string;
  n: string;
  /** The page language's own name, beside the in-game one (only where the two differ). */
  a?: string;
  icon: string;
  /** The icon's size in the game's pixels. */
  z: [number, number];
  slots: string[];
  /** A hand item's size (the server's equipSize, from build.json; absent = 0): the two hands hold at most 10 together. */
  s?: number;
  /** A regular weapon of size 6: with Dual Wielding it counts 5. */
  d?: true;
  /** Rarities the item exists in. */
  r: number[];
  v: (number[] | number[][])[];
}

export const BUILD = data as unknown as {
  server: string; pointsPerLevel: number; levelCap: number; pointed: string[]; handSize: Record<string, number>; dualSix: number[];
  classes: Record<ClassKey, { base: Record<string, number>; gain: Record<Pointed, number[]> }>;
};

/** The stat points a level has: 3 for each level gained (level 1 has none). */
export const pointsAt = (level: number) => BUILD.pointsPerLevel * Math.max(0, level - 1);
/** The most points one stat takes: the level (the game's "+" shows only while a stat's points are under the level). */
export const statCap = (level: number) => Math.max(0, level);

export function itemVector(it: SlimItem, rarity: number, cls: ClassKey): number[] {
  const at = it.v[Math.min(Math.max(0, rarity), it.v.length - 1)]!;
  return (Array.isArray(at[0]) ? (at as number[][])[CLASS_INDEX[cls]]! : (at as number[])) ?? [];
}

export interface Part { label: string; value: number; kind: "base" | "points" | "item"; slot?: Slot }
export interface RowSum { key: Row; base: number; points: number; items: number; total: number; parts: Part[] }

export function computeStats(cls: ClassKey, points: Partial<Record<Pointed, number>>, worn: Partial<Record<Slot, Worn>>, find: (key: string) => SlimItem | undefined): RowSum[] {
  const C = BUILD.classes[cls];
  return ROWS.map((key) => {
    const base = C.base[key] ?? 0;
    const spent = (POINTED as readonly string[]).includes(key) ? points[key as Pointed] ?? 0 : 0;
    const table = (C.gain as Record<string, number[]>)[key];
    const gain = table ? table[Math.min(spent, table.length - 1)] ?? 0 : 0;
    const parts: Part[] = [{ label: "", value: base, kind: "base" }];
    if (spent) parts.push({ label: String(spent), value: gain, kind: "points" });
    let items = 0;
    const col = (ITEM_ROWS as readonly string[]).indexOf(key);
    if (col >= 0) {
      for (const [slot, w] of Object.entries(worn) as [Slot, Worn][]) {
        const it = find(w.item); if (!it) continue;
        const v = itemVector(it, w.rarity, cls)[col] ?? 0;
        if (v) { items += v; parts.push({ label: it.n, value: v, kind: "item", slot }); }
      }
    }
    return { key, base, points: gain, items, total: base + gain + items, parts };
  });
}

type Lookup = (key: string) => SlimItem | undefined;
const HANDS = ["hand1", "hand2"] as const;
const other = (s: Slot): Slot => (s === "hand1" ? "hand2" : "hand1");

const isHand = (s: Slot) => (HANDS as readonly string[]).includes(s);

/** What a hand item counts toward the hands' 10: its size (none = 0), a regular size-6 weapon 5 with Dual Wielding. */
export const handSize = (it: SlimItem | undefined, dual: boolean) => (!it ? 0 : dual && it.d ? 5 : it.s ?? 0);

/** The server's rule (`hands_fit`): the two hands' sizes add up to at most 10. */
export const handsFit = (a: SlimItem | undefined, b: SlimItem | undefined, dual: boolean) => handSize(a, dual) + handSize(b, dual) <= 10;

/** The item worn in the OTHER hand, when `slot` is a hand. */
export function otherHandItem(worn: Partial<Record<Slot, Worn>>, slot: Slot, find: Lookup): SlimItem | undefined {
  if (!isHand(slot)) return undefined;
  const w = worn[other(slot)];
  return w && find(w.item);
}

/** The biggest size an item in `slot` can have beside the other hand's item (10 - its size), or undefined (not a hand, or the other hand is empty). */
export function handLimit(worn: Partial<Record<Slot, Worn>>, slot: Slot, find: Lookup, dual: boolean): number | undefined {
  const o = otherHandItem(worn, slot, find);
  return o ? 10 - handSize(o, dual) : undefined;
}

/**
 * The item in the other hand when NO hand item can go in `slot` beside it (`smallest` = the smallest size a hand item
 * counts, from the items the page offers), else undefined. With size-0 hand items on offer this is never.
 */
export function handBlockedBy(worn: Partial<Record<Slot, Worn>>, slot: Slot, find: Lookup, dual: boolean, smallest: number): SlimItem | undefined {
  const lim = handLimit(worn, slot, find, dual);
  return lim !== undefined && lim < smallest ? otherHandItem(worn, slot, find) : undefined;
}

/** A build as the hands allow it: a pair that doesn't fit loses its right hand (hand2). */
export function settleHands(worn: Partial<Record<Slot, Worn>>, find: Lookup, dual: boolean): Partial<Record<Slot, Worn>> {
  const out = { ...worn };
  const h1 = out.hand1 && find(out.hand1.item), h2 = out.hand2 && find(out.hand2.item);
  if (!handsFit(h1, h2, dual)) delete out.hand2;
  return out;
}

/** Wear `it` in `slot`: never refused; in a hand, an item that doesn't fit beside the other hand's takes that one off. */
export function wear(worn: Partial<Record<Slot, Worn>>, slot: Slot, it: SlimItem, rarity: number, find: Lookup, dual: boolean): Partial<Record<Slot, Worn>> {
  const next = { ...worn, [slot]: { item: String(it.k), rarity } };
  if (isHand(slot) && !handsFit(it, otherHandItem(worn, slot, find), dual)) delete next[other(slot)];
  return next;
}
