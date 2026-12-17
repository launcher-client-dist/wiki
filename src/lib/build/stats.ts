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
  /** Rarities the item exists in. */
  r: number[];
  v: (number[] | number[][])[];
}

export const BUILD = data as unknown as {
  server: string; pointsPerLevel: number; levelCap: number; pointed: string[];
  classes: Record<ClassKey, { base: Record<string, number>; gain: Record<Pointed, number[]> }>;
};

/** The stat points a level has: 3 for each level gained (level 1 has none). */
export const pointsAt = (level: number) => BUILD.pointsPerLevel * Math.max(0, level - 1);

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
