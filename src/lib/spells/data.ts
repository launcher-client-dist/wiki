/**
 * The Spell pages' data (src/data/spells.json, written by the private export): one entry per player spell (a book on
 * the wiki teaches it), with exactly what the game's Skills tooltip shows: the school, the mana cost, the group
 * cooldown and the Skills window's tab, the game's own text, the spell formula (only when the spell scales with Magic
 * or Damage), the buff line and the needs line, each formatted by the game's own templates in every language. Plus
 * its reach and area, the books that teach it, the monsters that cast it (names and links only), the runes whose text
 * names its school and the traits whose text names it.
 *
 * The list's filters live in the query (language-neutral ids), so a link carries them:
 *   /pt/magias/?s=2           by school (the game's element id: 2 = Fire)
 *   /pt/magias/?t=1           by the Skills window's tab (0 Basic Support ... 5 Major Offensive)
 *   /pt/magias/?m=10-19       by the Magic it needs (MAGIC_BANDS keys)
 */
import spellsJson from "../../data/spells.json" with { type: "json" };
import type { Lang, Localized } from "../i18n.ts";
import type { EntityRef } from "../entities/types.ts";
import type { Fallback } from "../items/data.ts";
import { SECTIONS } from "../routes.ts";

export type GameText = Localized & Fallback;

export interface FormulaPart {
  kind: "base" | "damage" | "magic";
  /** The number the game prints (the Magic part already with the client's +50). */
  n: number;
  /** The game's own formatted words ("40 Dano Base", "+ 140% de Magia"). */
  text: GameText;
}

export interface SpellArea {
  shape: "diamond" | "square" | "line" | "cell";
  /** The area's radius in cells (diamond: |dx|+|dz| <= n; square: |dx|,|dz| <= n). */
  n?: number;
  /** A line spell's half-width (cells either side of the line) and its length. */
  half?: number;
  reach?: number;
  on?: "self" | "target";
}

export interface SpellData {
  id: string;
  ref: EntityRef;
  /** The game's spell number (the icon's file name). */
  key: number;
  text: GameText;
  school: { id: number; name: GameText };
  tab?: { id: number; name: GameText };
  /** The spell group's cooldown, in seconds. */
  cooldown?: number;
  /** The mana cost; an Ability-scaled one: `n` at 0 Ability, `step` less per point, never below `min` (reached at `minAt`). */
  mana: { n: number; step?: number; min?: number; minAt?: number };
  formula?: { heal: boolean; label: GameText; parts: FormulaPart[] };
  buff?: { type: number; value: number; seconds: number; text: GameText };
  needs?: { magic: number; ability: number; text: GameText };
  reach?: number;
  area?: SpellArea;
  self?: boolean;
  /** Item ids of the books that teach it. */
  books: string[];
  casters: EntityRef[];
  /** Item ids of the runes whose game text names it or its school. */
  runes: string[];
  /** Other item ids whose game text names it. */
  items: string[];
  /** Trait ids (TRAITS) whose game text names it or its school. */
  traits: string[];
  /** A summoning spell's rules in plain sentences (no numbers): a heading and one line each, per language. */
  notes?: { title: Localized; lines: Localized[] };
}

export interface TraitData {
  id: string;
  name: GameText;
  /** The game's text, its {0} filled with the value of each rank ("5/7/10"). */
  text: GameText;
  ranks: number;
  spells: EntityRef[];
}

const FILE = spellsJson as unknown as { spells: SpellData[]; traits: TraitData[] };
export const SPELLS: SpellData[] = FILE.spells;
export const TRAITS: TraitData[] = FILE.traits;
export const TRAIT_BY_ID: ReadonlyMap<string, TraitData> = new Map(TRAITS.map((t) => [t.id, t]));

/** The Magic filter's bands: a spell falls in the band its Magic need is in. */
export const MAGIC_BANDS = [
  { key: "0-4", min: 0, max: 4 },
  { key: "5-9", min: 5, max: 9 },
  { key: "10-19", min: 10, max: 19 },
  { key: "20-plus", min: 20, max: Infinity },
] as const;

export function magicBand(s: SpellData): string {
  const m = s.needs?.magic ?? 0;
  return MAGIC_BANDS.find((b) => m >= b.min && m <= b.max)!.key;
}

/** A text in the page's language, or the game's English (marked). */
export function gameText(t: GameText, lang: Lang): { text: string; english: boolean } {
  return { text: (t[lang] as string | undefined) ?? t.en, english: !!t._fb?.includes(lang) };
}

/** A link to the spell list with filters on. */
export function spellsLink(lang: Lang, q: { s?: number; t?: number; m?: string } = {}): string {
  const p = new URLSearchParams();
  if (q.s !== undefined) p.set("s", String(q.s));
  if (q.t !== undefined) p.set("t", String(q.t));
  if (q.m) p.set("m", q.m);
  const qs = p.toString();
  return `/${lang}/${SECTIONS.spell.slug[lang]}/${qs ? `?${qs}` : ""}`;
}

/** Every game string a spell page may show with a "%" in it: the formula parts, the texts, the traits (the no-%
 *  check's exemption, like the rune texts on item pages). */
export function gameStrings(): string[] {
  const out = new Set<string>();
  const add = (t?: GameText) => { if (t) for (const [k, v] of Object.entries(t)) if (k !== "_fb" && typeof v === "string") out.add(v); };
  for (const s of SPELLS) {
    add(s.text);
    for (const p of s.formula?.parts ?? []) add(p.text);
    add(s.buff?.text);
    add(s.needs?.text);
  }
  for (const t of TRAITS) { add(t.text); add(t.name); }
  return [...out];
}
