/**
 * The hunt finder's pure logic (no data file: the finder's script imports it): the level bands, a setup's fit to a hunt
 * from its measured ranks, and the groups the filters use. src/lib/hunts/data.ts re-exports it.
 */
export const BANDS = ["1-14", "15-24", "25-34", "35-44", "45+"] as const;
export type Band = (typeof BANDS)[number];
export const CLASSES = ["knight", "mage", "rogue", "squire"] as const;
export type HuntClass = (typeof CLASSES)[number];
/** [experience, gold, danger], each 1..5 against the band's other measured hunts. */
export type Ranks = [number, number, number];

/** What the fit needs of a hunt (a HuntData, or the finder row's copy of it). */
export interface HuntRanks {
  level: { min: number; max: number } | null;
  ranks: Partial<Record<Band, Record<string, Ranks>>>;
  mix?: number;
}

export function bandOf(level: number): Band {
  return level >= 45 ? "45+" : level >= 35 ? "35-44" : level >= 25 ? "25-34" : level >= 15 ? "15-24" : "1-14";
}
export function bandRange(b: Band): [number, number] {
  return b === "45+" ? [45, 999] : (b.split("-").map(Number) as [number, number]);
}

/** The band a list shows by default: the measured band nearest the suggested level's middle. */
export function shownBand(h: HuntRanks): Band | null {
  const measured = BANDS.filter((b) => h.ranks[b]?.all);
  if (!measured.length) return null;
  const mid = h.level ? (h.level.min + h.level.max) / 2 : 30;
  return measured.reduce((best, b) => {
    const d = (x: Band) => { const [lo, hi] = bandRange(x); return mid < lo ? lo - mid : mid > hi ? mid - hi : 0; };
    return d(b) < d(best) ? b : best;
  });
}

export interface Setup {
  level: number;
  cls: HuntClass | null;
  party: boolean;
  /** People in the party, the player included. */
  size: number;
  /** The other members' classes. */
  classes: HuntClass[];
}

/** A cell's ranks for one class (or none) solo or in a group, the most specific measured cell first: the class in that
 * mode, the class, the mode, everyone. `fallback`: no cell of that class (the band's everyone or mode stands in). */
function cellOf(cells: Record<string, Ranks>, cls: HuntClass | null, party: boolean): { r: Ranks; fallback: boolean } | null {
  const mode = party ? "group" : "solo";
  const tries = [...(cls ? [`c:${cls}:${mode}`, `c:${cls}`] : []), mode, "all"];
  for (const k of tries) {
    const r = cells[k];
    if (r) return { r, fallback: Boolean(cls) && !k.startsWith("c:") };
  }
  return null;
}

export interface Fit {
  /** 2 measured at the setup's band, 1 the suggested level fits but no measure, 0 outside the level. */
  tier: 0 | 1 | 2;
  /** The ranks the row shows ([xp, gold, danger], a party's averaged). */
  ranks: Ranks | null;
  fallback: boolean;
  /** The sort key: larger first. */
  score: number;
}

/** How well a hunt fits a setup: the band's ranks for that class and mode (falling back to the band), experience
 * first, then gold; a solo player's danger above 3 costs, a party's above 4; a party of 3+ likes a hunt hunted in
 * groups. Outside the band's measures, the suggested level (±3) decides between "fits" and "outside". */
export function fitOf(h: HuntRanks, s: Setup): Fit {
  const band = bandOf(s.level);
  const cells = h.ranks[band];
  if (cells) {
    const members: (HuntClass | null)[] = s.party ? [s.cls, ...s.classes] : [s.cls];
    const got = members.map((c) => cellOf(cells, c, s.party)).filter((x): x is NonNullable<typeof x> => x !== null);
    if (got.length) {
      const avg = [0, 1, 2].map((i) => got.reduce((a, g) => a + g.r[i]!, 0) / got.length) as Ranks;
      const [xp, gold, danger] = avg;
      let score = xp * 2 + gold - Math.max(0, danger - (s.party ? 4 : 3));
      if (s.party && s.size >= 3 && (h.mix ?? 0) >= 4) score += 0.5;
      return { tier: 2, ranks: avg.map((v) => Math.round(v)) as Ranks, fallback: got.some((g) => g.fallback), score };
    }
  }
  const lv = h.level;
  if (lv && s.level >= lv.min - 3 && s.level <= lv.max + 3) return { tier: 1, ranks: null, fallback: false, score: 0 };
  return { tier: 0, ranks: null, fallback: false, score: 0 };
}

/** Danger as the finder groups it. */
export function dangerKey(d: number): "low" | "mid" | "high" {
  return d <= 2 ? "low" : d === 3 ? "mid" : "high";
}
/** The solo/group mix as the finder groups it. */
export function modeKey(mix: number): "solo" | "mixed" | "group" {
  return mix <= 2 ? "solo" : mix === 3 ? "mixed" : "group";
}

