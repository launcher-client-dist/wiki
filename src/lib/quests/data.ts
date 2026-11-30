/**
 * The Quest pages' data (src/data/quests.json, written by the private export): one entry per questline, the client's
 * own quest chain with its NPC steps in order. Each step: the game's quest-log text (left out where it would give a
 * secret away: the step keeps its NPC and place), the NPCs whose talk sets it and where they stand, its map marker,
 * the items handed in, the key it gives and the items it pays. Never a rate, an XP number or an amount from a
 * placeholder table.
 *
 * The list's filters live in the query (language-neutral ids), so a link carries them:
 *   /pt/missoes/?r=basile            by region (a town's place id)
 *   /pt/missoes/?n=wilfred           with this NPC (any step)
 *   /pt/missoes/?l=10-19             by suggested level band (LEVEL_BANDS keys; "town" = no band)
 */
import questsJson from "../../data/quests.json" with { type: "json" };
import type { Lang, Localized } from "../i18n.ts";
import type { EntityRef } from "../entities/types.ts";
import type { Fallback, Where } from "../items/data.ts";
import { SECTIONS } from "../routes.ts";

export interface QuestItem {
  /** The item's page id; absent for an item with no page (left out: no way to get it), which keeps its game name and
   *  icon, unlinked (a step reads wrong without what it asks for). */
  item?: string;
  type?: number;
  name?: string;
  icon?: string;
  /** How many (only when more than one). */
  n?: number;
}

export interface QuestStep {
  id: string;
  ref: EntityRef;
  /** 1-based, the chain's order. */
  n: number;
  /** The game's quest-log text; absent on a hidden step. */
  text?: Localized & Fallback;
  /** The text gives a secret away: the step shows its NPC and place only. */
  hidden?: boolean;
  npcs?: EntityRef[];
  /** Where the (first) NPC stands. */
  where?: Where;
  /** The step's own map marker (the game's quest track). */
  marker?: Where;
  handIn?: QuestItem[];
  /** The key the step gives (the game's key ring). */
  key?: Localized & Fallback;
  /** Item ids the step pays. */
  rewards?: string[];
}

export interface QuestLine {
  id: string;
  ref: EntityRef;
  steps: QuestStep[];
  start: { npcs?: EntityRef[]; where?: Where };
  /** The town page of the region it starts in. */
  region?: string;
  /** The suggested band: the highest of the place pages its steps stand in. */
  level?: { min: number; max: number };
  rewards?: string[];
}

export const QUESTS = (questsJson as unknown as { quests: QuestLine[] }).quests;

/** The step's anchor on its questline's page ("#q1235"): the same in every language. */
export function stepAnchor(s: QuestStep): string {
  return s.id;
}

/** The level filter's bands: a line falls in the band its suggested minimum starts in. */
export const LEVEL_BANDS = [
  { key: "town", min: 0, max: 0 },
  { key: "1-9", min: 1, max: 9 },
  { key: "10-19", min: 10, max: 19 },
  { key: "20-29", min: 20, max: 29 },
  { key: "30-plus", min: 30, max: Infinity },
] as const;

export function levelBand(q: QuestLine): string {
  if (!q.level) return "town";
  return LEVEL_BANDS.find((b) => b.key !== "town" && q.level!.min >= b.min && q.level!.min <= b.max)?.key ?? "30-plus";
}

/** Every NPC of a line, start first, each once. */
export function lineNpcs(q: QuestLine): EntityRef[] {
  const out: EntityRef[] = [];
  for (const r of [...(q.start.npcs ?? []), ...q.steps.flatMap((s) => s.npcs ?? [])]) if (!out.includes(r)) out.push(r);
  return out;
}

/** Every key a line gives, in step order. */
export function lineKeys(q: QuestLine): (Localized & Fallback)[] {
  return q.steps.flatMap((s) => (s.key ? [s.key] : []));
}

/** "place:basile" -> "basile" (the query's value). */
export function placeId(ref: string): string {
  return ref.replace(/^place:/, "");
}

export function npcId(ref: string): string {
  return ref.replace(/^npc:/, "");
}

export interface QuestQuery {
  r?: string;
  n?: string;
  l?: string;
}

export function questsPath(lang: Lang): string {
  return `/${lang}/${SECTIONS.quest.slug[lang]}/`;
}

/** The list, filtered: `questsLink("pt", { n: "wilfred" })` -> /pt/missoes/?n=wilfred */
export function questsLink(lang: Lang, query: QuestQuery): string {
  const p = new URLSearchParams();
  if (query.r) p.set("r", query.r);
  if (query.n) p.set("n", query.n);
  if (query.l) p.set("l", query.l);
  const qs = p.toString();
  return `${questsPath(lang)}${qs ? `?${qs}` : ""}`;
}

/** The questlines an NPC takes part in (any step). */
export function linesWithNpc(npc: EntityRef): QuestLine[] {
  return QUESTS.filter((q) => lineNpcs(q).includes(npc));
}
