/**
 * The hunt data (src/data/hunts.json, written by the private export): one record per hunting spot, a group of monster
 * spawn points from the server's spawns (points near each other, on one floor of the map and in one map place). A
 * hunt holds its monsters with their spawn points there, the place it sits in and its region, its floors, the
 * suggested level band (from its monsters, the monster pages' formula), its entrances and its cells on the map.
 *
 * The measured part is ranks only: for each level band where players hunted it enough, 1 to 5 against the band's other
 * measured hunts, for experience, gold and danger, overall, solo, in a group, per class and per class solo or in a
 * group (`ranks[band][cell]` = [xp, gold, danger]); how much it is hunted solo or in a group (`mix`, 1 to 5); the
 * classes that hunt there. Never an hour, a rate, a count of kills, a drop or a player.
 *
 * The finder (/pt/cacadas/) keeps its setup, filters and sort in the query, so a link carries a list:
 *   /pt/cacadas/?lv=40&c=knight&g=solo        the setup: level, class, solo or party (g=party&n=4&pc=mage,rogue)
 *   /pt/cacadas/?r=basile                     by region (the town page's id)      ?fl=under   surface / under
 *   /pt/cacadas/?m=swamp-troll                by monster (its page's id)          ?b=25-34    a level band (measured or suggested)
 *   /pt/cacadas/?d=low                        by danger (low, mid, high)          ?mo=solo    solo, mixed, group
 *   /pt/cacadas/?sort=xp-desc                 the sort (fit, xp, gold, danger, level, name)
 */
import huntsJson from "../../data/hunts.json" with { type: "json" };
import type { Lang } from "../i18n.ts";
import type { EntityRef } from "../entities/types.ts";
import type { PlaceEntrance } from "../places/data.ts";
import type { Band, HuntClass, Ranks } from "./fit.ts";

export * from "./fit.ts";

export interface HuntData {
  id: string;
  ref: EntityRef;
  monsters: { ref: EntityRef; count: number }[];
  place: EntityRef;
  region: EntityRef;
  /** The wiki map's floors, top first ("s" the surface). */
  floors: string[];
  underground: boolean;
  /** The suggested band from its monsters (none with fewer than 3 non-boss spawn points). */
  level: { min: number; max: number } | null;
  spawns: number;
  link: string;
  /** Its spawn cells on the map, per floor (the map draws them for the hunt's map link). */
  area: Record<string, [number, number][]>;
  entrances: PlaceEntrance[];
  ranks: Partial<Record<Band, Record<string, Ranks>>>;
  measured: boolean;
  /** 1 almost always solo ... 5 almost always in a group. */
  mix?: number;
  classes?: HuntClass[];
}

const FILE = huntsJson as unknown as { hunts: HuntData[]; window?: [string, string] };
export const HUNTS = FILE.hunts;
/** The measured days: [from, to] (ISO dates). */
export const WINDOW = FILE.window ?? null;

/** "25–29/11" style: the window's days in the page's language (the month once when both share it). */
export function windowText(lang: Lang): { from: string; to: string } | null {
  if (!WINDOW) return null;
  const [a, b] = WINDOW.map((d) => new Date(`${d}T12:00:00Z`));
  const day = new Intl.DateTimeFormat(lang, { day: "numeric", timeZone: "UTC" });
  const full = new Intl.DateTimeFormat(lang, { day: "numeric", month: lang === "en" ? "short" : "numeric", timeZone: "UTC" });
  const same = a!.getUTCMonth() === b!.getUTCMonth();
  return { from: same ? day.format(a) : full.format(a), to: full.format(b) };
}

export const HUNTS_SECTION: Record<Lang, string> = { pt: "cacadas", en: "hunts", es: "cacerias", zh: "hunts" };

/** The hunts that hold a monster, most of its points first; the hunts of a place, biggest first. */
export function huntsWithMonster(ref: string): { hunt: HuntData; count: number }[] {
  return HUNTS.flatMap((h) => h.monsters.filter((m) => m.ref === ref).map((m) => ({ hunt: h, count: m.count })))
    .sort((a, b) => b.count - a.count || b.hunt.spawns - a.hunt.spawns);
}
export function huntsInPlace(ref: string): HuntData[] {
  return HUNTS.filter((h) => h.place === ref).sort((a, b) => b.spawns - a.spawns);
}
