/**
 * The trait pages' and the trait builder's data (src/data/traits.json, written by the private export): the live trait
 * tree (the Season's, the world Yggdrasil) as the game's Traits window draws it. Per trait: its place in the window and
 * its branch, the game's own name and text (pt/en/es/zh; `_fb` marks a language that fell back to English), every
 * rank's number (what {0} becomes; null: a number the game has none for yet, shown "?"), what each rank needs (slots:
 * any one trait of a slot fills it, every slot is needed, as the server checks it) and what it can't be taken with,
 * whether only the Season's tree has it, and the spells its text names.
 */
import traitsJson from "../../data/traits.json" with { type: "json" };
import type { Lang, Localized } from "../i18n.ts";
import type { EntityRef } from "../entities/types.ts";
import type { Fallback } from "../items/data.ts";

export type GameText = Localized & Fallback;

/** [trait id, rank]: that trait with at least that many points. */
export type TraitNeed = [string, number];

export interface TraitRank {
  /** What {0} shows at this rank (null: no number yet, "?"). */
  v: number | null;
  /** Every slot is needed; any one entry of a slot fills it. */
  req: TraitNeed[][];
  /** Traits that can't be held together with this rank. */
  ex: TraitNeed[];
}

export interface TraitData {
  /** The game's own trait name as an id (the server's and every save's: it never changes). Links use it. */
  id: string;
  /** The tree cell's number (the first rank's key). */
  key: number;
  name: GameText;
  /** The game's text, {0} where each rank's number goes. */
  text: GameText;
  /** The "?" button's text in the window, when it has one. */
  info?: GameText;
  max: number;
  ranks: TraitRank[];
  branch: number;
  root: boolean;
  /** The window's place (its centre is 0,0; y down). */
  x: number;
  y: number;
  /** Only the Season's tree has it. */
  seasonal: boolean;
  /** Its text speaks of "extra" stats (the line under it says what extra means). */
  extra: boolean;
  slug: Record<Lang, string>;
  spells: EntityRef[];
  /** Its icon's place in the sheet (public/icons/traits.png). */
  icon: number;
  /** Other names players search it by (not the game's: what tickets call it). */
  aliases?: string[];
}

export interface TraitBranch {
  id: string;
  root: string;
  name: GameText;
}

export interface TraitsFile {
  client: string;
  server: string;
  package: string;
  world: string;
  points: { perLevels: number; bonusLevels: number[] };
  sheet: { cols: number; w: number; h: number; width: number; height: number };
  branches: TraitBranch[];
  traits: TraitData[];
}

export const TRAITS_FILE = traitsJson as unknown as TraitsFile;
export const TRAITS: TraitData[] = TRAITS_FILE.traits;
export const TRAIT: ReadonlyMap<string, TraitData> = new Map(TRAITS.map((t) => [t.id, t]));
export const BRANCHES: TraitBranch[] = TRAITS_FILE.branches;
export const TRAIT_ICONS = "/icons/traits.png";

export const traitRef = (id: string): EntityRef => `trait:${id}`;
export const traitIcon = (id: string) => ({ src: `/icons/traits/${id}.png`, width: TRAITS_FILE.sheet.w, height: TRAITS_FILE.sheet.h, pixel: true });

/** The server's points rule: one point every `perLevels` levels, plus one at each bonus level reached. */
export function traitPoints(level: number, p = TRAITS_FILE.points): number {
  return Math.floor(Math.max(0, level) / p.perLevels) + p.bonusLevels.filter((b) => level >= b).length;
}

/** The lowest level with `n` points. */
export function levelFor(n: number, p = TRAITS_FILE.points): number {
  let lv = 1;
  while (traitPoints(lv, p) < n) lv++;
  return lv;
}

/** A text in the page's language, or the game's English (marked). */
export function gameText(t: GameText, lang: Lang): { text: string; english: boolean } {
  return { text: (t[lang] as string | undefined) ?? t.en, english: !!t._fb?.includes(lang) };
}

/** A rank's number as the text shows it ("?" when there is none). */
export const rankValue = (v: number | null, lang: string) => (v == null ? "?" : v.toLocaleString(lang));

/** The text with every rank's number in place of {0}: "+5/10/15 Damage". */
export function allRanksText(t: TraitData, lang: Lang): string {
  const tx = gameText(t.text, lang).text;
  if (!tx.includes("{0}")) return tx;
  const vals = t.ranks.map((r) => rankValue(r.v, lang));
  return tx.replaceAll("{0}", vals.every((v) => v === vals[0]) ? vals[0]! : vals.join("/"));
}

/** The text at one rank. */
export function rankText(t: TraitData, rank: number, lang: Lang): string {
  return gameText(t.text, lang).text.replaceAll("{0}", rankValue(t.ranks[rank]?.v ?? null, lang));
}

/** The traits whose needs name this one: what it opens. */
export function leadsTo(id: string): TraitData[] {
  return TRAITS.filter((t) => t.id !== id && t.ranks.some((r) => r.req.some((g) => g.some(([x]) => x === id))));
}

/** Its exclusions, both ways (the data is symmetric; read both to be safe), each trait once. */
export function excludes(t: TraitData): TraitData[] {
  const ids = new Set<string>();
  for (const r of t.ranks) for (const [x] of r.ex) ids.add(x);
  for (const o of TRAITS) if (o.ranks.some((r) => r.ex.some(([x]) => x === t.id))) ids.add(o.id);
  ids.delete(t.id);
  return [...ids].map((x) => TRAIT.get(x)!).filter(Boolean);
}

/** The traits whose text names a spell (the spell pages' "What changes this spell"). */
export function traitsNaming(spellRef: string): TraitData[] {
  return TRAITS.filter((t) => t.spells.includes(spellRef as EntityRef));
}

/** Every game string the trait pages show with a "%" (the no-% check's exemption, like the spell texts). */
export function gameStrings(): string[] {
  const out = new Set<string>();
  const add = (t?: GameText) => { if (t) for (const [k, v] of Object.entries(t)) if (k !== "_fb" && typeof v === "string") { out.add(v); for (const line of v.split("\n")) out.add(line); } };
  for (const t of TRAITS) {
    add(t.name); add(t.text); add(t.info);
    for (const lang of ["pt", "en", "es", "zh"] as const) {
      out.add(allRanksText(t, lang));
      t.ranks.forEach((_, k) => out.add(rankText(t, k, lang)));
    }
  }
  return [...out];
}
