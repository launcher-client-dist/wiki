/**
 * The house data (src/data/houses.json, written by the private export): one record per player house, a Place of kind
 * "house" (its page lives with the places: /pt/lugares/<slug>/). A house holds its name and description as the game's
 * house table has them, its town and the map place its door stands in, its size in tiles, its storeys and a floor plan
 * of each, the door's spot, the rent the in-game sign shows (this update's number), whether it is a guild hall, its
 * parent house (a room) or its rooms, and the services nearest its door in steps walked.
 *
 * Never who rents it: nothing about occupancy is in the data.
 *
 * The houses finder (/pt/casas/) keeps its filters and sort in the query, so a link carries a filtered list:
 *   /pt/casas/?t=basile,vecan     by town (the town page's id)
 *   /pt/casas/?s=small            by size (small, medium, large)      ?fl=2   by storeys (1, 2, 3: three or more)
 *   /pt/casas/?p=low              by rent on the sign (low, mid, high, top)
 *   /pt/casas/?k=room             by kind (house, room, guild: a guild hall)
 *   /pt/casas/?sort=price-asc     the sort (a column key and asc / desc)
 * Every part is optional; an unknown value is ignored. The canonical URL stays the bare page.
 */
import housesJson from "../../data/houses.json" with { type: "json" };
import type { Localized } from "../i18n.ts";
import type { Lang } from "../i18n.ts";
import type { EntityRef } from "../entities/types.ts";
import type { Fallback } from "../items/data.ts";
import type { ServiceKind } from "../places/data.ts";

export interface HouseStorey {
  /** The storey counted from the door's: 0 the door's, 1 one up, -1 one down. */
  n: number;
  /** The wiki map's floor most of its tiles show on. */
  f: string;
  /** The storey's corner cell (west, south) and its size in cells. */
  x0: number;
  z0: number;
  w: number;
  h: number;
  /** Its tiles, from the corner. */
  cells: [number, number][];
  /** The door, from the corner (on the door's storey only). */
  door?: [number, number];
}

export interface HouseNear {
  kind: ServiceKind;
  /** Steps walked from the door (a room: its house's door). */
  steps: number;
  /** The place it stands in (a town page when no place holds it). */
  ref: EntityRef;
  x: number;
  z: number;
  /** Storeys up (+) or down (−) from the door. */
  up?: number;
}

export interface HouseData {
  id: string;
  ref: EntityRef;
  kind: "house";
  houseId: number;
  name: Localized & Fallback;
  description: Localized & Fallback;
  /** The town page (the nearest temple's). */
  town: EntityRef;
  /** The map place its door stands in. */
  at?: EntityRef;
  size: number;
  /** Its storeys, top first (as plan). */
  floors: number[];
  door: { x: number; z: number; f: string; link: string };
  /** The rent the in-game sign shows, in gold, in this update. */
  price: number;
  guildHall?: boolean;
  /** A room: the house it is in. */
  parent?: EntityRef;
  /** A house: its rooms. */
  rooms?: EntityRef[];
  plan: HouseStorey[];
  nearby?: HouseNear[];
  /** The walks go down a rope post (a tree house: no way out without one). */
  nearRope?: boolean;
  /** Where the walks start (the door's cell outside; a room: its house's). */
  origin?: { x: number; z: number; f: string };
  render?: { src: string; size: [number, number] };
}

export const HOUSES = (housesJson as unknown as { houses: HouseData[] }).houses;

export const HOUSES_SLUG: Record<Lang, string> = { pt: "casas", en: "houses", es: "casas", zh: "houses" };

export function housesPath(lang: Lang): string {
  return `/${lang}/${HOUSES_SLUG[lang]}/`;
}

/** Size groups by tiles (the finder's filter): small up to 30, medium up to 60, large past it. */
export const SIZES = [
  { key: "small", max: 30 },
  { key: "medium", max: 60 },
  { key: "large", max: Infinity },
] as const;
export type SizeKey = (typeof SIZES)[number]["key"];
export function sizeOf(tiles: number): SizeKey {
  return SIZES.find((s) => tiles <= s.max)!.key;
}

/** Rent groups by the sign's gold (the finder's filter). */
export const PRICES = [
  { key: "low", max: 600 },
  { key: "mid", max: 1500 },
  { key: "high", max: 3500 },
  { key: "top", max: Infinity },
] as const;
export type PriceKey = (typeof PRICES)[number]["key"];
export function priceOf(gold: number): PriceKey {
  return PRICES.find((p) => gold <= p.max)!.key;
}
/** A price group's bounds, for its label: [from, to] (to null: and up). */
export function priceBounds(key: PriceKey): [number, number | null] {
  const i = PRICES.findIndex((p) => p.key === key);
  const from = i === 0 ? 0 : PRICES[i - 1]!.max + 1;
  const to = PRICES[i]!.max;
  return [from, Number.isFinite(to) ? to : null];
}

/** Storeys as the finder groups them: 1, 2, 3 (three or more). */
export function storeysKey(n: number): "1" | "2" | "3" {
  return n >= 3 ? "3" : n === 2 ? "2" : "1";
}

export interface HouseQuery {
  t?: string[];
  s?: SizeKey[];
  fl?: ("1" | "2" | "3")[];
  p?: PriceKey[];
  k?: ("house" | "room" | "guild")[];
  sort?: string;
}

/** The finder, filtered: `housesLink("pt", { t: ["basile"] })` -> /pt/casas/?t=basile */
export function housesLink(lang: Lang, query: HouseQuery = {}): string {
  const q = new URLSearchParams();
  if (query.t?.length) q.set("t", query.t.join(","));
  if (query.s?.length) q.set("s", query.s.join(","));
  if (query.fl?.length) q.set("fl", query.fl.join(","));
  if (query.p?.length) q.set("p", query.p.join(","));
  if (query.k?.length) q.set("k", query.k.join(","));
  if (query.sort) q.set("sort", query.sort);
  const qs = q.toString().replace(/%2C/gi, ",");
  return `${housesPath(lang)}${qs ? `?${qs}` : ""}`;
}

/** A storey's label key: the door's, one up, one down. */
export function storeyWord(n: number): { kind: "door" | "up" | "down"; n: number } {
  return n === 0 ? { kind: "door", n: 0 } : n > 0 ? { kind: "up", n } : { kind: "down", n: -n };
}
