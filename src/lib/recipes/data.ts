/**
 * The Recipes page's data: src/data/recipes.json (written by the export from the same rows the item pages show, so the
 * list and the pages never disagree), its address per language and its filtered links.
 *
 * A filtered link (the item pages', a shared one) keeps the filters in the query, language-neutral item ids:
 *   /pt/receitas/?i=wheat           recipes that use this ingredient (tools too: the knife, the iron pan)
 *   /pt/receitas/?d=apple-pie       recipes that make this dish
 *   /pt/receitas/?m=cook,cut        by method          ?g=hpRegen,ingredient   by what the dish gives
 *   /pt/receitas/?q=apple           ingredients whose name holds the text (any language)
 * Every part is optional; an unknown value is ignored. The canonical URL stays the bare page.
 */
import recipesJson from "../../data/recipes.json" with { type: "json" };
import type { Lang } from "../i18n.ts";
import { primaryVersion, type ItemData, type Recipe, type StatKey, type Where } from "../items/data.ts";

export interface RecipeRow {
  id: string;
  method: Recipe["method"];
  result: string;
  ingredients: { item?: string; object?: "well"; n: number; tool: boolean }[];
  /** What the recipe gives back besides the dish (Dough's wooden bowl): item ids. */
  returns?: string[];
}

export const RECIPES = (recipesJson as unknown as { recipes: RecipeRow[] }).recipes;

export const METHODS = ["join", "cook", "cut"] as const;

export const RECIPES_SLUG: Record<Lang, string> = { pt: "receitas", en: "recipes", es: "recetas", zh: "recipes" };

export function recipesPath(lang: Lang): string {
  return `/${lang}/${RECIPES_SLUG[lang]}/`;
}

export interface RecipeQuery {
  /** An ingredient (or tool) item id. */
  i?: string;
  /** A dish item id. */
  d?: string;
  m?: string[];
  g?: string[];
  q?: string;
}

/** The list, filtered: `recipesLink("pt", { i: "wheat" })` -> /pt/receitas/?i=wheat */
export function recipesLink(lang: Lang, query: RecipeQuery): string {
  const p = new URLSearchParams();
  if (query.i) p.set("i", query.i);
  if (query.d) p.set("d", query.d);
  if (query.m?.length) p.set("m", query.m.join(","));
  if (query.g?.length) p.set("g", query.g.join(","));
  if (query.q) p.set("q", query.q);
  const qs = p.toString().replace(/%2C/gi, ",");
  return `${recipesPath(lang)}${qs ? `?${qs}` : ""}`;
}

/** The stats a dish can raise, in the order the filter shows them. */
export const GIVES_STATS: readonly StatKey[] = ["hpRegen", "mpRegen", "damage", "magic", "skill", "attackSpeed", "moveSpeed", "health", "mana", "defense", "armor"];

/** What eating the dish gives: each stat it raises (a stat it lowers never counts), or "ingredient" when it feeds
 * nothing (Dough, a bowl of water: they go into other recipes). */
export function dishGives(dish: ItemData): string[] {
  const buff = primaryVersion(dish).food?.buff ?? {};
  const up = GIVES_STATS.filter((k) => (buff[k] ?? 0) > 0);
  return up.length ? up : ["ingredient"];
}

/** Every recipe an item takes part in: as an ingredient or tool, and as the dish. */
export function recipesOf(itemId: string): { uses: RecipeRow[]; makes: RecipeRow[] } {
  return {
    uses: RECIPES.filter((r) => r.ingredients.some((g) => g.item === itemId)),
    makes: RECIPES.filter((r) => r.result === itemId),
  };
}

/** A map object's spots (the well): the item pages' own copy, so every map link is one the map index knows. */
export function objectWhere(items: readonly ItemData[], object: string): Where[] {
  for (const it of items) {
    for (const r of [...it.sources.recipes, ...it.uses.recipes]) {
      const ing = r.ingredients.find((g) => g.object === object && g.where?.length);
      if (ing) return ing.where!;
    }
  }
  return [];
}
