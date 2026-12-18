/**
 * The items the builder offers, slimmed for the page (pure): per item its game number, its name in the page's language,
 * its icon, the slots it is worn in, the rarities it exists in and, per rarity (and per class where they differ), the
 * ten numbers the stats panel adds. Nothing else of an item (no weapon damage, range, sources, drops) goes in the page.
 */
import { CLASS_KEYS, primaryVersion, type ItemData, type Quality, type Stats } from "../items/data.ts";
import type { Lang } from "../i18n.ts";
import { displayName, type Named } from "../names.ts";
import { BUILD, CLASS_INDEX, ITEM_ROWS, type SlimItem } from "./stats.ts";
import type { ClassKey } from "./link.ts";

const WORN = new Set(["head", "neck", "body", "legs", "feet", "hands", "ring", "back", "ammo"]);

function vector(base: Stats, own: Stats | undefined): number[] {
  return ITEM_ROWS.map((k) => (own as Stats | undefined)?.[k] ?? base[k] ?? 0);
}

/** A rarity's numbers: the class's own where the data has them, else the item's. One vector when all four classes agree. */
function perClass(base: Stats, classes: Partial<Record<ClassKey, Stats>> | undefined): number[] | number[][] {
  const all = Object.keys(CLASS_INDEX) as ClassKey[];
  const rows = all.map((c) => ({ c, v: vector(base, classes?.[c]) }));
  rows.sort((a, b) => CLASS_INDEX[a.c] - CLASS_INDEX[b.c]);
  return rows.every((r) => r.v.join() === rows[0]!.v.join()) ? rows[0]!.v : rows.map((r) => r.v);
}

const DUAL = new Set(BUILD.dualSix);

export function slimItems(items: readonly ItemData[], lang: Lang): SlimItem[] {
  return items
    .filter((it) => it.slots.some((s) => WORN.has(s)) && it.category !== "quest")
    .map((it): SlimItem => {
      const v = primaryVersion(it);
      const dn = displayName(it.name as Named, "item", lang);
      const qs: Quality[] = v.qualities?.length ? v.qualities : [{ rarity: 0, stats: v.stats, weight: v.weight, classes: v.classes }];
      return {
        k: it.primary, id: it.id, n: dn.name, ...(dn.aid ? { a: dn.aid } : {}), icon: (v.icon ?? it.icon) as string, z: v.iconSize ?? [24, 24], slots: it.slots,
        ...(it.slots.includes("hands") && BUILD.handSize[String(it.primary)] ? { s: BUILD.handSize[String(it.primary)] } : {}),
        ...(it.slots.includes("hands") && DUAL.has(it.primary) ? { d: true as const } : {}),
        r: qs.map((q) => q.rarity), v: qs.map((q) => perClass(q.stats, q.classes)),
      };
    })
    .sort((a, b) => a.n.localeCompare(b.n, lang));
}
export { CLASS_KEYS };
